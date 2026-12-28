const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["static/assets/guessOnline-Vr4-LmMg.js","static/assets/multiplayer-Y43SJHJS.js","static/assets/main-DeVUjBVT.js","static/assets/festiveIcon-QigLzpUG.js","static/assets/festiveIcon-C_96P5d2.css","static/assets/vendor-react-BjXWrvmJ.js","static/assets/main-B6Tvfuop.css","static/assets/networkConfig-CJwN755m.js","static/assets/guessGame-DiBZ15tq.js","static/assets/guessViewer-BrgvDp8k.js","static/assets/guessOnlineUI-DXwVp5jk.js","static/assets/clipboard-CtO4-4U_.js","static/assets/pendingRoomJoin-CV6WjRgL.js","static/assets/gameShell-BxkDjY8M.js","static/assets/gameShell-BERq3jCx.css"])))=>i.map(i=>d[i]);
import{A as x,B as C,_ as $,a as M,z as _,H as L,C as q}from"./main-DeVUjBVT.js";/* empty css              */import{G as B}from"./guessGame-DiBZ15tq.js";import{p as f,f as T,a as k,e as g,b as p,M as H,o as j,c as A}from"./guessViewer-BrgvDp8k.js";import{h as z}from"./networkConfig-CJwN755m.js";import{c as P,i as R,j as E,k as O}from"./gameShell-BxkDjY8M.js";import"./festiveIcon-QigLzpUG.js";import"./vendor-react-BjXWrvmJ.js";let b=()=>null;class d{static open(e={}){typeof e.getGallery=="function"&&(b=e.getGallery);const s=document.getElementById("guess-mode-modal");s&&s.remove();const o=parseInt(localStorage.getItem("r34_guess_best_score")||"0",10)||0,t=z(),{modal:n,card:c}=P("guess-mode-modal","gzMenuModalTitle","menu"),r=n,a='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7 2 14h6z"/><path d="M19 7l-3 7h6z"/><path d="M8 21h8"/></svg>';c.innerHTML=`
            ${R({titleId:"gzMenuModalTitle",titleHtml:"Больше / Меньше",subtitle:"Угадай, у кого постов больше",iconHtml:a,backBtnId:"guessModeBackBtn",closeBtnId:"guessModeCloseBtn"})}

            <div class="gm-modal-body custom-scroll">
                <section class="gm-section">
                    <p class="gm-section-title">Выберите режим</p>
                    <div class="gm-modes">
                        ${E({id:"guessStartSoloBtn",variant:"solo",iconName:"gamepad",title:"Одиночный режим",sub:"Без сети и таймера",desc:"Сравнивайте пары персонажей в своём темпе и бейте собственный рекорд.",chipsHtml:`<span class="gm-mode-chip">Рекорд: ${o}</span>`,ctaLabel:"Играть"})}

                        ${E({id:"guessStartOnlineBtn",variant:"online",iconName:"users",title:"Онлайн режим",sub:"С друзьями",desc:"Одинаковые раунды для всех участников. Выигрывает тот, кто первым наберёт счёт.",chipsHtml:'<span class="gm-mode-chip">Вход по коду</span><span class="gm-mode-chip">На счёт</span>',ctaLabel:"Создать комнату"})}
                    </div>
                </section>

                <p class="gm-intro-note">Показываются два персонажа: у левого число постов видно, у правого скрыто — угадайте, больше оно или меньше.</p>

                ${t?"":O().replace('class="gm-warning-box"','class="gm-warning-box is-visible"')}
            </div>
        `,r.appendChild(c),document.body.appendChild(r),x();const i=u=>{u.key==="Escape"&&(u.preventDefault(),l())};document.addEventListener("keydown",i),r._onEsc=i;const l=()=>{r._onEsc&&document.removeEventListener("keydown",r._onEsc),r.remove(),_()};r.querySelector("#guessModeCloseBtn").onclick=l,r.querySelector("#guessModeBackBtn").onclick=()=>{l(),C(q,L)},r.onclick=u=>{u.target===r&&l()},r.querySelector("#guessStartSoloBtn").onclick=()=>{l(),d.openSolo()},r.querySelector("#guessStartOnlineBtn").onclick=async()=>{l();try{const[{GuessOnlineManager:u},{GuessOnlineUI:h}]=await Promise.all([$(()=>import("./guessOnline-Vr4-LmMg.js"),__vite__mapDeps([0,1,2,3,4,5,6,7,8,9,10,11,12,13,14])),$(()=>import("./guessOnlineUI-DXwVp5jk.js"),__vite__mapDeps([10,2,3,4,5,6,9,11,12,13,14,7]))]),m=new u({getGallery:b});h.renderLobbySetupUI(m)}catch(u){console.error("[Guess] Failed to load online mode:",u),d.open()}}}static openSolo(){const e=document.getElementById("guess-game-modal");e&&e.remove();const s=document.createElement("div");s.id="guess-game-modal",s.className="game-overlay guess-mobile-shell guess-round-overlay open";const o=document.createElement("div");o.className="game-card guess-shell",s.appendChild(o),document.body.appendChild(s);const t=c=>{c.key==="Escape"&&(document.getElementById("guess-art-viewer")||(document.removeEventListener("keydown",t),s.remove()))};document.addEventListener("keydown",t),s._onEsc=t;const n=new B({getGallery:b});d._renderLoading(o),n.startRound().then(c=>{s.isConnected&&(c?d._renderRound(o,s,n):d._renderError(o,s))})}static _renderLoading(e){e.innerHTML=`
            <div class="guess-loading">
                <div class="guess-spinner"></div>
                <div>Подбираем персонажей...</div>
            </div>
        `}static _renderError(e,s){e.innerHTML=`
            <div class="guess-loading">
                <svg class="guess-error-icon" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9 15s1-1.5 3-1.5S15 15 15 15M9 9h.01M15 9h.01"/></svg>
                <div>Недостаточно постов с известными персонажами.<br>Попробуйте снять часть фильтров тегов и попробовать снова.</div>
                <button class="game-btn-secondary" id="guessBackBtn">Назад в меню</button>
            </div>
        `,e.querySelector("#guessBackBtn").onclick=()=>{s._onEsc&&document.removeEventListener("keydown",s._onEsc),s.remove(),d.open()}}static _statsHtml(e,s){const o=e>=3?`<div class="guess-chip guess-chip-streak">
                   <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2s4 4.5 4 8a4 4 0 0 1-8 0c0-1.5.5-2.5.5-2.5S6 10 6 14a6 6 0 0 0 12 0c0-5-6-12-6-12z"/></svg>
                   <b>${e} подряд</b>
               </div>`:"";return`
            <div class="guess-stats">
                <div class="guess-chip guess-chip-score"><span>Счёт</span><b id="guessScoreVal">${e}</b></div>
                ${o}
                <div class="guess-stats-spacer"></div>
                <div class="guess-chip guess-chip-best"><span>Рекорд</span><b>${s}</b></div>
            </div>
        `}static _slotHtml(e,s,o){const t=e.posts.length||1,n=f(e.posts[e.artIndex]||e.posts[0]),c=T(e),r=t>1?"":" guess-art-hidden",a=`
            <button class="guess-art-nav guess-art-prev${r}" data-side="${s}" data-dir="-1" aria-label="Предыдущий арт">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <button class="guess-art-nav guess-art-next${r}" data-side="${s}" data-dir="1" aria-label="Следующий арт">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>
            </button>`,i=`<div class="guess-art-counter${r}" id="guessCounter-${s}">${e.artIndex+1} / ${t}</div>`,l=o?'<div class="guess-riddle-badge">Угадай</div>':'<div class="guess-known-badge">Известно</div>',u=o?'<div class="guess-count guess-count-hidden" id="guessHiddenCount">? ? ?</div>':`<div class="guess-count">${k(e.count)}</div>`;return`
            <div class="guess-slot ${o?"guess-slot-riddle":"guess-slot-known"}">
                <div class="guess-img-wrap" id="guessImgWrap-${s}">
                    <img src="${g(n)}" class="guess-img-bg" id="guessImgBg-${s}" aria-hidden="true" alt="">
                    <img src="${g(n)}" class="guess-img" id="guessImg-${s}" loading="lazy" alt="">
                    ${l}${a}${i}
                </div>
                <div class="guess-name">${g(p(e.tag))}</div>
                <div class="guess-type" id="guessType-${s}">${c?`<span class="guess-type-chip guess-type-unverified guess-type-pending" title="${g(c)} (из тегов поста)"><span>${g(c)}</span></span>`:'<span class="guess-type-skeleton"></span>'}</div>
                ${u}
                <div class="guess-count-label">постов</div>
            </div>
        `}static _renderRound(e,s,o){const t=o.current,n=o.hidden;e.innerHTML=`
            <div class="guess-header">
                ${d._statsHtml(o.score,o.best)}
                <button class="game-close-btn guess-close" id="guessCloseBtn">${M("x",{size:18})}</button>
            </div>
            <div class="guess-question">У кого больше постов на Rule34?</div>
            <div class="guess-vs-row">
                ${d._slotHtml(t,"left",!1)}
                <div class="guess-vs-badge"><span>VS</span></div>
                ${d._slotHtml(n,"right",!0)}
            </div>
            <div class="guess-prompt">
                <span class="guess-prompt-subject">У <b>${g(p(n.tag))}</b></span>
                <span class="guess-prompt-question">больше или меньше постов, чем</span>
                <span class="guess-prompt-answer"><span class="guess-prompt-num">${k(t.count)}</span>?</span>
            </div>
            <div class="guess-actions">
                <button class="guess-btn guess-btn-more" id="guessMoreBtn">
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
                    Больше
                </button>
                <button class="guess-btn guess-btn-less" id="guessLessBtn">
                    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12l7 7 7-7"/></svg>
                    Меньше
                </button>
            </div>
        `,e.querySelector("#guessCloseBtn").onclick=()=>{s._onEsc&&document.removeEventListener("keydown",s._onEsc),s.remove()},d._wireSlot(e,"left",t),d._wireSlot(e,"right",n);const c=[["left",t],["right",n]];for(const[a,i]of c){if(i._artsLoaded)continue;const l=i.copyrightTags&&i.copyrightTags[0]||"";o.ensureArts(i).then(()=>{if(o.current!==t||o.hidden!==n)return;d._refreshCarousel(e,a,i);const u=i.copyrightTags&&i.copyrightTags[0]||"";u&&u!==l&&o.classify(i).then(h=>{a==="left"&&o.current!==t||a==="right"&&o.hidden!==n||d._applyType(e,a,h,i)})})}o.classify(t).then(a=>{o.current===t&&d._applyType(e,"left",a,t)}),o.classify(n).then(a=>{o.hidden===n&&d._applyType(e,"right",a,n)});const r=Array.from(e.querySelectorAll(".guess-btn"));r.forEach(a=>{a.onclick=async()=>{r.forEach(u=>u.disabled=!0);const i=a.id==="guessMoreBtn"?"more":"less",l=await o.guess(i);!s.isConnected||!l||d._reveal(e,s,o,l,t,n,i)}})}static _wireSlot(e,s,o){const t=e.querySelector(`#guessImgWrap-${s}`);!t||t._slotWired||(t._slotWired=!0,t.classList.add("guess-img-zoomable"),t.addEventListener("click",n=>{var a;const c=(a=n.target)==null?void 0:a.closest(".guess-art-nav");if(c){n.preventDefault(),n.stopPropagation();const i=o.posts.length;if(i<2)return;const l=parseInt(c.dataset.dir||"0",10);o.artIndex=(o.artIndex+l+i)%i,d._refreshCarousel(e,s,o);return}const r=o.posts.map(f).filter(Boolean);d._openViewer(r,o.artIndex,p(o.tag))}))}static _refreshCarousel(e,s,o){if(!e.isConnected)return;const t=e.querySelector(`#guessImg-${s}`),n=e.querySelector(`#guessImgWrap-${s}`);if(!t||!n)return;const c=o.posts.length,r=f(o.posts[o.artIndex]||o.posts[0]);if(r&&t.getAttribute("src")!==r){t.setAttribute("src",r);const l=e.querySelector(`#guessImgBg-${s}`);l&&l.setAttribute("src",r)}const a=c>1;n.querySelectorAll(".guess-art-nav").forEach(l=>l.classList.toggle("guess-art-hidden",!a));const i=e.querySelector(`#guessCounter-${s}`);i&&(i.classList.toggle("guess-art-hidden",!a),i.textContent=`${o.artIndex+1} / ${Math.min(c,H)}`)}static _openViewer(e,s,o){j(e,s,o)}static _applyType(e,s,o,t){A(e,`guessType-${s}`,o,t)}static _reveal(e,s,o,t,n,c,r){var y;const a=e.querySelector("#guessHiddenCount"),i=e.querySelector(".guess-slot-riddle"),l=e.querySelector(".guess-question"),u=e.querySelector(".guess-prompt");a&&(a.textContent=k(t.revealed.count),a.classList.remove("guess-count-hidden"),a.classList.add(t.correct?"guess-count-win":"guess-count-lose"));const h=e.querySelector(".guess-riddle-badge");h&&h.remove();const m=i?i.querySelector(".guess-img-wrap"):null;if(m){(y=m.querySelector(".guess-result-stamp"))==null||y.remove();const v=document.createElement("div");v.className=`guess-result-stamp ${t.correct?"is-win":"is-lose"}`,v.innerHTML=t.correct?'<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg> Верно':'<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg> Мимо',m.appendChild(v)}if(i&&i.classList.add(t.correct?"guess-slot-win":"guess-slot-lose"),e.classList.add(t.correct?"guess-card-win":"guess-card-lose"),l){const v=t.revealed.count===n.count?"столько же":t.revealed.count>n.count?"больше":"меньше";l.classList.add(t.correct?"guess-verdict-ok":"guess-verdict-fail"),l.innerHTML=t.correct?`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg> Верно! У ${g(p(c.tag))} ${v}`:`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg> Мимо! У ${g(p(c.tag))} ${v}`}const w=e.querySelector("#guessScoreVal");w&&(w.textContent=String(t.score)),e.querySelectorAll(".guess-btn").forEach(v=>v.classList.add("guess-btn-dimmed")),u&&t.correct&&(u.innerHTML='<span class="guess-next-label">Следующий раунд…</span><span class="guess-next-bar"><i></i></span>',u.classList.add("guess-next"));const S=t.gameOver?Promise.resolve():o.prepareNext();setTimeout(()=>{s.isConnected&&(t.gameOver?d._renderGameOver(e,s,o,t,n,c,r):S.then(()=>{s.isConnected&&(e.classList.remove("guess-card-win","guess-card-lose"),d._renderRound(e,s,o))}))},t.correct?1800:2200)}static _renderGameOver(e,s,o,t,n,c,r){const a=o.initialBest,i=t.score>a&&t.score>0;e.classList.remove("guess-card-win","guess-card-lose"),e.innerHTML=`
            <div class="guess-header">
                <div></div>
                <button class="game-close-btn guess-close" id="guessCloseBtn2">${M("x",{size:18})}</button>
            </div>
            <div class="guess-gameover">
                <div class="guess-over-icon ${t.poolExhausted||i?"guess-over-icon-win":""}">
                    ${t.poolExhausted||i?'<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h2.5a2.5 2.5 0 0 1 0 5H17M7 5H4.5a2.5 2.5 0 0 0 0 5H7"/></svg>':'<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9 15s1-1.5 3-1.5S15 15 15 15M9 9h.01M15 9h.01"/></svg>'}
                </div>
                <h2 class="guess-over-title">${t.poolExhausted?"Персонажи закончились!":i?"Новый рекорд!":"Игра окончена"}</h2>
                <div class="guess-over-sub">${t.poolExhausted?"Ты прошёл весь доступный пул":`Серия оборвалась на ${g(p(c.tag))}`}</div>

                <div class="guess-tiles">
                    <div class="guess-tile guess-tile-score"><div class="guess-tile-num">${t.score}</div><div class="guess-tile-label">Счёт</div></div>
                    <div class="guess-tile guess-tile-best"><div class="guess-tile-num">${o.best}</div><div class="guess-tile-label">Рекорд</div></div>
                    <div class="guess-tile"><div class="guess-tile-num">${i?a:o.best}</div><div class="guess-tile-label">Было</div></div>
                </div>

                ${t.poolExhausted?"":`
                <div class="guess-recap">
                    <div class="guess-recap-title">Последний раунд</div>
                    <div class="guess-recap-row">
                        <div class="guess-recap-side">
                            <div class="guess-recap-thumb"><img src="${g(f(n.posts[n.artIndex]||n.posts[0]))}" alt=""></div>
                            <div class="guess-recap-info">
                                <div class="guess-recap-name">${g(p(n.tag))}</div>
                                <div class="guess-recap-num">${k(n.count)}</div>
                            </div>
                        </div>
                        <div class="guess-recap-verdict">${r==="more"?"Ты сказал «больше»":"Ты сказал «меньше»"}</div>
                        <div class="guess-recap-side guess-recap-side-right">
                            <div class="guess-recap-info">
                                <div class="guess-recap-name">${g(p(c.tag))}</div>
                                <div class="guess-recap-num guess-recap-num-win">${k(t.revealed.count)}</div>
                            </div>
                            <div class="guess-recap-thumb guess-recap-thumb-win"><img src="${g(f(c.posts[c.artIndex]||c.posts[0]))}" alt=""></div>
                        </div>
                    </div>
                </div>`}

                <div class="guess-over-actions">
                    <button class="game-btn-primary guess-btn-again" id="guessAgainBtn">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
                        ${t.poolExhausted?"Новый пул":"Играть ещё раз"}
                    </button>
                    <button class="game-btn-secondary" id="guessMenuBtn">В меню игр</button>
                </div>
            </div>
        `,e.querySelector("#guessCloseBtn2").onclick=()=>{s._onEsc&&document.removeEventListener("keydown",s._onEsc),s.remove()},e.querySelector("#guessAgainBtn").onclick=()=>{const l=new B({getGallery:b});d._renderLoading(e),l.startRound().then(u=>{s.isConnected&&(u?d._renderRound(e,s,l):d._renderError(e,s))})},e.querySelector("#guessMenuBtn").onclick=()=>{s._onEsc&&document.removeEventListener("keydown",s._onEsc),s.remove(),d.open()}}}export{d as GuessUI};
