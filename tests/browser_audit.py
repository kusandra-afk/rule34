#!/usr/bin/env python3
"""Reusable Playwright UI, performance, and Puzzle smoke audit for Rule34 Gallery.

Usage:
    PLAYWRIGHT_BROWSERS_PATH=.pw-browsers ./.venv/bin/python tests/browser_audit.py
"""
from __future__ import annotations

import json
import os
import re
import struct
import subprocess
import sys
import zlib
from pathlib import Path
from urllib.parse import parse_qsl, parse_qs, urlencode, urlsplit, urlunsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
BASE = os.environ.get("AUDIT_BASE_URL", "http://127.0.0.1:3000").rstrip("/")
INDEX_HTML = (ROOT / "R34" / "index.html").read_text(encoding="utf-8")
FIXTURE_PATH = ROOT / "tests" / "fixtures" / "real_posts_fixture.json"
SHOT_DIR = Path(os.environ.get("AUDIT_SHOT_DIR", r"C:\Users\Administrator\shots\info_theme"))

def _ensure_chromium_installed() -> None:
    browser_path = os.environ.get("PLAYWRIGHT_BROWSERS_PATH")
    if browser_path is None:
        browser_path = str(ROOT / ".pw-browsers")
    elif browser_path != "0":
        path = Path(browser_path)
        if not path.is_absolute():
            path = ROOT / path
        browser_path = str(path.resolve())
    os.environ["PLAYWRIGHT_BROWSERS_PATH"] = browser_path

    with sync_playwright() as playwright:
        chromium_root = Path(playwright.chromium.executable_path).parents[1]
    headless_root = chromium_root.with_name(chromium_root.name.replace("chromium-", "chromium_headless_shell-", 1))
    executable_name = "chrome-headless-shell.exe" if os.name == "nt" else "chrome-headless-shell"
    if any(path.is_file() and path.name == executable_name for path in headless_root.rglob(executable_name)):
        return

    env = os.environ.copy()
    env["PLAYWRIGHT_BROWSERS_PATH"] = browser_path
    subprocess.run(
        [sys.executable, "-m", "playwright", "install", "--force", "chromium"],
        check=True,
        env=env,
    )


def _make_mock_png(w: int = 800, h: int = 600) -> bytes:
    """Create a deterministic 4:3 PNG image in memory without external deps."""
    def chunk(ctype: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(ctype + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + ctype + data + struct.pack(">I", crc)

    raw = bytearray()
    for y in range(h):
        raw.append(0)
        yn = y / max(1, h - 1)
        for x in range(w):
            xn = x / max(1, w - 1)
            r = int(28 + xn * 170)
            g = int(46 + (1 - yn) * 115)
            b = int(105 + yn * 120)
            raw.extend((r, g, b))
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=6)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")


MOCK_PNG = _make_mock_png(800, 600)
MOCK_POSTS = [
    {
        "id": 999001,
        "width": 800,
        "height": 600,
        "file_url": f"{BASE}/mock-art.png",
        "sample_url": f"{BASE}/mock-art.png",
        "preview_url": f"{BASE}/mock-art.png",
        "image": "mock-art.png",
        "tags": "landscape blue test_art",
        "rating": "s",
        "score": 42,
        "source": "",
    },
    {
        "id": 999002,
        "width": 800,
        "height": 600,
        "file_url": f"{BASE}/mock-art.png",
        "sample_url": f"{BASE}/mock-art.png",
        "preview_url": f"{BASE}/mock-art.png",
        "image": "mock-art.png",
        "tags": "sky test_art",
        "rating": "s",
        "score": 30,
        "source": "",
    },
]


def _mock_gallery_routes(page, lang: str = "ru", with_mock_art: bool = False) -> None:
    def handle(route):
        url = route.request.url
        path = url.split("?")[0]
        if path == f"{BASE}/":
            route.fulfill(status=200, content_type="text/html; charset=utf-8", body=INDEX_HTML)
            return
        if with_mock_art and path == f"{BASE}/mock-art.png":
            route.fulfill(status=200, content_type="image/png", body=MOCK_PNG)
            return
        if "/api/app-language" in url:
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"lang": lang}))
            return
        if "/api/settings" in url:
            route.fulfill(status=200, content_type="application/json", body="{}")
            return
        if "/api/posts" in url or "/api/search" in url:
            body = json.dumps(MOCK_POSTS) if with_mock_art else "[]"
            route.fulfill(status=200, content_type="application/json", body=body)
            return
        if "/api/my-favorites" in url:
            body = json.dumps({"favorites": MOCK_POSTS}) if with_mock_art else '{"favorites":[]}'
            route.fulfill(status=200, content_type="application/json", body=body)
            return
        if "/api/favorites" in url and with_mock_art:
            route.fulfill(status=200, content_type="application/json", body='{"favorites":[999001,999002]}')
            return
        if "/api/puzzle-completed" in url:
            route.fulfill(status=200, content_type="application/json", body='{"completed":[]}')
            return
        if with_mock_art and ("/api/proxy" in url or "/proxy" in url):
            if "json=1" in url or "dapi" in url or "index.php" in url:
                route.fulfill(status=200, content_type="application/json", body=json.dumps(MOCK_POSTS))
            else:
                route.fulfill(status=200, content_type="image/png", body=MOCK_PNG)
            return
        if "/api/" in url:
            route.fulfill(status=200, content_type="application/json", body='{"ok":true}')
            return
        route.continue_()

    page.route("**/*", handle)


def _normalize_proxy_request(url: str) -> str:
    parts = urlsplit(url)
    if parts.path.rstrip("/").endswith("/proxy"):
        inner = dict(parse_qsl(parts.query, keep_blank_values=True)).get("url")
        if inner:
            return _normalize_proxy_request(inner)
    query = [
        (key, value)
        for key, value in parse_qsl(parts.query, keep_blank_values=True)
        if key.lower() not in {"api_key", "key", "password", "user_id", "login", "cb"}
    ]
    query.sort()
    return urlunsplit((parts.scheme.lower(), parts.netloc.lower(), parts.path, urlencode(query), ""))


def _load_real_fixture() -> dict[str, object]:
    with FIXTURE_PATH.open(encoding="utf-8") as fixture_file:
        return json.load(fixture_file)


def _fixture_posts(fixture: dict[str, object] | None = None) -> list[dict]:
    data = fixture if fixture is not None else _load_real_fixture()
    found: dict[str, dict] = {}

    def visit(value: object) -> None:
        if isinstance(value, list):
            if value and all(
                isinstance(item, dict) and item.get("id") is not None and ("tags" in item or "tag_info" in item)
                for item in value
            ):
                for post in value:
                    found.setdefault(str(post["id"]), post)
                return
            for item in value:
                visit(item)
        elif isinstance(value, dict):
            for nested in value.values():
                visit(nested)

    visit(data)
    return list(found.values())


def _fixture_svg(post: dict | None, post_id: str) -> str:
    width = max(1, int((post or {}).get("width") or 800))
    height = max(1, int((post or {}).get("height") or 600))
    width = min(width, 2400)
    height = min(height, 2400)
    label = re.sub(r"[^a-zA-Z0-9_-]", "", post_id)[:32] or "post"
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
        f'viewBox="0 0 {width} {height}"><defs><linearGradient id="g" x2="1" y2="1">'
        '<stop stop-color="#21405f"/><stop offset="1" stop-color="#b87583"/></linearGradient></defs>'
        '<rect width="100%" height="100%" fill="url(#g)"/>'
        f'<text x="50%" y="52%" fill="#fff" font-family="sans-serif" font-size="48" '
        f'text-anchor="middle" opacity=".82">ID {label}</text></svg>'
    )


