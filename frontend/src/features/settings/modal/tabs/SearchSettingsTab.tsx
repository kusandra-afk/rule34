import React from 'react';

export const SearchSettingsTab = React.memo(function SearchSettingsTab() {
  return (
            <div
              id="settings-pane-search"
              className="settings-tab-pane"
              role="tabpanel"
              aria-labelledby="settings-tab-search"
              data-category-label="Поиск и лента"
            >
              <div className="settings-section-title">
                <svg
                  className="section-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <span>Поиск и фильтрация</span>
              </div>

              {/* Режим прокрутки */}
              <div className="settings-option settings-option--divided-compact">
                <div className="settings-row settings-row--wrap">
                  <div className="settings-label-group">
                    <label
                      className="settings-label"
                      title="Как загружать следующие страницы постов"
                    >
                      Тип загрузки страниц
                    </label>
                    <button className="info-btn" data-info="scroll-mode" title="Инструкция">
                      i
                    </button>
                  </div>
                  <select id="settingsScrollModeSelect" className="r34-select select-min-150">
                    <option value="infinite">Бесконечная прокрутка (Скролл)</option>
                    <option value="pagination">Постраничная навигация (Листы)</option>
                  </select>
                </div>
                <div className="info-help-box r34-hidden" id="info-scroll-mode">
                  <strong>Тип загрузки страниц:</strong>
                  <br />• <b>Бесконечная прокрутка:</b> Новые посты подгружаются автоматически при
                  прокрутке вниз.
                  <br />• <b>Постраничная навигация:</b> Классическое переключение по номерам
                  страниц в ленте и избранном. При смене режима лента обновляется сразу.
                </div>
              </div>

              {/* Сортировка медиа */}
              <div className="settings-option settings-option--divided">
                <div className="settings-row settings-row--wrap">
                  <div className="settings-label-group">
                    <label className="settings-label" htmlFor="settingsSortSelect">
                      Сортировка медиа
                    </label>
                    <button className="info-btn" data-info="sort-mode" title="Инструкция">
                      i
                    </button>
                  </div>
                  <select id="settingsSortSelect" className="r34-select select-min-150">
                    <option value="new">Новое</option>
                    <option value="popular">Популярное</option>
                    <option value="likes">По лайкам...</option>
                    <option value="random">Случайное</option>
                  </select>
                </div>
                <div className="info-help-box r34-hidden" id="info-sort-mode">
                  <strong>Сортировка медиа:</strong>
                  <br />• <b>Новое:</b> Посты выводятся в порядке публикации — от самых свежих к старым.
                  <br />• <b>Популярное:</b> Сортирует результаты по рейтингу score от самых высокооценённых.
                  <br />• <b>По лайкам:</b> Отображает посты с рейтингом score выше выбранного порога (открывает поле настройки минимального score).
                  <br />• <b>Случайное:</b> Случайный порядок выдачи постов. Опция ниже позволяет совместить случайную выборку с минимальным порогом лайков.
                </div>
              </div>

              {/* Порог лайков */}
              <div id="settingsLikesGroup" className="settings-option settings-option--divided r34-hidden">
                <label className="settings-label">Минимальный score (лайки)</label>
                <input
                  id="settingsMinLikesInput"
                  type="number"
                  className="r34-input"
                  min={0}
                  defaultValue="0"
                />
              </div>

              {/* Совместить случайный поиск с лайками */}
              <div
                id="settingsCombineRandomLikesGroup"
                className="settings-option settings-option-row settings-option--divided"
              >
                <label
                  className="settings-label"
                  htmlFor="settingsCombineRandomLikesCheckbox"
                  title="Применять порог лайков (минимальный score) при случайном поиске"
                >
                  Совместить случайный поиск с лайками
                </label>
                <label className="r34-toggle-switch">
                  <input type="checkbox" id="settingsCombineRandomLikesCheckbox" />
                  <span className="r34-slider" />
                </label>
              </div>

              {/* Только GIF */}
              <div className="settings-option settings-option--divided">
                <div className="settings-row">
                  <div className="settings-label-group">
                    <label
                      className="settings-label"
                      htmlFor="settingsOnlyGifsCheckbox"
                      title="Показывать только анимации в формате GIF"
                    >
                      Только GIF
                    </label>
                    <button className="info-btn" data-info="only-gifs" title="Инструкция">
                      i
                    </button>
                  </div>
                  <label className="r34-toggle-switch">
                    <input type="checkbox" id="settingsOnlyGifsCheckbox" />
                    <span className="r34-slider" />
                  </label>
                </div>
                <div className="info-help-box r34-hidden" id="info-only-gifs">
                  Показывать только анимации в формате GIF. Лента перезагружается автоматически
                  сразу после переключения.
                  <br />
                  <br />
                  Фильтр добавляет в запрос gif -video, поэтому видео отсекаются ещё на стороне
                  Rule34, а редкие файлы других форматов дополнительно проверяются уже на клиенте.
                  Из-за этого счётчик результатов остаётся приблизительным («неточно»).
                  <br />
                  <br />
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                    <line x1="12" y1="9" x2="12" y2="13" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>{' '}
                  <strong>ОБРАТИТЕ ВНИМАНИЕ:</strong> В редких случаях часть GIF может отсеиваться,
                  если в посте указан тег video (обычно на Rule34 он ставится только для видео,
                  поэтому такое встречается крайне редко).
                </div>
              </div>

              {/* Фильтр мин. длительности видео */}
              <div className="settings-option settings-option--divided">
                <div className="settings-row">
                  <div className="settings-label-group">
                    <label
                      className="settings-label settings-label-sub"
                      htmlFor="settingsMinDurationEnabledCheckbox"
                    >
                      Фильтр мин. длительности видео
                    </label>
                    <button className="info-btn" data-info="duration" title="Инструкция">
                      i
                    </button>
                  </div>
                  <label className="r34-toggle-switch">
                    <input type="checkbox" id="settingsMinDurationEnabledCheckbox" />
                    <span className="r34-slider" />
                  </label>
                </div>

                <div id="settingsMinDurationContainer" className="settings-duration-container">
                  <div className="duration-label-row">
                    <span className="duration-label-text">Минимальное число секунд:</span>
                    <input
                      type="number"
                      id="settingsMinDurationInput"
                      className="r34-input-mini input-mini-num"
                      placeholder="0"
                      min={0}
                      max={3600}
                    />
                  </div>
                  <div className="duration-preset-row" id="durationPresetBtns">
                    <button
                      type="button"
                      className="duration-preset-btn"
                      data-val="10"
                      title="10 секунд"
                    >
                      10с
                    </button>
                    <button
                      type="button"
                      className="duration-preset-btn"
                      data-val="30"
                      title="30 секунд"
                    >
                      30с
                    </button>
                    <button
                      type="button"
                      className="duration-preset-btn"
                      data-val="60"
                      title="60 секунд"
                    >
                      1м
                    </button>
                    <button
                      type="button"
                      className="duration-preset-btn"
                      data-val="120"
                      title="120 секунд"
                    >
                      2м
                    </button>
                    <button
                      type="button"
                      className="duration-preset-btn"
                      data-val="300"
                      title="300 секунд"
                    >
                      5м
                    </button>
                  </div>
                </div>

                <div className="info-help-box r34-hidden" id="info-duration">
                  Фильтрует видеофайлы, оставляя только те, чья длительность не меньше указанного
                  числа секунд. Применяется сразу к загруженной ленте и ко всем новым результатам.
                  <br />
                  <br />
                  Фильтр работает на стороне клиента: неподходящие посты скрываются уже в галерее,
                  поэтому общее количество результатов не уменьшается. Когда фильтр включён, рядом
                  со счётчиком показывается пометка «неточно».
                  <br />
                  <br />
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                    <line x1="12" y1="9" x2="12" y2="13" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>{' '}
                  <strong>ОБРАТИТЕ ВНИМАНИЕ:</strong> Длительность определяется после чтения
                  метаданных видео в браузере, поэтому неподходящие ролики могут кратковременно
                  мелькать перед скрытием. В полноэкранном режиме короткие видео пропускаются
                  автоматически.
                </div>
              </div>

              {/* Поведение клика по тегу */}
              <div className="settings-option settings-option--divided-top">
                <div className="settings-row">
                  <div className="settings-label-group">
                    <label className="settings-label">Поведение клика по тегу</label>
                    <button
                      className="info-btn"
                      data-info="tag-click-behavior"
                      title="Инструкция"
                    >
                      i
                    </button>
                  </div>
                </div>
                <div className="info-help-box r34-hidden" id="info-tag-click-behavior">
                  Определяет, что происходит при нажатии на уже добавленный активный тег.
                  <br />
                  <br />
                  <b>Стандартное поведение</b>:
                  <br />
                  Клик по тегу делает его исключенным (с минусом), а повторный клик удаляет его
                  полностью.
                  <br />
                  <br />
                  <b>Быстрое удаление (Зажатие для искл.)</b>:
                  <br />
                  Клик по тегу сразу удаляет его полностью. Чтобы исключить тег (сделать
                  неактивным), зажмите его (long-press) на 0.5 сек. Работает как на смартфонах, так
                  и на ПК.
                  <br />
                  <br />
                  <b>Быстрое удаление (Двойной клик для искл.)</b>:
                  <br />
                  Клик по тегу сразу удаляет его полностью. Двойной клик по тегу переводит его в
                  исключенные.
                  <br />
                  <br />
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                    <line x1="12" y1="9" x2="12" y2="13" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>{' '}
                  <strong>Shift+клик</strong>: Перемещает тег из исключенных во включенные
                  (работает во всех режимах).
                  <br />
                  <br />
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>{' '}
                  <strong>Долгое нажатие (0.5 сек)</strong>: Перемещает тег только из исключенных
                  во включенные (работает на сенсорных экранах и ПК во всех режимах).
                </div>
                <select
                  id="settingsTagClickBehaviorSelect"
                  className="r34-select settings-select-spaced"
                >
                  <option value="default">Стандартное (Клик — исключить, повторный — удалить)</option>
                  <option value="longpress">Быстрое удаление (Клик — удалить, зажатие — исключить)</option>
                  <option value="dblclick">Быстрое удаление (Клик — удалить, 2х клик — исключить)</option>
                </select>
              </div>

              {/* Защита от длинных изображений */}
              <div className="settings-option">
                <div className="settings-row">
                  <div className="settings-label-group">
                    <label
                      className="settings-label"
                      htmlFor="settingsLongImageCheckbox"
                      title="Сворачивать слишком длинные изображения (манга) и добавлять кнопку развернуть"
                    >
                      Защита от длинных изображений
                    </label>
                    <button
                      className="info-btn"
                      data-info="long-image-protection"
                      title="Инструкция"
                    >
                      i
                    </button>
                  </div>
                  <label className="r34-toggle-switch">
                    <input type="checkbox" id="settingsLongImageCheckbox" defaultChecked />
                    <span className="r34-slider" />
                  </label>
                </div>
                <div className="info-help-box r34-hidden" id="info-long-image-protection">
                  Сворачивает очень длинные вертикальные изображения (например, мангу) в карточках
                  галереи. Если высота картинки больше ширины более чем в 2.8 раза, карточка
                  ограничивается высотой 400px, снизу появляется затемнение и кнопка «Развернуть».
                  Нажатие разворачивает изображение целиком; состояние запоминается для этого поста.
                  Если выключить, длинные изображения сразу показываются полностью и занимают много
                  места в ленте. На видео настройка не влияет. В многоколоночном режиме свёрнутые
                  длинные карточки также ограничены 400px.
                </div>
              </div>

              <div className="settings-section-title settings-section-title-spaced">
                <svg
                  className="section-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <polyline points="21 15 16 10 5 21" />
                </svg>
                <span>Отображение и качество</span>
              </div>

              {/* Количество колонок */}
              <div className="settings-option">
                <div className="settings-col-header">
                  <label className="settings-label">Количество колонок сетки</label>
                  <span
                    id="columnsOptWarning"
                    className="cols-opt-badge r34-hidden"
                    title="При 2 и более столбцах включена авто-оптимизация (отключены тяжелые эффекты и блуры для плавности)"
                  >
                    <svg
                      className="warn-icon"
                      viewBox="0 0 24 24"
                      width="14"
                      height="14"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                      <line x1="12" y1="9" x2="12" y2="13" />
                      <line x1="12" y1="17" x2="12.01" y2="17" />
                    </svg>{' '}
                    Включена оптимизация
                  </span>
                </div>
                <div className="columns-selector" id="settingsColumnsGroup">
                  <button className="col-btn" data-cols="1">
                    1
                  </button>
                  <button className="col-btn" data-cols="2">
                    2
                  </button>
                  <button className="col-btn" data-cols="3">
                    3
                  </button>
                  <button className="col-btn" data-cols="4">
                    4
                  </button>
                  <button className="col-btn" data-cols="5">
                    5
                  </button>
                </div>
                <div id="columnsOptNote" className="settings-opt-note r34-hidden">
                  <svg
                    className="warn-icon"
                    viewBox="0 0 24 24"
                    width="14"
                    height="14"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                    <line x1="12" y1="9" x2="12" y2="13" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>{' '}
                  <span>
                    При выборе 2 и более столбцов автоматически активируется режим оптимизации (для
                    плавности скролла отключены блуры, тяжелые тени и анимации предзагрузки), а
                    детали поста открываются в боковом инспекторе. Максимальное число колонок
                    зависит от ширины экрана.
                  </span>
                </div>
              </div>

              {/* Оригинальное качество */}
              <div className="settings-option settings-option--divided-top">
                <div className="settings-row">
                  <div className="settings-label-group">
                    <label
                      className="settings-label"
                      htmlFor="settingsHdCheckbox"
                      title="Загружать оригинальное качество для фото, GIF и видео вместо оптимизированных превью"
                    >
                      Оригинальное качество
                    </label>
                    <button className="info-btn" data-info="original-quality" title="Инструкция">
                      i
                    </button>
                  </div>
                  <label className="r34-toggle-switch">
                    <input type="checkbox" id="settingsHdCheckbox" />
                    <span className="r34-slider" />
                  </label>
                </div>
                <div className="info-help-box r34-hidden" id="info-original-quality">
                  <strong>Оригинальное качество:</strong>
                  <br />• При включении загружаются полноразмерные оригиналы (и отключается режим
                  «Экономия трафика»)
                  <br />• При выключении используются оптимизированные версии (sample_url) для
                  экономии трафика
                  <br />• Изменение применяется сразу — карточки в ленте автоматически
                  перезагружаются в новом качестве
                  <br />• <em>Важно:</em> Если у публикации нет сжатой версии, всегда загружается
                  оригинал
                </div>
              </div>

              {/* Экономия трафика */}
              <div className="settings-option settings-option--divided-top">
                <div className="settings-row">
                  <div className="settings-label-group">
                    <label
                      className="settings-label"
                      htmlFor="settingsSaveDataCheckbox"
                      title="Подгружать только легкое превью для экономии трафика"
                    >
                      Экономия трафика (только превью)
                    </label>
                    <button className="info-btn" data-info="save-data" title="Инструкция">
                      i
                    </button>
                  </div>
                  <label className="r34-toggle-switch">
                    <input type="checkbox" id="settingsSaveDataCheckbox" />
                    <span className="r34-slider" />
                  </label>
                </div>
                <div className="info-help-box r34-hidden" id="info-save-data">
                  В галерее и при просмотре медиа загружаются только лёгкие превью вместо оригиналов
                  и тяжёлых сэмплов. Автоматически отключает «Оригинальное качество» и сразу
                  обновляет видимые карточки.
                </div>
              </div>
            </div>
  );
});
