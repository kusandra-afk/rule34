import{i as s,o as B,c as I,s as S}from"./main-CvEKebwq.js";import"./useI18n-CFbN9aq0.js";import"./vendor-react-BjXWrvmJ.js";function q(y,v){const f=document.getElementById("game-choice-modal");f&&f.remove();const t=document.createElement("div");t.id="game-choice-modal",t.className="game-choice-modal-overlay",t.setAttribute("role","dialog"),t.setAttribute("aria-modal","true"),t.setAttribute("aria-labelledby","gameChoiceTitle");const r=document.createElement("div");r.className="game-choice-modal-content";let h="";try{h=localStorage.getItem("r34_metered_key")||localStorage.getItem("gameMeteredKey")||localStorage.getItem("hlMeteredKey")||""}catch{h=""}r.innerHTML=`
        <div class="game-choice-header">
            <div class="game-choice-header-main">
                <div class="game-choice-hero-badge" aria-hidden="true">${s("gamepad",{size:22})}</div>
                <div class="game-choice-title-group">
                    <h2 id="gameChoiceTitle" class="game-choice-title">Выбор Игры</h2>
                    <p class="game-choice-subtitle">Выберите во что хотите сыграть:</p>
                </div>
            </div>
            <button id="closeGameChoiceBtn" type="button" class="game-choice-close-btn" aria-label="Закрыть выбор игры">${s("x",{size:18})}</button>
        </div>

        <div class="custom-scroll game-choice-scroll">
            <section class="game-choice-section">
                <div class="game-choice-section-title">Доступно сейчас</div>
                <div class="game-choice-cards-grid">
                    <button type="button" id="selectPuzzleBtn" class="game-choice-btn">
                        <span class="game-choice-btn-icon" aria-hidden="true">${s("puzzle",{size:22})}</span>
                        <span class="game-choice-btn-body">
                            <span class="game-choice-btn-head">
                                <span class="game-choice-btn-text">Пазл</span>
                            </span>
                            <span class="game-choice-btn-sub">Соберите картинку из элементов</span>
                        </span>
                        <span class="game-choice-btn-arrow" aria-hidden="true">${s("chevronRight",{size:18})}</span>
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
                        <span class="game-choice-btn-arrow" aria-hidden="true">${s("chevronRight",{size:18})}</span>
                    </button>
                </div>
            </section>

            <section class="game-choice-section">
                <div class="game-choice-section-title muted">Новые игры (планируется)</div>
                <div class="game-choice-upcoming-grid">
                    <button type="button" disabled class="game-choice-btn-disabled">
                        <span class="game-choice-btn-icon disabled" aria-hidden="true">${s("tag",{size:18})}</span>
                        <span class="game-choice-btn-body">
                            <span class="game-choice-btn-text game-choice-btn-text-muted">Угадай тег / Персонажа</span>
                            <span class="game-choice-btn-sub">Викторина на знание тегов наперегонки</span>
                        </span>
                    </button>

                    <button type="button" disabled class="game-choice-btn-disabled">
                        <span class="game-choice-btn-icon disabled" aria-hidden="true">${s("search",{size:18})}</span>
                        <span class="game-choice-btn-body">
                            <span class="game-choice-btn-text game-choice-btn-text-muted">Детектив: Найди фрагмент</span>
                            <span class="game-choice-btn-sub">Игра на внимательность наперегонки</span>
                        </span>
                    </button>

                    <button type="button" disabled class="game-choice-btn-disabled">
                        <span class="game-choice-btn-icon disabled" aria-hidden="true">${s("star",{size:18})}</span>
                        <span class="game-choice-btn-body">
                            <span class="game-choice-btn-text game-choice-btn-text-muted">Рейтинг / Драфт артов</span>
                            <span class="game-choice-btn-sub">Совместный выбор лучших артов</span>
                        </span>
                    </button>
                </div>
            </section>

            <section class="game-choice-api-box${h?" has-saved-key":""}">
                <div class="game-choice-api-top">
                    <div class="game-choice-api-heading">
                        <span class="game-choice-inst-icon" aria-hidden="true">${s("key",{size:15})}</span>
                        <span class="game-choice-inst-tag">Обязательно для онлайн-игр</span>
                    </div>
                    <button type="button" id="gameKeyInstructionsBtn" class="game-choice-inst-btn">
                        <span class="game-choice-inst-link">Как получить ключ Metered.ca?</span>
                        ${s("chevronRight",{size:16})}
                    </button>
                </div>

                <div class="game-choice-key-stack">
                    <input type="text" id="gameMeteredKeyInput" class="game-choice-input" placeholder="имяПриложения.apiKey" autocomplete="off" spellcheck="false" aria-label="Ключ Metered.ca">
                    <button type="button" id="gameCheckMeteredKeyBtn" class="game-choice-check-btn">Проверить и сохранить ключ</button>
                </div>
                <div id="gameMeteredKeyStatus" class="game-choice-key-status" role="status" aria-live="polite" hidden></div>
            </section>
        </div>
    `,t.appendChild(r),document.body.appendChild(t);let k=!1;const m=()=>{k||(k=!0,t.dataset.closing="1",I(t),t.style.animation="fadeOut 0.18s ease-out forwards",r.style.animation="slideDown 0.18s cubic-bezier(0.4, 0, 0.2, 1) forwards",setTimeout(()=>{t.remove(),S()},180))},C=t.querySelector("#closeGameChoiceBtn");C.onclick=m,t.onclick=e=>{e.target===t&&m()},B({element:t,focusContainer:r,onClose:m,initialFocus:C}),t.querySelector("#selectPuzzleBtn").onclick=()=>{m(),typeof y=="function"&&y()},t.querySelector("#selectGuessBtn").onclick=()=>{m(),typeof v=="function"&&v()};const u=t.querySelector("#gameMeteredKeyInput"),a=t.querySelector("#gameCheckMeteredKeyBtn"),c=t.querySelector("#gameMeteredKeyStatus"),z=t.querySelector("#gameKeyInstructionsBtn"),M=t.querySelector(".game-choice-api-box"),o=(e,i="error")=>{c&&(c.textContent=e,c.hidden=!1,c.classList.toggle("is-ok",i==="ok"),c.classList.toggle("is-error",i!=="ok"))};u.value=h,u.addEventListener("input",()=>{M&&M.classList.toggle("has-saved-key",!!u.value.trim())}),z.onclick=()=>{const e=document.createElement("div");e.className="instr-modal-overlay",e.setAttribute("role","dialog"),e.setAttribute("aria-modal","true"),e.setAttribute("aria-labelledby","instrModalTitle"),e.innerHTML=`
            <div class="instr-modal-box">
                <div class="instr-modal-header">
                    <div class="instr-modal-header-left">
                        <div class="instr-modal-icon" aria-hidden="true">${s("key",{size:16})}</div>
                        <h2 id="instrModalTitle" class="instr-modal-title">Инструкция (API Ключ)</h2>
                    </div>
                    <button type="button" id="closeInstrBtn" class="instr-modal-close" aria-label="Закрыть инструкцию">${s("x",{size:18})}</button>
                </div>

                <div class="instr-modal-body custom-scroll">
                    <p class="instr-modal-body-p">Для работы мультиплеера необходимо выполнить следующие шаги:</p>

                    <div class="instr-modal-steps-box">
                        <ol class="instr-modal-ol">
                            <li class="instr-modal-li">
                                <b>Регистрация:</b> Перейдите по ссылке <a href="https://dashboard.metered.ca/signup?tool=turnserver" target="_blank" rel="noopener noreferrer" class="instr-modal-link">dashboard.metered.ca/signup?tool=turnserver</a> — это регистрация именно в TURN-сервере (не в чате). Введите ник, почту и пароль, остальное заполнять <b>не обязательно</b>.
                            </li>
                            <li class="instr-modal-li">
                                <b>TURN Credentials:</b> В личном кабинете откройте раздел <b>TURN Credentials</b> и нажмите <b>Add Credential</b> — появится строка с готовыми <b>Username</b> и <b>Password</b>.
                            </li>
                            <li class="instr-modal-li">
                                <b>Запуск игры:</b> В поле ввода на главном экране игры вставляйте <b>Username</b>, точку, и сразу за ней <b>Password</b> без пробелов — например <code class="instr-modal-code">a1b2c3d4e5f6a7b8c9d0e1f2.XyZ9AbCdEfGhIjKl</code>. Нажимайте <b>Проверить</b>, и если пишет, что ключ верный — можете начинать играть!
                            </li>
                        </ol>
                    </div>

                    <div class="instr-modal-warning">
                        <p class="instr-modal-warning-p">💡 <b>Важное упоминание:</b> У каждого игрока в идеале должен быть зарегистрирован свой ключ, но можно сделать и так, что кто-то один создаст его и просто даст код ключа остальным игрокам — он будет работать у всех!</p>
                    </div>

                    <div class="instr-modal-footer-note">
                        ${s("lightbulb",{size:14})}
                        <span>Ключ сохраняется в памяти вашего браузера, поэтому вводить его повторно при следующем заходе не потребуется.</span>
                    </div>
                </div>

                <div class="instr-modal-footer">
                    <button type="button" id="okInstrBtn" class="instr-modal-ok-btn">Понятно</button>
                </div>
            </div>
        `,document.body.appendChild(e),requestAnimationFrame(()=>e.classList.add("is-visible"));let i=!1;const l=()=>{i||(i=!0,e.dataset.closing="1",I(e),e.classList.remove("is-visible"),e.style.opacity="0",setTimeout(()=>{e.remove(),S()},240))},g=e.querySelector("#closeInstrBtn");g.onclick=l;const n=e.querySelector("#okInstrBtn");n&&(n.onclick=l),e.onclick=x=>{x.target===e&&l()},B({element:e,focusContainer:e.querySelector(".instr-modal-box")||e,onClose:l,initialFocus:n||g})},a.onclick=async()=>{const e=u.value.trim();if(!e){o("Введите пару Username.Password от Metered.ca.");return}if(c&&(c.hidden=!0),/^[0-9a-fA-F]{32,120}$/.test(e)){o("⚠️ Вы вставили API-ключ от Rule34! Требуется пара Username.Password из Metered TURN Credentials.");return}const i=e.indexOf(".");if(i===-1||i===0||i===e.length-1){o('⚠️ Неверный формат. Нужно "Username.Password" — из таблицы TURN Credentials, через точку, без пробелов.');return}const l=e.slice(0,i),g=e.slice(i+1),n=a.textContent;a.textContent="Проверка...",a.disabled=!0;try{await new Promise(T=>{const b=new RTCPeerConnection({iceServers:[{urls:"turn:global.relay.metered.ca:80",username:l,credential:g}]});let w=!1;const p=d=>{if(!w){w=!0;try{b.close()}catch{}T(d)}};b.onicecandidate=d=>{d.candidate&&d.candidate.type==="relay"&&p(!0)},b.createDataChannel("test"),b.createOffer().then(d=>b.setLocalDescription(d)).catch(()=>p(!1)),setTimeout(()=>p(!1),7e3)})?(localStorage.setItem("r34_metered_key",e),localStorage.removeItem("gameMeteredKey"),localStorage.removeItem("hlMeteredKey"),window.dispatchEvent(new Event("r34:metered-key-changed")),a.textContent="✅ Сохранено!",a.style.background="#10b981",o("✅ Ключ проверен и сохранён.","ok"),setTimeout(()=>{a.textContent=n,a.style.background="",a.disabled=!1},3e3)):(a.disabled=!1,a.textContent=n,o("❌ Не удалось получить TURN-соединение с этими данными. Проверьте Username/Password в TURN Credentials."))}catch{a.disabled=!1,a.textContent=n,o("❌ Не удалось подключиться к Metered.ca. Проверьте интернет-соединение.")}}}export{q as openGameChoiceModal};