def _real_fixture_routes(page, lang: str = "ru") -> dict[str, object]:
    fixture = _load_real_fixture()
    posts = _fixture_posts(fixture)
    posts_by_id = {str(post["id"]): post for post in posts}
    route_info: dict[str, object] = {"missing": []}

    def api_payload(target: str) -> object | None:
        normalized = _normalize_proxy_request(target)
        if normalized in fixture:
            return fixture[normalized]
        target_parts = urlsplit(target)
        params = dict(parse_qsl(target_parts.query, keep_blank_values=True))
        if params.get("id"):
            return [posts_by_id[params["id"]]] if params["id"] in posts_by_id else []
        if params.get("json") == "1":
            route_info["missing"].append(normalized)
            return posts
        return None

    def handle(route) -> None:
        url = route.request.url
        parts = urlsplit(url)
        path = parts.path
        if url.rstrip("/") == BASE:
            route.fulfill(status=200, content_type="text/html; charset=utf-8", body=INDEX_HTML)
            return
        if parts.hostname == "fixture.invalid":
            match = re.search(r"/post/([^/]+)/", path)
            post_id = match.group(1) if match else ""
            route.fulfill(
                status=200,
                content_type="image/svg+xml",
                body=_fixture_svg(posts_by_id.get(post_id), post_id),
            )
            return
        if path.endswith("/proxy"):
            proxy_params = dict(parse_qsl(parts.query, keep_blank_values=True))
            target = proxy_params.get("url", "")
            target_parts = urlsplit(target)
            target_params = dict(parse_qsl(target_parts.query, keep_blank_values=True))
            if target_parts.path.endswith("index.php") and target_params.get("limit") == "0":
                route.fulfill(status=200, content_type="text/plain; charset=utf-8", body='<posts count="1000"/>')
                return
            payload = api_payload(target)
            if payload is not None:
                route.fulfill(
                    status=200,
                    content_type="application/json; charset=utf-8",
                    body=json.dumps(payload, ensure_ascii=False),
                )
                return
            if "autocomplete.php" in target_parts.path:
                route.fulfill(status=200, content_type="application/json; charset=utf-8", body="[]")
                return
            route.fulfill(
                status=200,
                content_type="image/svg+xml",
                body=_fixture_svg(None, "placeholder"),
            )
            return
        if path.endswith("/api/app-language"):
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"lang": lang}))
            return
        if path.endswith("/api/settings"):
            route.fulfill(status=200, content_type="application/json", body="{}")
            return
        if path.endswith("/api/posts") or path.endswith("/api/search"):
            route.fulfill(status=200, content_type="application/json", body=json.dumps(posts))
            return
        if path.endswith("/api/my-favorites"):
            route.fulfill(status=200, content_type="application/json", body='{"favorites":[]}')
            return
        if path.endswith("/api/favorites"):
            route.fulfill(status=200, content_type="application/json", body='{"favorites":[]}')
            return
        if path.endswith("/api/puzzle-completed"):
            route.fulfill(status=200, content_type="application/json", body='{"completed":[]}')
            return
        if "/api/" in path:
            route.fulfill(status=200, content_type="application/json", body='{"ok":true}')
            return
        route.continue_()

    page.route("**/*", handle)
    return route_info


def _count_active_blurs(page) -> dict[str, int]:
    return page.evaluate(
        """() => {
            const modal = document.getElementById('settings-modal');
            let total = 0;
            let insideModal = 0;
            for (const el of document.querySelectorAll('*')) {
                const cs = getComputedStyle(el);
                const bf = cs.backdropFilter || cs.webkitBackdropFilter || '';
                if (bf && bf !== 'none') {
                    const r = el.getBoundingClientRect();
                    if (r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none') {
                        total += 1;
                        if (modal && modal.contains(el)) insideModal += 1;
                    }
                }
            }
            return { total, insideModal };
        }"""
    )


def _dismiss_tutorial_and_open_game_choice(page) -> None:
    page.evaluate(
        """() => {
            const tut = document.getElementById('tutorial-modal');
            if (tut && tut.classList.contains('open')) {
                const btn = tut.querySelector('#tutorial-skip, .tutorial-close, button');
                if (btn) btn.click();
                tut.classList.remove('open');
            }
        }"""
    )
    page.wait_for_timeout(150)
    h1 = page.locator("h1").first
    for _ in range(5):
        h1.click()
    page.wait_for_selector("#selectPuzzleBtn", timeout=5000)


def _dismiss_tutorial_and_open_puzzle_lobby(page) -> None:
    _dismiss_tutorial_and_open_game_choice(page)
    page.locator("#selectPuzzleBtn").click()
    page.wait_for_selector("#pzStartSoloBtn", timeout=7000)
    page.wait_for_timeout(300)


def audit_login(width: int = 1440, height: int = 900, is_mobile: bool = False) -> dict:
    errors: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(
            viewport={"width": width, "height": height},
            is_mobile=is_mobile,
            has_touch=is_mobile,
        )
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
        page.add_init_script("localStorage.setItem('r34_festive_mode', 'on');")
        page.goto(f"{BASE}/login", wait_until="networkidle")
        page.wait_for_timeout(300)

        resources = page.evaluate(
            "() => performance.getEntriesByType('resource').map(r => r.name.split('/').pop())"
        )
        info = page.evaluate(
            """() => ({
                h1Count: document.querySelectorAll('h1').length,
                overflow: document.documentElement.scrollWidth - window.innerWidth,
                festive: document.documentElement.dataset.festive || null,
            })"""
        )
        info["viewport"] = f"{width}x{height}"
        info["surface"] = _surface_metrics(
            page,
            ".login-card.cookie-instruction",
            [
                (".login-card.cookie-instruction", "::before"),
                (".login-card.cookie-instruction", "::after"),
                (".login-lock-badge", "::after"),
            ],
        )
        info["leakedEnChunk"] = any(name.startswith("en-") and name.endswith(".js") for name in resources)
        info["leakedUseI18nCss"] = any(name.startswith("useI18n-") and name.endswith(".css") for name in resources)
        info["resources"] = resources
        info["errors"] = errors
        browser.close()
    return info


def audit_viewport(width: int, height: int, is_mobile: bool = False) -> dict:
    errors: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": width, "height": height}, is_mobile=is_mobile, has_touch=is_mobile)
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
        page.add_init_script(
            "localStorage.setItem('tutorialShown', 'true'); "
            "localStorage.setItem('r34_tutorial_seen', '1'); "
            "localStorage.setItem('r34_festive_mode', 'off');"
        )
        _mock_gallery_routes(page)
        page.goto(f"{BASE}/", wait_until="networkidle")
        page.wait_for_timeout(350)

        initial_css = page.evaluate(
            "() => performance.getEntriesByType('resource').map(r => r.name).filter(n => n.includes('.css')).map(n => n.split('/').pop())"
        )
        gallery_overflow = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        default_cols = page.evaluate("() => document.body.getAttribute('data-gallery-cols')")
        h1_count = page.evaluate("() => document.querySelectorAll('h1').length")
        closed_wc = page.evaluate(
            """() => {
                const m = document.getElementById('settings-modal');
                return m ? getComputedStyle(m).willChange : null;
            }"""
        )

        # Open Settings modal and measure active backdrop-filter
        page.evaluate("document.getElementById('settingsBtn')?.click()")
        page.wait_for_timeout(350)
        settings_overflow = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        blurs = _count_active_blurs(page)

        browser.close()
    return {
        "viewport": f"{width}x{height}",
        "h1Count": h1_count,
        "defaultCols": default_cols,
        "galleryOverflow": gallery_overflow,
        "settingsOverflow": settings_overflow,
        "closedModalWillChange": closed_wc,
        "settingsBlurs": blurs,
        "initialCss": initial_css,
        "errors": errors,
    }


