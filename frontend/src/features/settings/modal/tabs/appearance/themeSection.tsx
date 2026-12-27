export function AppearanceThemeSection() {
  return (
    <>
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
                          i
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
                          i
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
                          i
                        </button>
                      </div>
                      <input
                        type="text"
                        id="settingsBgManual"
                        className="r34-input-mini input-mini-text r34-hidden"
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
                          i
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
                          i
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
                          i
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
                          i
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
                          i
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
                          i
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
                      <option value="mono">Системный моноширинный (ui-monospace)</option>
                      <option value="rounded">Comfortaa / System Rounded (Округлый)</option>
                    </select>
                  </div>

                  {/* Базовый масштаб шрифта */}
                  <div className="settings-option settings-option--divided-top">
                    <div className="settings-row">
                      <div className="settings-label-group">
                        <label className="settings-label">Базовый масштаб шрифта</label>
                        <button className="info-btn" data-info="base-font" title="Инструкция">
                          i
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

                  
    </>
  );
}
