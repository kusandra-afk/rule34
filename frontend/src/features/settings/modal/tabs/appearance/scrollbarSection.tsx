export function AppearanceScrollbarSection() {
  return (
    <>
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
                          i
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
                          i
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
                          i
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
                
    </>
  );
}
