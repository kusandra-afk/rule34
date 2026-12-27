# Changelog

## [0.4.0] - 2026-12-27

This entry covers all changes since the published 0.3.5 release.

### Added

- Android: a new R-in-hexagon app icon for the APK and browser tab; both use a winter variant while festive mode is enabled.
- Language: remaining interface strings are translated, and the startup-crash warning follows the selected language.
- Web: a public Cloudflare Pages build uses Worker APIs and D1 for game requests and a shared open-room list in both online-game lobbies; room discovery is web-only by default because each APK runs its own local Flask server.
- Android: version 0.4.0 (`versionCode` 37); the signed APK targets Android 7.0+ on arm64-v8a and x86_64.

### Changed

- Puzzle: pieces are shown as `<img>` instead of separate canvases, reducing rendering-layer overhead during splitting and assembly. The board is grey with snowflakes; the “Ghost” and “Undo” controls and New Year countdown were removed.
- Festive: snow, snowdrifts, garlands, a winter palette, and festive styling for the site, login page, modals, and games. Pixel-art characters stay clear of posts and information blocks; easter eggs are included.
- Settings: festive parts can be toggled independently. The mode turns on automatically in December–February unless the user has explicitly selected on or off; full, lite, and static quality levels are available, with automatic downgrade when performance drops.

### Fixed

- Startup: each UI feature initializes independently, so one failure no longer prevents other sections from starting; React rendering errors show a recovery screen instead of a blank page.

### Internal

- The 0.3.5 baseline is commit `3e3c845` (`versionCode 34`); 52 non-merge commits and PRs #1–#17 since that baseline are covered here.
- Backend code is split into `handlers/` → `services/` → `core/`; frontend code uses `app/`, `shared/`, `features/`, `modals/`, and `pages/`, with feature-owned styles.
- Automated checks enforce dependency direction, prohibit imports between features, and verify the DOM ID contract. The strict Python suite has 142 checks; TypeScript tests use a separate web profile for `webHosting.test.ts`.
