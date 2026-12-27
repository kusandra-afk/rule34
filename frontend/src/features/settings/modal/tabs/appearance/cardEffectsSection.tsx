export function AppearanceCardEffectsSection() {
  return (
    <>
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
                          i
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
                          i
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
                          i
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
                        i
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
                          i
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
                          i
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

                  
    </>
  );
}