def audit_puzzle_desktop(width: int, height: int, run_interactions: bool = False) -> dict:
    errors: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": width, "height": height})
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
        page.add_init_script(
            """
            localStorage.setItem('tutorialShown', 'true');
            localStorage.setItem('r34_tutorial_seen', '1');
            localStorage.setItem('r34_favorites', JSON.stringify([999001, 999002]));
            localStorage.removeItem('r34_puzzle_perf_mode');
            localStorage.removeItem('r34_low_power_mode');
            localStorage.removeItem('r34_reduced_motion');
            """
        )
        _mock_gallery_routes(page, with_mock_art=True)
        page.goto(f"{BASE}/", wait_until="networkidle")
        page.wait_for_timeout(350)
        _dismiss_tutorial_and_open_puzzle_lobby(page)

        turn_check = None
        if run_interactions:
            page.locator("#pzStartMultiplayerBtn").click()
            page.wait_for_selector("button.gm-notice--action", timeout=5000)
            page.locator("button.gm-notice--action").click()
            page.wait_for_selector("#gameTurnConfigBox", timeout=5000)
            turn_check = page.evaluate("() => Boolean(document.getElementById('gameTurnConfigBox')?.open)")
            page.locator("#selectPuzzleBtn").click()
            page.wait_for_selector("#pzStartSoloBtn", timeout=5000)
            page.wait_for_timeout(250)

        page.locator("#pzStartSoloBtn").click()
        page.wait_for_selector(".puzzle-card", timeout=7000)
        page.wait_for_timeout(900)
        for _ in range(3):
            page.keyboard.press("Space")
            page.wait_for_timeout(250)
        page.wait_for_timeout(450)

        metrics = page.evaluate(
            """() => {
                const board = document.querySelector('.puzzle-board');
                const tray = document.querySelector('.puzzle-left-panel');
                const topbar = document.querySelector('.puzzle-topbar');
                const libBtn = document.getElementById('puzzle-completed-btn');
                const sizeText = document.querySelector('.puzzle-hud-size-chip')?.textContent || '';
                const m = sizeText.match(/(\\d+)×(\\d+)/);
                const expectedRatio = m ? Number(m[1]) / Number(m[2]) : null;
                const bR = board ? board.getBoundingClientRect() : null;
                const actualRatio = bR && bR.height > 0 ? bR.width / bR.height : null;
                const ratioErrorPct = (expectedRatio && actualRatio)
                    ? Math.abs(actualRatio - expectedRatio) / expectedRatio * 100
                    : null;
                const hasRuntimeStyle = Boolean(document.getElementById('puzzle-game-styles'));
                const unnamedTrayStyles = Array.from(document.querySelectorAll('style'))
                    .filter(s => !s.id && s.textContent && s.textContent.includes('.puzzle-tray::-webkit-scrollbar')).length;
                return {
                    overflowX: document.documentElement.scrollWidth - window.innerWidth,
                    topbarH: topbar ? Math.round(topbar.getBoundingClientRect().height) : 0,
                    trayW: tray ? Math.round(tray.getBoundingClientRect().width) : 0,
                    expectedRatio: expectedRatio ? Number(expectedRatio.toFixed(4)) : null,
                    actualRatio: actualRatio ? Number(actualRatio.toFixed(4)) : null,
                    ratioErrorPct: ratioErrorPct !== null ? Number(ratioErrorPct.toFixed(3)) : null,
                    libBtnDisabled: libBtn ? libBtn.disabled : null,
                    hasRuntimeStyle,
                    unnamedTrayStyles,
                    totalTiles: document.querySelectorAll('.puzzle-tile').length,
                };
            }"""
        )

        interactions = {}
        if run_interactions:
            page.locator('[data-tray-filter="edge"]').click()
            page.wait_for_timeout(150)
            edge_vis = page.evaluate("() => document.querySelectorAll('.puzzle-tray .puzzle-tile:not(.puzzle-tile--filtered-out)').length")
            page.locator('[data-tray-filter="all"]').click()
            page.wait_for_timeout(150)

            before_shuffle = page.evaluate("() => Array.from(document.querySelectorAll('.puzzle-tray .puzzle-tile')).slice(0, 6).map(e => e.style.left + ':' + e.style.top)")
            page.keyboard.press("r")
            page.wait_for_timeout(200)
            after_shuffle = page.evaluate("() => Array.from(document.querySelectorAll('.puzzle-tray .puzzle-tile')).slice(0, 6).map(e => e.style.left + ':' + e.style.top)")

            interactions = {
                "edgeVisible": edge_vis,
                "shuffleChanged": before_shuffle != after_shuffle,
                "turnBoxOpened": turn_check,
            }

            # Verify large (~100pc) puzzle scatter completes and unlocks Library button
            page.locator("button.puzzle-desktop-settings-btn").click()
            page.wait_for_timeout(200)
            btn_100 = page.locator('.puzzle-diff-btn[data-target="100"]').first
            if btn_100.count() > 0:
                btn_100.click()
                page.wait_for_timeout(200)
                confirm_btn = page.locator("#confirm-modal-confirm")
                if confirm_btn.is_visible():
                    confirm_btn.click()
                page.wait_for_timeout(700)
                for _ in range(3):
                    page.keyboard.press("Space")
                    page.wait_for_timeout(300)
                page.wait_for_timeout(1600)
                lib_large = page.evaluate("() => ({ disabled: Boolean(document.getElementById('puzzle-completed-btn')?.disabled), tiles: document.querySelectorAll('.puzzle-tile').length })")
                interactions["largePuzzleLib"] = lib_large

        browser.close()
    return {
        "viewport": f"{width}x{height}",
        "metrics": metrics,
        "interactions": interactions,
        "errors": errors,
    }


def audit_puzzle_mobile() -> dict:
    errors: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
        page.add_init_script(
            """
            localStorage.setItem('tutorialShown', 'true');
            localStorage.setItem('r34_tutorial_seen', '1');
            localStorage.setItem('r34_favorites', JSON.stringify([999001, 999002]));
            """
        )
        _mock_gallery_routes(page, with_mock_art=True)
        page.goto(f"{BASE}/", wait_until="networkidle")
        page.wait_for_timeout(350)
        _dismiss_tutorial_and_open_puzzle_lobby(page)
        page.locator("#pzStartSoloBtn").click()
        page.wait_for_selector(".puzzle-card", timeout=7000)
        page.wait_for_timeout(900)

        metrics = page.evaluate(
            """() => ({
                overflowX: document.documentElement.scrollWidth - window.innerWidth,
                desktopToolbarHidden: getComputedStyle(document.querySelector('.puzzle-board-toolbar')).display === 'none',
                hasRuntimeStyle: Boolean(document.getElementById('puzzle-game-styles')),
                totalTiles: document.querySelectorAll('.puzzle-tile').length,
            })"""
        )
        browser.close()
    return {"viewport": "390x844", "metrics": metrics, "errors": errors}


def audit_guess_open(width: int, height: int, is_mobile: bool = False) -> dict:
    """«Больше / Меньше» открывается первой игрой: меню и раунд должны лечь поверх экрана."""
    errors: list[str] = []
    probe = """sel => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { position: getComputedStyle(el).position, top: Math.round(r.top), height: Math.round(r.height) };
    }"""
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": width, "height": height}, is_mobile=is_mobile, has_touch=is_mobile)
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
        page.add_init_script(
            "localStorage.setItem('tutorialShown', 'true'); "
            "localStorage.setItem('r34_tutorial_seen', '1'); "
            "localStorage.setItem('r34_festive_mode', 'off');"
        )
        _real_fixture_routes(page)
        page.add_init_script(
            """{
                localStorage.setItem('tutorialShown', 'true');
                localStorage.setItem('r34_tutorial_seen', '1');
                localStorage.setItem('r34_onboarding_shown', 'true');
                localStorage.setItem('r34_festive_mode', 'off');
                localStorage.setItem('r34_gallery_cols', window.innerWidth < 600 ? '1' : '3');
                localStorage.setItem('r34_gallery_is_custom', 'false');
            }"""
        )
        page.goto(f"{BASE}/", wait_until="domcontentloaded")
        page.wait_for_selector(".media-container", timeout=20_000)
        page.locator("#tagInput").fill("hatsune_miku")
        page.wait_for_timeout(500)
        page.locator("#arrowButton").click()
        page.wait_for_timeout(1500)
        _dismiss_tutorial_and_open_game_choice(page)
        page.locator("#selectGuessBtn").click()
        page.wait_for_selector("#guessStartSoloBtn", timeout=7000)
        page.wait_for_timeout(300)
        menu = page.evaluate(probe, "#guess-mode-modal")
        page.locator("#guessStartSoloBtn").click()
        page.wait_for_selector("#guess-game-modal", timeout=7000)
        game_started = True
        try:
            page.wait_for_selector("#guessMoreBtn, #guessLessBtn", timeout=15_000)
        except Exception:
            game_started = False
        round_ = page.evaluate(probe, "#guess-game-modal")
        diagnostic = page.locator("#guess-game-modal").inner_text()
        answer = None
        if game_started:
            page.locator("#guessMoreBtn").click()
            page.wait_for_timeout(700)
            answer = page.evaluate(
                """() => ({
                    clicked: true,
                    score: document.getElementById('guessScoreVal')?.textContent || null,
                    nextQuestion: Boolean(document.querySelector('#guessMoreBtn, #guessLessBtn')),
                    resultVisible: Boolean(document.querySelector('.guess-result, .guess-answer-result')),
                })"""
            )
        browser.close()
    return {
        "viewport": f"{width}x{height}",
        "menu": menu,
        "round": round_,
        "gameStarted": game_started,
        "diagnostic": diagnostic[:300],
        "answer": answer,
        "errors": errors,
    }


