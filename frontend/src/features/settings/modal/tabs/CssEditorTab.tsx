import React from 'react';

export const CssEditorTab = React.memo(function CssEditorTab() {
  return (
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
                    i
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
  );
});
