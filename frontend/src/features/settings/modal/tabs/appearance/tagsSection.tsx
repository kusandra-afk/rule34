export function AppearanceTagsSection() {
  return (
    <>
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
                          i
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
                          i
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
                          i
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

                  
    </>
  );
}
