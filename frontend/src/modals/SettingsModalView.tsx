import React from 'react';

const SETTINGS_PREVIEW_TEMPLATE_HTML = `
<div class="preview-mini-header">
  <div id="previewLogoContainer" class="preview-logo">
    <span class="preview-logo-accent">Rule34</span>
    <span class="preview-logo-white">Gallery</span>
  </div>
  <div class="preview-mode-tabs">
    <span class="preview-mode-tab preview-mode-tab--active">Галерея</span>
    <span class="preview-mode-tab">Избранное</span>
  </div>
</div>

<div class="preview-search">
  <div class="preview-search-bar">
    <div class="preview-search-tags">
      <span class="preview-chip">anime <span class="preview-chip-x"><svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></span></span>
      <span class="preview-chip">solo <span class="preview-chip-x"><svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></span></span>
    </div>
    <div class="preview-search-actions">
      <svg class="preview-gear-icon" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.5)" stroke-width="2.5"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
      <span class="preview-search-btn">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4"><circle cx="11" cy="11" r="8"></circle><line x1="17" y1="17" x2="22" y2="22"></line></svg>
      </span>
    </div>
  </div>
  <div class="preview-results-note">Найдено 5,204 публикации • Страница 1 из 104</div>
</div>

<div id="settingsPreviewGrid">

  <div class="preview-card">
    <div class="preview-media preview-media--warm preview-media--h100">
      <svg class="preview-media-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
      <span class="preview-gif-badge">GIF</span>
    </div>
    <div class="preview-info">
      <div class="preview-title">Illustration #5240</div>
      <div class="preview-tags-container">
        <span class="preview-tag preview-tag--accent">girl</span>
        <span class="preview-tag">solo</span>
      </div>
    </div>
  </div>

  <div class="preview-card">
    <div class="preview-media preview-media--cool preview-media--h140">
      <svg class="preview-media-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
    </div>
    <div class="preview-info">
      <div class="preview-title">High Quality Render</div>
      <div class="preview-tags-container">
        <span class="preview-tag preview-tag--accent preview-tag--cyan-bg">cute</span>
        <span class="preview-tag">high_res</span>
      </div>
    </div>
  </div>

  <div class="preview-card">
    <div class="preview-media preview-media--green preview-media--h110">
      <div class="preview-sound-indicator">
        <svg id="previewSoundIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
          <path id="previewSoundWaves" d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path>
        </svg>
      </div>
      <div class="preview-play-btn">
        <svg viewBox="0 0 72 72"><polygon points="24,18 52,36 24,54" fill="#fff"></polygon></svg>
      </div>
      <div class="preview-player-bar">
        <div class="preview-player-progress">
          <div class="preview-player-fill"></div>
        </div>
        <div class="preview-volume-group">
          <svg class="preview-volume-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
          <div class="preview-volume-track">
            <div id="previewVolumeBar"></div>
          </div>
        </div>
      </div>
    </div>
    <div class="preview-info">
      <div class="preview-title">Active Video Player</div>
      <div class="preview-tags-container">
        <span class="preview-tag preview-tag--accent preview-tag--green-bg">video</span>
        <span class="preview-tag">smooth</span>
      </div>
    </div>
  </div>

  <div class="preview-card">
    <div class="preview-media preview-media--gold preview-media--h90">
      <svg class="preview-media-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
    </div>
    <div class="preview-info">
      <div class="preview-title">Landscape Preview</div>
      <div class="preview-tags-container">
        <span class="preview-tag preview-tag--accent">scenery</span>
      </div>
    </div>
  </div>

</div>
`;

