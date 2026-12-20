const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["static/assets/guessUI-DgwQjMS-.js","static/assets/useI18n-CFbN9aq0.js","static/assets/vendor-react-BjXWrvmJ.js","static/assets/useI18n-DwJNSUd7.css","static/assets/main-CvEKebwq.js","static/assets/main-9_SWIPpW.css","static/assets/gameShell-BcDar3Fh.js"])))=>i.map(i=>d[i]);
var H=Object.defineProperty;var q=(y,e,s)=>e in y?H(y,e,{enumerable:!0,configurable:!0,writable:!0,value:s}):y[e]=s;var z=(y,e,s)=>q(y,typeof e!="symbol"?e+"":e,s);import{_ as k,l as f}from"./useI18n-CFbN9aq0.js";import{g as P,n as A,q as x,i as h}from"./main-CvEKebwq.js";import{a as w}from"./guessUI-DgwQjMS-.js";import{c as E}from"./clipboard-BdD1_hvq.js";import{c as D,d as j,a as R,O as S,e as C,r as O,b as T,h as N}from"./gameShell-BcDar3Fh.js";import"./vendor-react-BjXWrvmJ.js";const _={anime:{label:"Аниме",emoji:"📺"},manga:{label:"Манга",emoji:"📖"},game:{label:"Игра",emoji:"🎮"},visual_novel:{label:"Визуальная новелла",emoji:"💬"},cartoon:{label:"Мультсериал",emoji:"📼"},comic:{label:"Комикс",emoji:"💥"},franchise:{label:"Франшиза",emoji:"🎬"},original:{label:"Ориджинал",emoji:"✏️"}},I=[5,10,15,20];function b(y){const e=document.createElement("div");return e.textContent=y==null?"":String(y),e.innerHTML}async function L(y){try{const e=await fetch("/api/game/classify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({characterTag:y.tag,copyrightTags:y.copyrightTags})});if(!e.ok)return null;const s=await e.json();return s&&s.ok?s.result:null}catch{return null}}const a=class a{static showToast(e,s="info",t){P(e,s,t)}static getModal(){return document.getElementById("guess-online-modal")}static closeModal(){a._escHandler&&(document.removeEventListener("keydown",a._escHandler),a._escHandler=null);const e=a.getModal();e&&e.remove(),A()}static _newShell(e,s="round"){a.closeModal();let t,o;if(s==="round")t=document.createElement("div"),t.id="guess-online-modal",t.className="game-overlay guess-mobile-shell open",o=document.createElement("div"),o.className="game-card guess-shell";else{const n=D("guess-online-modal","gzShellTitle",s==="gameover"?"sync":s);t=n.modal,o=n.card}return t.appendChild(o),document.body.appendChild(t),s!=="round"&&x(),{modal:t,card:o}}static _leaveAndClose(e){try{e&&e.roomId&&e.leaveRoom()}catch{}setTimeout(()=>a.closeModal(),0)}static _hasTurnKey(){return!!(localStorage.getItem("r34_metered_key")||localStorage.getItem("gameMeteredKey")||localStorage.getItem("hlMeteredKey"))}static _scalesIcon(e=21){return`<svg width="${e}" height="${e}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7 2 14h6z"/><path d="M19 7l-3 7h6z"/><path d="M8 21h8"/></svg>`}static renderSyncScreen(e,s,t){const{modal:o,card:c}=a._newShell(e,"sync");o.setAttribute("aria-labelledby","gzSyncModalTitle"),c.dataset.screen="sync",c.innerHTML=j({titleId:"gzSyncModalTitle",title:s,subtitle:t,logId:"guess-sync-logs",cancelBtnId:"gzSyncCancelBtn"}),c.querySelector("#gzSyncCancelBtn").onclick=()=>{try{e&&e.roomId&&e.leaveRoom({silent:!0})}catch{}a.renderLobbySetupUI(e)}}static renderLobbySetupUI(e){const{modal:s,card:t}=a._newShell(e,"setup");s.setAttribute("aria-labelledby","gzSetupModalTitle"),t.dataset.screen="setup";const o=a._hasTurnKey(),c=`
            <div class="guess-score-picker">
                <div class="guess-score-switches" id="gzTargetScorePills" role="group" aria-label="Очков до победы">
                    ${I.map((r,m)=>`
                        <button type="button" class="gm-switch guess-score-switch ${m===0?"active":""}" data-score="${r}" aria-pressed="${m===0?"true":"false"}">
                            <span class="gm-switch-text">
                                <b>${r}</b>
                                <small>очков</small>
                            </span>
                        </button>
                    `).join("")}
                </div>
                <div class="guess-score-custom">
                    <label class="gm-hint" for="gzCustomScoreInput">Своё количество (1–999)</label>
                    <input type="number" id="gzCustomScoreInput" class="game-input guess-score-custom-input" min="1" max="999" step="1" inputmode="numeric" placeholder="Например, 25">
                </div>
            </div>
        `;t.innerHTML=R({titleId:"gzSetupModalTitle",subtitle:"Больше / Меньше · Создайте комнату или войдите по коду",closeBtnId:"gzCloseBtn",nickInputId:"gzNickInput",playerName:e.playerName,hasTurnKey:o,joinCodeInputId:"gzJoinCodeInput",joinPasswordInputId:"gzJoinPasswordInput",joinBtnId:"gzJoinBtn",createDesc:"Выберите цель по очкам или введите свою — код появится сразу.",createExtraHtml:c,createPasswordInputId:"gzCreatePasswordInput",createBtnId:"gzCreateBtn",backBtnId:"gzBackBtn"});let n=I[0];const d=Array.from(t.querySelectorAll("#gzTargetScorePills .guess-score-switch")),i=t.querySelector("#gzCustomScoreInput"),l=r=>{d.forEach(m=>{const p=m===r;m.classList.toggle("active",p),m.setAttribute("aria-pressed",p?"true":"false")}),i.value="",i.classList.remove("is-active"),n=parseInt(r.dataset.score||String(I[0]),10)};d.forEach(r=>{r.onclick=()=>l(r)}),i.oninput=()=>{const r=i.value.trim();if(!r){l(d[0]);return}d.forEach(p=>{p.classList.remove("active"),p.setAttribute("aria-pressed","false")}),i.classList.add("is-active");const m=Number(r);Number.isInteger(m)&&m>=1&&m<=999&&(n=m)};const u=t.querySelector("#gzNickInput");u.oninput=()=>e.setPlayerName(u.value),a._escHandler=r=>{r.key==="Escape"&&(r.preventDefault(),a._leaveAndClose(e))},document.addEventListener("keydown",a._escHandler),s.onclick=r=>{r.target===s&&a._leaveAndClose(e)},t.querySelector("#gzCloseBtn").onclick=()=>a._leaveAndClose(e),t.querySelector("#gzBackBtn").onclick=async()=>{a.closeModal();try{const{GuessUI:r}=await k(async()=>{const{GuessUI:m}=await import("./guessUI-DgwQjMS-.js").then(p=>p.g);return{GuessUI:m}},__vite__mapDeps([0,1,2,3,4,5,6]));r.open()}catch(r){console.error("[GuessOnline] Failed to reopen game menu:",r),a.showToast("Не удалось открыть меню игр. Обновите страницу.","danger")}};const g=async()=>{const r=i.value.trim();let m=n;if(r){const v=Number(r);if(!/^\d+$/.test(r)||!Number.isInteger(v)||v<1||v>999){a.showToast("Укажите целое число очков от 1 до 999.","danger"),i.focus();return}m=v}const p=t.querySelector("#gzCreatePasswordInput").value;a.renderSyncScreen(e,S.createTitle,S.createSubtitle);try{await e.createRoom(m,p)?a.renderWaitingRoom(e):(a.showToast("Не удалось создать комнату. Попробуйте ещё раз.","danger"),a.renderLobbySetupUI(e))}catch(v){a.showToast(C(v,"create"),"danger"),a.renderLobbySetupUI(e)}};t.querySelector("#gzCreateBtn").onclick=g,i.onkeydown=r=>{r.key==="Enter"&&(r.preventDefault(),g())},t.querySelector("#gzJoinBtn").onclick=async()=>{const r=t.querySelector("#gzJoinCodeInput").value.trim().toUpperCase(),m=t.querySelector("#gzJoinPasswordInput").value;if(!r){a.showToast("Введите код комнаты!","danger");return}a.renderSyncScreen(e,S.joinTitle,S.joinSubtitle(r));try{await e.joinRoomAs(r,m),e.roomData&&e.roomData.round?a.onRoundStart(e):a.renderWaitingRoom(e)}catch(p){const B=(p&&p.message)==="room_not_responding"?"Хост не отвечает. Проверьте код комнаты и что хост сейчас в сети.":C(p,"join");a.showToast(B,"danger"),a.renderLobbySetupUI(e)}}}static renderWaitingRoom(e){var u,g;const{modal:s,card:t}=a._newShell(e,"lobby");s.setAttribute("aria-labelledby","gzLobbyModalTitle"),t.dataset.screen="waiting";const o=((u=e.roomData)==null?void 0:u.targetScore)??"?",c=((g=e.roomData)==null?void 0:g.maxPlayers)||8,n=`
            <div class="gm-card">
                <div class="gm-card-head">
                    <span class="gm-label">${h("target",{size:14})} Параметры комнаты</span>
                    <span class="gm-chip gm-chip--accent">Больше / Меньше</span>
                </div>
                <div class="guess-room-params">
                    <div class="guess-room-param">
                        <span class="gm-hint">Очков до победы</span>
                        <strong>${b(String(o))}</strong>
                    </div>
                    <div class="guess-room-param">
                        <span class="gm-hint">Формат</span>
                        <strong>Общие раунды</strong>
                    </div>
                </div>
                <p class="gm-panel-desc">Все игроки одновременно видят одну и ту же пару персонажей. За верный ответ начисляется 1 очко — побеждает первый, кто дойдёт до цели.</p>
            </div>
        `;t.innerHTML=O({titleId:"gzLobbyModalTitle",isHost:!!e.isHost,subtitle:`Больше / Меньше · До ${o} очков`,iconHtml:a._scalesIcon(22),closeBtnId:"gzWaitCloseBtn",roomId:e.roomId||"",copyCodeBtnId:"gzCopyCodeBtn",mainSlotHtml:n,playerCountId:"gzPlayerCount",maxPlayers:c,playersBadgeText:"Онлайн",playerListId:"gzPlayerList",logId:"guess-sync-logs",leaveBtnId:"gzLeaveRoomBtn",footerPrimaryHtml:e.isHost?`<button type="button" class="game-btn-primary game-start-btn gm-start" id="gzStartBtn">${h("sparkles",{size:16})} Начать игру</button>`:""});const d=()=>{try{e&&e.roomId&&e.leaveRoom()}catch{}a.renderLobbySetupUI(e)};t.querySelector("#gzLeaveRoomBtn").onclick=d,t.querySelector("#gzWaitCloseBtn").onclick=()=>a._leaveAndClose(e),a._escHandler=r=>{r.key==="Escape"&&(r.preventDefault(),a._leaveAndClose(e))},document.addEventListener("keydown",a._escHandler);const i=t.querySelector("#gzCopyCodeBtn");let l=null;if(i&&(i.onclick=()=>{E(e.roomId||""),a.showToast("Код комнаты скопирован!","success"),l&&clearTimeout(l),i.classList.add("is-copied"),i.innerHTML=`${h("check",{size:15})} <span>Скопировано!</span>`,l=window.setTimeout(()=>{document.body.contains(i)&&(i.classList.remove("is-copied"),i.innerHTML=`${h("clipboard",{size:15})} <span>Копировать</span>`)},1600)}),e.isHost){const r=t.querySelector("#gzStartBtn");r&&(r.onclick=()=>e.hostStartGame())}a._renderWaitingPlayerList(e)}static _renderWaitingPlayerList(e){var d;const s=(d=a.getModal())==null?void 0:d.querySelector(".game-card");if(!s||s.dataset.screen!=="waiting")return;const t=s.querySelector("#gzPlayerList"),o=s.querySelector("#gzPlayerCount");if(!t||!e.roomData)return;const c=Object.values(e.roomData.players||{});o&&(o.textContent=String(c.length)),t.innerHTML=T(c.map(i=>({id:i.id,name:i.name,isHost:!!i.isHost,chipText:i.isHost?"Хост":"В комнате",chipClass:i.isHost?" gm-chip--host":""})),e.playerId)||'<div class="gm-waiting">Ожидание игроков...</div>';const n=s.querySelector("#gzStartBtn");n&&(n.disabled=c.length<1)}static onRoomUpdate(e){var t;const s=(t=a.getModal())==null?void 0:t.querySelector(".game-card");s&&(s.dataset.screen==="waiting"?a._renderWaitingPlayerList(e):s.dataset.screen==="round"&&a._renderPlayerStatusList(e))}static _renderPlayerStatusList(e){var n,d,i;const s=(n=a.getModal())==null?void 0:n.querySelector(".game-card"),t=s==null?void 0:s.querySelector("#gzRoundPlayerList");if(!t||!e.roomData)return;const o=Object.values(e.roomData.players||{}),c=((i=(d=e.roomData.round)==null?void 0:d.hidden)==null?void 0:i.count)!==void 0;t.innerHTML=o.map(l=>{let u;return c?u=l.lastCorrect===!0?'<span class="game-player-status game-status-done">✅ Верно</span>':l.lastCorrect===!1?'<span class="game-player-status game-status-missed">❌ Мимо</span>':"":u=l.answered?'<span class="game-player-status game-status-done">Ответил</span>':'<span class="game-player-status game-status-answering">Думает...</span>',`
                <div class="game-player-row">
                    <div class="game-player-name">${l.isHost?"👑":"👤"} ${b(l.name)}</div>
                    <div class="game-player-score">${l.score||0}</div>
                    ${u}
                </div>
            `}).join("")}static onRoundStart(e){var i;const{card:s}=a._newShell(e);s.className="game-card guess-shell",s.dataset.screen="round";const t=e.roomData.round,o=t.current,c=t.hidden;s.innerHTML=`
            <div class="guess-header">
                <div class="guess-score-box">Раунд ${t.num} &middot; До победы: <b>${e.roomData.targetScore}</b></div>
                <button class="game-close-btn" id="gzRoundCloseBtn">${h("x",{size:18})}</button>
            </div>
            <div class="guess-question">У кого больше постов на Rule34?</div>
            <div class="guess-vs-row">
                ${a._slotHtml(o,"left",!1)}
                <div class="guess-vs-badge"><span>VS</span></div>
                ${a._slotHtml(c,"right",!0)}
            </div>
            <div class="guess-prompt">
                <span class="guess-prompt-subject">У <b>${b(w(c.tag))}</b></span>
                <span class="guess-prompt-question">больше или меньше постов, чем</span>
                <span class="guess-prompt-answer"><span class="guess-prompt-num">${o.count.toLocaleString(f())}</span>?</span>
            </div>
            <div class="guess-actions">
                <button class="guess-btn guess-btn-more" id="gzMoreBtn">
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
                    Больше
                </button>
                <button class="guess-btn guess-btn-less" id="gzLessBtn">
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12l7 7 7-7"/></svg>
                    Меньше
                </button>
            </div>
            <div class="guess-feedback" id="gzFeedback"></div>
            <div class="game-leaderboard" id="gzRoundPlayerList"></div>
        `,s.querySelector("#gzRoundCloseBtn").onclick=()=>a._leaveAndClose(e),a._wireSlot(s,"left",o),a._wireSlot(s,"right",c),L(o).then(l=>{!e.roomData||e.roomData.round!==t||a._applyType(s,"gzTypeLeft",l)}),L(c).then(l=>{!e.roomData||e.roomData.round!==t||a._applyType(s,"gzTypeRight",l)});const n=Array.from(s.querySelectorAll(".guess-btn"));!!((i=e.roomData.players[e.playerId])!=null&&i.answered)&&n.forEach(l=>l.disabled=!0),n.forEach(l=>{l.onclick=()=>{n.forEach(r=>r.disabled=!0);const u=l.id==="gzMoreBtn"?"more":"less";e.submitAnswer(u);const g=s.querySelector("#gzFeedback");g&&(g.textContent="Ответ отправлен, ждём остальных...")}}),a._renderPlayerStatusList(e)}static _applyType(e,s,t){if(!e.isConnected)return;const o=e.querySelector("#"+s);if(!o)return;const c=t&&_[t.type];if(!c){o.innerHTML="",o.classList.add("guess-type-empty");return}o.classList.remove("guess-type-empty");const n=t.title||c.label;o.innerHTML=`<span class="guess-type-chip"><span>${b(`${c.emoji} ${n}`)}</span></span>`}static _slotHtml(e,s,t){const o=Array.isArray(e.imgs)&&e.imgs.length?e.imgs:e.img?[e.img]:[];e._imgs=o,e._artIndex=0;const c=o.length,n=c>1?"":" guess-art-hidden",d=`
            <button class="guess-art-nav guess-art-prev${n}" data-side="${s}" data-dir="-1" aria-label="Предыдущий арт">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <button class="guess-art-nav guess-art-next${n}" data-side="${s}" data-dir="1" aria-label="Следующий арт">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>
            </button>
            <div class="guess-art-counter${n}" id="gzCounter-${s}">1 / ${Math.max(c,1)}</div>`;return`
            <div class="guess-slot ${t?"guess-slot-riddle":"guess-slot-known"}">
                <div class="guess-img-wrap">
                    <img src="${b(o[0]||"")}" class="guess-img-bg" id="gzImgBg-${s}" aria-hidden="true" alt="">
                    <img src="${b(o[0]||"")}" class="guess-img" id="gzImg-${s}" loading="lazy" alt="">
                    ${t?'<div class="guess-riddle-badge">Угадай</div>':'<div class="guess-known-badge">Известно</div>'}${d}
                </div>
                <div class="guess-name">${b(w(e.tag))}</div>
                <div class="guess-type" id="gzType${s==="left"?"Left":"Right"}"><span class="guess-type-skeleton"></span></div>
                ${t?'<div class="guess-count guess-count-hidden" id="gzHiddenCount">? ? ?</div>':`<div class="guess-count">${Number(e.count||0).toLocaleString(f())}</div>`}
                <div class="guess-count-label">постов</div>
            </div>
        `}static _wireSlot(e,s,t){const o=e.querySelectorAll(".guess-img-wrap")[s==="left"?0:1];!o||o._slotWired||(o._slotWired=!0,o.classList.add("guess-img-zoomable"),o.addEventListener("click",async c=>{var i;const n=t._imgs||[],d=(i=c.target)==null?void 0:i.closest(".guess-art-nav");if(d){if(c.preventDefault(),c.stopPropagation(),n.length<2)return;const l=parseInt(d.dataset.dir||"0",10);t._artIndex=(t._artIndex+l+n.length)%n.length;const u=e.querySelector(`#gzImg-${s}`),g=e.querySelector(`#gzImgBg-${s}`),r=e.querySelector(`#gzCounter-${s}`);u&&u.setAttribute("src",n[t._artIndex]),g&&g.setAttribute("src",n[t._artIndex]),r&&(r.textContent=`${t._artIndex+1} / ${n.length}`);return}if(n.length)try{const{GuessUI:l}=await k(async()=>{const{GuessUI:u}=await import("./guessUI-DgwQjMS-.js").then(g=>g.g);return{GuessUI:u}},__vite__mapDeps([0,1,2,3,4,5,6]));l._openViewer(n,t._artIndex||0,w(t.tag))}catch(l){console.error("[GuessOnline] Failed to open art viewer:",l)}}))}static onRoundReveal(e){const s=a.getModal(),t=s==null?void 0:s.querySelector(".game-card");if(!t||t.dataset.screen!=="round")return;const o=e.roomData.round,c=t.querySelector("#gzHiddenCount");c&&(c.textContent=o.hidden.count.toLocaleString(f()),c.classList.remove("guess-count-hidden"));const n=e.roomData.players[e.playerId],d=t.querySelector("#gzFeedback");d&&n&&(d.textContent=n.lastCorrect?"Верно!":"Неверно!",d.className="guess-feedback "+(n.lastCorrect?"guess-feedback-ok":"guess-feedback-fail")),a._renderPlayerStatusList(e),e.roomData.status==="finished"&&setTimeout(()=>a.renderGameOver(e),1800)}static renderGameOver(e){var i;const{modal:s,card:t}=a._newShell(e,"gameover");s.setAttribute("aria-labelledby","gzOverModalTitle"),t.dataset.screen="gameover";const o=e.roomData.players[e.roomData.winnerId],c=e.roomData.winnerId===e.playerId,n=Object.values(e.roomData.players||{}).sort((l,u)=>(u.score||0)-(l.score||0));t.innerHTML=`
            ${N({titleId:"gzOverModalTitle",titleHtml:c?"Вы победили!":`Победил ${b((o==null?void 0:o.name)||"?")}`,subtitle:"Больше / Меньше · Итоги матча",iconHtml:h(c?"trophy":"gamepad",{size:22}),onlineBadge:!0,closeBtnId:"gzOverCloseBtn"})}
            <div class="gm-modal-body custom-scroll">
                <div class="gm-card gm-card--players">
                    <div class="gm-card-head">
                        <span class="gm-label">Результаты</span>
                        <span class="gm-chip gm-chip--accent">До ${((i=e.roomData)==null?void 0:i.targetScore)??"?"}</span>
                    </div>
                    <div class="gm-players">
                        ${T(n.map(l=>{const u=l.id===e.roomData.winnerId;return{id:l.id,name:l.name,isHost:u,chipText:String(l.score||0),chipClass:u?" gm-chip--host":""}}),e.playerId)}
                    </div>
                </div>
            </div>
            <div class="gm-modal-footer gm-modal-footer--lobby">
                <button type="button" class="game-btn-primary game-start-btn gm-start" id="gzPlayAgainBtn">${h("sparkles",{size:16})} Играть ещё раз</button>
                <button type="button" class="game-btn-secondary gm-leave" id="gzOverMenuBtn">${h("arrowLeft",{size:15})} Выйти из комнаты</button>
            </div>
        `,t.querySelector("#gzOverCloseBtn").onclick=()=>a._leaveAndClose(e),t.querySelector("#gzOverMenuBtn").onclick=()=>a._leaveAndClose(e);const d=t.querySelector("#gzPlayAgainBtn");e.isHost?d.onclick=()=>e.hostStartGame():(d.disabled=!0,d.textContent="Ждём хоста...")}};z(a,"_escHandler",null);let $=a;export{$ as GuessOnlineUI};
