# Legacy `window.*` контракты

Правило CH-006 требует, чтобы у каждого оставшегося глобального API были
владелец, назначение и план удаления. После CH-015 временные `window.*`
контракты удалены: модули используют ES-импорт `appRefs` из
`R34/static/js/state/refs.js`.

## Что осталось (осознанно, не legacy-долг)

| Глобал | Владелец | Назначение | Решение |
|---|---|---|---|
| `r34UpdateResult`, `r34UpdateStatus` | `settings/appUpdate.js` | Ответы native-моста `R34AppUpdate` из `UpdateManager.java` | Оставить: контракт с Android WebView. |
| `Peer` | `vendor/peerjs.min.js` | Глобал библиотеки PeerJS | Вендорный код; не трогать. |
| `fetch` (патч) | `components/devPanel.js` | Подмена fetch в dev-режиме | Только диагностика dev-режима. |

Новые `window.*` контракты запрещены. Проверка:
`JS: МОДУЛИ › module contracts: app globals`.

## История

- CH-015 перенёс `gallery`, `galleryController`, `tagSearch`, `safeScreen`,
  `devPanel`, состояние пазла, плеера, темы и i18n в `appRefs`.
- Старый список и назначение полей — в истории git (`LEGACY_GLOBALS.md`
  до FIX-043).
