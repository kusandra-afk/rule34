#!/usr/bin/env python3
"""Capture JSON Rule34 proxy responses for credential-free browser audits."""
from __future__ import annotations

import json
import os
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
BASE = os.environ.get("AUDIT_BASE_URL", "http://127.0.0.1:3000").rstrip("/")
FIXTURE = ROOT / "tests" / "fixtures" / "real_posts_fixture.json"
SESSION_TOKEN = ROOT / "R34" / ".secrets" / "session_token"
MAX_POSTS = 60
MAX_POSTS_PER_RESPONSE = 30
SENSITIVE_QUERY_KEYS = {"api_key", "key", "password", "user_id", "login"}
POST_URL_FIELDS = ("file_url", "sample_url", "preview_url")


def normalize_request(url: str) -> str:
    parts = urlsplit(url)
    if parts.path.rstrip("/").endswith("/proxy"):
        proxy_params = dict(parse_qsl(parts.query, keep_blank_values=True))
        if proxy_params.get("url"):
            return normalize_request(proxy_params["url"])
    query = [
        (key, value)
        for key, value in parse_qsl(parts.query, keep_blank_values=True)
        if key.lower() not in SENSITIVE_QUERY_KEYS and key.lower() != "cb"
    ]
    query.sort()
    return urlunsplit((parts.scheme.lower(), parts.netloc.lower(), parts.path, urlencode(query), ""))


def _is_post_list(value: list[object]) -> bool:
    return bool(value) and all(
        isinstance(item, dict) and item.get("id") is not None and ("tags" in item or "tag_info" in item)
        for item in value
    )


def _sanitize_payload(payload: object, retained: set[str], post_budget: list[int]) -> object:
    if isinstance(payload, list):
        if _is_post_list(payload):
            output = []
            response_budget = MAX_POSTS_PER_RESPONSE
            for post in payload:
                post_id = str(post["id"])
                if post_id not in retained:
                    if post_budget[0] <= 0 or response_budget <= 0:
                        continue
                    retained.add(post_id)
                    post_budget[0] -= 1
                    response_budget -= 1
                copied = dict(post)
                for field in POST_URL_FIELDS:
                    if field in copied:
                        copied[field] = f"https://fixture.invalid/post/{post_id}/{field}.svg"
                output.append(copied)
            return output
        return [_sanitize_payload(item, retained, post_budget) for item in payload]
    if isinstance(payload, dict):
        return {key: _sanitize_payload(value, retained, post_budget) for key, value in payload.items()}
    return payload


def _posts_from_response(payload: object) -> list[dict]:
    if isinstance(payload, list):
        return [post for post in payload if isinstance(post, dict) and post.get("id") is not None]
    if isinstance(payload, dict):
        for key in ("post", "posts", "data"):
            value = payload.get(key)
            if isinstance(value, list):
                return [post for post in value if isinstance(post, dict) and post.get("id") is not None]
    return []


def main() -> int:
    responses: dict[str, object] = {}
    token = SESSION_TOKEN.read_text(encoding="utf-8").strip()
    if len(token) < 32:
        raise RuntimeError("The stored browser session token is missing or invalid.")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        context = browser.new_context()
        context.add_cookies(
            [
                {
                    "name": "r34_session",
                    "value": token,
                    "url": BASE,
                    "httpOnly": True,
                    "sameSite": "Lax",
                }
            ]
        )
        page = context.new_page()
        page.add_init_script(
            """() => {
                localStorage.setItem('r34_onboarding_shown', 'true');
                localStorage.setItem('r34_tutorial_seen', '1');
                localStorage.setItem('tutorialShown', 'true');
            }"""
        )

        def capture(response) -> None:
            if "/proxy" not in urlsplit(response.url).path:
                return
            try:
                payload = response.json()
            except Exception:
                return
            responses[normalize_request(response.url)] = payload

        page.on("response", capture)
        page.goto(f"{BASE}/", wait_until="domcontentloaded", timeout=30_000)
        page.wait_for_selector("#tagInput", timeout=20_000)
        page.wait_for_timeout(2500)
        page.evaluate(
            """() => {
                const modal = document.querySelector('#tutorial-modal.open, #whats-new-modal.open');
                const close = modal?.querySelector('#tutorial-skip, #tutorialCloseBtn, #whatsNewCloseBtn, .tutorial-close, button');
                close?.click();
            }"""
        )
        page.wait_for_timeout(250)
        cards = page.locator(".media-container")
        if cards.count():
            cards.first.click()
            page.wait_for_timeout(1500)
            page.evaluate("document.querySelector('.r34-inspector-close')?.click()")
            page.wait_for_timeout(250)
        search = page.locator("#tagInput")
        search.fill("hatsune_miku")
        page.wait_for_timeout(900)
        search.press("Enter")
        page.wait_for_timeout(3500)
        cards = page.locator(".media-container")
        if cards.count():
            cards.first.click()
            page.wait_for_timeout(1500)
        page.evaluate(
            """async () => {
                const target = 'https://api.rule34.xxx/index.php?page=dapi&s=post&q=index&json=1&limit=30&tags=hatsune_miku';
                const response = await fetch(`/proxy?url=${encodeURIComponent(target)}`);
                if (!response.ok) throw new Error(`Fixture API request failed: ${response.status}`);
                await response.json();
            }"""
        )
        page.wait_for_timeout(1000)
        browser.close()

    feed_keys = []
    search_keys = []
    for key in responses:
        parts = urlsplit(key)
        params = dict(parse_qsl(parts.query, keep_blank_values=True))
        if params.get("s") != "post" or params.get("q") != "index" or "json" not in params:
            continue
        tags = params.get("tags", "").casefold().split()
        if "hatsune_miku" not in tags:
            feed_keys.append(key)
        if "hatsune_miku" in tags:
            search_keys.append(key)
    if not feed_keys or not search_keys:
        request_summaries = []
        for key in responses:
            parts = urlsplit(key)
            params = dict(parse_qsl(parts.query, keep_blank_values=True))
            request_summaries.append(
                {
                    "path": parts.path,
                    "s": params.get("s"),
                    "q": params.get("q"),
                    "json": params.get("json"),
                    "tags": params.get("tags"),
                }
            )
        raise RuntimeError(
            "Live capture did not observe both default-feed and hatsune_miku JSON responses; "
            f"captured {len(responses)} JSON proxy responses: {request_summaries}"
        )

    retained: set[str] = set()
    post_budget = [MAX_POSTS]
    search_first = search_keys + [key for key in responses if key not in search_keys]
    fixture = {}
    for key in search_first:
        fixture[key] = _sanitize_payload(responses[key], retained, post_budget)
    feed_count = sum(len(_posts_from_response(fixture[key])) for key in feed_keys)
    search_count = sum(len(_posts_from_response(fixture[key])) for key in search_keys)
    if not retained or not feed_count or not search_count:
        raise RuntimeError(
            "Captured feed/search responses were empty after sanitization; "
            f"default={feed_count}, hatsune_miku={search_count}."
        )

    FIXTURE.parent.mkdir(parents=True, exist_ok=True)
    FIXTURE.write_text(json.dumps(fixture, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(
        f"Saved {len(fixture)} normalized JSON proxy responses, "
        f"{len(retained)} unique posts (default={feed_count}, hatsune_miku={search_count}) "
        f"to {FIXTURE}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