def _open_real_gallery(page, width: int, is_mobile: bool) -> dict[str, object]:
    route_info = _real_fixture_routes(page)
    page.add_init_script(
        """{
            if (localStorage.getItem('r34_onboarding_shown') === null) localStorage.setItem('r34_onboarding_shown', 'true');
            if (localStorage.getItem('r34_tutorial_seen') === null) localStorage.setItem('r34_tutorial_seen', '1');
            if (localStorage.getItem('tutorialShown') === null) localStorage.setItem('tutorialShown', 'true');
            if (localStorage.getItem('r34_festive_mode') === null) localStorage.setItem('r34_festive_mode', 'on');
            if (localStorage.getItem('r34_festive_quality') === null) localStorage.setItem('r34_festive_quality', 'full');
            if (localStorage.getItem('r34_festive_lights') === null) localStorage.setItem('r34_festive_lights', 'true');
            if (localStorage.getItem('r34_festive_snow') === null) localStorage.setItem('r34_festive_snow', 'true');
            if (localStorage.getItem('r34_festive_walkers') === null) localStorage.setItem('r34_festive_walkers', 'true');
            if (localStorage.getItem('r34_gallery_cols') === null) localStorage.setItem('r34_gallery_cols', window.innerWidth < 600 ? '1' : '3');
            if (localStorage.getItem('r34_gallery_is_custom') === null) localStorage.setItem('r34_gallery_is_custom', 'false');
        }"""
    )
    page.goto(f"{BASE}/", wait_until="domcontentloaded")
    page.wait_for_selector(".media-container", timeout=20_000)
    page.wait_for_function(
        "() => document.documentElement.dataset.festive === 'on' && document.documentElement.dataset.festiveQuality === 'full'",
        timeout=10_000,
    )
    page.wait_for_timeout(700)
    page.evaluate(
        """() => {
            const modal = document.querySelector('#tutorial-modal.open, #whats-new-modal.open');
            const close = modal?.querySelector('#tutorial-skip, #tutorialCloseBtn, #whatsNewCloseBtn, .tutorial-close, button');
            close?.click();
        }"""
    )
    page.evaluate("document.getElementById('settingsBtn')?.click()")
    page.wait_for_selector("#settings-modal", state="visible", timeout=7000)
    page.locator("#settings-tab-search").click()
    initial_cols = "1" if width < 600 else "3"
    page.locator(f'#settingsColumnsGroup .col-btn[data-cols="{initial_cols}"]').click()
    page.evaluate("document.getElementById('settings-close-btn')?.click()")
    page.wait_for_timeout(400)
    return route_info


def _surface_metrics(page, root_selector: str, pseudos: list[tuple[str, str]]) -> dict:
    return page.evaluate(
        """({rootSelector, pseudoTargets}) => {
            const root = document.querySelector(rootSelector);
            if (!root) return {missingRoot: true, pseudos: [], hitTest: [], panelOverflow: null, documentOverflow: null};
            const pseudoResults = pseudoTargets.map(([selector, pseudo]) => {
                const element = document.querySelector(selector);
                if (!element) return {selector, pseudo, missing: true};
                const style = getComputedStyle(element, pseudo);
                return {
                    selector,
                    pseudo,
                    content: style.content,
                    pointerEvents: style.pointerEvents,
                    visible: element.getBoundingClientRect().width > 0 && element.getBoundingClientRect().height > 0,
                };
            });
            const hitTest = [];
            for (const element of root.querySelectorAll('button, input, select, .media-tag')) {
                const rect = element.getBoundingClientRect();
                const x = rect.left + rect.width / 2;
                const y = rect.top + rect.height / 2;
                let hidden = false;
                for (let ancestor = element; ancestor && root.contains(ancestor); ancestor = ancestor.parentElement) {
                    const ancestorStyle = getComputedStyle(ancestor);
                    if (ancestorStyle.display === 'none' || ancestorStyle.visibility === 'hidden' || Number(ancestorStyle.opacity) < 0.1) {
                        hidden = true;
                        break;
                    }
                    if (ancestor !== element && ['auto', 'scroll', 'hidden', 'clip'].some((overflow) =>
                        ancestorStyle.overflowX === overflow || ancestorStyle.overflowY === overflow)) {
                        const ancestorRect = ancestor.getBoundingClientRect();
                        const left = ancestorRect.left + ancestor.clientLeft;
                        const top = ancestorRect.top + ancestor.clientTop;
                        const right = left + ancestor.clientWidth;
                        const bottom = top + ancestor.clientHeight;
                        if (x < left || x >= right || y < top || y >= bottom) {
                            hidden = true;
                            break;
                        }
                    }
                }
                if (hidden || element.disabled || rect.width < 8 || rect.height < 8) continue;
                if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
                const hit = document.elementFromPoint(x, y);
                if (!hit || (hit !== element && !element.contains(hit))) {
                    hitTest.push({selector: element.tagName.toLowerCase() + (element.className ? '.' + String(element.className).trim().replace(/\\s+/g, '.') : ''), hit: hit?.tagName || null});
                }
            }
            return {
                missingRoot: false,
                pseudos: pseudoResults,
                hitTest,
                panelOverflow: root.scrollWidth - root.clientWidth,
                documentOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                width: Math.round(root.getBoundingClientRect().width),
                height: Math.round(root.getBoundingClientRect().height),
            };
        }""",
        {"rootSelector": root_selector, "pseudoTargets": pseudos},
    )


def _walker_protection_samples(page, selectors: list[str], samples: int = 3) -> list[dict]:
    results = []
    for _ in range(samples):
        page.wait_for_timeout(1000)
        results.append(
            page.evaluate(
                """selectors => {
                    const canvas = document.querySelector('.festive-walkers');
                    if (!canvas) return {missingCanvas: true, totalWalkerPixels: 0, protected: {}};
                    const ctx = canvas.getContext('2d');
                    if (!ctx) return {missingCanvas: true, totalWalkerPixels: 0, protected: {}};
                    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
                    let totalWalkerPixels = 0;
                    for (let i = 3; i < data.length; i += 4) if (data[i]) totalWalkerPixels += 1;
                    const scaleX = canvas.width / innerWidth || 1;
                    const scaleY = canvas.height / innerHeight || 1;
                    const protected = {};
                    for (const selector of selectors) {
                        const element = document.querySelector(selector);
                        if (!element) {
                            protected[selector] = {missing: true, overlapPixels: 0};
                            continue;
                        }
                        const style = getComputedStyle(element);
                        const rect = element.getBoundingClientRect();
                        if (style.display === 'none' || style.visibility === 'hidden' || rect.width <= 0 || rect.height <= 0) {
                            protected[selector] = {visible: false, overlapPixels: 0};
                            continue;
                        }
                        const left = Math.max(0, Math.floor(rect.left * scaleX));
                        const top = Math.max(0, Math.floor(rect.top * scaleY));
                        const right = Math.min(canvas.width, Math.ceil(rect.right * scaleX));
                        const bottom = Math.min(canvas.height, Math.ceil(rect.bottom * scaleY));
                        if (right <= left || bottom <= top) {
                            protected[selector] = {visible: false, overlapPixels: 0};
                            continue;
                        }
                        const pixels = ctx.getImageData(left, top, right - left, bottom - top).data;
                        let overlapPixels = 0;
                        for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) overlapPixels += 1;
                        protected[selector] = {visible: true, overlapPixels};
                    }
                    return {missingCanvas: false, totalWalkerPixels, protected};
                }""",
                selectors,
            )
        )
    return results


