import argparse
import json
import sqlite3
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any


FAVORITE_IDS = ("19738381", "19738377")
ACTIVE_PUZZLE_ID = "19738194"
DELETED_PUZZLE_ID = "19738100"


def _decode_arg(value: dict[str, Any]) -> Any:
    kind = value.get("type")
    raw = value.get("value")
    if kind == "null":
        return None
    if kind == "integer":
        return int(raw or 0)
    if kind == "float":
        return float(raw or 0)
    if kind == "text":
        return str(raw or "")
    raise ValueError(f"Unsupported Hrana argument type: {kind}")


def _encode_cell(value: Any) -> dict[str, Any]:
    if value is None:
        return {"type": "null"}
    if isinstance(value, bool):
        return {"type": "integer", "value": "1" if value else "0"}
    if isinstance(value, int):
        return {"type": "integer", "value": str(value)}
    if isinstance(value, float):
        return {"type": "float", "value": value}
    return {"type": "text", "value": str(value)}


class MockLibsqlServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, address: tuple[str, int]):
        self.database = sqlite3.connect(":memory:", check_same_thread=False)
        self.database.row_factory = sqlite3.Row
        self.database_lock = threading.Lock()
        self._initialize_database()
        super().__init__(address, MockLibsqlRequestHandler)

    def _initialize_database(self) -> None:
        now = int(time.time() * 1000)
        self.database.executescript(
            """
            CREATE TABLE favorites (
                id TEXT PRIMARY KEY,
                change INTEGER NOT NULL DEFAULT 0,
                updated_at INTEGER NOT NULL,
                is_deleted INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE puzzles (
                id TEXT PRIMARY KEY,
                data TEXT NOT NULL,
                updated_at INTEGER NOT NULL,
                is_deleted INTEGER NOT NULL DEFAULT 0
            );
            """
        )
        for offset, post_id in enumerate(FAVORITE_IDS):
            self.database.execute(
                "INSERT INTO favorites (id, change, updated_at, is_deleted) VALUES (?, ?, ?, 0)",
                (post_id, now - (offset + 1) * 1000, now - offset),
            )

        active_puzzle = {
            "postId": ACTIVE_PUZZLE_ID,
            "imageUrl": "https://api-cdn.rule34.xxx/images/3197/d14a06728d08272e61530daaca96acad.jpg",
            "width": 1536,
            "height": 2304,
            "variants": [{"rows": 4, "cols": 4, "pieces": 16}],
            "lastUpdated": "2026-12-24T12:00:00.000Z",
            "is_deleted": 0,
            "change": now - 60_000,
        }
        deleted_puzzle = {
            "postId": DELETED_PUZZLE_ID,
            "imageUrl": "",
            "width": 1872,
            "height": 2736,
            "variants": [{"rows": 4, "cols": 4, "pieces": 16}],
            "lastUpdated": "2026-12-23T12:00:00.000Z",
            "is_deleted": 1,
            "change": now - 1000,
        }
        for puzzle in (active_puzzle, deleted_puzzle):
            self.database.execute(
                "INSERT INTO puzzles (id, data, updated_at, is_deleted) VALUES (?, ?, ?, ?)",
                (
                    puzzle["postId"],
                    json.dumps(puzzle, separators=(",", ":")),
                    now,
                    puzzle["is_deleted"],
                ),
            )
        self.database.commit()

    def get_state(self) -> dict[str, list[dict[str, Any]]]:
        with self.database_lock:
            favorites = [
                dict(row)
                for row in self.database.execute(
                    "SELECT id, change, is_deleted FROM favorites ORDER BY id"
                )
            ]
            puzzles = [
                {"id": row["id"], "data": json.loads(row["data"]), "is_deleted": row["is_deleted"]}
                for row in self.database.execute(
                    "SELECT id, data, is_deleted FROM puzzles ORDER BY id"
                )
            ]
        return {"favorites": favorites, "puzzles": puzzles}

    def server_close(self) -> None:
        super().server_close()
        self.database.close()


class MockLibsqlRequestHandler(BaseHTTPRequestHandler):
    server: MockLibsqlServer

    def end_headers(self) -> None:
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Access-Control-Max-Age", "86400")
        super().end_headers()

    def _send_json(self, payload: dict[str, Any], status: int = 200) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.end_headers()

    def do_GET(self) -> None:
        if self.path != "/_mock/state":
            self._send_json({"error": "not_found"}, 404)
            return
        self._send_json(self.server.get_state())

    def do_POST(self) -> None:
        if self.path != "/v2/pipeline":
            self._send_json({"error": "not_found"}, 404)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            payload = json.loads(self.rfile.read(length) or b"{}")
            requests = payload.get("requests")
            if not isinstance(requests, list):
                raise ValueError("Expected Hrana requests array")
            results = [self._execute_request(request) for request in requests]
            self._send_json({"results": results})
        except Exception as error:
            self._send_json({"error": str(error)}, 400)

    def _execute_request(self, request: dict[str, Any]) -> dict[str, Any]:
        if request.get("type") == "close":
            return {"type": "ok", "response": {"type": "close"}}
        if request.get("type") != "execute":
            return self._error("Unsupported Hrana request type")

        statement = request.get("stmt") or {}
        sql = statement.get("sql")
        if not isinstance(sql, str):
            return self._error("Expected SQL string")
        try:
            args = [_decode_arg(arg) for arg in statement.get("args", [])]
            with self.server.database_lock:
                cursor = self.server.database.execute(sql, args)
                rows = cursor.fetchall() if cursor.description else []
                self.server.database.commit()
                cols = (
                    [{"name": column[0], "decltype": None} for column in cursor.description]
                    if cursor.description
                    else []
                )
                result = {
                    "cols": cols,
                    "rows": [[_encode_cell(value) for value in row] for row in rows],
                    "affected_row_count": max(cursor.rowcount, 0),
                    "last_insert_rowid": str(cursor.lastrowid or 0),
                }
            return {"type": "ok", "response": {"type": "execute", "result": result}}
        except Exception as error:
            return self._error(str(error))

    @staticmethod
    def _error(message: str) -> dict[str, Any]:
        return {"type": "ok", "response": {"type": "error", "error": {"message": message}}}

    def log_message(self, format_string: str, *args: Any) -> None:
        return


def main() -> None:
    parser = argparse.ArgumentParser(description="Local sqlite-backed mock for libSQL Hrana.")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8766)
    args = parser.parse_args()
    server = MockLibsqlServer((args.host, args.port))
    print(f"Mock libSQL ready at http://{args.host}:{args.port}/v2/pipeline")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