export const SettingsModalView = React.memo(function SettingsModalView() {
  return (
    <div
      id="settings-modal"
      className="settings-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settingsModalTitle"
    >
      <div className="settings-modal-card">
        <div className="settings-modal-header">
          <div className="settings-title-group">
            <h2 id="settingsModalTitle">Настройки</h2>
            <button
              id="openTutorialBtn"
              type="button"
              className="tutorial-badge-btn"
              title="Открыть инструктаж по поиску и управлению"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
              <span>Инструктаж</span>
            </button>
          </div>
          <div className="settings-header-actions">
            <button
              id="settings-close-btn"
              type="button"
              className="settings-close-btn"
              aria-label="Закрыть настройки"
            >
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Компактная строка поиска по настройкам */}
        <div className="settings-search-bar">
          <div className="settings-search-input-wrap">
            <svg
              className="settings-search-icon"
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              id="settingsSearchInput"
              type="search"
              className="settings-search-input"
              placeholder="Поиск по настройкам..."
              autoComplete="off"
              aria-label="Поиск по настройкам"
            />
            <button
              id="settingsSearchClearBtn"
              type="button"
              className="settings-search-clear"
              title="Очистить поиск"
              aria-label="Очистить поиск"
              hidden
            >
              <svg
                viewBox="0 0 24 24"
                width="14"
                height="14"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        <div className="settings-shell">
          {/* Категории: боковое меню на ПК / горизонтальные табы на телефоне */}
          <nav className="settings-tabs" role="tablist" aria-label="Разделы настроек">
            <button
              id="settings-tab-search"
              type="button"
              role="tab"
              aria-selected="true"
              aria-controls="settings-pane-search"
              tabIndex={0}
              data-pane="settings-pane-search"
              className="settings-tab-btn active"
            >
              <svg
                className="settings-tab-icon"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <span>Поиск и лента</span>
            </button>
            <button
              id="settings-tab-player"
              type="button"
              role="tab"
              aria-selected="false"
              aria-controls="settings-pane-player"
              tabIndex={-1}
              data-pane="settings-pane-player"
              className="settings-tab-btn"
            >
              <svg
                className="settings-tab-icon"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
              <span>Плеер и экран</span>
            </button>
            <button
              id="settings-tab-appearance"
              type="button"
              role="tab"
              aria-selected="false"
              aria-controls="settings-pane-appearance"
              tabIndex={-1}
              data-pane="settings-pane-appearance"
              className="settings-tab-btn"
            >
              <svg
                className="settings-tab-icon"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.48-9-10-9z" />
                <circle cx="6.5" cy="11.5" r="1.5" />
                <circle cx="9.5" cy="7.5" r="1.5" />
                <circle cx="14.5" cy="7.5" r="1.5" />
                <circle cx="17.5" cy="11.5" r="1.5" />
              </svg>
              <span>Оформление</span>
            </button>
            <button
              id="settings-tab-css"
              type="button"
              role="tab"
              aria-selected="false"
              aria-controls="settings-pane-css"
              tabIndex={-1}
              data-pane="settings-pane-css"
              className="settings-tab-btn"
            >
              <svg
                className="settings-tab-icon"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="16 18 22 12 16 6" />
                <polyline points="8 6 2 12 8 18" />
              </svg>
              <span>CSS-редактор</span>
            </button>
            <button
              id="settings-tab-system"
              type="button"
              role="tab"
              aria-selected="false"
              aria-controls="settings-pane-system"
              tabIndex={-1}
              data-pane="settings-pane-system"
              className="settings-tab-btn"
            >
              <svg
                className="settings-tab-icon"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
              </svg>
              <span>Система и отладка</span>
            </button>
          </nav>

          <div className="settings-modal-body" id="settingsModalBody">
            <div id="settingsSearchEmpty" className="settings-search-empty" hidden>
              Ничего не найдено
            </div>

            {/* ═══ КАТЕГОРИЯ 1: ПОИСК И ЛЕНТА ═══ */}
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
                      !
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
                      !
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
                      !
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
                      !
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
                      !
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
                      !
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
                      !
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
                      !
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
            {/* ═══ /settings-pane-search ═══ */}

            {/* ═══ КАТЕГОРИЯ 2: ПЛЕЕР И ЭКРАН ═══ */}
            <div
              id="settings-pane-player"
              className="settings-tab-pane r34-hidden"
              role="tabpanel"
              aria-labelledby="settings-tab-player"
              data-category-label="Плеер и экран"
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
                  <polygon points="5 3 19 12 5 21 5 3" />
                </svg>
                <span>Воспроизведение и Слайд-шоу</span>
              </div>

              {/* Бесконечный повтор видео */}
              <div className="settings-option">
                <div className="settings-row">
                  <div className="settings-label-group">
                    <label className="settings-label">Бесконечный повтор видео</label>
                    <button className="info-btn" data-info="video-loop" title="Инструкция">
                      !
                    </button>
                  </div>
                  <label className="r34-toggle-switch">
                    <input type="checkbox" id="settingsVideoLoopCheckbox" defaultChecked />
                    <span className="r34-slider" />
                  </label>
                </div>
                <div className="info-help-box r34-hidden" id="info-video-loop">
                  Управляет циклическим повтором видеофайлов в ленте. В полноэкранном режиме повтор
                  работает только если выключено «Автопролистывание видео» (иначе после окончания
                  ролик сразу переключится на следующий).
                </div>
              </div>

              {/* Начальный уровень громкости */}
              <div className="settings-option settings-option--divided-top">
                <div className="settings-row">
                  <div className="settings-label-group">
                    <label className="settings-label">Начальный уровень громкости</label>
                    <button className="info-btn" data-info="default-volume" title="Инструкция">
                      !
                    </button>
                  </div>
                  <div className="settings-control-group">
                    <input
                      type="number"
                      id="settingsDefaultVolumeManual"
                      className="r34-input-mini input-mini-num"
                      min={0}
                      max={100}
                    />
                    <span id="settingsDefaultVolumeValue" className="settings-value">
                      50%
                    </span>
                  </div>
                </div>
                <div className="info-help-box r34-hidden" id="info-default-volume">
                  Задает стандартную громкость воспроизведения во всех плеерах (0%-100%).
                </div>
                <input
                  id="settingsDefaultVolumeInput"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  defaultValue="50"
                  className="r34-range r34-range-gradient settings-range"
                />
              </div>

              {/* Автопролистывание фото */}
              <div className="settings-option settings-option-row settings-option--divided-top">
                <label
                  className="settings-label"
                  title="Автоматически переключать изображения в полноэкранном режиме"
                >
                  Автопролистывание изображений
                </label>
                <label className="r34-toggle-switch">
                  <input type="checkbox" id="settingsAutoSlideCheckbox" defaultChecked />
                  <span className="r34-slider" />
                </label>
              </div>

              {/* Автопролистывание видео */}
              <div className="settings-option settings-option-row settings-option--divided-top">
                <label
                  className="settings-label"
                  title="Автоматически переключать видео в полноэкранном режиме по окончании воспроизведения"
                >
                  Автопролистывание видео
                </label>
                <label className="r34-toggle-switch">
                  <input type="checkbox" id="settingsAutoVideoSlideCheckbox" defaultChecked />
                  <span className="r34-slider" />
                </label>
              </div>

              {/* Интервал автопролистывания */}
              <div className="settings-option settings-option--divided-top">
                <div className="settings-row">
                  <div className="settings-label-group">
                    <label className="settings-label settings-label-sub">
                      Интервал автопролистывания (сек)
                    </label>
                    <button className="info-btn" data-info="autoslide" title="Инструкция">
                      !
                    </button>
                  </div>
                  <input
                    type="number"
                    id="settingsAutoSlideInterval"
                    className="r34-input-mini input-mini-num"
                    placeholder="5"
                    min={1}
                    max={60}
                  />
                </div>
                <div className="info-help-box r34-hidden" id="info-autoslide">
                  Указывает время показа одного изображения или GIF (в секундах) при включённом
                  «Автопролистывании изображений» в полноэкранном режиме. Видео при включённом
                  «Автопролистывании видео» переключается сразу после завершения.
                </div>
              </div>

              {/* SAFE SCREEN */}
              <div id="safeScreenSettingsBlock" className="safe-screen-settings-wrapper">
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
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  <span className="safe-screen-title-text">
                    Safe Screen (Экран безопасности){' '}
                    <span className="pc-only-badge">(только для ПК)</span>
                  </span>
                </div>

                <div className="safe-screen-mobile-note">
                  Экран безопасности срабатывает по горячей клавише, поэтому доступен только на
                  компьютере. Откройте настройки с ПК, чтобы задать комбинацию и загрузить
                  файлы-заглушки.
                </div>

                <div className="settings-option safe-screen-pc-only">
                  <div className="settings-row settings-row--wrap safe-screen-row">
                    <div className="settings-label-group safe-screen-label-group">
                      <label className="settings-label">Быстрый вызов (Горячая клавиша)</label>
                      <div className="safe-screen-hint">
                        <span>Текущая комбинация:</span>
                        <kbd id="safeScreenHotkeyDisplay" className="safe-screen-hotkey">
                          Alt + S
                        </kbd>
                      </div>
                    </div>
                    <div className="safe-screen-actions">
                      <button id="safeScreenChangeHotkeyBtn" className="r34-btn-secondary">
                        Изменить клавишу
                      </button>
                      <button id="safeScreenTestBtn" className="r34-btn-secondary">
                        Проверить
                      </button>
                    </div>
                  </div>

                  <div className="safe-screen-files-block">
                    <div className="safe-screen-files-head">
                      <label className="settings-label safe-screen-files-label">
                        Файлы в папке safe_screen:
                      </label>
                      <div className="safe-screen-upload-group">
                        <input
                          type="file"
                          id="safeScreenFileInput"
                          multiple
                          accept="image/*,video/*"
                          hidden
                        />
                        <button
                          id="safeScreenUploadBtn"
                          className="r34-btn-secondary safe-screen-upload-btn"
                        >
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
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="17 8 12 3 7 8" />
                            <line x1="12" y1="3" x2="12" y2="15" />
                          </svg>{' '}
                          Загрузить файлы
                        </button>
                        <span
                          id="safeScreenUploadStatus"
                          className="safe-screen-upload-status"
                        />
                      </div>
                    </div>

                    <div id="safeScreenFileList" className="safe-screen-file-list">
                      <div className="safe-screen-empty">Загрузка списка файлов...</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            {/* ═══ /settings-pane-player ═══ */}

            {/* ═══ КАТЕГОРИЯ 3: ОФОРМЛЕНИЕ (СПЛИТ С ЖИВЫМ ПРЕВЬЮ) ═══ */}
            <div
              id="settings-pane-appearance"
              className="settings-tab-pane r34-hidden"
              role="tabpanel"
              aria-labelledby="settings-tab-appearance"
              data-category-label="Оформление"
            >
              <div className="advanced-settings-layout">
                {/* Превью: справа на ПК, сворачиваемая плашка сверху на мобильных */}
                <div className="advanced-preview-col" id="appearancePreviewCol">
                  <div className="mobile-preview-sticky-bar">
                    <button
                      type="button"
                      id="mobilePreviewToggleBtn"
                      className="mobile-preview-toggle-btn"
                      aria-expanded="false"
                      aria-controls="settingsPreviewWrapper"
                    >
                      <span className="preview-toolbar-dot" />
                      <span className="mobile-preview-title">Предпросмотр</span>
                      <span className="mobile-preview-toggle-state" id="mobilePreviewToggleState">
                        Показать превью
                      </span>
                      <svg
                        className="mobile-preview-chevron"
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      id="mobilePreviewFullscreenBtn"
                      className="mobile-preview-fullscreen-btn"
                      title="Во весь экран"
                      aria-label="Во весь экран"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="15"
                        height="15"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M8 3H5a2 2 0 0 0-2 2v3" />
                        <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
                        <path d="M3 16v3a2 2 0 0 0 2 2h3" />
                        <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
                      </svg>
                    </button>
                  </div>

                  <div className="settings-option preview-wrapper" id="settingsPreviewWrapper">
                    <div className="preview-toolbar">
                      <label className="settings-label preview-toolbar-label">
                        <span className="preview-toolbar-dot" />
                        Живой предпросмотр (Мини-сайт)
                      </label>
                      <div className="preview-toolbar-actions">
                        <button
                          id="settingsDemoScrollBtn"
                          type="button"
                          className="r34-btn-secondary preview-scroll-btn"
                        >
                          <svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor">
                            <polygon points="5 3 19 12 5 21" />
                          </svg>
                          <span>Авто-скролл</span>
                        </button>
                        <button
                          id="settingsPreviewExpandBtn"
                          type="button"
                          className="r34-btn-secondary preview-scroll-btn"
                          title="Развернуть предпросмотр на весь экран"
                        >
                          <svg
                            viewBox="0 0 24 24"
                            width="10"
                            height="10"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M8 3H5a2 2 0 0 0-2 2v3" />
                            <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
                            <path d="M3 16v3a2 2 0 0 0 2 2h3" />
                            <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
                          </svg>
                          <span>Во весь экран</span>
                        </button>
                      </div>
                    </div>
                    <button
                      id="settingsPreviewCloseBtn"
                      type="button"
                      className="preview-fullscreen-close"
                      title="Свернуть предпросмотр"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="18"
                        height="18"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                      </svg>
                    </button>

                    <div className="mock-browser-frame">
                      <div className="mock-browser-bar">
                        <div className="mock-window-dots">
                          <span className="mock-dot mock-dot--red" />
                          <span className="mock-dot mock-dot--yellow" />
                          <span className="mock-dot mock-dot--green" />
                        </div>
                        <div className="mock-address-bar">
                          <svg
                            className="mock-lock-icon"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                          >
                            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                          </svg>
                          <span>rule34-gallery.app/results</span>
                        </div>
                        <span className="mock-tab-badge">PREVIEW</span>
                      </div>

                      <div id="settingsPreviewArea" className="settings-preview-area">
                        <template
                          id="settingsPreviewTemplate"
                          dangerouslySetInnerHTML={{ __html: SETTINGS_PREVIEW_TEMPLATE_HTML }}
                        />
                      </div>
                    </div>

                    <div className="preview-note">
                      <svg
                        className="preview-note-icon"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 3l1.9 5.7 5.7 1.9-5.7 1.9L12 18.2l-1.9-5.7L4.4 10.6l5.7-1.9L12 3z" />
                        <path d="M19 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2z" />
                      </svg>
                      <span>
                        <b>Интерактивность:</b> Этот мини-сайт полностью реагирует на скругление,
                        зазоры, ширину колонок, прозрачность и размытие карточек, шрифт и громкость
                        в режиме реального времени! Hover-эффекты также поддерживаются!
                      </span>
                    </div>
                  </div>
                </div>

                {/* Колонка опций Оформления */}
                <div className="advanced-options-col">
                  {/* СЕКЦИЯ 1: ВНЕШНИЙ ВИД И ТЕМА */}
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
                      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.48-9-10-9z" />
                      <circle cx="6.5" cy="11.5" r="1.5" />
                      <circle cx="9.5" cy="7.5" r="1.5" />
                      <circle cx="14.5" cy="7.5" r="1.5" />
                      <circle cx="17.5" cy="11.5" r="1.5" />
                    </svg>
                    <span>Внешний вид и Тема</span>
                  </div>

                  {/* Свой логотип */}
                  <div className="settings-option settings-option--divided">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">Свой логотип (Заголовок)</label>
                        <button className="info-btn" data-info="custom-logo" title="Инструкция">
                          !
                        </button>
                      </div>
                      <input
                        type="text"
                        id="settingsCustomLogoInput"
                        className="r34-input-mini input-mini-text"
                        placeholder="Rule34 Gallery"
                      />
                    </div>
                    <div className="info-help-box r34-hidden" id="info-custom-logo">
                      Позволяет заменить стандартный текстовый логотип &quot;Rule34 Gallery&quot; в
                      шапке сайта на ваше собственное название. Оставьте пустым, чтобы вернуть
                      стандартный логотип.
                    </div>
                  </div>

                  {/* Акцентный цвет */}
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">Акцентный цвет сайта</label>
                        <button className="info-btn" data-info="accent" title="Инструкция">
                          !
                        </button>
                      </div>
                      <div className="settings-control-group">
                        <input
                          type="color"
                          id="settingsAccentColorPicker"
                          className="color-picker"
                          title="Выбрать на палитре"
                        />
                        <input
                          type="text"
                          id="settingsAccentManual"
                          className="r34-input-mini input-mini-hex"
                          placeholder="#ff3b6b"
                        />
                      </div>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-accent">
                      Устанавливает акцентную палитру интерфейса: основной цвет, парный цвет
                      градиентов и неоновое свечение. Всё применяется к кнопкам, активным
                      индикаторам, тегам, заголовку и подсветке элементов.
                      <br />
                      <br />
                      <b>Как настроить:</b>
                      <br />- Вы можете быстро выбрать один из готовых пресетов цветов, кликнув на
                      кружки ниже.
                      <br />- Вы можете нажать на квадратный индикатор цвета справа, чтобы открыть
                      системную палитру.
                      <br />- Вы можете ввести свой шестнадцатеричный код цвета вручную в поле
                      справа (например: <code>#39ff14</code> или <code>#ff00ff</code>).
                      <br />
                      <br />
                      <b>Как это работает:</b>
                      <br />
                      Выбор акцента задаёт всю палитру сразу, как готовый пресет: основной цвет,
                      парный цвет градиентов, цвет свечения и фон страницы. Если в «Фоне
                      интерфейса» выбрана базовая тема, она будет пересобрана от нового акцента.
                      Свой собственный фон (картинка, градиент, цвет) акцент не трогает — выберите
                      его после акцента.
                      <br />
                      <br />
                      Этот же акцент используют пресеты в редакторе CSS-переменных, поэтому выбор
                      всегда синхронизирован, а настройки больше не перекрывают друг друга.
                    </div>
                    <div id="settingsThemeColors" className="theme-color-row">
                      <button
                        className="theme-color-dot active"
                        data-color="pink"
                        title="Hot Pink"
                      />
                      <button className="theme-color-dot" data-color="cyan" title="Cyber Blue" />
                      <button className="theme-color-dot" data-color="green" title="Neon Green" />
                      <button
                        className="theme-color-dot"
                        data-color="purple"
                        title="Velvet Purple"
                      />
                      <button className="theme-color-dot" data-color="gold" title="Sun Gold" />
                    </div>
                  </div>

                  {/* Фон интерфейса */}
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">Фон интерфейса</label>
                        <button className="info-btn" data-info="bg" title="Инструкция">
                          !
                        </button>
                      </div>
                      <input
                        type="text"
                        id="settingsBgManual"
                        className="r34-input-mini input-mini-text"
                        placeholder="solid #000"
                      />
                    </div>
                    <div className="info-help-box r34-hidden" id="info-bg">
                      Определяет общий фон страницы галереи и модальных окон.
                      <br />
                      <br />
                      <b>Как настроить:</b>
                      <br />
                      Вы можете выбрать готовую тему из выпадающего списка ниже. <br />
                      Или ввести в поле ввода справа собственное CSS значение для свойства
                      background. Например:
                      <br />- Сплошной цвет: <code>#050505</code> или <code>rgb(10,10,10)</code>
                      <br />- Градиент: <code>linear-gradient(to bottom, #111, #000)</code>
                      <br />- Изображение по ссылке:{' '}
                      <code>url(https://example.com/bg.jpg)</code>
                    </div>
                    <select id="settingsBgSelect" className="r34-select settings-select-spaced">
                      <option value="auto">Под акцент (авто)</option>
                      <option value="midnight">Полночь (Темно-фиолетовый)</option>
                      <option value="obsidian">Обсидиан (Чистый черный)</option>
                      <option value="forest">Лесной (Темно-зеленый)</option>
                      <option value="indigo">Индиго (Космический синий)</option>
                    </select>
                  </div>

                  {/* Стиль шапки поиска */}
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">Стиль шапки поиска</label>
                        <button className="info-btn" data-info="header-style" title="Инструкция">
                          !
                        </button>
                      </div>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-header-style">
                      Определяет внешний вид верхней поисковой панели. <br />
                      <br />
                      <b>Полупрозрачное стекло</b>: Размытие заднего фона с эффектом матового
                      стекла.
                      <br />
                      <b>Сплошной темный</b>: Обычный сплошной глубокий темный цвет.
                      <br />
                      <b>Полностью прозрачный</b>: Шапка сливается с основным фоном сайта.
                      <br />
                      <b>В цвет акцента</b>: Фирменный цвет выбранного вами акцента.
                    </div>
                    <select
                      id="settingsHeaderStyleSelect"
                      className="r34-select settings-select-spaced"
                    >
                      <option value="glass">Полупрозрачное стекло (Glassmorphic)</option>
                      <option value="dark">Сплошной темный (Solid Dark)</option>
                      <option value="transparent">Полностью прозрачный (Transparent)</option>
                      <option value="accent">В цвет акцента (Accent Color)</option>
                    </select>
                  </div>

                  {/* Поведение шапки при прокрутке */}
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label
                          className="settings-label"
                          htmlFor="settingsHeaderBehaviorSelect"
                        >
                          Шапка при прокрутке
                        </label>
                        <button
                          className="info-btn"
                          data-info="header-behavior"
                          title="Инструкция"
                        >
                          !
                        </button>
                      </div>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-header-behavior">
                      Определяет, как поисковая панель ведёт себя при прокрутке ленты. Работает
                      одинаково в браузере и в приложении.
                      <br />
                      <br />
                      <b>Умная</b> — панель прячется при прокрутке вниз и возвращается при прокрутке
                      вверх. В свёрнутом виде остаётся узкая полоска с лупой и активными тегами.
                      Порог раскрытия и защита от инерции настраиваются ниже.
                      <br />
                      <b>Только по нажатию</b> — панель не раскрывается сама при прокрутке вверх.
                      Внизу остаётся полоска, а полный блок открывается тапом по ней. Удобно, если
                      случайное движение пальца не должно разворачивать поиск.
                      <br />
                      <b>Всегда компактная</b> — сверху всегда закреплена одна строка поиска без
                      списка активных тегов. Полный блок с тегами открывается и сворачивается
                      кнопкой с воронкой (фильтры) справа от поля ввода. Панель не прячется при
                      прокрутке.
                      <br />
                      <b>Всегда открыта</b> — полная панель поиска видна всё время и не уезжает при
                      прокрутке вниз.
                      <br />
                      <br />
                      <b>Порог раскрытия при скролле вверх</b> — сколько пикселей нужно проскроллить
                      вверх, чтобы панель вернулась. «Авто» использует 24px на компьютере и 60px на
                      телефоне. Чем больше значение, тем реже панель будет раскрываться случайно.
                      <br />
                      <b>Раскрывать только пальцем (без инерции)</b> — на телефоне панель
                      раскрывается, только пока палец ведёт по экрану вверх. Инерционный докрут
                      после свайпа её не открывает.
                      <br />
                      <b>Двухступенчатое раскрытие</b> — сначала показывается только компактная
                      строка поиска, а полный блок с активными тегами открывается кнопкой фильтров.
                      Уменьшает резкий скачок шапки на телефоне.
                    </div>
                    <select
                      id="settingsHeaderBehaviorSelect"
                      className="r34-select settings-select-spaced"
                    >
                      <option value="smart">Умная (скрывается вниз, раскрывается вверх)</option>
                      <option value="tap">Только по нажатию</option>
                      <option value="compact">Всегда компактная</option>
                      <option value="always">Всегда открыта</option>
                    </select>
                  </div>

                  {/* Порог раскрытия при скролле вверх */}
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label
                          className="settings-label"
                          htmlFor="settingsHeaderRevealSelect"
                        >
                          Порог раскрытия при скролле вверх
                        </label>
                        <button
                          className="info-btn"
                          data-info="header-reveal"
                          title="Инструкция"
                        >
                          !
                        </button>
                      </div>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-header-reveal">
                      Сколько пикселей нужно проскроллить вверх, чтобы панель поиска вернулась.
                      «Авто» — 24px на компьютере и 60px на телефоне. «Чувствительный» раскрывает
                      панель почти сразу, «Средний» требует заметного движения, «Осторожный» —
                      самого большого. Настройка действует в режиме «Умная».
                    </div>
                    <select
                      id="settingsHeaderRevealSelect"
                      className="r34-select settings-select-spaced"
                    >
                      <option value="auto">Авто (24px ПК / 60px телефон)</option>
                      <option value="small">Чувствительный (16px)</option>
                      <option value="medium">Средний (60px)</option>
                      <option value="large">Осторожный (120px)</option>
                    </select>
                  </div>

                  {/* Раскрывать только пальцем, без инерции */}
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label
                          className="settings-label"
                          htmlFor="settingsHeaderTouchOnlyCheckbox"
                        >
                          Раскрывать только пальцем (без инерции)
                        </label>
                        <button
                          className="info-btn"
                          data-info="header-touch-only"
                          title="Инструкция"
                        >
                          !
                        </button>
                      </div>
                      <label className="r34-toggle-switch">
                        <input type="checkbox" id="settingsHeaderTouchOnlyCheckbox" />
                        <span className="r34-slider" />
                      </label>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-header-touch-only">
                      На телефоне панель раскрывается только пока палец ведёт по экрану вверх.
                      Инерционный докрут после отпускания пальца её не открывает — это убирает
                      случайные раскрытия при чтении ленты. На компьютере настройка ни на что не
                      влияет. Действует в режиме «Умная».
                    </div>
                  </div>

                  {/* Двухступенчатое раскрытие */}
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label
                          className="settings-label"
                          htmlFor="settingsHeaderTwoStepCheckbox"
                        >
                          Двухступенчатое раскрытие
                        </label>
                        <button
                          className="info-btn"
                          data-info="header-two-step"
                          title="Инструкция"
                        >
                          !
                        </button>
                      </div>
                      <label className="r34-toggle-switch">
                        <input type="checkbox" id="settingsHeaderTwoStepCheckbox" />
                        <span className="r34-slider" />
                      </label>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-header-two-step">
                      Сначала показывается только компактная строка поиска, а полный блок с
                      активными тегами открывается кнопкой с воронкой (фильтры). Так шапка не
                      занимает сразу весь экран. Действует в режимах «Умная» и «Только по нажатию».
                    </div>
                  </div>

                  {/* Шрифт интерфейса */}
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">Шрифт интерфейса</label>
                        <button className="info-btn" data-info="font" title="Инструкция">
                          !
                        </button>
                      </div>
                      <input
                        type="text"
                        id="settingsFontManual"
                        className="r34-input-mini input-mini-text"
                        placeholder="Arial"
                      />
                    </div>
                    <div className="info-help-box r34-hidden" id="info-font">
                      Изменяет шрифт всех текстовых элементов интерфейса галереи.
                      <br />
                      <br />
                      <b>Как настроить:</b>
                      <br />- Вы можете выбрать один из специально подобранных стилей шрифта из
                      списка ниже.
                      <br />- Вы можете ввести точное название любого шрифта, установленного на
                      вашем устройстве, в поле ввода справа. Введите название (например:{' '}
                      <code>Arial</code>, <code>Tahoma</code>, <code>Times New Roman</code>,{' '}
                      <code>Courier New</code>) и шрифт мгновенно применится.
                    </div>
                    <select id="settingsFontSelect" className="r34-select settings-select-spaced">
                      <option value="sans">Inter (Классический без засечек)</option>
                      <option value="mono">JetBrains Mono (Технический моноширинный)</option>
                      <option value="rounded">Comfortaa / System Rounded (Округлый)</option>
                    </select>
                  </div>

                  {/* Базовый масштаб шрифта */}
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">Базовый масштаб шрифта</label>
                        <button className="info-btn" data-info="base-font" title="Инструкция">
                          !
                        </button>
                      </div>
                      <div className="settings-control-group">
                        <input
                          type="number"
                          id="settingsBaseFontManual"
                          className="r34-input-mini input-mini-num"
                          min={12}
                          max={24}
                        />
                        <span id="settingsBaseFontValue" className="settings-value">
                          16px
                        </span>
                      </div>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-base-font">
                      Задает глобальный размер шрифта на веб-сайте. Изменение этого параметра
                      масштабирует все надписи, размеры кнопок, подписи к тегам и описания.
                      Стандартный размер — 16px. Можно установить от 12px до 24px.
                    </div>
                    <input
                      id="settingsBaseFontInput"
                      type="range"
                      min={12}
                      max={24}
                      step={1}
                      defaultValue="16"
                      className="r34-range r34-range-gradient settings-range"
                    />
                  </div>

                  {/* СЕКЦИЯ 2: СЕТКА И РАЗМЕРЫ */}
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
                      <rect x="3" y="3" width="7" height="7" />
                      <rect x="14" y="3" width="7" height="7" />
                      <rect x="14" y="14" width="7" height="7" />
                      <rect x="3" y="14" width="7" height="7" />
                    </svg>
                    <span>Параметры сетки и размеры</span>
                  </div>

                  {/* Расстояние между карточками */}
                  <div className="settings-option settings-option--divided">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">Расстояние между карточками (Gap)</label>
                        <button className="info-btn" data-info="gap" title="Инструкция">
                          !
                        </button>
                      </div>
                      <div className="settings-control-group">
                        <input
                          type="number"
                          id="settingsGapManual"
                          className="r34-input-mini input-mini-num"
                          min={0}
                          max={80}
                        />
                        <span id="settingsGapValue" className="settings-value">
                          24px
                        </span>
                      </div>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-gap">
                      Увеличивает или уменьшает зазоры в сетке медиа-карточек. Стандартное значение
                      — 24px. Ползунок задаёт от 4 до 40px, а вручную можно ввести от 0 до 80px.
                    </div>
                    <input
                      id="settingsGapInput"
                      type="range"
                      min={4}
                      max={40}
                      step={2}
                      defaultValue="24"
                      className="r34-range r34-range-gradient settings-range"
                    />
                  </div>

                  {/* Минимальный размер карточки */}
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">Минимальный размер карточки</label>
                        <button className="info-btn" data-info="colwidth" title="Инструкция">
                          !
                        </button>
                      </div>
                      <div className="settings-control-group">
                        <input
                          type="number"
                          id="settingsColWidthManual"
                          className="r34-input-mini input-mini-num"
                          min={100}
                          max={600}
                        />
                        <span id="settingsColWidthValue" className="settings-value">
                          300px
                        </span>
                      </div>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-colwidth">
                      Регулирует плотность сетки. Чем меньше минимальный размер одной карточки, тем
                      больше элементов поместится в один горизонтальный ряд на экране (от 100 до
                      600px).
                    </div>
                    <input
                      id="settingsColWidthInput"
                      type="range"
                      min={100}
                      max={600}
                      step={10}
                      defaultValue="300"
                      className="r34-range r34-range-gradient settings-range"
                    />
                  </div>

                  {/* Принудительные размеры */}
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">Принудительная ширина (px)</label>
                        <button className="info-btn" data-info="forced-size" title="Инструкция">
                          !
                        </button>
                      </div>
                      <input
                        type="number"
                        id="settingsForcedWidth"
                        className="r34-input-mini input-mini-md"
                        placeholder="Авто"
                        min={50}
                        max={2000}
                      />
                    </div>
                    <div className="info-help-box r34-hidden" id="info-forced-size">
                      Фиксирует размеры медиа. Оставьте поля пустыми для автоматического расчёта.
                      При задании размеров снимаются внутренние ограничения на максимальную ширину
                      карточек.
                    </div>
                    <div className="settings-row settings-row-spaced">
                      <label className="settings-label">Принудительная высота (px)</label>
                      <input
                        type="number"
                        id="settingsForcedHeight"
                        className="r34-input-mini input-mini-md"
                        placeholder="Авто"
                        min={50}
                        max={2000}
                      />
                    </div>
                  </div>

                  {/* СЕКЦИЯ 3: СТИЛИЗАЦИЯ И ЭФФЕКТЫ КАРТОЧЕК */}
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
                      <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
                    </svg>
                    <span>Стилизация и эффекты карточек</span>
                  </div>

                  {/* Скругление карточек */}
                  <div className="settings-option settings-option--divided">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">Скругление карточек</label>
                        <button className="info-btn" data-info="radius" title="Инструкция">
                          !
                        </button>
                      </div>
                      <div className="settings-control-group">
                        <input
                          type="number"
                          id="settingsRadiusManual"
                          className="r34-input-mini input-mini-num"
                          min={0}
                          max={60}
                        />
                        <span id="settingsRadiusValue" className="settings-value">
                          20px
                        </span>
                      </div>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-radius">
                      Управляет радиусом скругления углов карточек в результатах поиска. 0px —
                      острые углы. Стандартное значение — 20px. Вы можете ввести любое значение от 0
                      до 60px.
                    </div>
                    <input
                      id="settingsRadiusInput"
                      type="range"
                      min={0}
                      max={32}
                      step={2}
                      defaultValue="20"
                      className="r34-range r34-range-gradient settings-range"
                    />
                  </div>

                  {/* Толщина рамки карточки */}
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">Толщина рамки карточки</label>
                        <button
                          className="info-btn"
                          data-info="card-border-width"
                          title="Инструкция"
                        >
                          !
                        </button>
                      </div>
                      <div className="settings-control-group">
                        <input
                          type="number"
                          id="settingsCardBorderWidthManual"
                          className="r34-input-mini input-mini-num"
                          min={0}
                          max={8}
                        />
                        <span id="settingsCardBorderWidthValue" className="settings-value">
                          1px
                        </span>
                      </div>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-card-border-width">
                      Задает толщину рамки вокруг карточек публикаций. По умолчанию 1px. Вы можете
                      установить значение от 0px (без рамки) до 8px (жирная стильная рамка).
                    </div>
                    <input
                      id="settingsCardBorderWidthInput"
                      type="range"
                      min={0}
                      max={8}
                      step={1}
                      defaultValue="1"
                      className="r34-range r34-range-gradient settings-range"
                    />
                  </div>

                  {/* Цвет рамки карточки */}
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">Цвет рамки карточки</label>
                        <button
                          className="info-btn"
                          data-info="card-border-color"
                          title="Инструкция"
                        >
                          !
                        </button>
                      </div>
                      <div className="settings-control-group">
                        <input
                          type="color"
                          id="settingsCardBorderColorPicker"
                          className="color-picker"
                          title="Выбрать цвет"
                        />
                        <input
                          type="text"
                          id="settingsCardBorderColorManual"
                          className="r34-input-mini input-mini-rgba"
                          placeholder="rgba(255,255,255,0.06)"
                        />
                      </div>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-card-border-color">
                      Определяет цвет рамки вокруг карточек в спокойном состоянии. По умолчанию
                      используется полупрозрачный белый. Вы можете выбрать любой оттенок.
                    </div>
                  </div>

                  {/* Эффект при наведении */}
                  <div
                    className="settings-option settings-option--divided-top"
                    id="pcOnlyHoverEffectOption"
                  >
                    <div className="settings-label-group">
                      <label className="settings-label">
                        Эффект при наведении на медиа{' '}
                        <span className="pc-only-badge">(Только для ПК)</span>
                      </label>
                      <button className="info-btn" data-info="hover" title="Инструкция">
                        !
                      </button>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-hover">
                      Эффект при наведении определяет, как ведут себя карточки в галерее под
                      курсором мыши (на сенсорных экранах эта группа автоматически отключается). По
                      умолчанию выбрано <b>Неоновое свечение границ</b>.
                      <br />
                      <br />
                      <b>Увеличение и подъем</b>: Карточка слегка приподнимается и увеличивается.
                      <br />
                      <b>Неоновое свечение границ (По умолчанию)</b>: Вокруг карточки появляется
                      мягкое акцентное свечение.
                      <br />
                      <b>Легкий сдвиг вверх</b>: Плавный сдвиг карточки вверх.
                      <br />
                      <b>Пульсация</b>: Плавная пульсирующая анимация.
                      <br />
                      <b>Яркая рамка</b>: Контур карточки ярко подсвечивается.
                      <br />
                      <b>Без эффекта</b>: Карточка остаётся статичной.
                    </div>
                    <select id="settingsHoverSelect" className="r34-select settings-select-spaced">
                      <option value="zoom">Увеличение и подъем</option>
                      <option value="glow">Неоновое свечение границ (По умолчанию)</option>
                      <option value="slide">Легкий сдвиг вверх</option>
                      <option value="pulse">Пульсация</option>
                      <option value="borderPop">Яркая рамка</option>
                      <option value="none">Без эффекта</option>
                    </select>
                  </div>

                  {/* Интенсивность свечения */}
                  <div className="settings-option settings-option--divided-top" id="pcOnlyGlowOption">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">
                          Интенсивность свечения (Shadow){' '}
                          <span className="pc-only-badge">(Только для ПК)</span>
                        </label>
                        <button
                          className="info-btn"
                          data-info="card-glow-intensity"
                          title="Инструкция"
                        >
                          !
                        </button>
                      </div>
                      <div className="settings-control-group">
                        <input
                          type="number"
                          id="settingsCardGlowManual"
                          className="r34-input-mini input-mini-num"
                          min={0}
                          max={100}
                        />
                        <span id="settingsCardGlowValue" className="settings-value">
                          45%
                        </span>
                      </div>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-card-glow-intensity">
                      Увеличивает или уменьшает яркость неонового свечения или тени, которая
                      появляется у карточки при наведении. Выставьте 0%, чтобы полностью отключить
                      свечение/тень.
                    </div>
                    <input
                      id="settingsCardGlowInput"
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      defaultValue="45"
                      className="r34-range r34-range-gradient settings-range"
                    />
                  </div>

                  {/* Скорость анимации карточек */}
                  <div
                    className="settings-option settings-option--divided-top"
                    id="pcOnlyTransitionOption"
                  >
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">
                          Скорость анимации карточек{' '}
                          <span className="pc-only-badge">(Только для ПК)</span>
                        </label>
                        <button
                          className="info-btn"
                          data-info="card-transition-speed"
                          title="Инструкция"
                        >
                          !
                        </button>
                      </div>
                      <div className="settings-control-group">
                        <input
                          type="number"
                          id="settingsCardTransitionManual"
                          className="r34-input-mini input-mini-num"
                          min={100}
                          max={1000}
                          step={50}
                        />
                        <span id="settingsCardTransitionValue" className="settings-value">
                          300ms
                        </span>
                      </div>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-card-transition-speed">
                      Управляет временем плавного изменения состояния карточки при наведении (эффект
                      увеличения, появление тени и т.д.). От 100ms (почти мгновенно) до 1000ms
                      (очень медленный кинематографичный переход).
                    </div>
                    <input
                      id="settingsCardTransitionInput"
                      type="range"
                      min={100}
                      max={1000}
                      step={50}
                      defaultValue="300"
                      className="r34-range r34-range-gradient settings-range"
                    />
                  </div>

                  {/* СЕКЦИЯ 4: ТЕГИ НА КАРТОЧКАХ */}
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
                      <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                      <line x1="7" y1="7" x2="7.01" y2="7" />
                    </svg>
                    <span>Теги на карточках</span>
                  </div>

                  {/* Показывать теги в описании */}
                  <div className="settings-option settings-option--divided">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">Показывать теги в описании</label>
                        <button className="info-btn" data-info="card-tags" title="Инструкция">
                          !
                        </button>
                      </div>
                      <label className="r34-toggle-switch">
                        <input type="checkbox" id="settingsCardTagsCheckbox" defaultChecked />
                        <span className="r34-slider" />
                      </label>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-card-tags">
                      Если отключено, списки тегов в панели информации поста (под карточкой, в
                      инспекторе колонок, в полноэкранном режиме и в предпросмотре) будут скрыты.
                      Удобно для максимально чистого вида галереи.
                    </div>
                  </div>

                  {/* Скрывать теги до наведения */}
                  <div
                    className="settings-option settings-option--divided-top"
                    id="pcOnlyTagsHoverOption"
                  >
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">
                          Скрывать теги до наведения{' '}
                          <span className="pc-only-badge">(Только для ПК)</span>
                        </label>
                        <button
                          className="info-btn"
                          data-info="tags-hover-only"
                          title="Инструкция"
                        >
                          !
                        </button>
                      </div>
                      <label className="r34-toggle-switch">
                        <input type="checkbox" id="settingsTagsOnHoverCheckbox" />
                        <span className="r34-slider" />
                      </label>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-tags-hover-only">
                      Если включено, список тегов в открытой карточке будет скрыт по умолчанию и
                      плавно появится только тогда, когда вы наведете курсор мыши на область
                      карточки. Это создает чистый и лаконичный дизайн.
                    </div>
                  </div>

                  {/* Размер шрифта тегов */}
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">Размер шрифта тегов</label>
                        <button className="info-btn" data-info="tag-size" title="Инструкция">
                          !
                        </button>
                      </div>
                      <div className="settings-control-group">
                        <input
                          type="number"
                          id="settingsTagSizeManual"
                          className="r34-input-mini input-mini-num"
                          min={8}
                          max={16}
                        />
                        <span id="settingsTagSizeValue" className="settings-value">
                          11px
                        </span>
                      </div>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-tag-size">
                      Управляет размером шрифта тегов в карточке. По умолчанию 11px. Вы можете
                      сделать теги ультра-компактными (8px) или крупными (до 16px).
                    </div>
                    <input
                      id="settingsTagSizeInput"
                      type="range"
                      min={8}
                      max={16}
                      step={1}
                      defaultValue="11"
                      className="r34-range r34-range-gradient settings-range"
                    />
                  </div>

                  {/* СЕКЦИЯ 5: КАСТОМИЗАЦИЯ ПОЛОСЫ ПРОКРУТКИ */}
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
                      <line x1="12" y1="5" x2="12" y2="19" />
                      <polyline points="19 12 12 19 5 12" />
                    </svg>
                    <span>Кастомизация полосы прокрутки</span>
                  </div>

                  {/* Толщина полосы прокрутки */}
                  <div className="settings-option settings-option--divided">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">Толщина полосы прокрутки</label>
                        <button
                          className="info-btn"
                          data-info="scrollbar-width"
                          title="Инструкция"
                        >
                          !
                        </button>
                      </div>
                      <div className="settings-control-group">
                        <input
                          type="number"
                          id="settingsScrollbarWidthManual"
                          className="r34-input-mini input-mini-num"
                          min={0}
                          max={16}
                        />
                        <span id="settingsScrollbarWidthValue" className="settings-value">
                          0px
                        </span>
                      </div>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-scrollbar-width">
                      Управляет шириной полос прокрутки на странице, в окнах и выпадающих списках.
                      Стандарт — 0px. Значение <b>0px</b> полностью скрывает полосу прокрутки и
                      убирает пустой отступ под неё (на некоторых мобильных браузерах системный
                      оверлей-скроллбар всё равно рисуется самой ОС).
                    </div>
                    <input
                      id="settingsScrollbarWidthInput"
                      type="range"
                      min={0}
                      max={16}
                      step={1}
                      defaultValue="0"
                      className="r34-range r34-range-gradient settings-range"
                    />
                  </div>

                  {/* Цвет ползунка прокрутки */}
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">Цвет ползунка прокрутки</label>
                        <button
                          className="info-btn"
                          data-info="scrollbar-color"
                          title="Инструкция"
                        >
                          !
                        </button>
                      </div>
                      <div className="settings-control-group">
                        <input
                          type="color"
                          id="settingsScrollbarColorPicker"
                          className="color-picker"
                          title="Выбрать цвет"
                        />
                        <input
                          type="text"
                          id="settingsScrollbarColorManual"
                          className="r34-input-mini input-mini-rgba"
                          placeholder="rgba(255,255,255,0.16)"
                        />
                      </div>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-scrollbar-color">
                      Позволяет изменить цвет бегунка (ползунка) скроллбара. При наведении на него
                      он автоматически будет подсвечиваться вашим акцентным цветом сайта.
                    </div>
                  </div>

                  {/* Сброс настроек оформления */}
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row settings-row--wrap">
                      <div className="settings-label-group">
                        <label className="settings-label">Сбросить оформление</label>
                        <button
                          className="info-btn"
                          data-info="reset-appearance"
                          title="Инструкция"
                        >
                          !
                        </button>
                      </div>
                      <button
                        id="settingsResetAppearanceBtn"
                        type="button"
                        className="r34-btn-secondary settings-reset-btn"
                      >
                        Сбросить стили
                      </button>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-reset-appearance">
                      Сбрасывает все визуальные настройки к значениям по умолчанию: свой логотип,
                      акцент, тему фона, стиль шапки, шрифт и его масштаб, радиус, зазор, ширину и
                      принудительные размеры карточек, эффекты наведения, рамки, теги карточек,
                      параметры полосы прокрутки и все переопределения из CSS-редактора. Настройки
                      поиска, API, избранное и синхронизация БД не затрагиваются.
                    </div>
                  </div>
                </div>
                {/* /advanced-options-col */}
              </div>
              {/* /advanced-settings-layout */}
            </div>
            {/* ═══ /settings-pane-appearance ═══ */}

            {/* ═══ КАТЕГОРИЯ 4: РЕДАКТОР СТИЛЕЙ И ТОКЕНОВ (CSS) ═══ */}
            <div
              id="settings-pane-css"
              className="settings-tab-pane r34-hidden"
              role="tabpanel"
              aria-labelledby="settings-tab-css"
              data-category-label="CSS-редактор"
            >
              <div className="expert-pane-header">
                <div className="settings-section-title expert-pane-title">
                  <svg
                    className="section-icon"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="16 18 22 12 16 6" />
                    <polyline points="8 6 2 12 8 18" />
                  </svg>
                  <span>Редактор стилей и токенов (CSS)</span>
                  <button className="info-btn" data-info="expert-mode" title="Инструкция">
                    !
                  </button>
                </div>
                <button
                  id="toggleExpertBtn"
                  type="button"
                  className="r34-btn-secondary expert-toggle-btn"
                  hidden
                  aria-hidden="true"
                >
                  Свернуть
                </button>
              </div>
              <div className="info-help-box r34-hidden" id="info-expert-mode">
                <b>Редактор стилей и токенов (CSS)</b> позволяет точно настраивать любые
                CSS-переменные сайта — цвета, скругления, отступы, шрифты, размытия и анимации.
                <br />
                <br />
                <ul className="expert-help-list">
                  <li>
                    Все изменения применяются <b>мгновенно</b> в реальном времени и сохраняются в
                    браузере.
                  </li>
                  <li>
                    Для размеров, прозрачности, цветов и переключателей прямо в карточках доступны
                    удобные ползунки, палитры и кнопки выбора.
                  </li>
                  <li>
                    Фильтр <b>«Изменённые»</b> показывает только переопределённые вами токены, а
                    значок <b>↺</b> сбрасывает конкретную переменную в один клик.
                  </li>
                  <li>
                    Готовые <b>темы-пресеты</b> перекрашивают палитру целиком, а кнопка{' '}
                    <b>«Скопировать CSS»</b> выгружает блок <code>:root</code> с вашими правками.
                  </li>
                  <li>
                    Кнопка <b>«Сбросить все настройки»</b> возвращает все переменные редактора к
                    стандарту.
                  </li>
                </ul>
              </div>
              <div id="expertSettingsContainer" className="expert-container expert-container--flat">
                <div className="expert-hint">
                  Редактируйте CSS-токены через ползунки, палитры или вручную. Значок <b>↺</b>{' '}
                  сбрасывает отдельный токен, а кнопка <b>Пример и справка</b> показывает живой
                  образец.
                </div>
                <div id="expertVariablesList" className="expert-variables-list">
                  {/* Сюда JS добавит пресеты, фильтры и карточки переменных */}
                </div>
              </div>
            </div>
            {/* ═══ /settings-pane-css ═══ */}

            {/* ═══ КАТЕГОРИЯ 5: СИСТЕМА И ОТЛАДКА ═══ */}
            <div
              id="settings-pane-system"
              className="settings-tab-pane r34-hidden"
              role="tabpanel"
              aria-labelledby="settings-tab-system"
              data-category-label="Система и отладка"
            >
              {/* Оптимизация и производительность */}
              <div className="settings-perf-block settings-perf-block--flush">
                <div className="settings-perf-block-title">
                  <svg
                    className="section-icon"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
                    <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
                    <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" />
                    <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
                  </svg>
                  <span>Оптимизация и производительность</span>
                </div>

                <div className="settings-perf-note">
                  Эти настройки помогают повысить плавность работы на слабых устройствах, снизить
                  нагрузку на CPU/GPU и сэкономить трафик. Рекомендуется включать при лагах или
                  тормозах.
                </div>

                {/* Режим для слабых устройств */}
                <div className="settings-option settings-option--divided-compact">
                  <div className="settings-row">
                    <div className="settings-row-container">
                      <div className="settings-label-group">
                        <label
                          className="settings-label"
                          title="Снизить нагрузку на CPU/GPU и отключить часть эффектов для плавной работы на слабых устройствах"
                        >
                          Режим для слабых устройств
                        </label>
                        <button
                          className="info-btn info-btn--warn"
                          data-info="low-power"
                          title="Инструкция"
                        >
                          !
                        </button>
                      </div>
                      <label className="r34-toggle-switch">
                        <input type="checkbox" id="settingsLowPowerCheckbox" />
                        <span className="r34-slider" />
                      </label>
                    </div>
                  </div>
                  <div className="info-help-box info-help-box--warn r34-hidden" id="info-low-power">
                    <strong>Режим для слабых устройств:</strong>
                    <br />• Отключает тяжелые визуальные эффекты (тени, свечение, блуры)
                    <br />• Убирает лишние анимации интерфейса и упрощает эффекты в мини-играх
                    <br />• Ускоряет открытие постов и ограничивает стартовый рендер первыми 24
                    карточками
                    <br />• Ограничивает запас предзагрузки до 120–220px для экономии оперативной
                    памяти
                    <br />
                    <br />
                    <em>
                      Рекомендуется для старых ноутбуков, слабых смартфонов и при любых тормозах
                      интерфейса.
                    </em>
                  </div>
                </div>

                {/* Предзагрузка карточек */}
                <div className="settings-option settings-option--divided-compact">
                  <div className="settings-row settings-row--wrap">
                    <div className="settings-label-group">
                      <label
                        className="settings-label"
                        title="Выбрать насколько заранее браузер должен подгружать карточки рядом с экраном"
                      >
                        Предзагрузка карточек
                      </label>
                      <button
                        className="info-btn info-btn--warn"
                        data-info="preload"
                        title="Инструкция"
                      >
                        !
                      </button>
                    </div>
                    <select id="settingsPreloadSelect" className="r34-select select-min-150">
                      <option value="off">Отключить</option>
                      <option value="near">Рядом с экраном</option>
                      <option value="page">Следующая страница</option>
                    </select>
                  </div>
                  <div className="info-help-box info-help-box--warn r34-hidden" id="info-preload">
                    <strong>Предзагрузка карточек:</strong>
                    <br />• Управляет тем, за сколько пикселей до появления на экране подгружаются
                    медиа (в ленте и избранном)
                    <br />• <b>Отключить (0px):</b> загружает медиа только когда карточка уже на
                    экране (минимум трафика)
                    <br />• <b>Рядом с экраном (260–500px):</b> подгружает чуть заранее для баланса
                    скорости и памяти
                    <br />• <b>Следующая страница (700–1200px):</b> грузит на экран вперёд для плавной
                    быстрой прокрутки
                    <br />• <em>Примечание:</em> при включённом «Режиме для слабых устройств» запас
                    автоматически ограничивается до 120–220px.
                    <br />
                    <br />
                    <em>Рекомендуется «Рядом с экраном» для оптимального баланса.</em>
                  </div>
                </div>

                {/* Упростить пазлы */}
                <div className="settings-option settings-option--divided-compact">
                  <div className="settings-row">
                    <div className="settings-row-container">
                      <div className="settings-label-group">
                        <label
                          className="settings-label"
                          title="Упростить генерацию пазлов для более стабильной работы и лучшей читаемости"
                        >
                          Упростить пазлы для скорости
                        </label>
                        <button
                          className="info-btn info-btn--warn"
                          data-info="puzzle-perf"
                          title="Инструкция"
                        >
                          !
                        </button>
                      </div>
                      <label className="r34-toggle-switch">
                        <input type="checkbox" id="settingsPuzzlePerformanceCheckbox" />
                        <span className="r34-slider" />
                      </label>
                    </div>
                  </div>
                  <div className="info-help-box info-help-box--warn r34-hidden" id="info-puzzle-perf">
                    <strong>Упрощение пазлов:</strong>
                    <br />• Пазлы собираются в более лёгком режиме: меньше деталей
                    <br />• Упрощаются анимации и снижается нагрузка на GPU
                    <br />• Полезно для слабых устройств при тормозах в мини-игре
                    <br />
                    <br />
                    <em>Рекомендуется включить при лагах в пазлах.</em>
                  </div>
                </div>
              </div>

              {/* Язык и синхронизация */}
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
                  <circle cx="12" cy="12" r="10" />
                  <line x1="2" y1="12" x2="22" y2="12" />
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
                <span>Язык и синхронизация</span>
              </div>

              {/* Язык интерфейса */}
              <div className="settings-option settings-option--divided">
                <div className="settings-row">
                  <div className="settings-label-group">
                    <label className="settings-label">Язык интерфейса</label>
                    <button className="info-btn" data-info="language" title="Инструкция">
                      !
                    </button>
                  </div>
                  <div
                    className="settings-lang-switch"
                    id="settingsLanguageSwitch"
                    role="group"
                    aria-label="Язык интерфейса"
                  >
                    <button type="button" className="settings-lang-btn" data-lang="ru">
                      Русский
                    </button>
                    <button type="button" className="settings-lang-btn" data-lang="en">
                      English
                    </button>
                  </div>
                </div>
                <div className="info-help-box r34-hidden" id="info-language">
                  Переключает язык всего интерфейса без перезагрузки страницы. Выбор сохраняется в
                  браузере и на сервере, поэтому при следующем запуске сервер уже не спрашивает
                  язык.
                </div>
              </div>

              {/* Синхронизация с внешней БД */}
              <div className="settings-option settings-option--divided-top">
                <div className="settings-row">
                  <div className="settings-row-container">
                    <div className="settings-label-group">
                      <label
                        className="settings-label"
                        title="Синхронизировать избранное и пазлы с внешней базой данных (свой libSQL/sqld, облако libSQL или свой REST-сервер)"
                      >
                        Внешняя синхронизация БД
                      </label>
                      <button
                        className="info-btn info-btn--sync"
                        data-info="db-sync"
                        title="Инструкция"
                      >
                        !
                      </button>
                    </div>
                    <label className="r34-toggle-switch">
                      <input type="checkbox" id="settingsDbSyncCheckbox" />
                      <span className="r34-slider" />
                    </label>
                  </div>
                </div>
                <div className="info-help-box info-help-box--sync r34-hidden" id="info-db-sync">
                  <strong>Зачем это нужно:</strong>
                  <br />По умолчанию избранное и собранные пазлы хранятся только на этом устройстве.
                  Внешняя база нужна, если вы хотите автоматически переносить их между телефоном и ПК
                  или иметь резервную копию в облаке. Если это не нужно — просто оставьте
                  переключатель выключенным.
                  <br />
                  <br />
                  <strong>Как подключить за 3 шага (облачная база):</strong>
                  <br />1. Зарегистрируйтесь в любом бесплатном сервисе с поддержкой <b>libSQL</b>{' '}
                  (например{' '}
                  <a href="https://turso.tech" target="_blank" rel="noreferrer" className="sync-link">
                    Turso
                  </a>{' '}
                  или Layerbase) и создайте базу данных.
                  <br />2. Скопируйте в панели сервиса <b>URL базы</b> (обычно начинается с{' '}
                  <code>https://...</code> или <code>libsql://...</code>) и <b>токен доступа</b>.
                  <br />3. Включите переключатель выше, вставьте эти два поля и нажмите{' '}
                  <b>«Проверить и сохранить»</b>. Если всё верно, статус сразу покажет живое число
                  избранных постов и пазлов в базе.
                  <br />
                  <br />
                  <strong>Что НЕ подойдёт:</strong>
                  <br />• Обычные онлайн-таблицы (Google Таблицы, Notion, Airtable, SeaTable),
                  ссылки вида <code>postgres://</code> / <code>mysql://</code> и путь к файлу{' '}
                  <code>.sqlite</code> на диске — нужен именно сервис с пометкой <code>libSQL</code>{' '}
                  или <code>sqld</code>.
                  <br />
                  <br />
                  <strong>Для продвинутых (свой сервер):</strong>
                  <br />• <b>Свой libSQL / sqld:</b> запустите{' '}
                  <a
                    href="https://github.com/tursodatabase/libsql"
                    target="_blank"
                    rel="noreferrer"
                    className="sync-link"
                  >
                    libsql-server (sqld)
                  </a>{' '}
                  (например{' '}
                  <code>docker run -p 8080:8080 ghcr.io/tursodatabase/libsql-server:latest</code>) и
                  укажите адрес вида <code>http://192.168.1.10:8080/v2/pipeline</code> (токен не
                  нужен, если авторизация выключена).
                  <br />• <b>Свой REST-сервер (JSON):</b> переключите тип ниже на «Свой REST-сервер».{' '}
                  <code>GET</code> должен отдавать <code>{'{"favorites": [...], "puzzles": [...]}'}</code>,{' '}
                  а <code>POST</code> — принимать <code>{'{"type": "favorites"|"puzzles", ...}'}</code>{' '}
                  (токен передаётся через <code>Authorization: Bearer ...</code>).
                  <br />
                  <br />
                  <em>
                    Проверка идёт через ваш локальный сервер, поэтому работают даже адреса домашней
                    сети. Токен шифруется на диске и не попадает в общие настройки.
                  </em>
                </div>
              </div>

              <div id="settingsDbFieldsContainer">
                {/* Тип сервера синхронизации */}
                <div className="settings-option settings-option--divided-top">
                  <label className="settings-label" htmlFor="settingsDbProvider">
                    Тип сервера синхронизации
                  </label>
                  <select
                    id="settingsDbProvider"
                    className="r34-input-mini input-mini-full"
                    defaultValue="libsql"
                  >
                    <option value="libsql">libSQL / свой sqld (или совместимое облако)</option>
                    <option value="custom_rest">Свой REST-сервер (JSON API)</option>
                  </select>
                  <p id="settingsDbProviderHint" className="settings-sync-hint">
                    Подходит для облачных баз libSQL (например Layerbase или Turso) и своего
                    сервера sqld. Вставьте адрес базы и (если требуется) токен доступа.
                  </p>
                </div>

                {/* URL сервера БД */}
                <div className="settings-option settings-option--divided-top">
                  <label className="settings-label" title="URL базы данных или REST-сервера">
                    URL сервера БД
                  </label>
                  <input
                    type="text"
                    id="settingsDbUrl"
                    className="r34-input-mini input-mini-full"
                    placeholder="http://192.168.1.10:8080/v2/pipeline или https://db.example.com"
                  />
                </div>

                {/* Токен авторизации (необязательно) */}
                <div className="settings-option settings-option--divided-top">
                  <label className="settings-label" title="Токен авторизации (необязательно для своего сервера без auth)">
                    Токен авторизации (необязательно)
                  </label>
                  <input
                    type="password"
                    id="settingsDbToken"
                    className="r34-input-mini input-mini-full"
                    placeholder="Bearer-токен (оставьте пустым, если сервер без авторизации)"
                  />
                  <div className="settings-status-row">
                    <button
                      type="button"
                      id="settingsDbSaveBtn"
                      className="col-btn settings-sync-save-btn"
                    >
                      Проверить и сохранить
                    </button>
                    <span id="settingsDbStatusMsg" className="settings-status-msg" />
                  </div>
                </div>
              </div>

              {/* НАСТРОЙКИ API RULE34 */}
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
                  <rect x="2" y="2" width="20" height="8" rx="2" ry="2" />
                  <rect x="2" y="14" width="20" height="8" rx="2" ry="2" />
                  <line x1="6" y1="6" x2="6.01" y2="6" />
                  <line x1="6" y1="18" x2="6.01" y2="18" />
                </svg>
                <span>Настройки API Rule34</span>
              </div>

              {/* Лимит постов за запрос */}
              <div className="settings-option settings-option--divided">
                <div className="settings-row">
                  <div className="settings-label-group">
                    <label className="settings-label">Лимит постов за запрос</label>
                    <button className="info-btn" data-info="api-limit" title="Инструкция">
                      !
                    </button>
                  </div>
                  <div className="settings-control-group">
                    <input
                      type="number"
                      id="settingsApiLimitManual"
                      className="r34-input-mini input-mini-num"
                      min={1}
                      max={100}
                    />
                    <span id="settingsApiLimitValue" className="settings-value">
                      40
                    </span>
                  </div>
                </div>
                <div className="info-help-box r34-hidden" id="info-api-limit">
                  <strong>Лимит постов за запрос:</strong>
                  <br />• Определяет количество постов, которые загружаются за один запрос к API
                  <br />• Минимальное значение: 1, Максимальное: 100
                  <br />• Рекомендуемые значения: 20-50 для баланса скорости и стабильности
                  <br />• <b>Внимание:</b> Слишком высокие значения могут вызвать rate limiting или
                  замедлить загрузку
                  <br />
                  <br />
                  <em>
                    Пример: При значении 40 каждый запрос будет возвращать 40 постов. Увеличение до
                    100 ускорит навигацию, но может увеличить нагрузку.
                  </em>
                </div>
                <input
                  id="settingsApiLimitInput"
                  type="range"
                  min={1}
                  max={100}
                  step={5}
                  defaultValue="40"
                  className="r34-range r34-range-gradient settings-range"
                />
              </div>

              {/* Таймаут запроса */}
              <div className="settings-option settings-option--divided">
                <div className="settings-row">
                  <div className="settings-label-group">
                    <label className="settings-label">Таймаут запроса (секунды)</label>
                    <button className="info-btn" data-info="api-timeout" title="Инструкция">
                      !
                    </button>
                  </div>
                  <div className="settings-control-group">
                    <input
                      type="number"
                      id="settingsApiTimeoutManual"
                      className="r34-input-mini input-mini-num"
                      min={5}
                      max={60}
                    />
                    <span id="settingsApiTimeoutValue" className="settings-value">
                      15с
                    </span>
                  </div>
                </div>
                <div className="info-help-box r34-hidden" id="info-api-timeout">
                  <strong>Таймаут запроса:</strong>
                  <br />• Время ожидания ответа от API перед отменой запроса
                  <br />• Минимальное значение: 5 сек, Максимальное: 60 сек
                  <br />• Рекомендуется: 10-20 сек для стабильной работы
                  <br />• Увеличьте при медленном интернете или частых таймаутах
                  <br />
                  <br />
                  <em>
                    Пример: При значении 15с запрос будет отменен, если сервер не ответит в течение
                    15 секунд.
                  </em>
                </div>
                <input
                  id="settingsApiTimeoutInput"
                  type="range"
                  min={5}
                  max={60}
                  step={5}
                  defaultValue="15"
                  className="r34-range r34-range-gradient settings-range"
                />
              </div>

              {/* Повторные попытки при ошибке */}
              <div className="settings-option settings-option--divided">
                <div className="settings-row">
                  <div className="settings-label-group">
                    <label className="settings-label">Повторные попытки при ошибке</label>
                    <button className="info-btn" data-info="api-retries" title="Инструкция">
                      !
                    </button>
                  </div>
                  <div className="settings-control-group">
                    <input
                      type="number"
                      id="settingsApiRetriesManual"
                      className="r34-input-mini input-mini-num"
                      min={0}
                      max={10}
                    />
                    <span id="settingsApiRetriesValue" className="settings-value">
                      3
                    </span>
                  </div>
                </div>
                <div className="info-help-box r34-hidden" id="info-api-retries">
                  <strong>Повторные попытки:</strong>
                  <br />• Количество автоматических повторов при неудачном запросе
                  <br />• Минимальное значение: 0 (без повторов), Максимальное: 10
                  <br />• Рекомендуется: 2-5 для надежности
                  <br />• При значении 0 приложение сразу покажет ошибку при неудаче
                  <br />
                  <br />
                  <em>
                    Пример: При значении 3 приложение попытается повторить запрос до 3 раз перед
                    показом ошибки.
                  </em>
                </div>
                <input
                  id="settingsApiRetriesInput"
                  type="range"
                  min={0}
                  max={10}
                  step={1}
                  defaultValue="3"
                  className="r34-range r34-range-gradient settings-range"
                />
              </div>

              {/* Задержка между повторами */}
              <div className="settings-option settings-option--divided">
                <div className="settings-row">
                  <div className="settings-label-group">
                    <label className="settings-label">Задержка между повторами (секунды)</label>
                    <button className="info-btn" data-info="api-retry-delay" title="Инструкция">
                      !
                    </button>
                  </div>
                  <div className="settings-control-group">
                    <input
                      type="number"
                      id="settingsApiRetryDelayManual"
                      className="r34-input-mini input-mini-num"
                      min={1}
                      max={30}
                    />
                    <span id="settingsApiRetryDelayValue" className="settings-value">
                      2с
                    </span>
                  </div>
                </div>
                <div className="info-help-box r34-hidden" id="info-api-retry-delay">
                  <strong>Задержка между повторами:</strong>
                  <br />• Время ожидания между повторными попытками запроса
                  <br />• Минимальное значение: 1 сек, Максимальное: 30 сек
                  <br />• Рекомендуется: 1-5 сек для избежания rate limiting
                  <br />• Большая задержка увеличивает время загрузки при ошибках
                  <br />
                  <br />
                  <em>
                    Пример: При значении 2с приложение будет ждать 2 секунды между каждой повторной
                    попыткой.
                  </em>
                </div>
                <input
                  id="settingsApiRetryDelayInput"
                  type="range"
                  min={1}
                  max={30}
                  step={1}
                  defaultValue="2"
                  className="r34-range r34-range-gradient settings-range"
                />
              </div>

              {/* ВЕРСИЯ ПРИЛОЖЕНИЯ (видна только в APK-версии) */}
              <div
                className="settings-section-title settings-section-title-spaced r34-hidden"
                id="settingsAppUpdateSection"
              >
                <svg
                  className="section-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                <span>Версия приложения</span>
              </div>

              <div className="settings-option r34-hidden" id="settingsAppVersionRow">
                <div className="settings-row">
                  <div className="settings-label-group">
                    <label
                      className="settings-label"
                      title="Номер установленной версии приложения"
                    >
                      Текущая версия
                    </label>
                  </div>
                  <span id="settingsAppVersionValue" className="settings-value">
                    —
                  </span>
                </div>
                <div className="settings-row settings-row--wrap settings-update-row">
                  <button
                    id="settingsCheckUpdateBtn"
                    type="button"
                    className="r34-btn-secondary"
                  >
                    Проверить обновления
                  </button>
                  <span id="settingsUpdateStatusMsg" className="settings-status-msg" />
                </div>
              </div>

              {/* РЕЗЕРВНАЯ КОПИЯ */}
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
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                <span>Резервная копия настроек</span>
              </div>

              <div className="settings-option">
                <div className="settings-row settings-row--wrap">
                  <div className="settings-label-group">
                    <label
                      className="settings-label"
                      title="Сохранить список исключенных тегов в JSON-файл или загрузить его из файла"
                    >
                      Исключенные теги
                    </label>
                  </div>
                  <button
                    id="settingsExportExcludedTagsBtn"
                    type="button"
                    className="r34-btn-secondary"
                  >
                    Скачать исключенные теги
                  </button>
                  <button
                    id="settingsImportExcludedTagsBtn"
                    type="button"
                    className="r34-btn-secondary"
                  >
                    Загрузить исключенные теги
                  </button>
                </div>
              </div>

              <div className="settings-option">
                <div className="settings-row settings-row--wrap">
                  <div className="settings-label-group">
                    <label
                      className="settings-label"
                      title="Сохранить CSS-токены экспертного редактора в JSON-файл или загрузить их из файла"
                    >
                      CSS экспертного редактора
                    </label>
                  </div>
                  <button
                    id="settingsExportExpertCssBtn"
                    type="button"
                    className="r34-btn-secondary"
                  >
                    Скачать CSS редактора
                  </button>
                  <button
                    id="settingsImportExpertCssBtn"
                    type="button"
                    className="r34-btn-secondary"
                  >
                    Загрузить CSS редактора
                  </button>
                </div>
              </div>

              {/* ОТЛАДКА И ОБСЛУЖИВАНИЕ */}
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
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                </svg>
                <span>Отладка и обслуживание</span>
              </div>

              {/* Служебная панель */}
              <div className="settings-option settings-option--divided">
                <div className="settings-row">
                  <div className="settings-row-container">
                    <div className="settings-label-group">
                      <label
                        className="settings-label"
                        title="Показывать служебную панель с метриками и отладочной информацией"
                      >
                        Показывать служебную панель
                      </label>
                      <button className="info-btn" data-info="dev-mode" title="Инструкция">
                        !
                      </button>
                    </div>
                    <label className="r34-toggle-switch">
                      <input type="checkbox" id="settingsDeveloperModeCheckbox" />
                      <span className="r34-slider" />
                    </label>
                  </div>
                </div>
                <div className="info-help-box r34-hidden" id="info-dev-mode">
                  Открывает перетаскиваемую служебную панель с тремя вкладками: <b>Метрики</b>{' '}
                  (FPS, память, DOM, колонки и предзагрузка), <b>Сеть</b> (запросы и коды ответов) и{' '}
                  <b>Тесты/Лог</b> (самопроверка, ошибки JS и выгрузка JSON-отчёта).
                </div>
              </div>

              {/* Очистка кэша */}
              <div className="settings-option">
                <div className="settings-row">
                  <div className="settings-label-group">
                    <label className="settings-label">Очистить кэш</label>
                    <button className="info-btn" data-info="clear-cache" title="Инструкция">
                      !
                    </button>
                  </div>
                  <button
                    id="settingsClearCacheBtn"
                    type="button"
                    className="r34-btn-secondary"
                  >
                    Очистить
                  </button>
                </div>
                <div className="info-help-box r34-hidden" id="info-clear-cache">
                  Удаляет только закэшированные служебные данные: измеренные длительности видео,
                  сохранённые позиции воспроизведения и кэш API. Избранное, рекорды пазлов, вход и
                  все настройки при этом <b>не затрагиваются</b>.
                </div>
              </div>

              {/* Сброс настроек API */}
              <div className="settings-option">
                <div className="settings-row settings-row--wrap">
                  <div className="settings-label-group">
                    <label className="settings-label">Сбросить настройки API</label>
                    <button className="info-btn" data-info="reset-api" title="Инструкция">
                      !
                    </button>
                  </div>
                  <button
                    id="settingsResetApiBtn"
                    type="button"
                    className="r34-btn-secondary settings-reset-btn"
                  >
                    Сбросить API
                  </button>
                </div>
                <div className="info-help-box r34-hidden" id="info-reset-api">
                  Возвращает лимит постов (40), таймаут (15с), число повторов (3) и задержку между
                  попытками (2с) к исходным значениям по умолчанию.
                </div>
              </div>

              {/* Выход из аккаунта */}
              <div className="settings-option settings-logout-group settings-option--divided-top">
                <a href="/logout" className="r34-btn-danger settings-logout-link" id="logoutBtn">
                  Выйти из аккаунта
                </a>
              </div>
            </div>
            {/* ═══ /settings-pane-system ═══ */}
          </div>
          {/* /settings-modal-body */}
        </div>
        {/* /settings-shell */}
      </div>
      {/* /settings-modal-card */}
    </div>
  );
});
