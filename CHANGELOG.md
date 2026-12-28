# Changelog

## [Unreleased]

## [0.5.4] - 2026-12-28

### Changed

- Watch Together: scroll sync now anchors the top visible card to the vertical center of the visible area, so the same post stays centered on wide PC and narrow phone screens. Works both directions, on resize, and when leaving fullscreen.

### Fixed

- Watch Together: top and bottom screen overlaps are accounted for (PC mini search bar, sticky header, mobile bottom nav).
- Watch Together: card selection and rerender; layout columns are set before render; scroll resyncs after batch render.
- Watch Together: removed edge sticking; scroll reaches exactly 0 and the bottom edge.
- Watch Together: resync and missing chunk requests; cleanup on room close/exit; auto relayout on resize/grid growth; null anchor index and video readiness checks.
- Guess More/Less online: host exit now disconnects viewers with a correct notice.
- Network: faster ICE/TURN failure diagnostics with clear host/client notices; Danbooru 10-minute cooldown on network error or HTTP 403; removed missing PeerJS source map link.

## [0.5.3] - 2026-12-28

### Fixed

- Watch Together: viewers can now pause and resume GIFs and videos that the host has already started; local pause is kept while host sync updates arrive.

## [0.5.2] - 2026-12-28

### Changed

- Watch Together is now marked as BETA in the game menu, online room list, and viewing screens.
- Watch Together: viewer scrolling is smooth instead of jumping between host updates, and scroll sync now anchors the top visible card by its height fraction, so different screen sizes stay aligned. Host scroll updates are sent more often.

### Fixed

- Fullscreen viewer: video and audio stop before the fullscreen layer is removed, so sound no longer continues after leaving fullscreen in the Android APK.

## [0.5.1] - 2026-12-28

### Changed

- Watch Together: the host can no longer open games during a session (`Игры` is disabled in the header and mobile menu); all feed, filter, sort, column, loop, and auto-slide settings remain available to the host.
- Watch Together: viewers can no longer open posts in fullscreen or start GIFs/videos on their own, they get a notification instead; the desktop search panel stays collapsed to the compact bar and inactive, while the Settings button remains available.
- Watch Together: chat input and focus now survive auto-advance, paging, and seeking; the host’s Safe Screen is mirrored to viewers; Safe Screen closes only by the close button, Esc, or hotkey.
- Watch Together: viewer-only feed, filter, grid, and playback settings are disabled with a notification, and scrolling inside the Settings modal works again.

## [0.5.0] - 2026-12-28

### Added

- Games: added one “Online” tab for open rooms across Puzzle, Higher/Lower, and Watch Together, with registry-based filters, 15-second refresh, and direct join handoff.
- Watch Together: viewer gallery columns now temporarily follow the host’s count within responsive limits and restore the viewer’s setting on exit.
- Watch Together: added a P2P co-viewing mode inside the mini-games menu (`features/games/watch/*`) where a host shares the live gallery feed, favorites, search query, scroll position, inspector state, fullscreen view, and video playback. Rooms stay open so viewers can join mid-session with prioritized chunk sync and automatic gallery restoration on exit.

### Changed

- Higher/Lower: removed the in-development badge from the game selector after tightening franchise classification, candidate filtering, equal-count verdicts, and score/recap handling.
- Multiplayer: removed the beta badges from online modes in both Higher/Lower and Puzzle after hardening room capacity checks, connection error handling, disconnect cleanup, rematch state resets, and tie-winner display.
- Internal: split oversized game and multiplayer modules (`guessClassification.ts`, `guessGame.ts`, `guessUI.ts`, `guessOnlineUI.ts`, `multiplayer.ts`) into focused submodules under `frontend/src/features/games/guess/` and `frontend/src/shared/services/`.

### Fixed

- Gallery video playback now retries network failures when connectivity returns and retries one online decode/source error before showing the broken-media state.
- Multiplayer removes silent peers, rejects forged leave/win packets, and limits peer messages; room-directory mutations require the room host identity.
- Watch Together now locks viewer navigation to the host while preserving inspector use, synchronizes video/fullscreen/columns, restores viewer state on leave, and includes participant and chat panels.
- English UI now covers Watch Together HUD, lobby, participant, connection, and host-favorites text.
- Strict checks now execute each standalone TypeScript test file; scroll synchronization anchors below the visible sticky search area.
- Android marks “What’s New” shown only after its modal opens and defers launcher-icon changes until the app stops.
- On phones, the Watch chat sheet no longer covers the expanded HUD.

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
