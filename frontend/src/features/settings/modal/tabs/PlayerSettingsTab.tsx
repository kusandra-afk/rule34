import React from 'react';

export const PlayerSettingsTab = React.memo(function PlayerSettingsTab() {
  return (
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
                      i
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
                      i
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
                      i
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
  );
});
