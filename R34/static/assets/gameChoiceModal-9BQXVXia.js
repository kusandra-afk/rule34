import{a as u,o as F,c as G,b as W}from"./main-B_-ueoU3.js";import{R as re,g as ue,a as de,b as me,h as Y,l as R,c as ge,p as pe,s as D,t as V,d as Q,e as he,f as be,i as ve,j as ye}from"./networkConfig-CJwN755m.js";import"./festiveIcon-d0Vml2LM.js";import"./vendor-react-BjXWrvmJ.js";function Ce($,E,x){const z=document.getElementById("game-choice-modal");z&&z.remove();const t=document.createElement("div");t.id="game-choice-modal",t.className="game-choice-modal-overlay",t.setAttribute("role","dialog"),t.setAttribute("aria-modal","true"),t.setAttribute("aria-labelledby","gameChoiceTitle");const v=document.createElement("div");v.className="game-choice-modal-content";let B="";try{B=localStorage.getItem(re)||localStorage.getItem("r34_metered_key")||localStorage.getItem("gameMeteredKey")||localStorage.getItem("hlMeteredKey")||ue()}catch{B=""}const m=de(),h=me(),A=Y();v.innerHTML=`
        <div class="game-choice-header">
            <div class="game-choice-header-main">
                <div class="game-choice-hero-badge" aria-hidden="true">${u("gamepad",{size:22})}</div>
                <div class="game-choice-title-group">
                    <h2 id="gameChoiceTitle" class="game-choice-title">Выбор Игры</h2>
                    <p class="game-choice-subtitle">Выберите во что хотите сыграть:</p>
                </div>
            </div>
            <button id="closeGameChoiceBtn" type="button" class="game-choice-close-btn" aria-label="Закрыть выбор игры">${u("x",{size:18})}</button>
        </div>

        <div class="custom-scroll game-choice-scroll">
            <section class="game-choice-section">
                <div class="game-choice-section-title">Доступно сейчас</div>
                <div class="game-choice-cards-grid">
                    <button type="button" id="selectPuzzleBtn" class="game-choice-btn">
                        <span class="game-choice-btn-icon" aria-hidden="true">${u("puzzle",{size:22})}</span>
                        <span class="game-choice-btn-body">
                            <span class="game-choice-btn-head">
                                <span class="game-choice-btn-text">Пазл</span>
                            </span>
                            <span class="game-choice-btn-sub">Соберите картинку из элементов</span>
                        </span>
                        <span class="game-choice-btn-arrow" aria-hidden="true">${u("chevronRight",{size:18})}</span>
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
                        <span class="game-choice-btn-arrow" aria-hidden="true">${u("chevronRight",{size:18})}</span>
                    </button>
                </div>
            </section>

            <div class="game-choice-upcoming-strip" aria-label="Скоро в разделе игр">
                <span class="game-choice-upcoming-label">Скоро:</span>
                <span class="game-choice-upcoming-pill">Угадай тег / Персонажа</span>
                <span class="game-choice-upcoming-pill">Детектив</span>
                <span class="game-choice-upcoming-pill">Рейтинг / Драфт артов</span>
            </div>

            <details class="game-choice-api-box game-choice-network-details${A?" has-saved-key":""}" id="gameTurnConfigBox">
                <summary class="game-choice-api-top game-choice-network-summary">
                    <span class="game-choice-api-heading">
                        <span class="game-choice-inst-icon" aria-hidden="true">${u("key",{size:15})}</span>
                        <span class="game-choice-inst-tag">Настройки сети для онлайна (STUN / TURN)</span>
                    </span>
                    <span class="game-choice-network-meta">
                        <span class="game-choice-network-pill">${A?"Свой TURN":"Только STUN"}</span>
                        <span class="game-choice-network-chevron" aria-hidden="true">${u("chevronRight",{size:16})}</span>
                    </span>
                </summary>

                <div class="game-choice-network-body">
                    <div class="game-choice-network-help-row">
                        <button type="button" id="gameKeyInstructionsBtn" class="game-choice-inst-btn">
                            <span class="game-choice-inst-link">Как настроить?</span>
                            ${u("chevronRight",{size:16})}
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
                                <button type="button" id="gameSigSaveBtn" class="game-choice-check-btn" aria-label="Сохранить настройки сервера сигналинга PeerJS">Сохранить сигналинг</button>
                                <button type="button" id="gameSigResetBtn" class="game-choice-clear-btn" aria-label="Сбросить сервер сигналинга на 0.peerjs.com">Вернуть 0.peerjs.com</button>
                            </div>
                            <div id="gameSigStatus" class="game-choice-key-status" role="status" aria-live="polite" hidden></div>
                        </div>
                    </details>
                </div>
            </details>
        </div>
    `,t.appendChild(v),document.body.appendChild(t);let J=!1;const y=()=>{J||(J=!0,t.dataset.closing="1",G(t),t.style.animation="fadeOut 0.18s ease-out forwards",v.style.animation="slideDown 0.18s cubic-bezier(0.4, 0, 0.2, 1) forwards",setTimeout(()=>{t.remove(),W()},180))},K=t.querySelector("#closeGameChoiceBtn");K.onclick=y,t.onclick=e=>{e.target===t&&y()},F({element:t,focusContainer:v,onClose:y,initialFocus:K}),t.querySelector("#selectPuzzleBtn").onclick=()=>{y(),typeof $=="function"&&$()},t.querySelector("#selectGuessBtn").onclick=()=>{y(),typeof E=="function"&&E()};const S=t.querySelector("#gameTurnConfigBox"),g=t.querySelector("#gameTurnStatus"),X=t.querySelector("#gameKeyInstructionsBtn"),O=Array.from(t.querySelectorAll("[data-turn-tab]")),Z=t.querySelector("#gameTurnPanelCustom"),ee=t.querySelector("#gameTurnPanelMetered"),te=t.querySelector("#gameTurnPanelNone"),l=t.querySelector("#gameCustomTurnUrls"),d=t.querySelector("#gameCustomTurnUser"),f=t.querySelector("#gameCustomTurnCred"),b=t.querySelector("#gameCheckCustomTurnBtn"),ae=t.querySelector("#gameClearCustomTurnBtn"),j=t.querySelector("#gameRelayKeyInput"),c=t.querySelector("#gameCheckRelayKeyBtn"),se=t.querySelector("#gameUseStunOnlyBtn"),I=t.querySelector("#gameSigHostInput"),w=t.querySelector("#gameSigPortInput"),M=t.querySelector("#gameSigPathInput"),P=t.querySelector("#gameSigSecureCheckbox"),ne=t.querySelector("#gameSigSaveBtn"),oe=t.querySelector("#gameSigResetBtn"),C=t.querySelector("#gameSigStatus"),k=(e,s,a="error")=>{e&&(e.textContent=s,e.hidden=!1,e.classList.toggle("is-ok",a==="ok"),e.classList.toggle("is-error",a!=="ok"))},n=(e,s="error")=>k(g,e,s),H=t.querySelector(".game-choice-network-pill"),U=()=>{const e=Y();S&&S.classList.toggle("has-saved-key",e),H&&(H.textContent=e?"Свой TURN":"Только STUN")},_=e=>{O.forEach(s=>{const a=s.dataset.turnTab===e;s.classList.toggle("is-active",a),s.setAttribute("aria-selected",a?"true":"false")}),Z.hidden=e!=="custom",ee.hidden=e!=="metered",te.hidden=e!=="none",g&&(g.hidden=!0)};let r=Array.isArray(m.iceServers)&&m.iceServers.length>0?m.iceServers:null,p=null;l.value=m.urls,d.value=m.username,f.value=m.credential,j.value=B,I.value=h.host,w.value=h.port,M.value=h.path||"/",P.checked=h.enabled?h.secure:!0;const N=(e,s)=>{const a=ye(e);if(!a.ok)return s&&n(a.error),!1;if(l.value=a.urls.join(`
`),d.value=a.username,f.value=a.credential,r=a.hasMixedCredentials?a.iceServers:null,p=a.ttlSeconds,a.ttlSeconds){const i=Math.max(1,Math.round(a.ttlSeconds/60));n(`✅ JSON распознан (${a.urls.length} URL). Временный ключ действует ~${i} мин — нажмите «Проверить и сохранить TURN».`,"ok")}else n(`✅ JSON распознан (${a.urls.length} URL). Нажмите «Проверить и сохранить TURN».`,"ok");return!0};l.addEventListener("input",()=>{R(l.value)?N(l.value,!1):(r=null,p=null)}),l.addEventListener("paste",()=>{setTimeout(()=>{R(l.value)&&N(l.value,!0)},0)}),d.addEventListener("input",()=>{r=null,p=null}),d.addEventListener("paste",()=>{setTimeout(()=>{R(d.value)&&N(d.value,!0)},0)}),f.addEventListener("input",()=>{r=null,p=null}),_(m.provider),O.forEach(e=>{e.addEventListener("click",()=>{const s=e.dataset.turnTab;_(s)})}),x!=null&&x.openTurnSettings&&S instanceof HTMLDetailsElement&&(S.open=!0,requestAnimationFrame(()=>{S.scrollIntoView({behavior:"smooth",block:"center"})})),X.onclick=()=>{const e=document.createElement("div");e.className="instr-modal-overlay",e.setAttribute("role","dialog"),e.setAttribute("aria-modal","true"),e.setAttribute("aria-labelledby","instrModalTitle"),e.innerHTML=`
            <div class="instr-modal-box">
                <div class="instr-modal-header">
                    <div class="instr-modal-header-left">
                        <div class="instr-modal-icon" aria-hidden="true">${u("key",{size:16})}</div>
                        <h2 id="instrModalTitle" class="instr-modal-title">Настройка TURN и сигналинга</h2>
                    </div>
                    <button type="button" id="closeInstrBtn" class="instr-modal-close" aria-label="Закрыть инструкцию">${u("x",{size:18})}</button>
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
                        ${u("lightbulb",{size:14})}
                        <span>Все сетевые параметры хранятся только локально в вашем браузере.</span>
                    </div>
                </div>

                <div class="instr-modal-footer">
                    <button type="button" id="okInstrBtn" class="instr-modal-ok-btn">Понятно</button>
                </div>
            </div>
        `,document.body.appendChild(e),requestAnimationFrame(()=>e.classList.add("is-visible"));let s=!1;const a=()=>{s||(s=!0,e.dataset.closing="1",G(e),e.classList.remove("is-visible"),e.style.opacity="0",setTimeout(()=>{e.remove(),W()},240))},i=e.querySelector("#closeInstrBtn");i.onclick=a;const o=e.querySelector("#okInstrBtn");o&&(o.onclick=a),e.onclick=T=>{T.target===e&&a()},F({element:e,focusContainer:e.querySelector(".instr-modal-box")||e,onClose:a,initialFocus:o||i})},b.onclick=async()=>{let e=l.value.trim();if(R(e)){if(!N(e,!0))return;e=l.value.trim()}const s=d.value.trim(),a=f.value.trim();if(!e){n("Укажите хотя бы один URL (например turn:host:3478 или stun:host:3478).");return}const i=ge(e);if(i){n(`Неверный URL «${i}». Адрес должен начинаться с stun:, stuns:, turn: или turns:.`);return}const o=pe(e);if(o.length===0){n("Не найдено корректных STUN/TURN URL.");return}const T=o.filter(L=>/^turns?:/i.test(L));if(D({provider:"custom",urls:o.join(`
`),username:s,credential:a,...r&&r.length>0?{iceServers:r}:{}}),U(),T.length===0){n("✅ Свои STUN-серверы сохранены.","ok");return}const ce=b.textContent;b.textContent="Проверка...",b.disabled=!0,g&&(g.hidden=!0);const q={urls:T};s&&(q.username=s),a&&(q.credential=a);const ie=r&&r.length>0?r:[q],le=await V(ie);if(b.disabled=!1,b.textContent=ce,le)if(p){const L=Math.max(1,Math.round(p/60));n(`✅ TURN-сервер проверен и сохранён (временный ключ ~${L} мин).`,"ok")}else n("✅ TURN-сервер проверен и сохранён.","ok");else n("⚠️ Настройки сохранены, но relay-кандидат не получен за 7 сек. Проверьте адрес, порт и логин/пароль.")},ae.onclick=()=>{l.value="",d.value="",f.value="",r=null,p=null,Q(),U(),n("✅ Свои TURN-настройки сброшены (активен режим «Только STUN»).","ok")},se.onclick=()=>{Q(),U(),n("✅ Включён режим «Только STUN» (без сторонних TURN-аккаунтов).","ok")},c.onclick=async()=>{const e=j.value.trim();if(!e){n("Введите пару Username.Password для пресета релея.");return}if(g&&(g.hidden=!0),/^[0-9a-fA-F]{32,120}$/.test(e)){n("⚠️ Похоже, вы вставили API-ключ от Rule34. Нужна пара Username.Password от TURN-сервера.");return}const s=e.indexOf(".");if(s===-1||s===0||s===e.length-1){n('⚠️ Неверный формат. Нужно "Username.Password" через точку, без пробелов.');return}const a=e.slice(0,s),i=e.slice(s+1),o=c.textContent;c.textContent="Проверка...",c.disabled=!0;try{if(await V([{urls:"turn:global.relay.metered.ca:80",username:a,credential:i}])){try{localStorage.setItem("r34_relay_key",e),localStorage.removeItem("gameMeteredKey"),localStorage.removeItem("hlMeteredKey")}catch{}D({provider:"metered",urls:"",username:"",credential:""}),he(),U(),c.textContent="✅ Сохранено!",c.style.background="#10b981",n("✅ Ключ проверен и сохранён.","ok"),setTimeout(()=>{c.textContent=o,c.style.background="",c.disabled=!1},3e3)}else c.disabled=!1,c.textContent=o,n("❌ Не удалось получить TURN-соединение с этими данными. Проверьте Username/Password в TURN Credentials.")}catch{c.disabled=!1,c.textContent=o,n("❌ Не удалось подключиться к Metered.ca. Проверьте интернет-соединение.")}},ne.onclick=()=>{const e=I.value.trim(),s=w.value.trim(),a=M.value.trim()||"/",i=P.checked;if(!e){k(C,"Укажите хост PeerJS-сервера (или нажмите «Вернуть 0.peerjs.com»).");return}if(s){const o=parseInt(s,10);if(!Number.isFinite(o)||o<=0||o>65535){k(C,"Порт должен быть числом от 1 до 65535.");return}}be({host:e,port:s,path:a,secure:i}),k(C,`✅ Сигналинг сохранён: ${i?"wss":"ws"}://${e.replace(/^https?:\/\//i,"")}${s?":"+s:""}${a.startsWith("/")?a:"/"+a}`,"ok")},oe.onclick=()=>{I.value="",w.value="",M.value="/",P.checked=!0,ve(),k(C,"✅ Возвращён публичный сервер 0.peerjs.com.","ok")}}export{Ce as openGameChoiceModal};