def _visible_pseudo(page, selector: str, pseudo: str) -> dict:
    return page.evaluate(
        """({selector, pseudo}) => {
            const element = document.querySelector(selector);
            if (!element) return {selector, pseudo, missing: true};
            const style = getComputedStyle(element, pseudo);
            return {selector, pseudo, content: style.content, pointerEvents: style.pointerEvents};
        }""",
        {"selector": selector, "pseudo": pseudo},
    )


def _save_surface(page, name: str) -> None:
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    page.screenshot(path=str(SHOT_DIR / name), full_page=False)


def audit_info_surfaces(width: int, height: int, is_mobile: bool = False) -> dict:
    """Audit festive details, inspector, fullscreen, and settings with the real fixture."""
    errors: list[str] = []
    walker_protection: dict[str, list[dict]] = {}
    report: dict[str, object] = {
        "viewport": f"{width}x{height}",
        "surfaces": {},
        "walkerProtection": walker_protection,
        "errors": errors,
    }
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        page = browser.new_page(
            viewport={"width": width, "height": height},
            is_mobile=is_mobile,
            has_touch=is_mobile,
        )
        page.on("pageerror", lambda error: errors.append(f"pageerror: {error}"))
        page.on("console", lambda message: errors.append(f"console.{message.type}: {message.text}") if message.type == "error" else None)
        route_info = _open_real_gallery(page, width, is_mobile)
        report["fixturePosts"] = len(_fixture_posts())
        walker_protection["baseline"] = _walker_protection_samples(page, [])

        page.evaluate("document.getElementById('settingsBtn')?.click()")
        page.wait_for_selector("#settings-modal", state="visible", timeout=7000)
        page.locator("#settings-tab-search").click()
        page.locator('#settingsColumnsGroup .col-btn[data-cols="1"]').click()
        page.evaluate("document.getElementById('settings-close-btn')?.click()")
        page.wait_for_timeout(250)

        page.locator(".media-container").first.click()
        page.wait_for_selector(".media-details-drawer-card", state="visible", timeout=8000)
        page.wait_for_timeout(250)
        single = _surface_metrics(
            page,
            ".media-details-drawer",
            [
                (".media-details-drawer .media-source-block", "::before"),
                (".media-details-drawer .media-meta", "::before"),
                (".media-details-drawer .media-authors-group", "::before"),
                (".media-details-drawer .media-characters-group", "::before"),
                (".media-details-drawer .media-tags-group", "::before"),
                (".media-details-drawer .media-group-title--authors .media-group-icon", "::after"),
                (".media-details-drawer .media-group-title--characters .media-group-icon", "::after"),
                (".media-details-drawer .media-tags-title", "::before"),
            ],
        )
        report["surfaces"]["single"] = single
        single_protected = [".media-details-drawer"]
        if is_mobile:
            single_protected.append(".mobile-bottom-nav button")
        walker_protection["single"] = _walker_protection_samples(page, single_protected)
        _save_surface(page, f"single-column-{width}x{height}.png")

        page.locator(".media-container").first.click()
        page.wait_for_timeout(250)
        if is_mobile:
            page.evaluate(
                """() => {
                    document.getElementById('settingsBtn')?.click();
                }"""
            )
            page.wait_for_selector("#settings-modal", state="visible", timeout=7000)
            page.locator("#settings-tab-search").click()
            page.locator('#settingsColumnsGroup .col-btn[data-cols="2"]').click()
            page.evaluate("document.getElementById('settings-close-btn')?.click()")
        else:
            page.evaluate(
                """() => {
                    document.getElementById('settingsBtn')?.click();
                }"""
            )
            page.wait_for_selector("#settings-modal", state="visible", timeout=7000)
            page.locator("#settings-tab-search").click()
            page.locator('#settingsColumnsGroup .col-btn[data-cols="3"]').click()
            page.evaluate("document.getElementById('settings-close-btn')?.click()")
        page.wait_for_timeout(400)
        page.locator(".media-container").first.click()
        page.wait_for_selector(".r34-grid-inspector.is-open", state="visible", timeout=8000)
        page.wait_for_timeout(250)
        grid = _surface_metrics(
            page,
            ".r34-grid-inspector",
            [
                (".r34-grid-inspector-header", "::after"),
                (".r34-grid-inspector-body .media-source-block", "::before"),
                (".r34-grid-inspector-body .media-meta", "::before"),
                (".r34-grid-inspector-body .media-authors-group", "::before"),
                (".r34-grid-inspector-body .media-characters-group", "::before"),
                (".r34-grid-inspector-body .media-tags-group", "::before"),
                (".r34-grid-inspector-body .media-group-title--authors .media-group-icon", "::after"),
                (".r34-grid-inspector-body .media-group-title--characters .media-group-icon", "::after"),
                (".r34-grid-inspector .media-tags-title", "::before"),
                *([(".r34-grid-inspector-body", "::after")] if not is_mobile else []),
            ],
        )
        report["surfaces"]["grid"] = grid
        walker_protection["grid"] = _walker_protection_samples(page, [".r34-grid-inspector"])
        _save_surface(page, f"grid-inspector-{width}x{height}.png")

        page.evaluate("document.querySelector('.r34-inspector-close')?.click()")
        page.wait_for_timeout(250)
        page.evaluate(
            """() => {
                const button = document.querySelector('.media-container .fullscreen-btn');
                if (!button) throw new Error('Fullscreen control missing from fixture card');
                button.click();
            }"""
        )
        page.wait_for_selector(".media-fullscreen-container", state="visible", timeout=8000)
        page.locator(".fullscreen-info-toggle-btn").click()
        page.wait_for_selector(".fullscreen-info-drawer.open", state="visible", timeout=8000)
        page.wait_for_timeout(250)
        fullscreen = _surface_metrics(
            page,
            ".fullscreen-info-drawer",
            [
                (".fullscreen-info-header", "::after"),
                (".fullscreen-info-body .media-source-block", "::before"),
                (".fullscreen-info-body .media-meta", "::before"),
                (".fullscreen-info-body .media-authors-group", "::before"),
                (".fullscreen-info-body .media-characters-group", "::before"),
                (".fullscreen-info-body .media-tags-group", "::before"),
                (".fullscreen-info-body .media-group-title--authors .media-group-icon", "::after"),
                (".fullscreen-info-body .media-group-title--characters .media-group-icon", "::after"),
                (".fullscreen-info-body .media-tags-title", "::before"),
                *([(".fullscreen-info-body", "::after")] if not is_mobile else []),
            ],
        )
        report["surfaces"]["fullscreen"] = fullscreen
        walker_protection["fullscreen"] = _walker_protection_samples(page, [".fullscreen-info-drawer"])
        _save_surface(page, f"fullscreen-info-{width}x{height}.png")
        page.evaluate("document.querySelector('.fullscreen-info-close')?.click()")
        page.wait_for_function(
            """() => {
                const drawer = document.querySelector('.fullscreen-info-drawer');
                return !drawer || (!drawer.classList.contains('open') && drawer.getAttribute('aria-hidden') === 'true');
            }""",
            timeout=5000,
        )
        page.evaluate("document.querySelector('.fullscreen-close-btn')?.click()")
        page.wait_for_function(
            "() => !document.querySelector('.media-fullscreen-container')",
            timeout=7000,
        )

        page.evaluate("document.getElementById('settingsBtn')?.click()")
        page.wait_for_selector("#settings-modal", state="visible", timeout=8000)
        tabs = page.locator("#settings-modal .settings-tab-btn").evaluate_all(
            "(buttons) => buttons.map((button) => ({id: button.id, pane: button.dataset.pane}))"
        )
        settings_results = []
        settings_pseudos = [
            ("#settings-modal .settings-modal-card", "::after"),
            ("#settings-modal .settings-option", "::before"),
            ("#settings-modal .settings-preview-area", "::before"),
        ]
        if not is_mobile:
            settings_pseudos.append(("#settings-modal .settings-tab-btn.active", "::after"))
        main_mobile_tabs = {"settings-pane-search", "settings-pane-appearance"}
        for tab in tabs:
            button = page.locator(f"#{tab['id']}")
            button.click()
            page.wait_for_timeout(500)
            result = _surface_metrics(
                page,
                "#settings-modal .settings-modal-card",
                settings_pseudos,
            )
            result["pane"] = tab["pane"]
            result["paused"] = page.evaluate("document.documentElement.hasAttribute('data-festive-paused')")
            settings_results.append(result)
            if not is_mobile or tab["pane"] in main_mobile_tabs:
                _save_surface(page, f"settings-{tab['pane'].replace('settings-pane-', '')}-{width}x{height}.png")
        report["surfaces"]["settings"] = settings_results
        report["settingsTabCount"] = len(settings_results)
        report["fixtureRouteFallbacks"] = route_info["missing"]
        if width == 1440:
            _save_surface(page, "settings-search-festive-on-1440x900.png")

        page.evaluate("document.getElementById('settings-close-btn')?.click()")
        if not is_mobile:
            page.evaluate(
                """() => {
                    localStorage.setItem('r34_festive_mode', 'off');
                    localStorage.setItem('r34_gallery_cols', '1');
                    localStorage.setItem('r34_gallery_is_custom', 'false');
                    location.reload();
                }"""
            )
            page.wait_for_selector(".media-container", timeout=15_000)
            page.wait_for_timeout(350)
            page.locator(".media-container").first.click()
            page.wait_for_selector(".media-details-drawer-card", state="visible", timeout=8000)
            off_pseudos = [
                _visible_pseudo(page, ".media-details-drawer .media-authors-group", "::before"),
                _visible_pseudo(page, ".media-details-drawer .media-tags-title", "::before"),
                _visible_pseudo(page, ".media-details-drawer .media-tags-group", "::before"),
            ]
            report["festiveOff"] = {
                "flag": page.evaluate("document.documentElement.dataset.festive || null"),
                "pseudos": off_pseudos,
                "overflow": page.evaluate(
                    """() => ({
                        panel: document.querySelector('.media-details-drawer').scrollWidth - document.querySelector('.media-details-drawer').clientWidth,
                        document: document.documentElement.scrollWidth - document.documentElement.clientWidth,
                    })"""
                ),
            }
            _save_surface(page, "single-column-festive-off-1440x900.png")
        browser.close()
    return report


