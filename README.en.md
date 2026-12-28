<div align="center">

[🇷🇺 Русский](README.md) &nbsp;•&nbsp; **🇬🇧 English**

# 🟥 R34 Gallery

**A rule34.xxx gallery browser with its own interface, themes and games — locally and on the web.**

![Python](https://img.shields.io/badge/Python-3.8%2B-3776AB?style=flat-square&logo=python&logoColor=white)
![Flask](https://img.shields.io/badge/Flask-3.x-000000?style=flat-square&logo=flask&logoColor=white)
![Deps](https://img.shields.io/badge/backend-6%20pip%20packages-2ea44f?style=flat-square)
![Platform](https://img.shields.io/badge/Android%20%C2%B7%20Windows%20%C2%B7%20Linux%20%C2%B7%20macOS-supported-2ea44f?style=flat-square)
![Versions](https://img.shields.io/badge/versions-local%20%2B%20web-8b5cf6?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)
![Age](https://img.shields.io/badge/18%2B-NSFW-c0392b?style=flat-square)

</div>

> [!WARNING]
> **18+** This project displays adult content and is not intended for minors.
> It is an **unofficial client**: it is not affiliated with rule34.xxx or its staff. All content
> belongs to its respective owners and you are responsible for how you use it. Make sure viewing
> such content is legal where you live.

The project started out of plain annoyance: existing sites were unpleasant to use, slow, or
poor on phones. So this one ships its own frontend, themes and a local version with a Python server.
A [public web version](https://rule34-gallery.pages.dev/) is also available and runs without a local server.

<details>
<summary><b>Contents</b></summary>

- [Screenshots](#-screenshots)
- [What's inside](#-whats-inside)
- [Quick start](#-quick-start)
- [CLI options](#️-cli-options)
- [Games](#-games)
- [DB sync (cloud or self-hosted)](#-db-sync-cloud-or-self-hosted)
- [Interface language](#-interface-language)
- [Themes and styling](#-themes-and-styling)
- [Data and privacy](#-data-and-privacy)
- [Project structure](#-project-structure)
- [Building the frontend (for developers)](#-building-the-frontend-for-developers)
- [Checks](#-checks)
- [Troubleshooting](#-troubleshooting)
- [Building the APK](#-building-the-apk)
- [Updating](#-updating)
- [Who wrote this](#-who-wrote-this)
- [Contributing](#-contributing)

</details>

---

## 📸 Screenshots

> Feed thumbnails are blurred in these images so no explicit content ends up in the repository.

**Desktop**

| Gallery | Favorites |
|---|---|
| ![Gallery on desktop](docs/screenshots/desktop-gallery.png) | ![Favorites on desktop](docs/screenshots/desktop-favorites.png) |

| Media info | Settings |
|---|---|
| ![Media info](docs/screenshots/desktop-media-info.png) | ![Settings](docs/screenshots/desktop-settings.png) |

| Game selection | Puzzle |
|---|---|
| ![Game selection](docs/screenshots/desktop-game-select.png) | ![Puzzle](docs/screenshots/desktop-puzzle.png) |

**Phone**

| Gallery | Favorites | Settings |
|---|---|---|
| <img src="docs/screenshots/mobile-gallery.png" alt="Gallery on a phone" width="260"> | <img src="docs/screenshots/mobile-favorites.png" alt="Favorites on a phone" width="260"> | <img src="docs/screenshots/mobile-settings.png" alt="Settings on a phone" width="260"> |

| Media info | Game selection | Puzzle |
|---|---|---|
| <img src="docs/screenshots/mobile-media-info.png" alt="Media info on a phone" width="260"> | <img src="docs/screenshots/mobile-game-select.png" alt="Game selection on a phone" width="260"> | <img src="docs/screenshots/mobile-puzzle.png" alt="Puzzle on a phone" width="260"> |

---

## ✨ What's inside

| | Section | Features |
|---|---|---|
| 🔎 | **Search** | Tag search with suggestions, excluded tags, score filter, GIF-only, random search, endless feed, autocomplete |
| 🖼 | **Gallery** | Grid with configurable columns, card rounding and borders, hover effects, preloading, fullscreen viewer, built-in video player |
| ⭐ | **Favorites** | Saved posts, filtering, a dedicated mode for quick access |
| 🎨 | **Appearance** | Theme presets, custom accent color, font and scale, header style, custom logo, expert style editor, and festive decorations |
| 📖 | **Tutorial** | Built-in cheat sheet in settings: how tags, filters and the key options work |
| 🎮 | **Games** | Puzzle with offline and online modes, "Higher/Lower" (experimental) |
| 📱 | **Mobile** | Bottom navigation, responsive settings, low-end device mode, traffic saving |
| 🔐 | **Privacy** | The local version encrypts API keys on disk and uses a session cookie; the web version stores the key in the browser. Safe screen; no telemetry |
| ☁️ | **Sync** | Optional sync of favorites and solved puzzles via self-hosted libSQL/sqld, compatible cloud DB, or a custom JSON REST server |
| 🧯 | **Reliable startup** | A feature initialization failure does not block other sections; React errors show a recovery screen |

---

## 🚀 Quick start

**Requirements:** Python 3.8+ (on Windows, tick *Add python.exe to PATH*).
**Node.js is not required** if you just want to run the project — the built frontend is already
inside `R34/`. You only need Node.js if you edit source files in `frontend/` and want to rebuild.

### Android (Termux)

```bash
# 1. Grant Termux access to storage (once)
termux-setup-storage

# 2. Find the project folder and enter it
find /storage/emulated/0 -type d -name "rule34" | head -n 1
cd /storage/emulated/0/PATH/TO/rule34

# 3. Run: installs dependencies and starts the server
sh run_termux.sh
```

> The first run is slow: Termux installs Python, Rust and Clang, then builds the crypto
> packages. After that startup takes seconds.

### Windows

1. Install [Python 3.8+](https://www.python.org/downloads/windows/) and tick
   **Add python.exe to PATH** during setup.
2. Run `run_windows.bat` — it checks Python, installs dependencies and starts the server.

### Linux / macOS

```bash
pip install -r requirements.txt
python server.py
```

### Open in a browser

```
http://127.0.0.1:3000
```

A phone or another PC on the same network can use `http://<lan-ip>:3000` (printed at startup);
that requires `lan` mode, see below.

The public web version runs without Flask: Cloudflare Pages serves the interface, while a
Cloudflare Worker backed by D1 handles game APIs and the open online-room directory. Both games
use that shared room directory; browser favorites and puzzles are stored locally and can be synced
separately with an external database.

On first launch you'll be asked for a **user_id** and a **rule34 API key**. Both come from your
[rule34.xxx account settings](https://rule34.xxx/index.php?page=account&s=options)
(sign-in required; to make `api_key` appear, tick **Generate New Key** and hit **Save**) — the login page
walks you through it. Keys are stored encrypted in `R34/.secrets/`. To log out and clear saved
keys, open `/logout`.

> The commands above are a terminal cheat sheet — you run them yourself. The helper scripts
> `run_termux.sh` and `run_windows.bat` are also started by hand, each on its own system.

---

## ⚙️ CLI options

| Flag | Description |
|---|---|
| `--port`, `-p` | Port (default `3000`) |
| `--host`, `-H` | Bind address; overrides the selected mode |
| `--mode`, `-m` | `local` — this computer only (`127.0.0.1`), `lan` — reachable from the local network (`0.0.0.0`) |
| `--lang`, `-l` | Interface language: `ru` or `en`. Saved and reused on the next starts |
| `--https` | HTTPS with a self-signed certificate — helpful when opening the site from another device on your network over a secure `https://` context |

On the very first start the server asks for the language (`1` — Russian, `2` — English) and then
for the access mode (`1` — this computer only, `2` — the whole local network). The language is
saved, so you will not be asked again.

```bash
python server.py --mode lan --https --port 3000
```

---

## 🎮 Games

**How to open:** tap the site title **5 times** — the game picker appears.

### 🧩 Puzzle

An image from the gallery is split into pieces; there are several difficulty levels, a timer,
shuffling and saved progress. Works offline and with two to four players over the network.

### 🌐 How online mode works (TURN & signaling)

By default **no setup is required** — if you and a friend are on the same Wi-Fi or a direct connection succeeds on its own, **STUN only** works out of the box.

The room list is shared by local installations and the public version: rooms created on one local site are visible on another.

You only need to adjust network settings in the game choice modal if connecting across different networks gets stuck:

1. **Easiest method — paste JSON ("Custom TURN / STUN" tab):**
   Open any free TURN generator (such as `rstream.io/tools/turn-server`, Cloudflare TURN, or ExpressTURN), copy the JSON block it gives you, and paste it straight into the top field — URLs, username, and password fill in automatically. Then click **Verify and save TURN**.
   > If the JSON contains a lifetime field (like `"ttl": 3600`), those credentials are temporary and expire in about an hour — generate a fresh pair before your next session. You can also enter your own `coturn` server URLs, username, and credential manually.
2. **STUN only (default):** no keys or accounts — works well on the same Wi-Fi / home network and simple NAT.
3. **Relay preset (optional):** quick setup using a `username.password` key (for example, an existing Metered.ca account).
4. **Custom PeerJS signaling server (for advanced users):** usually no need to change, as rooms use the public `0.peerjs.com` broker. If it is unreachable or you want full self-hosting:
   ```bash
   npx peerjs --port 9000 --path /myapp
   ```
   then enter its host, port, and path at the bottom of the game choice modal. For a local HTTP/WS server, uncheck **TLS**.

### 🎲 Higher/Lower

An experimental game inside the same window. Character classification runs in the browser in the public version and through Python in the local version.

---

## ☁️ DB sync (cloud or self-hosted)

By default, favorites and solved puzzles are stored **only on your device** (in the browser in the public version) — setting up a database is completely optional. An external DB is only needed if you want to sync favorites and puzzles between your phone and PC or keep a cloud backup.

Configure it under **Settings → System and data → External DB sync**:

### Simple 3-step setup (free cloud database)

1. Sign up for any **libSQL**-compatible host (for example **Turso** or **Layerbase**) and create a database.
2. Copy your **Database URL** (usually starts with `https://...` or `libsql://...`) and **Auth Token** from the dashboard.
3. Turn on **External DB sync**, paste both values, and click **Verify and save**. If everything works, the status immediately shows sync is active along with live favorite and puzzle counts in the database.

> **What will NOT work directly:** regular online spreadsheets (Google Sheets, Notion, Airtable, SeaTable), direct `postgres://` / `mysql://` URLs, or local `.sqlite` file paths. Look specifically for services labeled `libSQL` or `sqld`.

### For advanced users (self-hosted server)

1. **Self-hosted `libsql-server (sqld)`:**
   ```bash
   docker run -p 8080:8080 ghcr.io/tursodatabase/libsql-server:latest
   ```
   Set the URL to `http://<ip-or-host>:8080/v2/pipeline`. Both **Hrana (`/v2/pipeline`)** and legacy HTTP (`/statements`) endpoints are supported; no token is needed when auth is disabled.
2. **Custom REST server (JSON API):** pick "Custom REST server (JSON API)".
   - `GET <url>` returns `{"favorites": [...], "puzzles": [...]}`
   - `POST <url>` accepts `{"type": "favorites", "favorites": [...]}` or `{"type": "puzzles", "puzzles": [...]}`
   - If set, the token is sent in `Authorization: Bearer <token>`.

In the local version, connection tests run through the Python backend (`/api/sync-test`), so home network addresses work without CORS setup. Sync settings live in `R34/.secrets/sync_config.json`; the token is encrypted on disk and excluded from general settings sync. In the public web version, the browser connects directly to the database, so the database must allow requests from the site (CORS).

---

## 🌐 Interface language

The interface switches between Russian and English without a page reload —
**Settings → System and data → Interface language**. In the local version the choice is stored in
the browser, synced settings and on the server; in the public version it is stored in the browser.

The server-side startup language lives in `R34/.secrets/language.json`. Delete that file if you
want the server to ask again, or pass `--lang en`.

The English UI covers the main sections, game screens, and dynamic messages. English strings live
in `frontend/src/shared/i18n/locales/` ([`en.ts`](frontend/src/shared/i18n/locales/en.ts),
[`en-ui.ts`](frontend/src/shared/i18n/locales/en-ui.ts), [`en-dynamic.ts`](frontend/src/shared/i18n/locales/en-dynamic.ts)):
the dictionaries are lists of "Russian text → English" pairs. If some hint is still Russian, add a
line to the matching dictionary and rebuild the relevant version: `npm run build` for the local
version and APK, or `npm --prefix frontend run build:web` for the public web version.

---

## 🎨 Themes and styling

Settings include ready-made **theme presets** (they change the background and accent colors
together) and a **custom accent color** for fine tuning. Also: interface font and base scale,
header style, custom logo, card rounding and border, glow intensity, animation speed, and an
expert style editor for detailed tweaks. The "New Year" settings let you enable snow, garlands,
characters, and festive game effects independently. While festive mode is on, the app icon—the
browser-tab favicon and APK launcher icon—switches to its winter version.

---

## 🔐 Data and privacy

- In the local version, the server listens only on your machine or your network.
- In the local version, your rule34 API key is encrypted in `R34/.secrets/`; in the public version,
  it is stored in the browser and used for Rule34 requests.
- User endpoints under `/api/*` in the local version are guarded by a session cookie: another computer on the same
  network can't read your settings and favorites without passing the login page.
- No telemetry or analytics. External DB sync is opt-in; its token is encrypted on disk locally and stored in the browser on the web.
- External connections are used for Rule34, mini-game data sources, PeerJS signaling, your configured TURN relay, and an external DB if enabled.

> **Never commit `R34/.secrets/`** — it holds your keys, favorites and settings.

---

## 🗂 Project structure

### Root
- `server.py` — Flask app: network modes, API guard, HTTPS, startup.
- `package.json` — frontend build, typecheck, and sync scripts.
- `requirements.txt` — Python dependencies.
- `run_termux.sh`, `run_windows.bat` — launchers (Android/Windows).
- `README.en.md`, `CHANGELOG.md` — English README and version history.
- `AGENTS.md` — rules for AI agents (details in `docs/architecture/RULES.md`).
- `LICENSE` — MIT.

### Backend
- `handlers/` contains HTTP routes and adapters; `services/` contains business logic for credentials, Rule34 access, favorites, puzzles, and database sync; `core/` contains shared storage, network, cache, crypto, and console infrastructure.
- Dependency direction is `handlers/` → `services/` → `core/`.

### Frontend source — `frontend/`
- `index.html`, `login.html` — Vite multi-page entrypoints.
- `scripts/sync-to-r34.mjs` — copies the generated frontend build into `R34/` (never touches `R34/.secrets/`).
- `public/static/js/vendor/peerjs.min.js` — local PeerJS runtime.
- `src/app/` — entry points, composition wiring, and error boundaries.
- `src/pages/` — `LoginPage.tsx`.
- `src/features/<feature>/` — isolated areas such as `gallery/`, `search/`, `navigation/`, `safeScreen/`, `settings/`, `games/`, `festive/`, and `devtools/`.
- `src/features/games/` — game menu, the Online tab, the online-game registry (`onlineGames.ts`), and room directory; `puzzle/`, `guess/` (Higher / Lower), and `watch/` (Watch Together) hold each game.
- `src/modals/` — shared modal views and controllers.
- `src/shared/` — reusable `config/`, `events.ts`, `state/`, `ui/`, `services/`, `i18n/`, `theme/`, `types/`, `utils/`, and `effects/`.
- `src/styles/features/<feature>/` — feature styles, imported in cascade order through the styles entry point.

`app/` is the composition root. Shared modules do not import `app/`, `features/`, `modals/`,
or `pages/`; features never import other features directly. Communication goes through
`shared/state/`, `shared/events.ts`, or wiring in `app/`. The checks enforce these boundaries
and verify that DOM ID lookups have a definition in HTML, JSX, or dynamic markup.

### Local built app — `R34/`
- `index.html`, `login.html` — compiled entry pages served by Flask.
- `.secrets/` — encrypted keys, session token, and local data (do not publish).
- `static/assets/` — minified JS and CSS bundles generated by Vite.
- `static/js/vendor/peerjs.min.js` — local PeerJS runtime.

### Public web build
- The web build is a static Cloudflare Pages site; a Worker with D1 handles game APIs and online-room discovery.

### Other
- `game_data/` — cached game data; `safe_screen/` — safe screen files (created at runtime, not in git); `docs/architecture/` — `RULES.md`, `PROJECT_MAP.md`, `INLINE_BASELINE.json`; `docs/screenshots/` — README screenshots; `android/` — Android shell (Chaquopy + WebView, packages `R34/`); `tests/` — self-checking suite (`run_tests.py`, `README.en.md`).

---

## 🛠 Building the frontend (for developers)

> **Just want to use the app?** You can skip this section. `R34/` already contains the built
> frontend — just start `server.py`, `run_windows.bat`, or `run_termux.sh`.

Rebuilding is **only needed if you edit files inside `frontend/`** (React/TypeScript code, styles,
or translations). It requires [Node.js](https://nodejs.org/).

```powershell
# Windows: run npm from PowerShell
npm --prefix frontend install
npm --prefix frontend run build
node frontend/scripts/sync-to-r34.mjs
```

`npm --prefix frontend run build` runs `tsc --noEmit` and Vite; the next command updates
`R34/index.html`, `R34/login.html`, `R34/static/assets/`, and `peerjs.min.js`.
On Linux/macOS, root `npm run build` compiles Python, builds the frontend, and syncs it to `R34/`.
Your **`R34/.secrets/` folder is never touched**.

Useful development commands:

| Command | What it does |
|---|---|
| `npm run frontend:dev` | Starts the Vite dev server proxying `/api` and `/proxy` to Flask (`:3000`) |
| `python -m compileall -q server.py core handlers services` | Checks Python syntax |
| `npm --prefix frontend run typecheck` | Checks TypeScript types (`tsc --noEmit`) |
| `npm run frontend:build` | Builds the frontend without syncing it to `R34/` |
| `npm run frontend:sync` | Copies the existing frontend build into `R34/` |
| `npm --prefix frontend run build:web` | Builds the static Cloudflare Pages version |

---

## 🧯 Troubleshooting

| Problem | Fix |
|---|---|
| `Lost connection to server` when creating a room | The PeerJS broker is unreachable. Use a VPN, retry later, or configure your own `peerjs-server` in the game choice modal |
| Online play fails between different networks | Paste ready-made JSON from a TURN service (e.g. `rstream.io/tools/turn-server`) or your own `coturn` details under "Custom TURN / STUN" |
| Port already in use | `python server.py --port 3001` |
| A phone can't reach `192.168.*` | The server is in `local` mode. Start it with `--mode lan` |
| The browser warns about the certificate | It is self-signed and local: "Advanced" → "Proceed". The warning is accepted once |
| It asks you to log in again | Open `/logout` and enter your `user_id` and API key again |
| Slow on a low-end phone | Enable "Low-end device mode", reduce columns and card preloading |

---

## 🧪 Checks

The project ships a self-checking suite with 142 strict checks — `tests/run_tests.py`,
standard library only, no browser. It walks the project (pages, Python, JS, CSS,
JSON, translations), finds entry points on its own and names the file, line and
reason for every failure.

```bash
python tests/run_tests.py             # everything (~11 s)
python tests/run_tests.py --fast      # skip the HTTP run and node --check
python tests/run_tests.py --strict    # skipped checks count as failures
python tests/run_tests.py --lang en   # English output
```

Separate TypeScript tests live in `tests/*.test.ts`: `webHosting.test.ts` requires the web
profile (`VITE_RUNTIME=web`) and a Worker API base; the other tests use the local profile.
The test README lists the current check groups.

The output language defaults to the one chosen in the app (`R34/.secrets/language.json`);
`--lang ru|en` overrides it. Details in [tests/README.md](tests/README.md)
(English: [tests/README.en.md](tests/README.en.md)).

---

## 📦 Building the APK

The Android app is a Chaquopy + WebView shell. The Python server and web client are copied into the APK during the build.

Requirements:

- JDK 17;
- Android SDK with platform 35 and build-tools 35 (Android Studio or Android command-line tools);
- a full Python 3.12 with `venv` and `pip` in `PATH` (the embeddable Python package does not work: it has no virtual environment support, so Chaquopy cannot find its packages);
- the `ANDROID_HOME` environment variable, or `android/local.properties` with `sdk.dir=...`.

Build from the project folder:

```bash
cd android
./gradlew :app:assembleRelease --console=plain
```

On Windows PowerShell:

```powershell
cd android
.\gradlew.bat assembleDebug assembleRelease
```

Before the build, the `packAppFiles` task packages `server.py`, `core/`, `handlers/`, `services/` and `R34/` (including the already built React frontend) into `android/app/src/main/assets/project.zip`. The `R34/.secrets/` folder is not included in the APK. If you edited files in `frontend/`, run the frontend build and sync commands above before building the APK. The first build downloads Gradle dependencies and Chaquopy Python packages, so it needs internet access.

Output files:

- `android/app/build/outputs/apk/release/app-release.apk` — release build;
- `android/app/build/outputs/apk/debug/app-debug.apk` — dev build (`.\gradlew.bat assembleDebug`).
  Without `android/keystore.properties`, both variants use the Android debug key for testing.
  When a release key is configured in `android/keystore.properties`, debug uses that same key
  and can be installed over the release build; configure your own signing key for distribution.

The version is set in `android/app/build.gradle`: the current values are `versionName '0.5.4'` and `versionCode 47`; increase `versionCode` for each release.

For signing, create `android/keystore.properties` (excluded from Git):

```properties
storeFile=keystore/rule34.jks
storePassword=...
keyAlias=r34
keyPassword=...
```

`storeFile` is relative to the `android/` folder. To verify the signature:

```bash
apksigner verify --print-certs android/app/build/outputs/apk/release/app-release.apk
```

---

## 🔄 Updating

```bash
# in the project folder
git pull
```

- Local data (`R34/.secrets/`, `game_data/`) is not in the repository, so
  `git pull` will not overwrite it.
- If the server no longer starts after an update, delete `R34/.secrets/language.json` —
  the next launch will ask for the language and access mode again.
- To confirm everything is in place, run `python tests/run_tests.py`.

---

## 🤖 Who wrote this

AI models wrote this project. AI also wrote this README.

- **DeepSeek**
- **Beam 1.0** (a little)
- **Claude**
- **GitHub Copilot**
- **ChatGPT**
- **Gemini**
- **Grok**
- **Qwen**
- The author of the project — a little, at the very start.

The models worked for free (except Claude), so the code is uneven in places.

---

## 🤝 Contributing

The project was written entirely by free AI models (except Claude) — hence the occasionally rough code. Found
a bug or want to improve something? Fork it, patch it, open a pull request. Any help is
welcome; that is exactly why this project is public.
