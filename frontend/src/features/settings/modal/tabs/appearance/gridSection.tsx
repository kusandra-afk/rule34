export function AppearanceGridSection() {
  return (
    <>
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
                          i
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
                          i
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
                          i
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

                  
    </>
  );
}