def audit_info_overflow_320() -> dict:
    errors: list[str] = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 320, "height": 640}, is_mobile=True, has_touch=True)
        page.on("pageerror", lambda error: errors.append(f"pageerror: {error}"))
        page.on("console", lambda message: errors.append(f"console.{message.type}: {message.text}") if message.type == "error" else None)
        _open_real_gallery(page, 320, True)
        page.locator(".media-container").first.click()
        page.wait_for_selector(".media-details-drawer-card", state="visible", timeout=8000)
        drawer = page.evaluate(
            """() => ({
                panel: document.querySelector('.media-details-drawer').scrollWidth - document.querySelector('.media-details-drawer').clientWidth,
                document: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            })"""
        )
        page.evaluate("document.getElementById('settingsBtn')?.click()")
        page.wait_for_selector("#settings-modal", state="visible", timeout=8000)
        settings = page.evaluate(
            """() => ({
                panel: document.querySelector('#settings-modal .settings-modal-card').scrollWidth - document.querySelector('#settings-modal .settings-modal-card').clientWidth,
                document: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            })"""
        )
        browser.close()
    return {"viewport": "320x640", "drawer": drawer, "settings": settings, "errors": errors}


def audit_search_suggestions(width: int, height: int, is_mobile: bool = False) -> dict:
    errors: list[str] = []
    metrics: dict[str, object] = {}
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        page = browser.new_page(
            viewport={"width": width, "height": height},
            is_mobile=is_mobile,
            has_touch=is_mobile,
        )
        page.on("pageerror", lambda error: errors.append(f"pageerror: {error}"))
        page.on("console", lambda message: errors.append(f"console.{message.type}: {message.text}") if message.type == "error" else None)
        route_info = _open_real_gallery(page, width, is_mobile)
        try:
            input_width_before = page.locator("#tagInput").evaluate("(input) => input.getBoundingClientRect().width")
            page.locator("#tagInput").fill("hatsune_miku", timeout=8000)
            page.wait_for_selector(".suggestions-container.visible .suggestion-item", timeout=8000)
            page.wait_for_timeout(200)
            metrics = page.evaluate(
                """() => {
                    const input = document.querySelector('#tagInput');
                    const row = input?.closest('.r34-search-row');
                    const suggestions = document.querySelector('.suggestions-container.visible');
                    if (!input || !row || !suggestions) return {visible: false};
                    const style = getComputedStyle(suggestions);
                    return {
                        visible: style.display !== 'none' && suggestions.getBoundingClientRect().height > 0,
                        position: style.position,
                        top: suggestions.getBoundingClientRect().top,
                        rowBottom: row.getBoundingClientRect().bottom,
                        inputWidthAfter: input.getBoundingClientRect().width,
                        overflowY: style.overflowY,
                    };
                }"""
            )
            metrics["inputWidthBefore"] = input_width_before
            metrics["widthDelta"] = abs(metrics.get("inputWidthAfter", 0) - input_width_before)
        except Exception as error:
            errors.append(f"suggestions: {error}")
        browser.close()
    return {
        "viewport": f"{width}x{height}",
        "metrics": metrics,
        "errors": errors,
        "fixtureRouteFallbacks": route_info.get("fallbacks", []),
    }


