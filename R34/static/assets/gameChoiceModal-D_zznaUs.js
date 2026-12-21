import{i,o as j,c as H,s as _}from"./main-W0vhlqSW.js";import{R as ie,g as le,a as re,b as de,h as F,l as x,c as ue,p as me,s as G,t as W,d as Y,e as ge,f as pe,i as he,j as be}from"./networkConfig-CJwN755m.js";import"./useI18n-Bx7HYkBu.js";import"./vendor-react-BjXWrvmJ.js";function Te(w,L){const $=document.getElementById("game-choice-modal");$&&$.remove();const t=document.createElement("div");t.id="game-choice-modal",t.className="game-choice-modal-overlay",t.setAttribute("role","dialog"),t.setAttribute("aria-modal","true"),t.setAttribute("aria-labelledby","gameChoiceTitle");const v=document.createElement("div");v.className="game-choice-modal-content";let N="";try{N=localStorage.getItem(ie)||localStorage.getItem("r34_metered_key")||localStorage.getItem("gameMeteredKey")||localStorage.getItem("hlMeteredKey")||le()}catch{N=""}const m=re(),h=de(),D=F();v.innerHTML=`
        <div class="game-choice-header">
            <div class="game-choice-header-main">
                <div class="game-choice-hero-badge" aria-hidden="true">${i("gamepad",{size:22})}</div>
                <div class="game-choice-title-group">
                    <h2 id="gameChoiceTitle" class="game-choice-title">Выбор Игры</h2>
                    <p class="game-choice-subtitle">Выберите во что хотите сыграть:</p>
                </div>
            </div>
            <button id="closeGameChoiceBtn" type="button" class="game-choice-close-btn" aria-label="Закрыть выбор игры">${i("x",{size:18})}</button>
        </div>

        <div class="custom-scroll game-choice-scroll">
            <section class="game-choice-section">
                <div class="game-choice-section-title">Доступно сейчас</div>
                <div class="game-choice-cards-grid">
                    <button type="button" id="selectPuzzleBtn" class="game-choice-btn">
                        <span class="game-choice-btn-icon" aria-hidden="true">${i("puzzle",{size:22})}</span>
                        <span class="game-choice-btn-body">
                            <span class="game-choice-btn-head">
                                <span class="game-choice-btn-text">Пазл</span>
                            </span>
                            <span class="game-choice-btn-sub">Соберите картинку из элементов</span>
                        </span>
                        <span class="game-choice-btn-arrow" aria-hidden="true">${i("chevronRight",{size:18})}</span>
                    </button>

                    <button type="button" id="selectGuessBtn" class="game-choice-btn game-choice-btn--wip">
                        <span class="game-choice-btn-icon game-choice-btn-icon--guess" aria-hidden="true">
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7 2 14h6z"/><path d="M19 7l-3 7h6z"/><path d="M8 21h8"/></svg>
                        </span>
                        <span class="game-choice-btn-body">
                            <span class="game-choice-btn-head">
                                <span class="game-choice-btn-text">Больше / Меньше</span>
                                <span class="game-choice-wip-badge">в разработке</span>
                            </span>
                            <span class="game-choice-btn-sub">Угадай, у какого персонажа больше постов</span>
                        </span>
                        <span class="game-choice-btn-arrow" aria-hidden="true">${i("chevronRight",{size:18})}</span>
                    </button>
                </div>
            </section>

            <section class="game-choice-section">
                <div class="game-choice-section-title muted">Новые игры (планируется)</div>
                <div class="game-choice-upcoming-grid">
                    <button type="button" disabled class="game-choice-btn-disabled">
                        <span class="game-choice-btn-icon disabled" aria-hidden="true">${i("tag",{size:18})}</span>
                        <span class="game-choice-btn-body">
                            <span class="game-choice-btn-text game-choice-btn-text-muted">Угадай тег / Персонажа</span>
                            <span class="game-choice-btn-sub">Викторина на знание тегов наперегонки</span>
                        </span>
                    </button>

                    <button type="button" disabled class="game-choice-btn-disabled">
                        <span class="game-choice-btn-icon disabled" aria-hidden="true">${i("search",{size:18})}</span>
                        <span class="game-choice-btn-body">
                            <span class="game-choice-btn-text game-choice-btn-text-muted">Детектив: Найди фрагмент</span>
                            <span class="game-choice-btn-sub">Игра на внимательность наперегонки</span>
                        </span>
                    </button>

                    <button type="button" disabled class="game-choice-btn-disabled">
                        <span class="game-choice-btn-icon disabled" aria-hidden="true">${i("star",{size:18})}</span>
                        <span class="game-choice-btn-body">
                            <span class="game-choice-btn-text game-choice-btn-text-muted">Рейтинг / Драфт артов</span>
                            <span class="game-choice-btn-sub">Совместный выбор лучших артов</span>
                        </span>
                    </button>
                </div>
            </section>

            <section class="game-choice-api-box${D?" has-saved-key":""}" id="gameTurnConfigBox">
                <div class="game-choice-api-top">
                    <div class="game-choice-api-heading">
                        <span class="game-choice-inst-icon" aria-hidden="true">${i("key",{size:15})}</span>
                        <span class="game-choice-inst-tag">Сеть для онлайн-игр (TURN и сигналинг)</span>
                    </div>
                    <button type="button" id="gameKeyInstructionsBtn" class="game-choice-inst-btn">
                        <span class="game-choice-inst-link">Как настроить?</span>
                        ${i("chevronRight",{size:16})}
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

                <details class="game-choice-signaling-details" ${h.enabled?"open":""}>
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
                            <button type="button" id="gameSigSaveBtn" class="game-choice-check-btn">Сохранить сигналинг</button>
                            <button type="button" id="gameSigResetBtn" class="game-choice-clear-btn">Вернуть 0.peerjs.com</button>
                        </div>
                        <div id="gameSigStatus" class="game-choice-key-status" role="status" aria-live="polite" hidden></div>
                    </div>
                </details>
            </section>
        </div>
    `,t.appendChild(v),document.body.appendChild(t);let z=!1;const y=()=>{z||(z=!0,t.dataset.closing="1",H(t),t.style.animation="fadeOut 0.18s ease-out forwards",v.style.animation="slideDown 0.18s cubic-bezier(0.4, 0, 0.2, 1) forwards",setTimeout(()=>{t.remove(),_()},180))},E=t.querySelector("#closeGameChoiceBtn");E.onclick=y,t.onclick=e=>{e.target===t&&y()},j({element:t,focusContainer:v,onClose:y,initialFocus:E}),t.querySelector("#selectPuzzleBtn").onclick=()=>{y(),typeof w=="function"&&w()},t.querySelector("#selectGuessBtn").onclick=()=>{y(),typeof L=="function"&&L()};const A=t.querySelector("#gameTurnConfigBox"),g=t.querySelector("#gameTurnStatus"),Q=t.querySelector("#gameKeyInstructionsBtn"),J=Array.from(t.querySelectorAll("[data-turn-tab]")),V=t.querySelector("#gameTurnPanelCustom"),X=t.querySelector("#gameTurnPanelMetered"),Z=t.querySelector("#gameTurnPanelNone"),r=t.querySelector("#gameCustomTurnUrls"),u=t.querySelector("#gameCustomTurnUser"),S=t.querySelector("#gameCustomTurnCred"),b=t.querySelector("#gameCheckCustomTurnBtn"),ee=t.querySelector("#gameClearCustomTurnBtn"),K=t.querySelector("#gameRelayKeyInput"),c=t.querySelector("#gameCheckRelayKeyBtn"),te=t.querySelector("#gameUseStunOnlyBtn"),R=t.querySelector("#gameSigHostInput"),B=t.querySelector("#gameSigPortInput"),I=t.querySelector("#gameSigPathInput"),M=t.querySelector("#gameSigSecureCheckbox"),ae=t.querySelector("#gameSigSaveBtn"),se=t.querySelector("#gameSigResetBtn"),k=t.querySelector("#gameSigStatus"),f=(e,s,a="error")=>{e&&(e.textContent=s,e.hidden=!1,e.classList.toggle("is-ok",a==="ok"),e.classList.toggle("is-error",a!=="ok"))},n=(e,s="error")=>f(g,e,s),C=()=>{A&&A.classList.toggle("has-saved-key",F())},O=e=>{J.forEach(s=>{const a=s.dataset.turnTab===e;s.classList.toggle("is-active",a),s.setAttribute("aria-selected",a?"true":"false")}),V.hidden=e!=="custom",X.hidden=e!=="metered",Z.hidden=e!=="none",g&&(g.hidden=!0)};let d=Array.isArray(m.iceServers)&&m.iceServers.length>0?m.iceServers:null,p=null;r.value=m.urls,u.value=m.username,S.value=m.credential,K.value=N,R.value=h.host,B.value=h.port,I.value=h.path||"/",M.checked=h.enabled?h.secure:!0;const U=(e,s)=>{const a=be(e);if(!a.ok)return s&&n(a.error),!1;if(r.value=a.urls.join(`
`),u.value=a.username,S.value=a.credential,d=a.hasMixedCredentials?a.iceServers:null,p=a.ttlSeconds,a.ttlSeconds){const l=Math.max(1,Math.round(a.ttlSeconds/60));n(`✅ JSON распознан (${a.urls.length} URL). Временный ключ действует ~${l} мин — нажмите «Проверить и сохранить TURN».`,"ok")}else n(`✅ JSON распознан (${a.urls.length} URL). Нажмите «Проверить и сохранить TURN».`,"ok");return!0};r.addEventListener("input",()=>{x(r.value)?U(r.value,!1):(d=null,p=null)}),r.addEventListener("paste",()=>{setTimeout(()=>{x(r.value)&&U(r.value,!0)},0)}),u.addEventListener("input",()=>{d=null,p=null}),u.addEventListener("paste",()=>{setTimeout(()=>{x(u.value)&&U(u.value,!0)},0)}),S.addEventListener("input",()=>{d=null,p=null}),O(m.provider),J.forEach(e=>{e.addEventListener("click",()=>{const s=e.dataset.turnTab;O(s)})}),Q.onclick=()=>{const e=document.createElement("div");e.className="instr-modal-overlay",e.setAttribute("role","dialog"),e.setAttribute("aria-modal","true"),e.setAttribute("aria-labelledby","instrModalTitle"),e.innerHTML=`
            <div class="instr-modal-box">
                <div class="instr-modal-header">
                    <div class="instr-modal-header-left">
                        <div class="instr-modal-icon" aria-hidden="true">${i("key",{size:16})}</div>
                        <h2 id="instrModalTitle" class="instr-modal-title">Настройка TURN и сигналинга</h2>
                    </div>
                    <button type="button" id="closeInstrBtn" class="instr-modal-close" aria-label="Закрыть инструкцию">${i("x",{size:18})}</button>
                </div>

                <div class="instr-modal-body custom-scroll">
                    <p class="instr-modal-body-p">Обычно играть онлайн можно вообще без настроек (вкладка <b>Только STUN</b>). Менять параметры нужно, только если у вас и друга не получается соединиться через разный интернет:</p>

                    <div class="instr-modal-steps-box">
                        <ol class="instr-modal-ol">
                            <li class="instr-modal-li">
                                <b>Самый простой способ — вставить JSON (вкладка «Свой TURN / STUN»):</b> откройте любой TURN-сервис (например <code class="instr-modal-code">rstream.io/tools/turn-server</code>, Cloudflare TURN или ExpressTURN), скопируйте выданный JSON-блок и вставьте его в верхнее поле — адреса, логин и пароль подставятся сами. Затем нажмите <b>«Проверить и сохранить TURN»</b>. Временные ключи (где есть <code class="instr-modal-code">ttl</code>, например 3600) действуют около часа — перед новой игрой их нужно обновить. Также можно указать данные от своего <code class="instr-modal-code">coturn</code> вручную.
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
                        ${i("lightbulb",{size:14})}
                        <span>Все сетевые параметры хранятся только локально в вашем браузере.</span>
                    </div>
                </div>

                <div class="instr-modal-footer">
                    <button type="button" id="okInstrBtn" class="instr-modal-ok-btn">Понятно</button>
                </div>
            </div>
        `,document.body.appendChild(e),requestAnimationFrame(()=>e.classList.add("is-visible"));let s=!1;const a=()=>{s||(s=!0,e.dataset.closing="1",H(e),e.classList.remove("is-visible"),e.style.opacity="0",setTimeout(()=>{e.remove(),_()},240))},l=e.querySelector("#closeInstrBtn");l.onclick=a;const o=e.querySelector("#okInstrBtn");o&&(o.onclick=a),e.onclick=T=>{T.target===e&&a()},j({element:e,focusContainer:e.querySelector(".instr-modal-box")||e,onClose:a,initialFocus:o||l})},b.onclick=async()=>{let e=r.value.trim();if(x(e)){if(!U(e,!0))return;e=r.value.trim()}const s=u.value.trim(),a=S.value.trim();if(!e){n("Укажите хотя бы один URL (например turn:host:3478 или stun:host:3478).");return}const l=ue(e);if(l){n(`Неверный URL «${l}». Адрес должен начинаться с stun:, stuns:, turn: или turns:.`);return}const o=me(e);if(o.length===0){n("Не найдено корректных STUN/TURN URL.");return}const T=o.filter(q=>/^turns?:/i.test(q));if(G({provider:"custom",urls:o.join(`
`),username:s,credential:a,...d&&d.length>0?{iceServers:d}:{}}),C(),T.length===0){n("✅ Свои STUN-серверы сохранены.","ok");return}const ne=b.textContent;b.textContent="Проверка...",b.disabled=!0,g&&(g.hidden=!0);const P={urls:T};s&&(P.username=s),a&&(P.credential=a);const oe=d&&d.length>0?d:[P],ce=await W(oe);if(b.disabled=!1,b.textContent=ne,ce)if(p){const q=Math.max(1,Math.round(p/60));n(`✅ TURN-сервер проверен и сохранён (временный ключ ~${q} мин).`,"ok")}else n("✅ TURN-сервер проверен и сохранён.","ok");else n("⚠️ Настройки сохранены, но relay-кандидат не получен за 7 сек. Проверьте адрес, порт и логин/пароль.")},ee.onclick=()=>{r.value="",u.value="",S.value="",d=null,p=null,Y(),C(),n("✅ Свои TURN-настройки сброшены (активен режим «Только STUN»).","ok")},te.onclick=()=>{Y(),C(),n("✅ Включён режим «Только STUN» (без сторонних TURN-аккаунтов).","ok")},c.onclick=async()=>{const e=K.value.trim();if(!e){n("Введите пару Username.Password для пресета релея.");return}if(g&&(g.hidden=!0),/^[0-9a-fA-F]{32,120}$/.test(e)){n("⚠️ Похоже, вы вставили API-ключ от Rule34. Нужна пара Username.Password от TURN-сервера.");return}const s=e.indexOf(".");if(s===-1||s===0||s===e.length-1){n('⚠️ Неверный формат. Нужно "Username.Password" через точку, без пробелов.');return}const a=e.slice(0,s),l=e.slice(s+1),o=c.textContent;c.textContent="Проверка...",c.disabled=!0;try{if(await W([{urls:"turn:global.relay.metered.ca:80",username:a,credential:l}])){try{localStorage.setItem("r34_relay_key",e),localStorage.removeItem("gameMeteredKey"),localStorage.removeItem("hlMeteredKey")}catch{}G({provider:"metered",urls:"",username:"",credential:""}),ge(),C(),c.textContent="✅ Сохранено!",c.style.background="#10b981",n("✅ Ключ проверен и сохранён.","ok"),setTimeout(()=>{c.textContent=o,c.style.background="",c.disabled=!1},3e3)}else c.disabled=!1,c.textContent=o,n("❌ Не удалось получить TURN-соединение с этими данными. Проверьте Username/Password в TURN Credentials.")}catch{c.disabled=!1,c.textContent=o,n("❌ Не удалось подключиться к Metered.ca. Проверьте интернет-соединение.")}},ae.onclick=()=>{const e=R.value.trim(),s=B.value.trim(),a=I.value.trim()||"/",l=M.checked;if(!e){f(k,"Укажите хост PeerJS-сервера (или нажмите «Вернуть 0.peerjs.com»).");return}if(s){const o=parseInt(s,10);if(!Number.isFinite(o)||o<=0||o>65535){f(k,"Порт должен быть числом от 1 до 65535.");return}}pe({host:e,port:s,path:a,secure:l}),f(k,`✅ Сигналинг сохранён: ${l?"wss":"ws"}://${e.replace(/^https?:\/\//i,"")}${s?":"+s:""}${a.startsWith("/")?a:"/"+a}`,"ok")},se.onclick=()=>{R.value="",B.value="",I.value="/",M.checked=!0,he(),f(k,"✅ Возвращён публичный сервер 0.peerjs.com.","ok")}}export{Te as openGameChoiceModal};
