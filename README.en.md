<div align="center">

[🇷🇺 Русский](README.md) &nbsp;•&nbsp; **🇬🇧 English**

# 🟥 R34 Gallery

**A local rule34.xxx gallery browser with its own interface, themes and games.**

![Python](https://img.shields.io/badge/Python-3.8%2B-3776AB?style=flat-square&logo=python&logoColor=white)
![Flask](https://img.shields.io/badge/Flask-3.x-000000?style=flat-square&logo=flask&logoColor=white)
![Deps](https://img.shields.io/badge/backend-6%20pip%20packages-2ea44f?style=flat-square)
![Platform](https://img.shields.io/badge/Android%20%C2%B7%20Windows%20%C2%B7%20Linux%20%C2%B7%20macOS-supported-2ea44f?style=flat-square)
![Local](https://img.shields.io/badge/self--hosted-local%20only-8b5cf6?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)
![Age](https://img.shields.io/badge/18%2B-NSFW-c0392b?style=flat-square)

</div>

> [!WARNING]
> **18+** This project displays adult content and is not intended for minors.
> It is an **unofficial client**: it is not affiliated with rule34.xxx or its staff. All content
> belongs to its respective owners and you are responsible for how you use it. Make sure viewing
> such content is legal where you live.

The project started out of plain annoyance: existing sites were unpleasant to use, slow, or
poor on phones. So this one ships its own frontend, its own themes and a fully local server —
your keys and data never leave your machine.

<details>
<summary><b>Contents</b></summary>

- [Screenshots](#-screenshots)
- [What's inside](#-whats-inside)
- [Quick start](#-quick-start)
- [CLI options](#️-cli-options)
- [Games](#-games)
- [Interface language](#-interface-language)
- [Themes and styling](#-themes-and-styling)
- [Data and privacy](#-data-and-privacy)
- [Project structure](#-project-structure)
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
| 🖼 | **Gallery** | Grid with configurable columns, card rounding and borders, hover effects, preloading, fullscreen viewer, video player, 360°/180° VR mode |
| ⭐ | **Favorites** | Saved posts, filtering, a dedicated mode for quick access |
| 🎨 | **Appearance** | Ready-made theme presets, custom accent color, font and scale, header style, custom logo, expert style editor |
| 📖 | **Tutorial** | Built-in cheat sheet in settings: how tags, filters and the key options work |
| 🎮 | **Games** | Puzzle with offline and online modes, "Higher/Lower" (experimental) |
| 📱 | **Mobile** | Bottom navigation, responsive settings, low-end device mode, traffic saving |
| 🔐 | **Privacy** | API keys encrypted on disk, session cookie, "safe screen" hotkey, no telemetry |
| ☁️ | **Sync** | Optional sync of favorites and solved puzzles via Turso (SQLite in the cloud) |

---

## 🚀 Quick start

**Requirements:** Python 3.8+ (on Windows, tick *Add python.exe to PATH*),
optionally `node` — it is only needed for the JS and dictionary checks in `tests/`.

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
| `--https` | HTTPS with a self-signed certificate. Needed for the phone gyroscope and WebXR: browsers expose them only in a secure context |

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

### 🌐 Online

- **Transport** is WebRTC, so across different networks (behind NAT) you may need a TURN relay:
  a Metered key is entered in the online game window, with instructions right there.
- **Signaling** uses the public PeerJS broker (`0.peerjs.com`). If your provider blocks it, a
  room can't be created and the app shows `Lost connection`. A VPN works around it.

### 🎲 Higher/Lower

An experimental game inside the same window. Development has stopped — it is unstable; anyone
who wants to finish it is welcome to.

---

## 🌐 Interface language

The interface switches between Russian and English without a page reload —
**Settings → System and data → Interface language**. The choice is stored in the browser, in
synced settings and on the server, so it follows you to other devices.

The server-side startup language lives in `R34/.secrets/language.json`. Delete that file if you
want the server to ask again, or pass `--lang en`.

English strings live in [R34/static/js/i18n/locales/en.js](R34/static/js/i18n/locales/en.js): the
dictionary is a list of "Russian text → English" pairs. Most of the interface is translated; if
some hint is still Russian, add one line to that file — no markup changes needed.

---

## 🎨 Themes and styling

Settings include ready-made **theme presets** (they change the background and accent colors
together) and a **custom accent color** for fine tuning. Also: interface font and base scale,
header style, custom logo, card rounding and border, glow intensity, animation speed, and an
expert style editor for detailed tweaks.

---

## 🔐 Data and privacy

- The server listens only on your machine or your network — no external services are required
  to browse the gallery.
- Your rule34 API key is stored encrypted in `R34/.secrets/` and never sent to the browser.
- User endpoints under `/api/*` are guarded by a session cookie: another computer on the same
  network can't read your settings and favorites without passing the login page.
- No telemetry, no analytics. Turso is opt-in and works only with your own token.
- Outbound connections happen only where they are unavoidable: requests to rule34.xxx, the
  PeerJS signaling broker and the Metered TURN relay (if you provide a key).

> **Never commit `R34/.secrets/`** — it holds your keys, favorites and settings.

---

## 🗂 Project structure

### Root
- `server.py` — Flask app: network modes, API guard, HTTPS, startup.
- `requirements.txt`, `requirements.lock` — Python dependencies.
- `run_termux.sh`, `run_windows.bat` — launchers (Android/Windows).
- `LICENSE` — MIT.

### Backend
- `handlers/` — `auth_routes.py` (login/session/pages), `proxy_routes.py` (Rule34 proxy), `user_routes.py` (settings/favorites/puzzles), `safescreen_routes.py`, `game_routes.py`, `room_routes.py`, `startup_sync.py`, `turso_handler.py`, plus `core_utils.py`, `storage_utils.py`, `crypto_utils.py`, `cache_utils.py`, `network_utils.py`, `console_ui.py`, `puzzle_store.py`.
- `services/` — `favorites.py`, `puzzles.py`, `safe_screen.py`, `errors.py`.

### Frontend — `R34/`
- `index.html` — SPA shell (gallery, search, settings, games).
- `login.html` — API key login.
- `.secrets/` — keys and local data (do not publish).
- `static/css/` — shared `base.css`, `primitives.css`, `search.css`, `gallery.css`, `fullscreen.css`, `controls.css`, `adaptive.css`, `ui.css`, `pagination.css`, `downloadButton.css`, `lobby.css`, `guess.css`, `devpanel.css`.
  - `components/` — shared forms/confirm/fullscreen/media/toast modules.
  - `features/` — settings shell/search/rows/duration/optimization/advanced/expert/PC modules, search effects/suggestions/modal, favorites toolbar, lobby menu/controls, gallery/puzzle/safe-screen modules.
  - `responsive/` — mobile-screen overrides (`adaptiveScreens.css`) and responsive puzzle styles (`puzzle.css`).
- `static/js/`
  - root: `main.js`, `api.js`, `icons.js`, `utils.js`, `storage.js`, `scrollState.js`, `backgroundPause.js`, `clipboard.js`, `mediaDownload.js`, `multiplayer.js`, `tursoSync.js`, `login.js`.
  - `config/constants.js`; `effects/ripple.js`; `vendor/peerjs.min.js`.
  - `components/` — `gallery.js`, `cardComponent.js`, `tagSearch.js`, `videoPlayer.js`, `photoViewer.js`, `fullscreenViewer.js`, `favoritesManager.js`, `customDropdown.js`, `devPanel.js`, `expertStylesEditor.js`, `safeScreen.js`, `puzzleGame.js`, `puzzleLauncher.js`, `puzzleOnline.js`, `guessGame.js`, `guessUI.js`, `guessOnline.js`, `guessOnlineUI.js`.
  - `components/expert/` — `expertVariableDefinitions.js`, `expertVariableUtils.js`, `expertEditorRenderer.js` (Expert Styles Editor data, helpers, rendering).
  - `components/fullscreen/` — `fullscreenMedia.js`, `fullscreenVideoSlide.js`, `fullscreenImageSlide.js`, `fullscreenInfoPanel.js`, `fullscreenSlides.js`, `fullscreenGestures.js` (fullscreen slide assembly, video/photo slides, info panel, loading/end slides, gestures).
  - `controllers/` — `galleryController.js`, `modeController.js`.
  - `features/` — `galleryRuntime.js`, `gameLaunchers.js`, `gameTrigger.js`, `compactHeader.js`, `devPanel.js`, `expertStylesEditor.js`, `interactionEnhancements.js`, `mobileNavigation.js`, `rangeGradients.js`, `settingsRuntime.js`.
  - `gallery/` — `galleryInspector.js`, `galleryLayout.js`, `galleryMediaLoader.js`, `galleryRender.js`, `galleryVideoState.js`, `galleryVirtualization.js`.
  - `init/` — `initSafeScreen.js`, `initServerSync.js`.
  - `modals/` — `modalManager.js`, `settingsModal.js`, `tutorialModal.js`, `gameChoiceModal.js`, `confirmModal.js`, `excludedTagsSync.js`.
  - `puzzle/` — `puzzleDom.js`, `puzzleGrid.js`, `puzzleGeometry.js`, `puzzleUI.js`, `puzzleStyles.js`, `puzzleAudio.js`, `puzzleConfetti.js`, `puzzleDragLayout.js`, `puzzleSessionState.js`, `puzzleStorage.js`, `puzzleLoader.js`, `puzzleBoardSize.js`, `puzzleJigsaw.js`, `puzzleInit.js`, `puzzleBoardRender.js`, `puzzleBoardActions.js`, `puzzleCoop.js`, `puzzleWin.js`, `puzzleLibraryModal.js`, `puzzleStatsModal.js`, `puzzleFullImage.js`, `puzzleModalUtils.js`, `resume.js`, `session.js`, `onlineSync.js`, `onlineUI.js`.
  - `state/` — `puzzleState.js` (active puzzle game, active flag, force-load flag and puzzle post loader) and `safeScreenState.js` (Safe Screen instance and active flag). The shared `appRefs` object is removed.
  - Guess game gets the gallery through `getGallery`; i18n is read from `i18n.js` exports.
  - `settings/` — `settingsTabs.js`, `apiSettings.js`, `appUpdate.js`, `appearanceSettings.js`, `backupSettings.js`, `demoScroll.js`, `languageSettings.js`, `systemSettings.js`.
  - `settings/appearance/` — `appearanceAccent.js`, `appearanceLayoutControls.js`, `appearanceThemeControls.js`, `appearanceGalleryControls.js`, `appearanceBehaviorControls.js`, `appearanceTurso.js`, `appearancePreview.js`, `appearanceReset.js`.
  - `theme/` — `themeManager.js`, `themePresets.js`, `adaptiveText.js`.
  - `i18n/` — `i18n.js`, `locales/`.
  - `utils/toast.js`.

### Other
- `game_data/` — cached game data; `safe_screen/` — safe screen files; `android/` — Android shell (Chaquopy + WebView); `build/`, `dist/` — builds.
- `docs/architecture/` — project map, audit rules, change register, completed fixes, inline baseline, `!important` justification.
- `tests/` — self-checking suite (`run_tests.py`, `README.md`).
- `.audit/`, `.cloud-attachments/`, `.freebuff/` — tooling.

Architecture and refactoring workflow:
[project map](docs/architecture/PROJECT_MAP.md),
[audit rules](docs/architecture/AUDIT_RULES.md),
[change register](docs/architecture/CHANGE_REGISTER.md),
[completed fixes](docs/architecture/COMPLETED_FIXES.md).

---

## 🧯 Troubleshooting

| Problem | Fix |
|---|---|
| `Lost connection to server` when creating a room | The PeerJS broker is unreachable (provider/Cloudflare block). Use a VPN or retry later |
| Online play fails between different networks | You need a Metered TURN key — enter it in the online game window |
| Port already in use | `python server.py --port 3001` |
| A phone can't reach `192.168.*` | The server is in `local` mode. Start it with `--mode lan` |
| The browser warns about the certificate | It is self-signed and local: "Advanced" → "Proceed". The warning is accepted once |
| Gyroscope and VR don't work on a phone | Use `--https`, or open the site via `localhost` |
| It asks you to log in again | Open `/logout` and enter your `user_id` and API key again |
| Slow on a low-end phone | Enable "Low-end device mode", reduce columns and card preloading |

---

## 🧪 Checks

The project ships a self-checking test suite — a single file `tests/run_tests.py`,
standard library only, no browser. It walks the project (pages, Python, JS, CSS,
JSON, translations), finds entry points on its own and names the file, line and
reason for every failure.

```bash
python tests/run_tests.py             # everything (~6 s)
python tests/run_tests.py --fast      # skip the HTTP run and node --check
python tests/run_tests.py --lang en   # English output
```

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

On Windows:

```bat
cd android
gradlew.bat :app:assembleRelease --console=plain
```

Before the build, the `copyAppFiles` task copies `server.py`, `handlers/`, `services/` and `R34/` into `android/app/src/main/assets/project`. The `R34/.secrets/` folder is not included in the APK. The first build downloads Gradle dependencies and Chaquopy Python packages, so it needs internet access.

Output files:

- `android/app/build/outputs/apk/release/app-release.apk` — release build;
- `android/app/build/outputs/apk/debug/app-debug.apk` — dev build (`./gradlew :app:assembleDebug`). If a release key is configured, it is signed with the same key and can be installed over the release build.

The version is set in `android/app/build.gradle`: `versionName` uses SemVer (for example, `0.2.1`), and `versionCode` is an integer that must grow with every release (otherwise Android will not install the APK as an update).

For signing, create `android/keystore.properties` (it is in `.gitignore`):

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
