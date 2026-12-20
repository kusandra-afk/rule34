export function TutorialModalView() {
  return (
    <div
      id="tutorial-modal"
      className="settings-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorialModalTitle"
    >
      <div className="settings-modal-card tutorial-modal-card">
        <div className="settings-modal-header">
          <div className="tutorial-header-title">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
              <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
            </svg>
            <h2 id="tutorialModalTitle">Быстрый инструктаж по поиску и управлению</h2>
          </div>
          <button
            id="tutorialCloseBtn"
            type="button"
            className="settings-close-btn"
            title="Закрыть"
            aria-label="Закрыть"
          >
            &times;
          </button>
        </div>

        <div className="settings-modal-body tutorial-modal-body">
          <div className="tutorial-card">
            <div className="tutorial-card-header">
              <span className="tutorial-step-num">1</span>
              <h3>
                Поиск по тегам и режимы <code>+</code> / <code>-</code>
              </h3>
            </div>
            <p>
              В базе Rule34 теги пишутся через <code>_</code> —{' '}
              <b>
                пробелы при вводе заменяются на <code>_</code> автоматически
              </b>
              . Также можно искать пост напрямую по номеру: <code>id:1234567</code>.
            </p>
            <div className="tutorial-demo-row">
              <span className="tutorial-demo-tag tag-include">+genshin_impact</span>
              <span className="tutorial-demo-tag tag-exclude">-animated</span>
            </div>
            <ul className="tutorial-list">
              <li>
                <span className="badge-plus">+ Режим добавления</span> /{' '}
                <span className="badge-minus">- Режим исключения:</span> переключается кнопкой слева
                от строки поиска и задаёт знак для новых тегов.
              </li>
              <li>
                <b>Активные теги над строкой поиска:</b> по умолчанию клик по зелёному тегу
                переводит его в исключённые (красный), повторный клик удаляет, а{' '}
                <b>зажатие (Long Press)</b> или <b>Shift+клик</b> возвращает обратно в{' '}
                <code>+</code>.
              </li>
              <li>
                Логику клика можно поменять в{' '}
                <i>«Настройки» → «Поиск и лента» → «Поведение клика по тегу»</i>.
              </li>
            </ul>
          </div>

          <div className="tutorial-card">
            <div className="tutorial-card-header">
              <span className="tutorial-step-num">2</span>
              <h3>Карточки, теги и полноэкранный просмотр</h3>
            </div>
            <p>
              Нажмите на кнопку <b>информации</b> у карточки (при нескольких колонках откроется
              боковой инспектор, при одной — выезжающий блок под постом) или на кнопку{' '}
              <b>полноэкранного режима</b>:
            </p>
            <div className="tutorial-devices-grid">
              <div className="tutorial-device-box">
                <div className="tutorial-device-title">🖥️ На компьютере (ПК):</div>
                <ul>
                  <li>
                    <b>ЛКМ по тегу</b> — добавить во включённые (<code>+</code>).
                  </li>
                  <li>
                    <b>ПКМ по тегу</b> — добавить в исключённые (<code>-</code>).
                  </li>
                  <li>
                    <b>Стрелки / колесо</b> — листание постов в полноэкранном режиме.
                  </li>
                </ul>
              </div>
              <div className="tutorial-device-box">
                <div className="tutorial-device-title">📱 На телефоне (Touch):</div>
                <ul>
                  <li>
                    <b>Тап по тегу</b> — добавить во включённые (<code>+</code>).
                  </li>
                  <li>
                    <b>Долгое зажатие</b> — добавить в исключённые (<code>-</code>).
                  </li>
                  <li>
                    <b>Свайп вверх/вниз</b> — переключение постов на весь экран.
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="tutorial-card">
            <div className="tutorial-card-header">
              <span className="tutorial-step-num">3</span>
              <h3>Навигация и работа на телефоне</h3>
            </div>
            <ul className="tutorial-list">
              <li>
                Основные действия <b>«Галерея»</b>, <b>«Избранное»</b>, <b>«Игры»</b> и{' '}
                <b>«Настройки»</b> доступны сверху на ПК, а при прокрутке шапка сворачивается в
                компактную плавающую полосу с быстрыми кнопками.
              </li>
              <li>
                На смартфонах и в узком окне основные кнопки всегда доступны в{' '}
                <b>нижней панели управления</b> для удобной работы одной рукой (в том числе в
                альбомном режиме).
              </li>
            </ul>
          </div>

          <div className="tutorial-card">
            <div className="tutorial-card-header">
              <span className="tutorial-step-num">4</span>
              <h3>Разделы настроек и живой предпросмотр</h3>
            </div>
            <p>
              Окно <b>«Настройки»</b> разделено на 5 вкладок, а сверху есть <b>мгновенный поиск</b>{' '}
              по любому параметру:
            </p>
            <ul className="tutorial-list">
              <li>
                <b>Поиск и лента:</b> прокрутка (скролл или страницы), сортировка, фильтры GIF и
                длительности видео, колонки и качество медиа.
              </li>
              <li>
                <b>Плеер и экран:</b> повтор видео, громкость, автопролистывание и Safe Screen (на
                ПК).
              </li>
              <li>
                <b>Оформление:</b> акцент, фон, шрифты, сетка и скроллбар с{' '}
                <b>живым интерактивным предпросмотром мини-сайта</b> и отдельной кнопкой{' '}
                <b>«Сбросить стили»</b>.
              </li>
              <li>
                <b>CSS-редактор:</b> прямая настройка CSS-переменных с ползунками, палитрами,
                фильтром изменённых токенов и экспортом CSS.
              </li>
              <li>
                <b>Система и отладка:</b> режим для слабых устройств, предзагрузка, упрощение
                пазлов, язык (RU/EN), синхронизация Turso, API, резервная копия исключенных тегов и
                CSS экспертного редактора и отдельная кнопка <b>«Сбросить API»</b>.
              </li>
              <li>
                Резервная копия: в разделе «Система и отладка» скачайте или загрузите файл
                исключенных тегов и файл CSS экспертного редактора — это переносит настройки после
                переустановки приложения или на другое устройство.
              </li>
            </ul>
          </div>

          <div className="tutorial-card">
            <div className="tutorial-card-header">
              <span className="tutorial-step-num">5</span>
              <h3>
                Подсказки <code>!</code> у каждой функции
              </h3>
            </div>
            <p>
              Почти рядом с каждой настройкой в окне параметров есть кнопка <code>!</code>:
            </p>
            <div className="help-demo-row">
              <span className="help-trigger-demo">!</span>
              <span className="tutorial-hint-text">
                Нажмите на <code>!</code>, чтобы прямо под пунктом раскрыть точное описание,
                ограничения и советы по параметру.
              </span>
            </div>
          </div>
        </div>

        <div className="tutorial-modal-footer">
          <button
            id="tutorialGotItBtn"
            type="button"
            className="r34-btn-primary tutorial-ack-btn"
          >
            Понятно, приступить к поиску
          </button>
        </div>
      </div>
    </div>
  );
}
