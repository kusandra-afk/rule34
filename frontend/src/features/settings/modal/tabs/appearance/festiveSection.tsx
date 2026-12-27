export function AppearanceFestiveSection() {
  return (
    <>
      {/* СЕКЦИЯ: НОВОГОДНЕЕ ОФОРМЛЕНИЕ */}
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
                      <line x1="12" y1="2" x2="12" y2="22" />
                      <line x1="3.3" y1="7" x2="20.7" y2="17" />
                      <line x1="20.7" y1="7" x2="3.3" y2="17" />
                    </svg>
                    <span>Новогоднее оформление</span>
                  </div>

                  <div className="settings-option settings-option--divided">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label" htmlFor="settingsFestiveModeCheckbox">
                          Праздничный режим
                        </label>
                        <button className="info-btn" data-info="festive-mode" title="Инструкция">
                          i
                        </button>
                      </div>
                      <label className="r34-toggle-switch">
                        <input type="checkbox" id="settingsFestiveModeCheckbox" />
                        <span className="r34-slider" />
                      </label>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-festive-mode">
                      Включает снег, гирлянды, пиксельных человечков и новогодний стиль по всему сайту.
                      Зимой (декабрь–февраль) включается сам, но тумблер всегда можно переключить
                      вручную. Новогодняя тема меняет палитру без перезаписи вашей сохранённой темы.
                      Украшения не перекрывают посты и не перехватывают нажатия, а в полноэкранном
                      просмотре и на экране безопасности полностью скрыты.
                    </div>
                  </div>
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label" htmlFor="settingsFestiveThemeCheckbox">
                          Новогодняя тема (палитра)
                        </label>
                      </div>
                      <label className="r34-toggle-switch">
                        <input type="checkbox" id="settingsFestiveThemeCheckbox" />
                        <span className="r34-slider" />
                      </label>
                    </div>
                  </div>
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label" htmlFor="settingsFestiveSnowCheckbox">
                          Снег
                        </label>
                      </div>
                      <label className="r34-toggle-switch">
                        <input type="checkbox" id="settingsFestiveSnowCheckbox" />
                        <span className="r34-slider" />
                      </label>
                    </div>
                  </div>
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label" htmlFor="settingsFestiveLightsCheckbox">
                          Гирлянды и мишура
                        </label>
                      </div>
                      <label className="r34-toggle-switch">
                        <input type="checkbox" id="settingsFestiveLightsCheckbox" />
                        <span className="r34-slider" />
                      </label>
                    </div>
                  </div>
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label" htmlFor="settingsFestiveWalkersCheckbox">
                          Человечки
                        </label>
                      </div>
                      <label className="r34-toggle-switch">
                        <input type="checkbox" id="settingsFestiveWalkersCheckbox" />
                        <span className="r34-slider" />
                      </label>
                    </div>
                  </div>
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label" htmlFor="settingsFestiveGamesCheckbox">
                          Оформление игр и окон
                        </label>
                      </div>
                      <label className="r34-toggle-switch">
                        <input type="checkbox" id="settingsFestiveGamesCheckbox" />
                        <span className="r34-slider" />
                      </label>
                    </div>
                  </div>
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label" htmlFor="settingsFestiveEggsCheckbox">
                          Салют и пасхалки
                        </label>
                      </div>
                      <label className="r34-toggle-switch">
                        <input type="checkbox" id="settingsFestiveEggsCheckbox" />
                        <span className="r34-slider" />
                      </label>
                    </div>
                  </div>
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label" htmlFor="settingsFestiveQualitySelect">
                          Качество новогодних эффектов
                        </label>
                        <button className="info-btn" data-info="festive-quality" title="Инструкция">
                          i
                        </button>
                      </div>
                    </div>
                    <div className="info-help-box r34-hidden" id="info-festive-quality">
                      <b>Авто</b>: сайт сам выбирает уровень и упрощает эффекты, если интерфейс начинает
                      тормозить. В режиме для слабых устройств анимации праздника отключаются.
                      <br />
                      <b>Облегчённое</b>: меньше снега, один человечек, 30 кадров в секунду.
                      <br />
                      <b>Без анимации</b>: только неподвижные украшения.
                    </div>
                    <select id="settingsFestiveQualitySelect" className="r34-select settings-select-spaced">
                      <option value="auto">Авто (рекомендуется)</option>
                      <option value="full">Полное</option>
                      <option value="lite">Облегчённое</option>
                      <option value="static">Без анимации</option>
                    </select>
                  </div>

                  
    </>
  );
}
