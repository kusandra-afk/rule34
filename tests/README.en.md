<div align="center">

[🇷🇺 Русский](README.md) &nbsp;•&nbsp; **🇬🇧 English**

# 🧪 Project Checks

**A self-checking test suite for Rule34 Gallery: it checks the project, not a list of files.**

![Python](https://img.shields.io/badge/Python-3.8%2B-3776AB?style=flat-square&logo=python&logoColor=white)
![Deps](https://img.shields.io/badge/dependencies-stdlib%20only-2ea44f?style=flat-square)
![Node](https://img.shields.io/badge/node-required%20for%20strict-339933?style=flat-square&logo=node.js&logoColor=white)
![Checks](https://img.shields.io/badge/checks-154-8b5cf6?style=flat-square)
![Time](https://img.shields.io/badge/run-~26%20s-f59e0b?style=flat-square)

</div>

The main check suite runs through `tests/run_tests.py`; its Python checks use
only the standard library. All TypeScript tests in `tests/*.test.ts` run as
named checks through esbuild and `node --test`;
`webHosting.test.ts` checks the public version's browser runtime, including API
routing, storage and DB sync, duration filtering, and Worker rooms. `webHosting.test.ts` needs the web profile
`VITE_RUNTIME=web` and a Worker API base; the other TS tests use the local
profile. Neither suite launches Playwright or a real
browser or replaces a browser audit; the live server is exercised through
Flask's test client. The Python suite walks the project, and every failure
names the file, line and reason.

AI also wrote this README: DeepSeek, Beam 1.0, Claude, GitHub Copilot, ChatGPT, Gemini, Grok and Qwen.

---

## ⚡ Quick start

```bash
python tests/run_tests.py             # everything (~11 s), app language
python tests/run_tests.py --fast      # skip the HTTP run and tsc --noEmit
python tests/run_tests.py --only js,live
python tests/run_tests.py --list      # list groups
python tests/run_tests.py --strict    # count skips as failures (CI)
python tests/run_tests.py --lang en   # English output
```

| Flag | What it does |
|---|---|
| `--fast` | skips the live server and `tsc --noEmit` |
| `--only js,live` | only these groups, comma separated |
| `--list` | prints the group keys |
| `--strict` | a skipped check counts as a failure |
| `-v`, `--verbose` | per-group time and every problem, nothing collapsed |
| `--lang ru\|en`, `-l` | output language; without it, the one picked in the app |
| `--pause` / `--no-pause` | wait for Enter at the end or not |

No Python dependencies — standard library only. `node`, `typescript`, and
`esbuild` from the installed frontend dependencies are used for TS tests,
`tsc --noEmit`, dictionary checks, and server-sync initialization; without them those checks are reported as
skipped (a failure under `--strict`).

Exit code: `0` — clean, `1` — failures, `2` — unknown group. In a terminal it
waits for Enter at the end, in a pipe and in CI it does not.

---

## 🧭 How it works

Not a list of files but the project itself: pages (`*.html`), Python, TS/TSX/JS
(from `frontend/src`), CSS and JSON are discovered by walking the tree at any
depth. A new folder, page, module or dictionary joins the checks without editing
the test. Only foreign and compiled directories are skipped: `node_modules`,
`vendor`, `__pycache__`, `.pw-browsers`, `venv`, `dist`, `build`,
`R34/static/assets`.

Entry points for dead-code detection are discovered too: a file with
`if __name__ == '__main__'` or one mentioned in a launcher (`.bat`, `.sh`,
`.ps1`) is treated as a program, not as a module to import.

---

## 🔤 Output language

The banner, group titles, check names, failure reasons and the summary exist in
two languages, and the suite speaks the one the user picked in the interface:

```bash
python tests/run_tests.py             # the app language
python tests/run_tests.py --lang en   # English output
python tests/run_tests.py --lang ru   # Russian
```

The server stores the user's choice in `R34/.secrets/language.json`, a file like
`{"lang": "en"}`. `saved_language()` reads it (and passes the same language to
the server used by `LIVE SERVER`, so a run never changes the setting), and
`preset_lang()` uses it as the default. `--lang` is enough to speak another
language without touching the settings; with no file, or an unknown value, it
falls back to `en`, the server's own default.

Translations live in the `TRANSLATIONS` table at the top of
`tests/run_tests.py`: the key is the finished Russian phrase. A phrase without a
translation stays Russian — that is visible immediately and one line fixes it.
The tail after ` · ` (a source line) is never translated, or the code would break.

---

## ❗ Reading a failure

Every check returns a list of problems shaped `file:line — reason`. An empty list
means it passed. A failure always says where and why:

```
  ASSETS                                                × 3/4
    × braces in 9 CSS
        R34/static/css/devpanel.css:310 — unclosed block "{"

  JS: MODULES                                           × 1/2
    × 121 imports resolve
        R34/static/js/main.js:25 — import ./components/devPanel-missing.js: file missing
```

At the end the failures are repeated under "What is wrong:". For HTTP checks the
reason also carries the status, the response body and the matching server log
line.

Dead-code checks show the source line itself — a bare name in the console does
not tell you what it is:

```
    × 176 functions and classes are used
        core/console.py:430 — step is never used · def step(self, text, glyph='•••'):
    × 110 JS exports are used
        R34/static/js/a.js:12 — export RippleEffect is never used · export class RippleEffect {
```

When the dead thing is a whole file there is no line, so the message says so
explicitly instead of looking like a finding inside the file:

```
    × 9 CSS files are linked
        R34/static/css/orphan.css — whole file: no <link> on any page
        handlers/legacy.py — whole file: nothing imports this module
```

The console shows the first 6 problems per check and collapses the rest into
"… and N"; `-v` prints all of them.

---

## 🗂 Groups

| Title | Key | What it checks |
|---|---|---|
| `PYTHON` | `python` | every `.py` compiles, `server` imports, routes, protected `/api` prefixes, `/api` calls from JS/HTML, session login |
| `ASSETS` | `assets` | static links on every page, duplicate `id`s per page, HTML tag pairing, CSS braces, undefined `var(--x)`, `url()`/`@import` |
| `SERVICES` | `services` | routes without direct file work, favorites and puzzle rules, Safe Screen, storage fault → JSON error, Android host class split |
| `INLINE-СТИЛИ` | `inline` | inline styles and `!important` stay within `INLINE_BASELINE.json` (skipped cleanly when the file is absent) |
| `TS/JS: MODULES` | `js` | relative TS/TSX/JS imports and exports, dependency direction and no imports between `features/<feature>/`, DOM ID contract (each lookup has an HTML/JSX/dynamic-markup definition), remote nickname XSS escaping, module contracts, `tsc --noEmit` |
| `TRANSLATIONS` | `i18n` | ru→en pairs from `locales/*.ts` (bundled via `esbuild`), the `EN` dictionary, translations with no matching text in markup/TS/JS/Python (with HTML entity unescaping and JSX space normalization), console strings in both languages |
| `CONSOLE` | `console` | duration format, log filter, startup report |
| `DEV PANEL` | `panel` | wiring (`App.tsx`, `devPanelLoader.ts`, `styles/index.ts`), visibility inside mini-games, dragging with saved position, phone styles, labels; if the build has no panel at all the group is skipped, not failed |
| `GAMES MENU` | `games` | games menu triggers, lazy `import()` cache reset and error handling, `#game-choice-modal` resilience to blocked `localStorage` and valid icons, `R34` chunk/export graph, DOM smoke check opening the menu from the built bundle |
| `QUALITY` | `quality` | UI/UX regression checks and production build checks |
| `DEAD CODE` | `dead` | modules with no imports/`<script>`, functions and classes with no calls, unused `export`s, CSS with no `<link>` or TS/JS import, dead CSS variables |
| `LAUNCHERS` | `launchers` | `.bat` in UTF-8/CRLF with `chcp 65001`, the termux script |
| `LOCAL DATA` | `data` | every JSON in the project (`game_data`, `.secrets`, new configs) |
| `LIVE SERVER` | `live` | statuses and Content-Types of a real server, `.secrets` unreachable, `nosniff` on static, `no-store` on `/api`, all chunks and gzip responses match disk |

---

## 🕳 What counts as dead

The checks are deliberately conservative so they do not shout at live code:

- A Python function counts as used when its name appears anywhere else: a call,
  an attribute or an import (including under an alias). String literals are
  deliberately ignored: a `'step'` string inside a function does not make it live.
- Flask handlers are skipped: they are called by a decorator (`@app.route`,
  `@bp.before_request` and the like), not by name.
- Entry points and `tests/` do not have to be imported by anything.
- A JS export counts as live when its name appears anywhere else: in another
  module, on a page or inside its own file. That keeps normal internal exports
  alive; only names that never appear again stay dead.
- `login.tsx` lives in `login.html`: any `*.html` counts as a page.
- A CSS variable counts as live when it is read through `var(--x)` or mentioned
  in JS/HTML (`style.setProperty('--x', …)`). A read with no definition and no
  `var(--x, fallback)` is a separate `ASSETS` check: the browser silently drops
  such a property.

---

## 👀 Blind spots

What the checks cannot see: class methods and nested functions, calls built from
a string (`getattr(mod, f'{kind}_handler')`), modules loaded through
`importlib.import_module`, API URLs assembled from variables
(`fetch(base + '/x')`), translations with substitutions (`${…}`) and tags that JS
adds at runtime. In those cases the check either reports "dead" or stays silent —
fix the allowlist, not the code.

---

## ➕ A new check

```python
def check_mine(r):
    problems = []
    for lineno, line in numbered(SOME_FILE):
        if line != 'ok':
            problems.append(f'{where(SOME_FILE, lineno)} — what is wrong')
    r.check('short label', problems)
```

Then add `('mine', 'TITLE', check_mine)` to `GROUPS`. If the check name or a
failure reason should also read in Russian, add the phrase to `TRANSLATIONS`.
A check must never modify user data.

---

## 🔐 Session check

The login check uses an isolated Flask test client: without a cookie, `GET /`
must show the login form and a protected API must return `401`. It then performs
a login with a mocked key check and verifies that the session opens the home page.
No real credentials or network access are used. The HTTP run disables proxies
(`ProxyHandler({})`), otherwise loopback goes through the system proxy on Windows
and hangs; redirects are disabled (`NoRedirect`).
