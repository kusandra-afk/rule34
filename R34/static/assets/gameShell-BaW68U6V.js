import{E as s,a as i}from"./main-B_-ueoU3.js";function r(e,t,a,n=""){const l=document.createElement("div");l.id=e,l.className="game-overlay open gm-overlay gm-overlay--shell",l.setAttribute("role","dialog"),l.setAttribute("aria-modal","true"),l.setAttribute("aria-labelledby",t);const c=document.createElement("div");return c.className=`game-card gm-modal-shell gm-shell gm-shell--${a}${n?` ${n}`:""}`,{modal:l,card:c}}function d(e){const t=e.backBtnId?`<button type="button" class="gm-icon-btn" id="${e.backBtnId}" title="${s(e.backTitle||"Назад к выбору игр")}" aria-label="${s(e.backTitle||"Назад к выбору игр")}">
                ${i("arrowLeft",{size:18})}
            </button>`:"",a=e.closeBtnId?`<button type="button" class="gm-close-btn" id="${e.closeBtnId}" title="${s(e.closeTitle||"Закрыть")}" aria-label="${s(e.closeTitle||"Закрыть")}">
                ${i("x",{size:18})}
            </button>`:"";return`
        <div class="gm-modal-header">
            <div class="gm-modal-header-main">
                ${t}
                <div class="gm-hero-badge${e.onlineBadge?" gm-hero-badge--online":""}" aria-hidden="true">
                    ${e.iconHtml}
                </div>
                <div class="gm-title-group">
                    <h2 id="${e.titleId}" class="gm-modal-title">${e.titleHtml}</h2>
                    <p class="gm-modal-subtitle">${s(e.subtitle)}</p>
                </div>
            </div>
            ${a}
        </div>
    `}function m(e){const t=e.badge?`<span class="gm-mode-badge">${s(e.badge)}</span>`:"";return`
        <button type="button" class="gm-mode gm-mode--${e.variant}" id="${e.id}">
            <div class="gm-mode-head">
                <span class="gm-mode-icon">${i(e.iconName,{size:22})}</span>
                <span class="gm-mode-titles">
                    <span class="gm-mode-head-line">
                        <span class="gm-mode-title">${s(e.title)}</span>
                        ${t}
                    </span>
                    <span class="gm-mode-sub">${s(e.sub)}</span>
                </span>
            </div>
            <p class="gm-mode-desc">${s(e.desc)}</p>
            <div class="gm-mode-foot">
                <div class="gm-mode-meta">
                    ${e.chipsHtml}
                </div>
                <span class="gm-mode-cta">
                    <span class="gm-mode-cta-label">${s(e.ctaLabel)}</span>
                    ${i("chevronRight",{size:16})}
                </span>
            </div>
        </button>
    `}function g(e){return`
        <div ${e?`id="${e}" `:""}class="gm-warning-box">
            <span class="gm-warning-icon" aria-hidden="true">${i("key",{size:15})}</span>
            <span>Без TURN-сервера онлайн работает напрямую (STUN) в одной сети; между разными сетями укажите свой TURN (coturn и др.) в меню игр.</span>
        </div>
    `}function u(e){return`
        ${d({titleId:e.titleId,titleHtml:'Онлайн режим <span class="gm-beta">БЕТА</span>',subtitle:e.title,iconHtml:i("users",{size:22}),onlineBadge:!0})}
        <div class="gm-modal-body custom-scroll">
            <div class="gm-sync-card">
                <div class="gm-sync-spinner" aria-hidden="true"></div>
                <h3 class="gm-sync-title">${s(e.title)}</h3>
                <p class="gm-sync-desc">${s(e.subtitle)}</p>
                <div class="gm-logs">
                    <div class="gm-logs-title">Статус подключения</div>
                    <div id="${e.logId}" class="gm-logs-body">Подключение...</div>
                </div>
                <button type="button" id="${e.cancelBtnId}" class="game-btn-secondary gm-sync-cancel">Отмена</button>
            </div>
        </div>
    `}function b(e){const t=e.hasTurnKey?"":`
            <button type="button" class="gm-notice gm-notice--action" data-action="open-turn-settings">
                ${i("warning",{size:16})}
                <span class="gm-notice-text">
                    <b>TURN-релей не настроен.</b> Онлайн использует STUN напрямую; для разных сетей укажите свой TURN-сервер в меню игр.
                </span>
                <span class="gm-notice-cta" aria-hidden="true">Настроить ${i("chevronRight",{size:15})}</span>
            </button>
        `,a=e.roomDirectoryId?`
            <section id="${s(e.roomDirectoryId)}" class="gm-room-directory" aria-labelledby="${s(e.roomDirectoryId)}Title">
                <div class="gm-room-directory-head">
                    <div>
                        <h3 class="gm-panel-title" id="${s(e.roomDirectoryId)}Title">Открытые комнаты</h3>
                        <p class="gm-panel-desc">Комнаты из веб-версии и локального приложения.</p>
                    </div>
                    <button type="button" class="game-btn-secondary gm-room-directory-refresh" data-room-refresh aria-label="Обновить список комнат">
                        ${i("refresh",{size:15})} Обновить
                    </button>
                </div>
                <p class="gm-room-directory-status" role="status" aria-live="polite">Загружаем комнаты...</p>
                <div class="gm-room-directory-list" role="list"></div>
            </section>
        `:"";return`
        ${d({titleId:e.titleId,titleHtml:'Онлайн режим <span class="gm-beta">БЕТА</span>',subtitle:e.subtitle,iconHtml:i("users",{size:22}),onlineBadge:!0,closeBtnId:e.closeBtnId})}
        <div class="gm-modal-body custom-scroll">
            <div class="gm-nickbar">
                <div class="gm-nickbar-text">
                    <label class="gm-label" for="${e.nickInputId}">${i("user",{size:14})} Ваше имя</label>
                    <span class="gm-hint">Так вас увидят остальные игроки.</span>
                </div>
                <input type="text" id="${e.nickInputId}" class="game-input gm-nick-input" value="${s(e.playerName)}" placeholder="Никнейм" maxlength="20">
            </div>

            ${e.rejoinBannerHtml||""}
            ${t}

            <div class="gm-setup-grid">
                <section class="gm-panel">
                    <div class="gm-panel-head">
                        <h3 class="gm-panel-title">Присоединиться</h3>
                        <p class="gm-panel-desc">Есть код от друга? Введите его — и вы в комнате.</p>
                    </div>
                    <input type="text" id="${e.joinCodeInputId}" class="game-input gm-code-input" placeholder="Код комнаты" maxlength="5" autocomplete="off" autocapitalize="characters">
                    <input type="password" id="${e.joinPasswordInputId}" class="game-input" placeholder="Пароль, если он есть" autocomplete="new-password">
                    <button type="button" class="game-btn-secondary gm-panel-btn" id="${e.joinBtnId}">
                        ${i("arrowRight",{size:16})} Войти в комнату
                    </button>
                </section>

                <section class="gm-panel gm-panel--accent">
                    <div class="gm-panel-head">
                        <h3 class="gm-panel-title">Создать комнату</h3>
                        <p class="gm-panel-desc">${s(e.createDesc)}</p>
                    </div>
                    ${e.createExtraHtml}
                    <input type="password" id="${e.createPasswordInputId}" class="game-input" placeholder="Пароль (необязательно)" autocomplete="new-password">
                    <button type="button" class="game-btn-primary game-create-btn gm-panel-btn" id="${e.createBtnId}">
                        ${i("sparkles",{size:16})} Создать комнату
                    </button>
                </section>
            </div>
            ${a}
        </div>

        <div class="gm-modal-footer">
            <button type="button" class="game-btn-secondary game-back-btn" id="${e.backBtnId}">
                ${i("arrowLeft",{size:15})} Назад в меню
            </button>
        </div>
    `}function v(e){const t=e.isHost?"":`
            <div class="game-waiting-indicator gm-waiting">
                ${i("hourglass",{size:16})} <span>Ждём, пока организатор начнёт игру</span>
            </div>
        `;return`
        ${d({titleId:e.titleId,titleHtml:`${e.isHost?"Лобби Хоста":"Комната"} <span class="gm-beta">БЕТА</span>`,subtitle:e.subtitle,iconHtml:e.iconHtml,closeBtnId:e.closeBtnId})}
        <div class="gm-modal-body custom-scroll">
            <div class="gm-lobby">
                <div class="gm-lobby-col">
                    <div class="gm-room">
                        <div class="gm-room-info">
                            <span class="gm-label">Код комнаты</span>
                            <strong class="gm-room-code">${s(e.roomId)}</strong>
                        </div>
                        <button type="button" id="${e.copyCodeBtnId}" class="game-btn-secondary gm-btn-sm">
                            ${i("clipboard",{size:15})} <span>Копировать</span>
                        </button>
                    </div>

                    ${e.mainSlotHtml}
                </div>

                <div class="gm-lobby-col gm-lobby-col--side">
                    <div class="gm-card gm-card--players">
                        <div class="gm-card-head">
                            <span class="gm-label">Участники <b class="gm-player-count"><span id="${e.playerCountId}">1</span>/${e.maxPlayers}</b></span>
                            <span class="gm-chip gm-chip--accent">${s(e.playersBadgeText)}</span>
                        </div>
                        <div id="${e.playerListId}" class="gm-players"></div>
                    </div>

                    ${t}

                    <div class="gm-logs">
                        <div class="gm-logs-title">Логи подключения</div>
                        <div id="${e.logId}" class="gm-logs-body">Ожидание игроков...</div>
                    </div>
                </div>
            </div>
        </div>

        <div class="gm-modal-footer gm-modal-footer--lobby">
            ${e.footerPrimaryHtml}
            <button type="button" class="game-btn-secondary gm-leave" id="${e.leaveBtnId}">
                ${i("arrowLeft",{size:15})} Выйти из комнаты
            </button>
        </div>
    `}function p(e,t){return e.map(a=>{const n=a.id===t,l=a.chipClass!==void 0?a.chipClass:a.isHost?" gm-chip--host":a.ready?" gm-chip--ready":"",c=a.chipText!==void 0?a.chipText:a.isHost?"Хост":a.ready?"Готов":"Не готов";return`
                <div class="gm-player${n?" gm-player--me":""}">
                    <div class="gm-player-name">
                        ${a.isHost?i("crown",{size:16,className:"game-host-crown"}):i("user",{size:16})}
                        <span>${s(a.name)}</span>
                        ${n?'<small class="gm-you">(Вы)</small>':""}
                    </div>
                    <span class="gm-chip${l}">${s(c)}</span>
                </div>
            `}).join("")}const $={createTitle:"Создание комнаты...",createSubtitle:"Подключаемся к серверу комнат...",joinTitle:"Подключение...",joinSubtitle:e=>`Подключаемся к комнате ${e}...`,hostClosedToast:"Комната закрыта организатором. Соединение разорвано.",hostClosedModalTitle:"Комната закрыта",hostClosedModalBody:"Организатор закрыл комнату. Соединение отключено.",hostDisconnectedToast:"Соединение с организатором потеряно — можно переподключиться."};function y(e,t){const a=e&&e.message?e.message:"",n=e&&e.type?e.type:"";return t==="create"?a==="peer_broker_timeout"||n==="network"||n==="socket-error"||n==="server-error"?"Сервер сигналинга не отвечает. Проверьте интернет, VPN или укажите свой PeerJS-сервер в меню игр.":n==="unavailable-id"?"Свободный код комнаты занят, попробуйте ещё раз.":e instanceof TypeError?"Не удалось создать комнату. Проверьте соединение.":a||"Не удалось создать комнату. Проверьте соединение.":a==="password_required"?"Комната защищена паролем — введите его.":a==="invalid_password"?"Неверный пароль комнаты.":e instanceof TypeError?"Не удалось подключиться. Проверьте соединение.":a||"Комната не найдена или недоступна."}function h(e,t){return t?{message:`Комната ${e} закрыта. Соединение отключено.`,iconName:"ban"}:{message:`Вы покинули комнату ${e}. Соединение отключено.`,iconName:"logOut"}}function f(e,t,a){return t==="joined"?{message:`Игрок "${e}" ${a?"подключился к игре":"вошел в лобби"}`,type:"info",iconName:"user"}:t==="disconnected"?{message:`Игрок "${e}" отключился`,type:"danger",iconName:"logOut"}:{message:`Игрок "${e}" ${a?"вышел из игры":"покинул лобби"}`,type:"danger",iconName:"logOut"}}export{$ as O,v as a,p as b,r as c,u as d,y as e,f,h as g,d as h,m as i,g as j,b as r};
