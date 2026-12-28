import { json, readJson } from './http.js';

var ROOM_DIRECTORY_TTL = 45;
function toInt(value, fallback, min, max) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  const base = Number.isFinite(parsed) ? parsed : fallback;
  return Math.max(min, Math.min(max, base));
}
async function announce(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const data = await readJson(request);
    const roomId = String(data.roomId || "").trim().toUpperCase();
    const hostId = String(data.hostId || "").trim();
    if (!roomId || !hostId) {
      return json({ ok: false, error: "roomId and hostId are required" }, 400);
    }
    const existing = await env.DB.prepare("SELECT host_id FROM puzzle_rooms WHERE room_id = ?").bind(roomId).first();
    if (existing && existing.host_id !== hostId) {
      return json({ ok: false, error: "room_id_conflict" }, 409);
    }
    const now = Date.now() / 1e3;
    const entry = {
      roomId,
      hostId,
      hostName: String(data.hostName || "\u0418\u0433\u0440\u043E\u043A").slice(0, 24),
      gameType: String(data.gameType || "puzzle").slice(0, 16),
      mode: String(data.mode || "").slice(0, 16),
      players: toInt(data.players, 1, 1, 1e3),
      maxPlayers: toInt(data.maxPlayers, 8, 2, 16),
      hasPassword: data.hasPassword ? 1 : 0,
      updatedAt: now
    };
    await env.DB.prepare(
      "INSERT INTO puzzle_rooms (room_id, host_id, host_name, game_type, mode, players, max_players, has_password, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(room_id) DO UPDATE SET host_name = excluded.host_name, game_type = excluded.game_type, mode = excluded.mode, players = excluded.players, max_players = excluded.max_players, has_password = excluded.has_password, updated_at = excluded.updated_at WHERE puzzle_rooms.host_id = excluded.host_id"
    ).bind(
      entry.roomId,
      entry.hostId,
      entry.hostName,
      entry.gameType,
      entry.mode,
      entry.players,
      entry.maxPlayers,
      entry.hasPassword,
      entry.updatedAt
    ).run();
    await env.DB.prepare("DELETE FROM puzzle_rooms WHERE updated_at < ?").bind(now - ROOM_DIRECTORY_TTL).run();
    return json({ ok: true });
  } catch (error) {
    return json({ ok: false, error: String(error && error.message || error) }, 500);
  }
}
async function list(request, env, url) {
  if (request.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const gameType = String(url.searchParams.get("gameType") || "").trim();
    const now = Date.now() / 1e3;
    let query = "SELECT room_id, host_id, host_name, game_type, mode, players, max_players, has_password, updated_at FROM puzzle_rooms WHERE updated_at >= ?";
    const params = [now - ROOM_DIRECTORY_TTL];
    if (gameType) {
      query += " AND game_type = ?";
      params.push(gameType);
    }
    const result = await env.DB.prepare(query).bind(...params).all();
    const rows = result && result.results || [];
    const rooms = rows.map((row) => ({
      id: row.room_id,
      hostId: row.host_id,
      hostName: row.host_name || "\u0418\u0433\u0440\u043E\u043A",
      gameType: row.game_type || "generic",
      mode: row.mode || "",
      players: Number(row.players || 1),
      maxPlayers: Number(row.max_players || 8),
      hasPassword: Boolean(row.has_password),
      updatedAt: Number(row.updated_at || 0)
    }));
    rooms.sort((a, b) => b.players - a.players || a.id.localeCompare(b.id));
    return json({ ok: true, rooms });
  } catch (error) {
    return json({ ok: false, error: String(error && error.message || error) }, 500);
  }
}
async function unannounce(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const data = await readJson(request);
    const roomId = String(data.roomId || "").trim().toUpperCase();
    const hostId = String(data.hostId || "").trim();
    if (!roomId || !hostId) return json({ ok: false, error: "roomId and hostId are required" }, 400);
    await env.DB.prepare("DELETE FROM puzzle_rooms WHERE room_id = ? AND host_id = ?").bind(roomId, hostId).run();
    return json({ ok: true });
  } catch (error) {
    return json({ ok: false, error: String(error && error.message || error) }, 500);
  }
}
function handleRooms(request, env, url) {
  if (url.pathname === "/api/rooms/announce") return announce(request, env);
  if (url.pathname === "/api/rooms/list") return list(request, env, url);
  if (url.pathname === "/api/rooms/unannounce") return unannounce(request, env);
  return json({ ok: false, error: "not_found" }, 404);
}

export { handleRooms };