def audit_festive(width: int, height: int, is_mobile: bool = False, shot: str | None = None) -> dict:
    """Новогодний режим: слои не перехватывают клики и не рисуются поверх постов."""
    errors: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": width, "height": height}, is_mobile=is_mobile, has_touch=is_mobile)
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
        page.add_init_script(
            "localStorage.setItem('r34_onboarding_shown', 'true'); "
            "if (localStorage.getItem('r34_festive_mode') === null) "
            "localStorage.setItem('r34_festive_mode', 'off');"
        )
        _mock_gallery_routes(page, with_mock_art=True)
        page.goto(f"{BASE}/", wait_until="networkidle")
        page.evaluate("localStorage.setItem('r34_festive_mode', 'off');")
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(1800)
        page.evaluate(
            """() => {
                const modal = document.querySelector('#tutorial-modal.open, #whats-new-modal.open');
                const close = modal?.querySelector('#tutorial-skip, #tutorialCloseBtn, #whatsNewCloseBtn, .tutorial-close, button');
                close?.click();
            }"""
        )
        off = page.evaluate(
            """() => ({
                flag: document.documentElement.dataset.festive || null,
                chunks: performance.getEntriesByType('resource').map(r => r.name)
                    .filter(n => /festive/i.test(n) && !/festiveSettings/i.test(n)).length,
                canvases: document.querySelectorAll('.festive-snow, .festive-walkers').length,
            })"""
        )

        page.evaluate("localStorage.setItem('r34_festive_mode', 'on'); localStorage.setItem('r34_festive_quality', 'full');")
        page.reload(wait_until="networkidle")
        page.wait_for_selector("html[data-festive='on']", timeout=8000)
        page.wait_for_timeout(4500)
        on = page.evaluate(
            """() => {
                const snow = document.querySelector('.festive-snow');
                const walkers = document.querySelector('.festive-walkers');
                const media = [...document.querySelectorAll('.media-container')]
                    .map((el) => el.getBoundingClientRect())
                    .filter((r) => r.width > 0 && r.bottom > 0 && r.top < innerHeight);
                let walkerPixels = 0;
                if (walkers) {
                    const ctx = walkers.getContext('2d');
                    const data = ctx.getImageData(0, 0, walkers.width, walkers.height).data;
                    for (let i = 3; i < data.length; i += 4) if (data[i]) walkerPixels += 1;
                }
                const foreign = media.filter((r) => {
                    const el = document.elementFromPoint(r.left + r.width / 2, Math.min(innerHeight - 2, Math.max(1, r.top + r.height / 2)));
                    return !el || !el.closest('.media-container, .preview-card, .search-container, .mobile-bottom-nav, .app-mode-tabs');
                }).length;
                return {
                    quality: document.documentElement.dataset.festiveQuality,
                    paused: document.documentElement.hasAttribute('data-festive-paused'),
                    snowPointer: snow ? getComputedStyle(snow).pointerEvents : null,
                    snowZ: snow ? getComputedStyle(snow).zIndex : null,
                    walkersPointer: walkers ? getComputedStyle(walkers).pointerEvents : null,
                    mediaCount: media.length,
                    walkerPixels,
                    foreign,
                    overflowX: document.documentElement.scrollWidth - innerWidth,
                };
            }"""
        )
        if shot:
            page.screenshot(path=shot)

        page.evaluate("document.getElementById('settingsBtn')?.click()")
        page.wait_for_timeout(500)
        modal = page.evaluate(
            """() => ({
                paused: document.documentElement.hasAttribute('data-festive-paused'),
                toggle: document.getElementById('settingsFestiveModeCheckbox')?.checked ?? null,
                quality: document.getElementById('settingsFestiveQualitySelect')?.value ?? null,
                overflowX: document.documentElement.scrollWidth - innerWidth,
            })"""
        )
        page.evaluate("document.getElementById('settingsFestiveModeCheckbox')?.click()")
        page.wait_for_timeout(400)
        stopped = page.evaluate(
            """() => ({
                flag: document.documentElement.dataset.festive || null,
                canvases: document.querySelectorAll('.festive-snow, .festive-walkers').length,
                stored: localStorage.getItem('r34_festive_mode'),
            })"""
        )
        browser.close()
    return {"viewport": f"{width}x{height}", "off": off, "on": on, "modal": modal, "stopped": stopped, "errors": errors}


