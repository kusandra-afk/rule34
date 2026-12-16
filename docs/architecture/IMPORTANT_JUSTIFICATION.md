# Обоснование оставшихся `!important` (CH-010)

Все оставшиеся `!important` (641) относятся к одной из категорий-исключений:

1. **Адаптивные переопределения touch-targets** (`controls.css`, `adaptive.css`) —
   размеры 34–44 px для мобильных, чтобы попадать в рекомендацию 44×44.
2. **Reduced-motion гарды** (`base.css`, `search.css`) — `animation: none`,
   `transition-duration: 0.01ms` при `prefers-reduced-motion`.
3. **`[hidden]`-гарды** (`ui.css`) — `display: none !important` для атрибута
   `hidden`, чтобы побеждать любые `display`-правила.
4. **Specificity-гарды** (`downloadButton.css`, `base.css`) — кольцо скачивания
   живёт в `body` и не должно наследовать размеры `.btn svg`.
5. **Модальные оверлеи** (`search.css`) — полноэкранное окно настроек
   (`transform`, `opacity`, `animation`) с высокой специфичностью.

Удаление этих `!important` ломает мобильную раскладку или доступность,
поэтому они сохранены как осознанные исключения. Базовая линия зафиксирована
в `INLINE_BASELINE.json` и охраняется тестом `INLINE-СТИЛИ` (без роста).