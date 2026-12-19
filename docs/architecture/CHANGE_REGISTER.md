# Реестр изменений

Этот файл — рабочая очередь архитектурных изменений. Каждая запись должна иметь
owner, scope, rationale, acceptance criteria и проверку. Записи с выполненными
критериями переносятся в [COMPLETED_FIXES.md](./COMPLETED_FIXES.md).

## Формат записи

```md
### CH-XXX — Название
- Status: planned | in_progress | blocked | done
- Priority: P0 | P1 | P2 | P3
- Scope:
- Problem:
- Approach:
- Dependencies:
- Acceptance criteria:
- Validation:
- Notes:
```

## Активные изменения

Активных изменений нет. План модульного рефакторинга —
[REFACTOR_PLAN.md](./REFACTOR_PLAN.md).

Все записи очереди CH-001 … CH-017 выполнены (`Status: done`) и перенесены в
архив без изменений текста: [CHANGE_ARCHIVE.md](./CHANGE_ARCHIVE.md).
Подтверждения, файлы и проверки — в [COMPLETED_FIXES.md](./COMPLETED_FIXES.md).

## Отложенные / не подтвержденные

- Перенос на framework/build system: не начинать до стабилизации module
  boundaries и измерения фактической стоимости.
- Полная rewrite UI: не требуется; сохранять behavior и design language.
- Удаление legacy dictionaries: только после проверки consumers и i18n coverage.
- Изменение storage format: только с migration и rollback plan.