def main() -> int:
    _ensure_chromium_installed()
    report = {
        "login": [
            audit_login(1440, 900),
            audit_login(390, 844, is_mobile=True),
        ],
        "viewports": [
            audit_viewport(320, 640, is_mobile=True),
            audit_viewport(390, 844, is_mobile=True),
            audit_viewport(768, 1024, is_mobile=False),
            audit_viewport(1440, 900, is_mobile=False),
        ],
        "infoSurfaces": [
            audit_info_surfaces(1440, 900),
            audit_info_surfaces(390, 844, is_mobile=True),
        ],
        "searchSuggestions": [
            audit_search_suggestions(1440, 900),
            audit_search_suggestions(390, 844, is_mobile=True),
        ],
        "infoOverflow320": audit_info_overflow_320(),
        "festive": [
            audit_festive(320, 640, is_mobile=True, shot=os.environ.get("AUDIT_SHOT_DIR") and os.path.join(os.environ["AUDIT_SHOT_DIR"], "festive-320.png")),
            audit_festive(390, 844, is_mobile=True, shot=os.environ.get("AUDIT_SHOT_DIR") and os.path.join(os.environ["AUDIT_SHOT_DIR"], "festive-390.png")),
            audit_festive(768, 1024, shot=os.environ.get("AUDIT_SHOT_DIR") and os.path.join(os.environ["AUDIT_SHOT_DIR"], "festive-768.png")),
            audit_festive(1024, 768, shot=os.environ.get("AUDIT_SHOT_DIR") and os.path.join(os.environ["AUDIT_SHOT_DIR"], "festive-1024.png")),
            audit_festive(1440, 900, shot=os.environ.get("AUDIT_SHOT_DIR") and os.path.join(os.environ["AUDIT_SHOT_DIR"], "festive-1440.png")),
        ],
        "puzzle": {
            "desktop1440": audit_puzzle_desktop(1440, 900, run_interactions=True),
            "desktop1280": audit_puzzle_desktop(1280, 800, run_interactions=False),
            "mobile390": audit_puzzle_mobile(),
        },
        "guess": [
            audit_guess_open(1440, 900),
            audit_guess_open(390, 844, is_mobile=True),
        ],
    }
    print(json.dumps(report, ensure_ascii=True, indent=2))

    failures: list[str] = []
    for login in report["login"]:
        tag = f"/login {login['viewport']}"
        if login["h1Count"] != 1:
            failures.append(f"{tag} h1Count={login['h1Count']}")
        if login["festive"] != "on":
            failures.append(f"{tag} festive flag missing={login['festive']}")
        if login["leakedEnChunk"]:
            failures.append(f"{tag} fetched full en-*.js chunk")
        if login["leakedUseI18nCss"]:
            failures.append(f"{tag} fetched useI18n-*.css")
        if login["errors"]:
            failures.append(f"{tag} errors={login['errors']}")
        surface = login["surface"]
        if surface["missingRoot"] or surface["hitTest"]:
            failures.append(f"{tag} login controls are missing or obscured: {surface}")
        if surface["panelOverflow"] > 1 or surface["documentOverflow"] > 1:
            failures.append(f"{tag} login overflow={surface}")
        for pseudo in surface["pseudos"]:
            if pseudo.get("missing") or pseudo["content"] in ("none", "normal"):
                failures.append(f"{tag} missing festive decoration: {pseudo}")
            if pseudo.get("pointerEvents") != "none":
                failures.append(f"{tag} decoration captures pointers: {pseudo}")

    for vp in report["viewports"]:
        tag = vp["viewport"]
        if vp["galleryOverflow"] > 0:
            failures.append(f"{tag} gallery overflow={vp['galleryOverflow']}px")
        if vp["settingsOverflow"] > 0:
            failures.append(f"{tag} settings overflow={vp['settingsOverflow']}px")
        if vp["h1Count"] < 1:
            failures.append(f"{tag} missing <h1>")
        if vp["settingsBlurs"]["insideModal"] > 4:
            failures.append(f"{tag} too many active modal blurs={vp['settingsBlurs']}")
        if vp["viewport"].startswith("1440x") and vp["defaultCols"] != "3":
            failures.append(f"{tag} expected defaultCols=3, got {vp['defaultCols']}")
        if vp["viewport"].startswith("768x") and vp["defaultCols"] != "2":
            failures.append(f"{tag} expected defaultCols=2, got {vp['defaultCols']}")
        if vp["errors"]:
            failures.append(f"{tag} errors={vp['errors']}")
        if any(k in f for f in vp["initialCss"] for k in ("gameChoiceModal", "puzzleLauncher", "guessUI", "gameShell", "devPanel")):
            failures.append(f"{tag} leaked lazy CSS on initial load: {vp['initialCss']}")

    for fv in report["festive"]:
        tag = f"festive {fv['viewport']}"
        if fv["errors"]:
            failures.append(f"{tag} errors={fv['errors']}")
        if fv["off"]["flag"] or fv["off"]["chunks"] or fv["off"]["canvases"]:
            failures.append(f"{tag} festive code loaded while disabled: {fv['off']}")
        on = fv["on"]
        if on["snowPointer"] != "none" or on["walkersPointer"] != "none":
            failures.append(f"{tag} festive layer intercepts pointer: {on}")
        if on["snowZ"] != "-1":
            failures.append(f"{tag} snow is not under content: z={on['snowZ']}")
        if on["mediaCount"] < 1:
            failures.append(f"{tag} no media cards rendered")
        if on["foreign"] > 0:
            failures.append(f"{tag} decorations intercept media area: {on}")
        if on["overflowX"] > 0 or fv["modal"]["overflowX"] > 0:
            failures.append(f"{tag} overflow on={on['overflowX']} modal={fv['modal']['overflowX']}")
        if on["paused"] or not fv["modal"]["paused"]:
            failures.append(f"{tag} pause state wrong: gallery={on['paused']} modal={fv['modal']['paused']}")
        if fv["modal"]["toggle"] is not True or fv["modal"]["quality"] != "full":
            failures.append(f"{tag} settings UI out of sync: {fv['modal']}")
        if fv["stopped"]["flag"] or fv["stopped"]["canvases"] or fv["stopped"]["stored"] != "off":
            failures.append(f"{tag} festive did not stop cleanly: {fv['stopped']}")

    for name in ("desktop1440", "desktop1280"):
        pz = report["puzzle"][name]
        m = pz["metrics"]
        if pz["errors"]:
            failures.append(f"puzzle {name} errors={pz['errors']}")
        if m["overflowX"] > 0:
            failures.append(f"puzzle {name} overflow={m['overflowX']}px")
        if m["ratioErrorPct"] is None or m["ratioErrorPct"] > 2.0:
            failures.append(f"puzzle {name} ratioErrorPct={m['ratioErrorPct']}")
        if m["libBtnDisabled"] is not False:
            failures.append(f"puzzle {name} library button stayed disabled={m['libBtnDisabled']}")
        if m["hasRuntimeStyle"] or m["unnamedTrayStyles"] > 0:
            failures.append(f"puzzle {name} injected runtime <style>: {m}")

    pz1440_int = report["puzzle"]["desktop1440"]["interactions"]
    if not pz1440_int.get("shuffleChanged"):
        failures.append("puzzle desktop1440 shuffle did not change tray positions")
    if not pz1440_int.get("turnBoxOpened"):
        failures.append("puzzle desktop1440 TURN banner did not expand #gameTurnConfigBox")
    large_lib = pz1440_int.get("largePuzzleLib", {})
    if large_lib.get("disabled") is not False or large_lib.get("tiles", 0) < 90:
        failures.append(f"puzzle desktop1440 large puzzle check failed: {large_lib}")

    pzm = report["puzzle"]["mobile390"]
    if pzm["errors"]:
        failures.append(f"puzzle mobile390 errors={pzm['errors']}")
    if pzm["metrics"]["overflowX"] > 0:
        failures.append(f"puzzle mobile390 overflow={pzm['metrics']['overflowX']}px")
    if not pzm["metrics"]["desktopToolbarHidden"]:
        failures.append("puzzle mobile390 desktop toolbar leaked")
    if pzm["metrics"]["hasRuntimeStyle"]:
        failures.append("puzzle mobile390 injected runtime <style>")

    for gv in report["guess"]:
        tag = f"guess {gv['viewport']}"
        if gv["errors"]:
            failures.append(f"{tag} errors={gv['errors']}")
        if not gv["gameStarted"] or not gv["answer"]:
            failures.append(f"{tag} solo round did not start and accept an answer: {gv}")
        for part in ("menu", "round"):
            box = gv[part]
            if not box or box["position"] != "fixed" or box["top"] != 0:
                failures.append(f"{tag} {part} is not an on-screen overlay: {box}")

    for audit in report["infoSurfaces"]:
        tag = audit["viewport"]
        if audit["errors"]:
            failures.append(f"info surfaces {tag} errors={audit['errors']}")
        for name, surface_results in audit["surfaces"].items():
            surfaces = surface_results if isinstance(surface_results, list) else [surface_results]
            for surface in surfaces:
                surface_tag = f"{name} {surface.get('pane', '')}".strip()
                if surface["missingRoot"]:
                    failures.append(f"info {tag} {surface_tag} root missing")
                    continue
                if surface["hitTest"]:
                    failures.append(f"info {tag} {surface_tag} controls obscured: {surface['hitTest']}")
                if surface["panelOverflow"] > 1 or surface["documentOverflow"] > 1:
                    failures.append(f"info {tag} {surface_tag} overflow: {surface}")
                for pseudo in surface["pseudos"]:
                    if pseudo.get("missing") or pseudo["content"] in ("none", "normal"):
                        failures.append(f"info {tag} {surface_tag} festive decoration missing: {pseudo}")
                    if pseudo.get("pointerEvents") != "none":
                        failures.append(f"info {tag} {surface_tag} decoration captures pointers: {pseudo}")
        expected_settings_tabs = 5
        if audit["settingsTabCount"] != expected_settings_tabs:
            failures.append(
                f"info {tag} visited {audit['settingsTabCount']} settings tabs; expected {expected_settings_tabs}"
            )
        if any(not result["paused"] for result in audit["surfaces"]["settings"]):
            failures.append(f"info {tag} festive runtime was not paused in Settings")
        baseline = audit["walkerProtection"].get("baseline", [])
        if audit["viewport"].startswith("1440") and not any(
            sample.get("totalWalkerPixels", 0) > 0 for sample in baseline
        ):
            failures.append(f"info {tag} walkers never appeared during the baseline samples")
        for surface_name, samples in audit["walkerProtection"].items():
            if surface_name == "baseline":
                continue
            for sample in samples:
                if sample.get("missingCanvas"):
                    failures.append(f"info {tag} walker canvas missing on {surface_name}")
                for selector, measurement in sample.get("protected", {}).items():
                    if measurement.get("missing") or measurement.get("overlapPixels", 0) > 0:
                        failures.append(
                            f"info {tag} walkers overlapped {selector} on {surface_name}: {measurement}"
                        )
        festive_off = audit.get("festiveOff")
        if festive_off:
            if festive_off["flag"] == "on":
                failures.append(f"info {tag} festive-off flag remained enabled")
            for pseudo in festive_off["pseudos"]:
                if pseudo.get("missing") or pseudo["content"] not in ("none", "normal"):
                    failures.append(f"info {tag} decorations remain when festive is off: {pseudo}")
            if festive_off["overflow"]["panel"] > 1 or festive_off["overflow"]["document"] > 1:
                failures.append(f"info {tag} festive-off overflow: {festive_off['overflow']}")

    overflow320 = report["infoOverflow320"]
    if overflow320["errors"]:
        failures.append(f"info 320x640 errors={overflow320['errors']}")
    for name in ("drawer", "settings"):
        metrics = overflow320[name]
        if metrics["panel"] > 1 or metrics["document"] > 1:
            failures.append(f"info 320x640 {name} overflow={metrics}")

    for suggestions in report["searchSuggestions"]:
        tag = f"search suggestions {suggestions['viewport']}"
        metrics = suggestions["metrics"]
        if suggestions["errors"]:
            failures.append(f"{tag} errors={suggestions['errors']}")
        if not metrics.get("visible"):
            failures.append(f"{tag} dropdown did not appear: {metrics}")
        if metrics.get("position") != "absolute":
            failures.append(f"{tag} dropdown position={metrics.get('position')}")
        if metrics.get("top", -1) < metrics.get("rowBottom", 0):
            failures.append(f"{tag} overlaps search row: {metrics}")
        if metrics.get("widthDelta", float("inf")) > 2:
            failures.append(f"{tag} changed input width: {metrics}")
        if metrics.get("overflowY") in ("hidden", "clip"):
            failures.append(f"{tag} dropdown cannot scroll: {metrics}")

    if failures:
        print("\nFAILURES:", file=sys.stderr)
        for item in failures:
            print(f"  - {item}", file=sys.stderr)
        return 1
    print("\nOK: all browser smoke, Puzzle and Guess checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
