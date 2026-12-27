import React from 'react';
import { IS_WEB } from '../../../../shared/runtime';

export const SystemSettingsTab = React.memo(function SystemSettingsTab() {
  return (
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
                          i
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
                        i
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
                          i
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
                      i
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
                        i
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
                      i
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
                      i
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
                      i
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
                      i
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
                        i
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
                      i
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
                      i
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
                <a href={IS_WEB ? 'login.html' : '/logout'} className="r34-btn-danger settings-logout-link" id="logoutBtn">
                  Выйти из аккаунта
                </a>
              </div>
            </div>
  );
});
