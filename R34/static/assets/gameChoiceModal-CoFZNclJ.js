import{t as i,a as x,o as se,c as oe,b as ie}from"./main-DeVUjBVT.js";import{f as Te,O as ue,g as Ne,s as xe}from"./pendingRoomJoin-CV6WjRgL.js";import{R as Ue,g as we,a as Ae,b as Re,h as ce,l as _,c as Ee,p as Ie,s as le,t as re,d as de,e as Pe,f as Be,i as Me,j as Le}from"./networkConfig-CJwN755m.js";import"./festiveIcon-QigLzpUG.js";import"./vendor-react-BjXWrvmJ.js";const E="http://www.w3.org/2000/svg";function $e(s){const c=document.createElementNS(E,"svg");if(c.setAttribute("viewBox","0 0 24 24"),c.setAttribute("fill","none"),c.setAttribute("stroke","currentColor"),c.setAttribute("stroke-width","1.8"),c.setAttribute("stroke-linecap","round"),c.setAttribute("stroke-linejoin","round"),c.setAttribute("aria-hidden","true"),s==="puzzle"){const o=document.createElementNS(E,"path");o.setAttribute("d","M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"),c.appendChild(o)}else if(s==="scales"){const o=document.createElementNS(E,"path");o.setAttribute("d","M12 3v18M5 7h14M5 7l-3 7h6L5 7zm14 0-3 7h6l-3-7zM8 21h8"),c.appendChild(o)}else{const o=document.createElementNS(E,"rect");o.setAttribute("x","3"),o.setAttribute("y","7"),o.setAttribute("width","18"),o.setAttribute("height","14"),o.setAttribute("rx","2");const S=document.createElementNS(E,"path");S.setAttribute("d","m7 3 5 4 5-4"),c.append(o,S)}return c}function qe(){const s=document.createElementNS(E,"svg");s.setAttribute("viewBox","0 0 24 24"),s.setAttribute("fill","none"),s.setAttribute("stroke","currentColor"),s.setAttribute("stroke-width","2"),s.setAttribute("stroke-linecap","round"),s.setAttribute("stroke-linejoin","round"),s.setAttribute("aria-hidden","true");const c=document.createElementNS(E,"path");c.setAttribute("d","M7 10V7a5 5 0 0 1 10 0v3");const o=document.createElementNS(E,"rect");return o.setAttribute("x","4"),o.setAttribute("y","10"),o.setAttribute("width","16"),o.setAttribute("height","11"),o.setAttribute("rx","2"),s.append(c,o),s}function Oe(s){return s.mode==="coop"?i("Вместе"):s.mode==="race"?i("Гонка"):s.mode==="watch"?i("Просмотр"):s.mode}function Z(s){const c=i(s.label);return s.beta?`${c} ${i("БЕТА")}`:c}function ze(s,c){const o=ue.find(m=>m.gameType===s.gameType);if(!o)return document.createElement("div");const S=document.createElement("article");S.className="game-choice-online-room",S.setAttribute("role","listitem");const b=document.createElement("span");b.className="game-choice-online-room-icon",b.appendChild($e(o.icon));const t=document.createElement("div");t.className="game-choice-online-room-details";const l=document.createElement("strong");l.className="game-choice-online-room-game",l.textContent=Z(o);const h=document.createElement("span");h.className="game-choice-online-room-host",h.textContent=s.hostName;const u=document.createElement("span");u.className="game-choice-online-room-meta",u.textContent=`${Oe(s)} · ${s.players}/${s.maxPlayers}`,t.append(l,h,u);const g=document.createElement("div");if(g.className="game-choice-online-room-actions",s.hasPassword){const m=document.createElement("span");m.className="game-choice-online-room-lock",m.setAttribute("role","img"),m.setAttribute("aria-label",i("Защищена паролем")),m.title=i("Защищена паролем"),m.appendChild(qe()),g.appendChild(m)}const r=document.createElement("button");return r.type="button",r.className="game-choice-online-join",r.textContent=s.players>=s.maxPlayers?i("Заполнена"):i("Войти"),r.disabled=s.players>=s.maxPlayers,r.setAttribute("aria-label",`${i("Войти")} · ${Z(o)} · ${s.hostName}`),r.addEventListener("click",()=>c(s)),g.appendChild(r),S.append(b,t,g),S}function Je(s,c){const o=document.createElement("div");o.className="game-choice-online-toolbar";const S=document.createElement("h3");S.className="game-choice-online-title",S.textContent=i("Открытые комнаты");const b=document.createElement("button");b.type="button",b.className="game-choice-online-refresh",b.textContent=i("Обновить"),b.setAttribute("aria-label",i("Обновить список комнат")),o.append(S,b);const t=document.createElement("div");t.className="game-choice-online-filters",t.setAttribute("role","group"),t.setAttribute("aria-label",i("Фильтр игр"));const l=document.createElement("p");l.className="game-choice-online-status",l.setAttribute("role","status"),l.setAttribute("aria-live","polite");const h=document.createElement("button");h.type="button",h.className="game-choice-online-retry",h.textContent=i("Повторить"),h.hidden=!0;const u=document.createElement("div");u.className="game-choice-online-list",u.setAttribute("role","list"),s.append(o,t,l,h,u);let g="all",r=[],m=!1,v=!1,U=null,k=null;const J=()=>{const p=[{key:"all",label:i("Все")},...ue.map(T=>({key:T.gameType,label:Z(T)}))];t.replaceChildren(...p.map(({key:T,label:K})=>{const I=document.createElement("button");return I.type="button",I.className="game-choice-online-filter",I.textContent=K,I.setAttribute("aria-pressed",T===g?"true":"false"),I.addEventListener("click",()=>{g=T,J(),L()}),I}))},L=()=>{const p=g==="all"?r:r.filter(T=>T.gameType===g);u.replaceChildren(...p.map(T=>ze(T,c.onJoin))),r.length>0&&p.length===0&&(l.textContent=i("Открытых комнат пока нет."))},C=async()=>{if(v||!m)return;k==null||k.abort();const p=new AbortController;k=p,b.disabled=!0,h.hidden=!0,l.textContent=i("Загружаем комнаты..."),l.dataset.state="loading",u.replaceChildren();try{if(r=await Te(void 0,p.signal),v||p.signal.aborted)return;c.onCountChange(r.length),L(),l.textContent=r.length===0?i("Открытых комнат пока нет."):i("Найдено комнат:")+` ${r.length}`,l.dataset.state=r.length===0?"empty":"ready"}catch(T){if(p.signal.aborted)return;console.error("[OnlineRooms] Failed to load rooms:",T),l.textContent=i("Не удалось загрузить список. Проверьте соединение и обновите."),l.dataset.state="error",h.hidden=!1}finally{k===p&&(k=null,v||(b.disabled=!1))}},j=()=>{U&&(clearInterval(U),U=null),k==null||k.abort(),k=null};return b.addEventListener("click",()=>void C()),h.addEventListener("click",()=>void C()),J(),{setVisible(p){v||m===p||(m=p,m?(C(),U=setInterval(()=>void C(),15e3)):j())},destroy(){v||(v=!0,m=!1,j(),s.replaceChildren(),c.onCountChange(null))}}}function _e(s,c,o,S){const b=document.getElementById("game-choice-modal");b&&b.remove();const t=document.createElement("div");t.id="game-choice-modal",t.className="game-choice-modal-overlay",t.setAttribute("role","dialog"),t.setAttribute("aria-modal","true"),t.setAttribute("aria-labelledby","gameChoiceTitle");const l=document.createElement("div");l.className="game-choice-modal-content";let h="";try{h=localStorage.getItem(Ue)||localStorage.getItem("r34_metered_key")||localStorage.getItem("gameMeteredKey")||localStorage.getItem("hlMeteredKey")||we()}catch{h=""}const u=Ae(),g=Re(),r=ce();l.innerHTML=`
        <div class="game-choice-header">
            <div class="game-choice-header-main">
                <div class="game-choice-hero-badge" aria-hidden="true">${x("gamepad",{size:22})}</div>
                <div class="game-choice-title-group">
                    <h2 id="gameChoiceTitle" class="game-choice-title">Выбор Игры</h2>
                    <p class="game-choice-subtitle">Выберите во что хотите сыграть:</p>
                </div>
            </div>
            <button id="closeGameChoiceBtn" type="button" class="game-choice-close-btn" aria-label="Закрыть выбор игры">${x("x",{size:18})}</button>
        </div>

        <div class="game-choice-tabs" role="tablist" aria-label="${i("Разделы меню игр")}">
            <button type="button" id="gameChoiceGamesTab" class="game-choice-tab" role="tab"
                aria-selected="true" aria-controls="gameChoiceGamesPanel" tabindex="0">${i("Игры")}</button>
            <button type="button" id="gameChoiceOnlineTab" class="game-choice-tab" role="tab"
                aria-selected="false" aria-controls="gameChoiceOnlinePanel" tabindex="-1">
                <span>${i("Онлайн")}</span> <span id="gameChoiceOnlineCount" class="game-choice-tab-count"></span>
            </button>
        </div>

        <div id="gameChoiceGamesPanel" class="custom-scroll game-choice-scroll"
            role="tabpanel" aria-labelledby="gameChoiceGamesTab" tabindex="0">
            <section class="game-choice-section">
                <div class="game-choice-section-title">Доступно сейчас</div>
                <div class="game-choice-cards-grid">
                    <button type="button" id="selectPuzzleBtn" class="game-choice-btn">
                        <span class="game-choice-btn-icon" aria-hidden="true">${x("puzzle",{size:22})}</span>
                        <span class="game-choice-btn-body">
                            <span class="game-choice-btn-head">
                                <span class="game-choice-btn-text">Пазл</span>
                            </span>
                            <span class="game-choice-btn-sub">Соберите картинку из элементов</span>
                        </span>
                        <span class="game-choice-btn-arrow" aria-hidden="true">${x("chevronRight",{size:18})}</span>
                    </button>

                    <button type="button" id="selectGuessBtn" class="game-choice-btn">
                        <span class="game-choice-btn-icon game-choice-btn-icon--guess" aria-hidden="true">
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7 2 14h6z"/><path d="M19 7l-3 7h6z"/><path d="M8 21h8"/></svg>
                        </span>
                        <span class="game-choice-btn-body">
                            <span class="game-choice-btn-head">
                                <span class="game-choice-btn-text">Больше / Меньше</span>
                            </span>
                            <span class="game-choice-btn-sub">Угадай, у какого персонажа больше постов</span>
                        </span>
                        <span class="game-choice-btn-arrow" aria-hidden="true">${x("chevronRight",{size:18})}</span>
                    </button>

                    <button type="button" id="selectWatchBtn" class="game-choice-btn game-choice-btn--wide">
                        <span class="game-choice-btn-icon game-choice-btn-icon--watch" aria-hidden="true">${x("tv",{size:22})}</span>
                        <span class="game-choice-btn-body">
                            <span class="game-choice-btn-head">
                                <span class="game-choice-btn-text">Дрочка за ручки</span>
                                <span class="game-choice-beta-badge">${i("БЕТА")}</span>
                            </span>
                            <span class="game-choice-btn-sub">Смотрите галерею и полный экран вместе через P2P</span>
                        </span>
                        <span class="game-choice-btn-arrow" aria-hidden="true">${x("chevronRight",{size:18})}</span>
                    </button>
                </div>
            </section>

            <div class="game-choice-upcoming-strip" aria-label="Скоро в разделе игр">
                <span class="game-choice-upcoming-label">Скоро:</span>
                <span class="game-choice-upcoming-pill">Угадай тег / Персонажа</span>
                <span class="game-choice-upcoming-pill">Детектив</span>
                <span class="game-choice-upcoming-pill">Рейтинг / Драфт артов</span>
            </div>

            <details class="game-choice-api-box game-choice-network-details${r?" has-saved-key":""}" id="gameTurnConfigBox">
                <summary class="game-choice-api-top game-choice-network-summary">
                    <span class="game-choice-api-heading">
                        <span class="game-choice-inst-icon" aria-hidden="true">${x("key",{size:15})}</span>
                        <span class="game-choice-inst-tag">Настройки сети для онлайна (STUN / TURN)</span>
                    </span>
                    <span class="game-choice-network-meta">
                        <span class="game-choice-network-pill">${r?"Свой TURN":"Только STUN"}</span>
                        <span class="game-choice-network-chevron" aria-hidden="true">${x("chevronRight",{size:16})}</span>
                    </span>
                </summary>

                <div class="game-choice-network-body">
                    <div class="game-choice-network-help-row">
                        <button type="button" id="gameKeyInstructionsBtn" class="game-choice-inst-btn">
                            <span class="game-choice-inst-link">Как настроить?</span>
                            ${x("chevronRight",{size:16})}
                        </button>
                    </div>

                    <div class="game-choice-provider-tabs" role="tablist" aria-label="Выбор TURN-провайдера">
                        <button type="button" class="game-choice-provider-tab" data-turn-tab="custom" role="tab">Свой TURN / STUN</button>
                        <button type="button" class="game-choice-provider-tab" data-turn-tab="none" role="tab">Только STUN</button>
                        <button type="button" class="game-choice-provider-tab" data-turn-tab="metered" role="tab">Пресет релея</button>
                    </div>

                    <div id="gameTurnPanelCustom" class="game-choice-turn-panel">
                        <p class="game-choice-none-note">Нужен, только если не удаётся соединиться с другом через разный интернет. Вставьте готовый JSON (например с rstream.io) или адреса серверов вручную — поля заполнятся сами.</p>
                        <textarea id="gameCustomTurnUrls" class="game-choice-input game-choice-textarea" rows="2" placeholder="URL построчно (turn:host:3478) или JSON от TURN-сервиса" spellcheck="false" aria-label="URL TURN или STUN серверов"></textarea>
                        <div class="game-choice-turn-grid">
                            <input type="text" id="gameCustomTurnUser" class="game-choice-input" placeholder="Username (необязательно)" autocomplete="off" spellcheck="false" aria-label="TURN Username">
                            <input type="password" id="gameCustomTurnCred" class="game-choice-input" placeholder="Password / Credential (необязательно)" autocomplete="off" spellcheck="false" aria-label="TURN Credential">
                        </div>
                        <div class="game-choice-turn-actions">
                            <button type="button" id="gameCheckCustomTurnBtn" class="game-choice-check-btn">Проверить и сохранить TURN</button>
                            <button type="button" id="gameClearCustomTurnBtn" class="game-choice-clear-btn">Сбросить</button>
                        </div>
                    </div>

                    <div id="gameTurnPanelNone" class="game-choice-turn-panel" hidden>
                        <p class="game-choice-none-note">Режим по умолчанию без ключей и регистраций. Подходит, если вы в одном Wi-Fi или связь напрямую работает сама.</p>
                        <div class="game-choice-turn-actions">
                            <button type="button" id="gameUseStunOnlyBtn" class="game-choice-clear-btn">Применить режим «Только STUN»</button>
                        </div>
                    </div>

                    <div id="gameTurnPanelMetered" class="game-choice-turn-panel" hidden>
                        <p class="game-choice-none-note">Быстрый вход по короткому ключу <code>username.password</code> (если у вас уже есть аккаунт вроде Metered.ca).</p>
                        <div class="game-choice-key-stack">
                            <input type="text" id="gameRelayKeyInput" class="game-choice-input" placeholder="username.password" autocomplete="off" spellcheck="false" aria-label="Ключ TURN-провайдера">
                            <button type="button" id="gameCheckRelayKeyBtn" class="game-choice-check-btn">Проверить и сохранить ключ</button>
                        </div>
                    </div>

                    <div id="gameTurnStatus" class="game-choice-key-status" role="status" aria-live="polite" hidden></div>

                    <details class="game-choice-signaling-details" ${g.enabled?"open":""}>
                        <summary class="game-choice-signaling-summary">Свой сервер сигналинга PeerJS (для продвинутых)</summary>
                        <div class="game-choice-signaling-body">
                            <p class="game-choice-none-note">Обычно менять не нужно: комнаты создаются через публичный <code>0.peerjs.com</code>. Если он недоступен или вы подняли свой <code>peerjs-server</code>, укажите его здесь (для локальной сети без HTTPS снимите галочку TLS).</p>
                            <div class="game-choice-turn-grid">
                                <input type="text" id="gameSigHostInput" class="game-choice-input" placeholder="peer.example.com или 192.168.1.10" autocomplete="off" spellcheck="false" aria-label="PeerJS Host">
                                <input type="text" id="gameSigPortInput" class="game-choice-input" placeholder="Порт (напр. 443 или 9000)" autocomplete="off" inputmode="numeric" aria-label="PeerJS Port">
                            </div>
                            <div class="game-choice-turn-grid">
                                <input type="text" id="gameSigPathInput" class="game-choice-input" placeholder="Путь (по умолчанию /)" autocomplete="off" spellcheck="false" aria-label="PeerJS Path">
                                <label class="game-choice-mini-check">
                                    <input type="checkbox" id="gameSigSecureCheckbox">
                                    <span>Использовать TLS (wss:// / https://)</span>
                                </label>
                            </div>
                            <div class="game-choice-turn-actions">
                                <button type="button" id="gameSigSaveBtn" class="game-choice-check-btn" aria-label="Сохранить настройки сервера сигналинга PeerJS">Сохранить сигналинг</button>
                                <button type="button" id="gameSigResetBtn" class="game-choice-clear-btn" aria-label="Сбросить сервер сигналинга на 0.peerjs.com">Вернуть 0.peerjs.com</button>
                            </div>
                            <div id="gameSigStatus" class="game-choice-key-status" role="status" aria-live="polite" hidden></div>
                        </div>
                    </details>
                </div>
            </details>
        </div>
        <div id="gameChoiceOnlinePanel" class="custom-scroll game-choice-scroll game-choice-online-panel"
            role="tabpanel" aria-labelledby="gameChoiceOnlineTab" tabindex="0" hidden></div>
    `,t.appendChild(l),document.body.appendChild(t);let m=!1,v=null;const U=()=>{m||(m=!0,v==null||v.destroy(),v=null,t.dataset.closing="1",oe(t),t.style.animation="fadeOut 0.18s ease-out forwards",l.style.animation="slideDown 0.18s cubic-bezier(0.4, 0, 0.2, 1) forwards",setTimeout(()=>{t.remove(),ie()},180))},k=t.querySelector("#closeGameChoiceBtn");k.onclick=U,t.onclick=e=>{e.target===t&&U()},se({element:t,focusContainer:l,onClose:U,initialFocus:k});const J=t.querySelector("#gameChoiceGamesTab"),L=t.querySelector("#gameChoiceOnlineTab"),C=[J,L],j=t.querySelector("#gameChoiceGamesPanel"),p=t.querySelector("#gameChoiceOnlinePanel"),T=t.querySelector("#gameChoiceOnlineCount");v=Je(p,{onCountChange:e=>{T.textContent=e===null?"":` · ${e}`,L.setAttribute("aria-label",e===null?i("Онлайн"):`${i("Онлайн")} · ${e}`)},onJoin:e=>{const a=Ne(e.gameType);a&&(xe({gameType:e.gameType,id:e.id,hasPassword:e.hasPassword}),U(),a.openLobby())}});const K=e=>{C.forEach((a,n)=>{const y=n===e;a.setAttribute("aria-selected",y?"true":"false"),a.tabIndex=y?0:-1}),j.hidden=e!==0,p.hidden=e!==1,v==null||v.setVisible(e===1)};C.forEach((e,a)=>e.addEventListener("click",()=>K(a))),t.querySelector('[role="tablist"]').addEventListener("keydown",e=>{const a=C.indexOf(document.activeElement);if(a<0)return;let n=a;if(e.key==="ArrowRight")n=(a+1)%C.length;else if(e.key==="ArrowLeft")n=(a+C.length-1)%C.length;else if(e.key==="Home")n=0;else if(e.key==="End")n=C.length-1;else return;e.preventDefault(),K(n),C[n].focus()}),t.querySelector("#selectPuzzleBtn").onclick=()=>{U(),typeof s=="function"&&s()},t.querySelector("#selectGuessBtn").onclick=()=>{U(),typeof c=="function"&&c()},t.querySelector("#selectWatchBtn").onclick=()=>{U(),typeof S=="function"&&S()};const $=t.querySelector("#gameTurnConfigBox"),P=t.querySelector("#gameTurnStatus"),me=t.querySelector("#gameKeyInstructionsBtn"),ee=Array.from(t.querySelectorAll("[data-turn-tab]")),he=t.querySelector("#gameTurnPanelCustom"),ge=t.querySelector("#gameTurnPanelMetered"),pe=t.querySelector("#gameTurnPanelNone"),w=t.querySelector("#gameCustomTurnUrls"),R=t.querySelector("#gameCustomTurnUser"),q=t.querySelector("#gameCustomTurnCred"),M=t.querySelector("#gameCheckCustomTurnBtn"),be=t.querySelector("#gameClearCustomTurnBtn"),te=t.querySelector("#gameRelayKeyInput"),N=t.querySelector("#gameCheckRelayKeyBtn"),ve=t.querySelector("#gameUseStunOnlyBtn"),V=t.querySelector("#gameSigHostInput"),W=t.querySelector("#gameSigPortInput"),D=t.querySelector("#gameSigPathInput"),Y=t.querySelector("#gameSigSecureCheckbox"),ye=t.querySelector("#gameSigSaveBtn"),fe=t.querySelector("#gameSigResetBtn"),G=t.querySelector("#gameSigStatus"),O=(e,a,n="error")=>{e&&(e.textContent=a,e.hidden=!1,e.classList.toggle("is-ok",n==="ok"),e.classList.toggle("is-error",n!=="ok"))},d=(e,a="error")=>O(P,e,a),ae=t.querySelector(".game-choice-network-pill"),H=()=>{const e=ce();$&&$.classList.toggle("has-saved-key",e),ae&&(ae.textContent=e?"Свой TURN":"Только STUN")},ne=e=>{ee.forEach(a=>{const n=a.dataset.turnTab===e;a.classList.toggle("is-active",n),a.setAttribute("aria-selected",n?"true":"false")}),he.hidden=e!=="custom",ge.hidden=e!=="metered",pe.hidden=e!=="none",P&&(P.hidden=!0)};let A=Array.isArray(u.iceServers)&&u.iceServers.length>0?u.iceServers:null,B=null;w.value=u.urls,R.value=u.username,q.value=u.credential,te.value=h,V.value=g.host,W.value=g.port,D.value=g.path||"/",Y.checked=g.enabled?g.secure:!0;const F=(e,a)=>{const n=Le(e);if(!n.ok)return a&&d(n.error),!1;if(w.value=n.urls.join(`
`),R.value=n.username,q.value=n.credential,A=n.hasMixedCredentials?n.iceServers:null,B=n.ttlSeconds,n.ttlSeconds){const y=Math.max(1,Math.round(n.ttlSeconds/60));d(`✅ JSON распознан (${n.urls.length} URL). Временный ключ действует ~${y} мин — нажмите «Проверить и сохранить TURN».`,"ok")}else d(`✅ JSON распознан (${n.urls.length} URL). Нажмите «Проверить и сохранить TURN».`,"ok");return!0};w.addEventListener("input",()=>{_(w.value)?F(w.value,!1):(A=null,B=null)}),w.addEventListener("paste",()=>{setTimeout(()=>{_(w.value)&&F(w.value,!0)},0)}),R.addEventListener("input",()=>{A=null,B=null}),R.addEventListener("paste",()=>{setTimeout(()=>{_(R.value)&&F(R.value,!0)},0)}),q.addEventListener("input",()=>{A=null,B=null}),ne(u.provider),ee.forEach(e=>{e.addEventListener("click",()=>{const a=e.dataset.turnTab;ne(a)})}),o!=null&&o.openTurnSettings&&$ instanceof HTMLDetailsElement&&($.open=!0,requestAnimationFrame(()=>{$.scrollIntoView({behavior:"smooth",block:"center"})})),me.onclick=()=>{const e=document.createElement("div");e.className="instr-modal-overlay",e.setAttribute("role","dialog"),e.setAttribute("aria-modal","true"),e.setAttribute("aria-labelledby","instrModalTitle"),e.innerHTML=`
            <div class="instr-modal-box">
                <div class="instr-modal-header">
                    <div class="instr-modal-header-left">
                        <div class="instr-modal-icon" aria-hidden="true">${x("key",{size:16})}</div>
                        <h2 id="instrModalTitle" class="instr-modal-title">Настройка TURN и сигналинга</h2>
                    </div>
                    <button type="button" id="closeInstrBtn" class="instr-modal-close" aria-label="Закрыть инструкцию">${x("x",{size:18})}</button>
                </div>

                <div class="instr-modal-body custom-scroll">
                    <p class="instr-modal-body-p">Обычно играть онлайн можно вообще без настроек (вкладка <b>Только STUN</b>). Менять параметры нужно, только если у вас и друга не получается соединиться через разный интернет:</p>

                    <div class="instr-modal-steps-box">
                        <ol class="instr-modal-ol">
                            <li class="instr-modal-li">
                                <b>Самый простой способ — вставить JSON (вкладка «Свой TURN / STUN»):</b> откройте любой TURN-сервис (например <a href="https://rstream.io/tools/turn-server" target="_blank" rel="noopener noreferrer" class="instr-modal-link">rstream.io/tools/turn-server</a>, Cloudflare TURN или ExpressTURN), скопируйте выданный JSON-блок и вставьте его в верхнее поле — адреса, логин и пароль подставятся сами. Затем нажмите <b>«Проверить и сохранить TURN»</b>. Временные ключи (где есть <code class="instr-modal-code">ttl</code>, например 3600) действуют около часа — перед новой игрой их нужно обновить. Также можно указать данные от своего <code class="instr-modal-code">coturn</code> вручную.
                            </li>
                            <li class="instr-modal-li">
                                <b>Ничего не настраивать (вкладка «Только STUN»):</b> выберите этот режим, если играете в одном Wi-Fi / домашней сети или связь напрямую работает без посредника.
                            </li>
                            <li class="instr-modal-li">
                                <b>По ключу Username.Password (вкладка «Пресет релея»):</b> если у вас уже есть готовый ключ с точкой (например от <a href="https://dashboard.metered.ca/signup?tool=turnserver" target="_blank" rel="noopener noreferrer" class="instr-modal-link">Metered.ca</a>), вставьте его туда.
                            </li>
                            <li class="instr-modal-li">
                                <b>Свой PeerJS-сигналинг (для продвинутых):</b> менять не нужно, если комнаты создаются. Если публичный <code class="instr-modal-code">0.peerjs.com</code> заблокирован или вы подняли свой сервер (<code class="instr-modal-code">npx peerjs --port 9000 --path /myapp</code>), укажите его адрес ниже. Для локальной сети без HTTPS снимите галочку TLS.
                            </li>
                        </ol>
                    </div>

                    <div class="instr-modal-footer-note">
                        ${x("lightbulb",{size:14})}
                        <span>Все сетевые параметры хранятся только локально в вашем браузере.</span>
                    </div>
                </div>

                <div class="instr-modal-footer">
                    <button type="button" id="okInstrBtn" class="instr-modal-ok-btn">Понятно</button>
                </div>
            </div>
        `,document.body.appendChild(e),requestAnimationFrame(()=>e.classList.add("is-visible"));let a=!1;const n=()=>{a||(a=!0,e.dataset.closing="1",oe(e),e.classList.remove("is-visible"),e.style.opacity="0",setTimeout(()=>{e.remove(),ie()},240))},y=e.querySelector("#closeInstrBtn");y.onclick=n;const f=e.querySelector("#okInstrBtn");f&&(f.onclick=n),e.onclick=z=>{z.target===e&&n()},se({element:e,focusContainer:e.querySelector(".instr-modal-box")||e,onClose:n,initialFocus:f||y})},M.onclick=async()=>{let e=w.value.trim();if(_(e)){if(!F(e,!0))return;e=w.value.trim()}const a=R.value.trim(),n=q.value.trim();if(!e){d("Укажите хотя бы один URL (например turn:host:3478 или stun:host:3478).");return}const y=Ee(e);if(y){d(`Неверный URL «${y}». Адрес должен начинаться с stun:, stuns:, turn: или turns:.`);return}const f=Ie(e);if(f.length===0){d("Не найдено корректных STUN/TURN URL.");return}const z=f.filter(X=>/^turns?:/i.test(X));if(le({provider:"custom",urls:f.join(`
`),username:a,credential:n,...A&&A.length>0?{iceServers:A}:{}}),H(),z.length===0){d("✅ Свои STUN-серверы сохранены.","ok");return}const Se=M.textContent;M.textContent="Проверка...",M.disabled=!0,P&&(P.hidden=!0);const Q={urls:z};a&&(Q.username=a),n&&(Q.credential=n);const ke=A&&A.length>0?A:[Q],Ce=await re(ke);if(M.disabled=!1,M.textContent=Se,Ce)if(B){const X=Math.max(1,Math.round(B/60));d(`✅ TURN-сервер проверен и сохранён (временный ключ ~${X} мин).`,"ok")}else d("✅ TURN-сервер проверен и сохранён.","ok");else d("⚠️ Настройки сохранены, но relay-кандидат не получен за 7 сек. Проверьте адрес, порт и логин/пароль.")},be.onclick=()=>{w.value="",R.value="",q.value="",A=null,B=null,de(),H(),d("✅ Свои TURN-настройки сброшены (активен режим «Только STUN»).","ok")},ve.onclick=()=>{de(),H(),d("✅ Включён режим «Только STUN» (без сторонних TURN-аккаунтов).","ok")},N.onclick=async()=>{const e=te.value.trim();if(!e){d("Введите пару Username.Password для пресета релея.");return}if(P&&(P.hidden=!0),/^[0-9a-fA-F]{32,120}$/.test(e)){d("⚠️ Похоже, вы вставили API-ключ от Rule34. Нужна пара Username.Password от TURN-сервера.");return}const a=e.indexOf(".");if(a===-1||a===0||a===e.length-1){d('⚠️ Неверный формат. Нужно "Username.Password" через точку, без пробелов.');return}const n=e.slice(0,a),y=e.slice(a+1),f=N.textContent;N.textContent="Проверка...",N.disabled=!0;try{if(await re([{urls:"turn:global.relay.metered.ca:80",username:n,credential:y}])){try{localStorage.setItem("r34_relay_key",e),localStorage.removeItem("gameMeteredKey"),localStorage.removeItem("hlMeteredKey")}catch{}le({provider:"metered",urls:"",username:"",credential:""}),Pe(),H(),N.textContent="✅ Сохранено!",N.style.background="#10b981",d("✅ Ключ проверен и сохранён.","ok"),setTimeout(()=>{N.textContent=f,N.style.background="",N.disabled=!1},3e3)}else N.disabled=!1,N.textContent=f,d("❌ Не удалось получить TURN-соединение с этими данными. Проверьте Username/Password в TURN Credentials.")}catch{N.disabled=!1,N.textContent=f,d("❌ Не удалось подключиться к Metered.ca. Проверьте интернет-соединение.")}},ye.onclick=()=>{const e=V.value.trim(),a=W.value.trim(),n=D.value.trim()||"/",y=Y.checked;if(!e){O(G,"Укажите хост PeerJS-сервера (или нажмите «Вернуть 0.peerjs.com»).");return}if(a){const f=parseInt(a,10);if(!Number.isFinite(f)||f<=0||f>65535){O(G,"Порт должен быть числом от 1 до 65535.");return}}Be({host:e,port:a,path:n,secure:y}),O(G,`✅ Сигналинг сохранён: ${y?"wss":"ws"}://${e.replace(/^https?:\/\//i,"")}${a?":"+a:""}${n.startsWith("/")?n:"/"+n}`,"ok")},fe.onclick=()=>{V.value="",W.value="",D.value="/",Y.checked=!0,Me(),O(G,"✅ Возвращён публичный сервер 0.peerjs.com.","ok")}}export{_e as openGameChoiceModal};
