const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["static/assets/guessOnline-D5fY070u.js","static/assets/multiplayer-BdkCWjXi.js","static/assets/useI18n-CFbN9aq0.js","static/assets/vendor-react-BjXWrvmJ.js","static/assets/useI18n-DwJNSUd7.css","static/assets/guessOnlineUI-CWkhGhTq.js","static/assets/main-CvEKebwq.js","static/assets/main-9_SWIPpW.css","static/assets/clipboard-BdD1_hvq.js","static/assets/gameShell-BcDar3Fh.js"])))=>i.map(i=>d[i]);
var P=Object.defineProperty;var H=(d,e,s)=>e in d?P(d,e,{enumerable:!0,configurable:!0,writable:!0,value:s}):d[e]=s;var v=(d,e,s)=>H(d,typeof e!="symbol"?e+"":e,s);import{_ as $,l as R}from"./useI18n-CFbN9aq0.js";import{A as E,q as z,B as O,C as j,v as N,i as M,n as K}from"./main-CvEKebwq.js";import{c as F,h as G,i as x,j as V}from"./gameShell-BcDar3Fh.js";const T="r34_guess_best_score",_=15,C=[4e3,1500,500,100,2],J=new Set(["fan character","fan characters","fanmade character","original character","original characters","original","oc","ocs","unknown character","unknown","character request","no character","self insert","reader","you","viewer","male protagonist","female protagonist","protagonist","player character","player","nameless character","character","characters","persona","personas","generic character","unidentified character","character placeholder","character tag"]),W=[/\bfan[_ ]?character\b/,/\boriginal[_ ]?character\b/,/\bcharacter[_ ]?request\b/,/\bunknown\b/,/\bnameless\b/,/\bunnamed\b/,/\bbackground[_ ]character\b/,/\bnpc\b/,/^characters?(?:\s+\d+)?$/,/^personas?(?:\s+\d+)?$/,/\b(?:generic|unnamed|unidentified)\s+(?:character|persona)\b/,/^(generation|gen)[_ ]?\d+\b/,/\bgeneration[_ ]?\d+\b/,/\bpokemon$/,/\beeveelution(s)?\b/,/\bspecies\b/,/\bcrossover\b/];function D(d){if(typeof d!="string"||!d.trim())return!0;const e=b(d);return!e||J.has(e)?!0:W.some(s=>s.test(e))}function b(d){return typeof d=="string"?d.toLowerCase().replace(/[^a-z0-9]+/g," ").trim():""}function Y(d){return b(d)}function f(d){return typeof d!="string"?"":d.replace(/_/g," ").replace(/\s*\([^)]*\)\s*$/,"").replace(/[\u0000-\u001f\u007f-\u009f]/g,"").replace(/\s+/g," ").trim().replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu,"").replace(/\b\w/g,e=>e.toUpperCase())}function y(d){return d&&(d.sample_url||d.preview_url||d.file_url)||""}class B{constructor({getGallery:e}={}){v(this,"getGallery");v(this,"pool");v(this,"byTag");v(this,"byKey");v(this,"thresholdIndex");v(this,"current");v(this,"hidden");v(this,"score");v(this,"best");v(this,"active");this.getGallery=typeof e=="function"?e:()=>null,this.pool=[],this.byTag=new Map,this.byKey=new Map,this.thresholdIndex=0,this.current=null,this.hidden=null,this.score=0,this.best=parseInt(localStorage.getItem(T)||"0",10)||0,this.active=!1}get threshold(){return C[this.thresholdIndex]}_eligible(){return this.pool.filter(e=>e.count>=this.threshold)}_addArt(e,s){!s||!s.id||y(s)&&(e.posts.length>=_||e.posts.some(t=>String(t.id)===String(s.id))||e.posts.push(s))}_collectFromPosts(e){for(const s of e||[]){const t=s&&s.tag_info;if(!Array.isArray(t))continue;const n=t.filter(o=>o&&o.type==="copyright"&&typeof o.tag=="string"&&o.tag.trim()).map(o=>o.tag.trim());for(const o of t){if(!o||o.type!=="character"||typeof o.tag!="string"||!o.tag.trim())continue;const i=Number(o.count);if(!Number.isFinite(i)||i<2)continue;const r=o.tag.trim();if(D(r))continue;const a=this.byTag.get(r);if(a){this._addArt(a,s);continue}const l=Y(r),c=this.byKey.get(l);if(c){i>c.count&&(c.tag=r,c.count=i,c.copyrightTags=n,c._artsLoaded=!1),this.byTag.set(r,c),this._addArt(c,s);continue}const u={tag:r,count:i,copyrightTags:n,posts:[],artIndex:0};this._addArt(u,s),u.posts.length&&(this.byTag.set(r,u),this.byKey.set(l,u),this.pool.push(u))}}}_collapseTwins(){const e=new Map,s=new Set;for(const t of this.pool){const n=b(t.tag.replace(/_?\([^)]*\)\s*$/,""));if(!n)continue;const o=e.get(n);if(!o){e.set(n,[t]);continue}const i=new Set(t.copyrightTags||[]),r=o.find(c=>(c.copyrightTags||[]).some(u=>i.has(u)));if(!r){o.push(t);continue}const a=t.count>r.count?t:r,l=a===t?r:t;for(const c of l.posts)this._addArt(a,c);s.add(l),a===t&&(o[o.indexOf(r)]=t)}if(s.size){this.pool=this.pool.filter(t=>!s.has(t));for(const[t,n]of this.byTag)s.has(n)&&this.byTag.delete(t);for(const[t,n]of this.byKey)s.has(n)&&this.byKey.delete(t);console.log("[GuessGame] Схлопнуто тегов-двойников:",s.size)}}async _fetchMore(e){try{const s=await E(e,!1,0),t=Array.isArray(s)?s:Array.isArray(s&&s.post)?s.post:s&&s.post?[s.post]:[];return this._collectFromPosts(t),t.length}catch(s){return console.error("[GuessGame] Failed to fetch posts for",e,s),0}}async ensurePool(e=6){const s=this.getGallery(),t=s&&s.isFavoritesActive,n=s&&Array.isArray(t?s.favoritesPosts:s.currentPosts)?t?s.favoritesPosts:s.currentPosts:[];this._collectFromPosts(n),this._collapseTwins();let o=0;for(;this._eligible().length<e&&o<6&&(o++,!!await this._fetchMore("sort:random"));)this._collapseTwins();for(;this._eligible().length<2&&this.thresholdIndex<C.length-1;)this.thresholdIndex++,console.warn("[GuessGame] Понижаю порог популярности до",this.threshold);return this._eligible().length>=2}async ensureArts(e){if(!(!e||e.posts.length>=_||e._artsLoading||e._artsLoaded)){e._artsLoading=!0;try{const s=await E(e.tag,!1,0),t=Array.isArray(s)?s:Array.isArray(s&&s.post)?s.post:s&&s.post?[s.post]:[];for(const n of t)if(this._addArt(e,n),e.posts.length>=_)break;e._artsLoaded=!0}catch(s){console.warn("[GuessGame] Failed to load extra arts for",e.tag,s)}finally{e._artsLoading=!1}}}_pickRandom(e){const s=this._eligible(),t=e?b(e.tag.replace(/_?\([^)]*\)\s*$/,"")):null,n=e?s.filter(o=>o.tag!==e.tag&&b(o.tag.replace(/_?\([^)]*\)\s*$/,""))!==t):s;if(!n.length)return null;if(e){const o=new Set(e.copyrightTags||[]),i=n.filter(r=>!(r.copyrightTags||[]).some(a=>o.has(a)));if(i.length)return i[Math.floor(Math.random()*i.length)]}return n[Math.floor(Math.random()*n.length)]}async _preparePair(){if(!this.current||!this.hidden)return;await Promise.all([this.ensureArts(this.current),this.ensureArts(this.hidden)]),this.current.artIndex=0,this.hidden.artIndex=0;const e=String((this.current.posts[0]||{}).id),s=String((this.hidden.posts[0]||{}).id);e===s&&this.hidden.posts.length>1&&(this.hidden.artIndex=1)}async startRound(){const e=await this.ensurePool(6);return this.score=0,this.active=e,e?(this.current=this._pickRandom(null),this.hidden=this._pickRandom(this.current),this.hidden||(await this.ensurePool(this._eligible().length+4),this.hidden=this._pickRandom(this.current)),this.active=!!(this.current&&this.hidden),this.active&&(this.warmUp(),await this._preparePair()),this.active):!1}async guess(e){if(!this.active||!this.current||!this.hidden)return null;const s=e==="more"?this.hidden.count>=this.current.count:this.hidden.count<=this.current.count,t=this.hidden;if(s){if(this.score++,this.score>this.best&&(this.best=this.score,localStorage.setItem(T,String(this.best))),this.current=this.hidden,this.hidden=this._pickRandom(this.current),!this.hidden&&(await this.ensurePool(this._eligible().length+4),this.hidden=this._pickRandom(this.current),!this.hidden))return this.active=!1,{correct:!0,revealed:t,gameOver:!0,poolExhausted:!0,score:this.score,best:this.best};this.warmUp()}else this.active=!1;return{correct:s,revealed:t,gameOver:!s,score:this.score,best:this.best}}async prepareNext(){await this._preparePair()}async classify(e){try{const s=await fetch("/api/game/classify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({characterTag:e.tag,copyrightTags:e.copyrightTags})});if(!s.ok)return null;const t=await s.json();return t&&t.ok?t.result:null}catch(s){return console.warn("[GuessGame] classify failed:",s),null}}warmUp(){const e=[...new Set([this.current,this.hidden].filter(Boolean))].map(s=>({characterTag:s.tag,copyrightTags:s.copyrightTags}));e.length&&fetch("/api/game/prefetch",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({items:e})}).catch(()=>{})}}const X={anime:{label:"Аниме",icon:"tv"},manga:{label:"Манга",icon:"book"},game:{label:"Игра",icon:"pad"},visual_novel:{label:"Визуальная новелла",icon:"chat"},cartoon:{label:"Мультсериал",icon:"tv"},comic:{label:"Комикс",icon:"book"},franchise:{label:"Франшиза",icon:"pad"},original:{label:"Ориджинал",icon:"pencil"}},L={tv:'<rect x="2" y="7" width="20" height="12" rx="4"/><path d="M8 3l4 4 4-4"/>',book:'<path d="M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3z"/><path d="M18 16H7a3 3 0 0 0-3 3"/>',pad:'<rect x="2" y="7" width="20" height="12" rx="4"/><path d="M7 11v4M5 13h4M16 12h.01M19 15h.01"/>',chat:'<path d="M21 12a8 8 0 0 1-8 8H7l-4 3v-6.5A8 8 0 1 1 21 12z"/>',pencil:'<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'};function Q(d,e=12){return`<svg class="guess-type-icon" width="${e}" height="${e}" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${L[d]||L.tv}</svg>`}function p(d){const e=document.createElement("div");return e.textContent=d==null?"":String(d),e.innerHTML}function w(d){return Number(d||0).toLocaleString(R())}const q=new Set(["original","original character","crossover","real life","no copyright","unknown","misc","other","character","characters","unknown character","generic character","unnamed character","unidentified character","character placeholder","character tag"]);function A(d){const e=(d&&d.copyrightTags||[]).filter(s=>typeof s=="string"&&s.trim()).map(s=>({tag:s.trim(),normalized:b(s)})).filter(s=>s.normalized&&!q.has(s.normalized));if(e.length){const s=e.slice().sort((t,n)=>t.normalized.length-n.normalized.length)[0];return f(s.tag)}return""}let k=()=>null;class g{static open(e={}){typeof e.getGallery=="function"&&(k=e.getGallery);const s=document.getElementById("guess-mode-modal");s&&s.remove();const t=parseInt(localStorage.getItem("r34_guess_best_score")||"0",10)||0,n=!!(localStorage.getItem("r34_metered_key")||localStorage.getItem("gameMeteredKey")||localStorage.getItem("hlMeteredKey")),{modal:o,card:i}=F("guess-mode-modal","gzMenuModalTitle","menu"),r=o,a='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7 2 14h6z"/><path d="M19 7l-3 7h6z"/><path d="M8 21h8"/></svg>';i.innerHTML=`
            ${G({titleId:"gzMenuModalTitle",titleHtml:'Больше / Меньше <span class="gm-beta">БЕТА</span>',subtitle:"Угадай, у кого постов больше",iconHtml:a,backBtnId:"guessModeBackBtn",closeBtnId:"guessModeCloseBtn"})}

            <div class="gm-modal-body custom-scroll">
                <section class="gm-section">
                    <p class="gm-section-title">Выберите режим</p>
                    <div class="gm-modes">
                        ${x({id:"guessStartSoloBtn",variant:"solo",iconName:"gamepad",title:"Одиночный режим",sub:"Без сети и таймера",desc:"Сравнивайте пары персонажей в своём темпе и бейте собственный рекорд.",chipsHtml:`<span class="gm-mode-chip">Рекорд: ${t}</span>`,ctaLabel:"Играть"})}

                        ${x({id:"guessStartOnlineBtn",variant:"online",iconName:"users",title:"Онлайн режим",sub:"С друзьями",badge:"Бета",desc:"Одинаковые раунды для всех участников. Выигрывает тот, кто первым наберёт счёт.",chipsHtml:'<span class="gm-mode-chip">Вход по коду</span><span class="gm-mode-chip">На счёт</span>',ctaLabel:"Создать комнату"})}
                    </div>
                </section>

                <p class="gm-intro-note">Показываются два персонажа: у левого число постов видно, у правого скрыто — угадайте, больше оно или меньше.</p>

                ${n?"":V().replace('class="gm-warning-box"','class="gm-warning-box is-visible"')}
            </div>
        `,r.appendChild(i),document.body.appendChild(r),z();const l=u=>{u.key==="Escape"&&(u.preventDefault(),c())};document.addEventListener("keydown",l),r._onEsc=l;const c=()=>{r._onEsc&&document.removeEventListener("keydown",r._onEsc),r.remove(),K()};r.querySelector("#guessModeCloseBtn").onclick=c,r.querySelector("#guessModeBackBtn").onclick=()=>{c(),O(N,j)},r.onclick=u=>{u.target===r&&c()},r.querySelector("#guessStartSoloBtn").onclick=()=>{c(),g.openSolo()},r.querySelector("#guessStartOnlineBtn").onclick=async()=>{c();try{const[{GuessOnlineManager:u},{GuessOnlineUI:m}]=await Promise.all([$(()=>import("./guessOnline-D5fY070u.js"),__vite__mapDeps([0,1,2,3,4,5,6,7,8,9])),$(()=>import("./guessOnlineUI-CWkhGhTq.js"),__vite__mapDeps([5,2,3,4,6,7,8,9]))]),h=new u({getGallery:k});m.renderLobbySetupUI(h)}catch(u){console.error("[Guess] Failed to load online mode:",u),g.open()}}}static openSolo(){const e=document.getElementById("guess-game-modal");e&&e.remove();const s=document.createElement("div");s.id="guess-game-modal",s.className="game-overlay guess-mobile-shell guess-round-overlay open";const t=document.createElement("div");t.className="game-card guess-shell",s.appendChild(t),document.body.appendChild(s);const n=i=>{i.key==="Escape"&&(document.getElementById("guess-art-viewer")||(document.removeEventListener("keydown",n),s.remove()))};document.addEventListener("keydown",n),s._onEsc=n;const o=new B({getGallery:k});g._renderLoading(t),o.startRound().then(i=>{s.isConnected&&(i?g._renderRound(t,s,o):g._renderError(t,s))})}static _renderLoading(e){e.innerHTML=`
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
        `,e.querySelector("#guessBackBtn").onclick=()=>{s._onEsc&&document.removeEventListener("keydown",s._onEsc),s.remove(),g.open()}}static _statsHtml(e,s){const t=e>=3?`<div class="guess-chip guess-chip-streak">
                   <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2s4 4.5 4 8a4 4 0 0 1-8 0c0-1.5.5-2.5.5-2.5S6 10 6 14a6 6 0 0 0 12 0c0-5-6-12-6-12z"/></svg>
                   <b>${e} подряд</b>
               </div>`:"";return`
            <div class="guess-stats">
                <div class="guess-chip guess-chip-score"><span>Счёт</span><b id="guessScoreVal">${e}</b></div>
                ${t}
                <div class="guess-stats-spacer"></div>
                <div class="guess-chip guess-chip-best"><span>Рекорд</span><b>${s}</b></div>
            </div>
        `}static _slotHtml(e,s,t){const n=e.posts.length||1,o=y(e.posts[e.artIndex]||e.posts[0]),i=A(e),r=n>1?"":" guess-art-hidden",a=`
            <button class="guess-art-nav guess-art-prev${r}" data-side="${s}" data-dir="-1" aria-label="Предыдущий арт">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <button class="guess-art-nav guess-art-next${r}" data-side="${s}" data-dir="1" aria-label="Следующий арт">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>
            </button>`,l=`<div class="guess-art-counter${r}" id="guessCounter-${s}">${e.artIndex+1} / ${n}</div>`,c=t?'<div class="guess-riddle-badge">Угадай</div>':'<div class="guess-known-badge">Известно</div>',u=t?'<div class="guess-count guess-count-hidden" id="guessHiddenCount">? ? ?</div>':`<div class="guess-count">${w(e.count)}</div>`;return`
            <div class="guess-slot ${t?"guess-slot-riddle":"guess-slot-known"}">
                <div class="guess-img-wrap" id="guessImgWrap-${s}">
                    <img src="${p(o)}" class="guess-img-bg" id="guessImgBg-${s}" aria-hidden="true" alt="">
                    <img src="${p(o)}" class="guess-img" id="guessImg-${s}" loading="lazy" alt="">
                    ${c}${a}${l}
                </div>
                <div class="guess-name">${p(f(e.tag))}</div>
                <div class="guess-type" id="guessType-${s}">${i?`<span class="guess-type-chip guess-type-unverified" title="Из тегов поста, ещё не подтверждено справочником"><span>${p(i)}</span></span>`:""}</div>
                ${u}
                <div class="guess-count-label">постов</div>
            </div>
        `}static _renderRound(e,s,t){const n=t.current,o=t.hidden;e.innerHTML=`
            <div class="guess-header">
                ${g._statsHtml(t.score,t.best)}
                <button class="game-close-btn guess-close" id="guessCloseBtn">${M("x",{size:18})}</button>
            </div>
            <div class="guess-question">У кого больше постов на Rule34?</div>
            <div class="guess-vs-row">
                ${g._slotHtml(n,"left",!1)}
                <div class="guess-vs-badge"><span>VS</span></div>
                ${g._slotHtml(o,"right",!0)}
            </div>
            <div class="guess-prompt">
                <span class="guess-prompt-subject">У <b>${p(f(o.tag))}</b></span>
                <span class="guess-prompt-question">больше или меньше постов, чем</span>
                <span class="guess-prompt-answer"><span class="guess-prompt-num">${w(n.count)}</span>?</span>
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
        `,e.querySelector("#guessCloseBtn").onclick=()=>{s._onEsc&&document.removeEventListener("keydown",s._onEsc),s.remove()},g._wireSlot(e,"left",n),g._wireSlot(e,"right",o);const i=[["left",n],["right",o]];for(const[a,l]of i)l.posts.length>1||(l._artsLoaded=!1,t.ensureArts(l).then(()=>{t.current!==n||t.hidden!==o||g._refreshCarousel(e,a,l)}));t.classify(n).then(a=>{t.current===n&&g._applyType(e,"left",a,n)}),t.classify(o).then(a=>{t.hidden===o&&g._applyType(e,"right",a,o)});const r=Array.from(e.querySelectorAll(".guess-btn"));r.forEach(a=>{a.onclick=async()=>{r.forEach(u=>u.disabled=!0);const l=a.id==="guessMoreBtn"?"more":"less",c=await t.guess(l);!s.isConnected||!c||g._reveal(e,s,t,c,n,o,l)}})}static _wireSlot(e,s,t){const n=e.querySelector(`#guessImgWrap-${s}`);!n||n._slotWired||(n._slotWired=!0,n.classList.add("guess-img-zoomable"),n.addEventListener("click",o=>{var a;const i=(a=o.target)==null?void 0:a.closest(".guess-art-nav");if(i){o.preventDefault(),o.stopPropagation();const l=t.posts.length;if(l<2)return;const c=parseInt(i.dataset.dir||"0",10);t.artIndex=(t.artIndex+c+l)%l,g._refreshCarousel(e,s,t);return}const r=t.posts.map(y).filter(Boolean);g._openViewer(r,t.artIndex,f(t.tag))}))}static _refreshCarousel(e,s,t){if(!e.isConnected)return;const n=e.querySelector(`#guessImg-${s}`),o=e.querySelector(`#guessImgWrap-${s}`);if(!n||!o)return;const i=t.posts.length,r=y(t.posts[t.artIndex]||t.posts[0]);if(r&&n.getAttribute("src")!==r){n.setAttribute("src",r);const c=e.querySelector(`#guessImgBg-${s}`);c&&c.setAttribute("src",r)}const a=i>1;o.querySelectorAll(".guess-art-nav").forEach(c=>c.classList.toggle("guess-art-hidden",!a));const l=e.querySelector(`#guessCounter-${s}`);l&&(l.classList.toggle("guess-art-hidden",!a),l.textContent=`${t.artIndex+1} / ${Math.min(i,_)}`)}static _openViewer(e,s,t){if(!e||!e.length)return;const n=document.getElementById("guess-art-viewer");n&&n.remove();let o=Math.min(Math.max(s||0,0),e.length-1);const i=document.createElement("div");i.id="guess-art-viewer",i.className="guess-viewer",i.innerHTML=`
            <div class="guess-viewer-bar">
                <span class="guess-viewer-title"></span>
                <span class="guess-viewer-count"></span>
                <button class="guess-viewer-close" aria-label="Закрыть">${M("x",{size:18})}</button>
            </div>
            <img class="guess-viewer-img" alt="">
            ${e.length>1?`
            <button class="guess-viewer-nav guess-viewer-prev" data-dir="-1" aria-label="Предыдущий">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <button class="guess-viewer-nav guess-viewer-next" data-dir="1" aria-label="Следующий">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>
            </button>`:""}
        `,document.body.appendChild(i);const r=i.querySelector(".guess-viewer-img"),a=i.querySelector(".guess-viewer-count");i.querySelector(".guess-viewer-title").textContent=t||"";const l=()=>{r.src=e[o],a&&(a.textContent=e.length>1?`${o+1} / ${e.length}`:"")};l();const c=()=>{document.removeEventListener("keydown",m),i.remove()},u=h=>{o=(o+h+e.length)%e.length,l()},m=h=>{h.key==="Escape"?c():h.key==="ArrowLeft"?u(-1):h.key==="ArrowRight"&&u(1)};i.querySelector(".guess-viewer-close").onclick=c,i.querySelectorAll(".guess-viewer-nav").forEach(h=>{h.onclick=S=>{S.stopPropagation(),u(parseInt(h.dataset.dir||"0",10))}}),i.addEventListener("click",h=>{(h.target===i||h.target===r)&&c()}),document.addEventListener("keydown",m)}static _applyType(e,s,t,n){if(!e.isConnected)return;const o=e.querySelector(`#guessType-${s}`);if(!o)return;const i=t&&X[t.type];if(!i)return;const a=(typeof t.title=="string"&&!q.has(b(t.title))?f(t.title):"")||A(n)||i.label;o.innerHTML=`<span class="guess-type-chip guess-type-typed">${Q(i.icon)}<span>${p(a)}</span></span>`}static _reveal(e,s,t,n,o,i,r){const a=e.querySelector("#guessHiddenCount"),l=e.querySelector(".guess-slot-riddle"),c=e.querySelector(".guess-question"),u=e.querySelector(".guess-prompt");a&&(a.textContent=w(n.revealed.count),a.classList.remove("guess-count-hidden"),a.classList.add(n.correct?"guess-count-win":"guess-count-lose"));const m=e.querySelector(".guess-riddle-badge");m&&m.remove(),l&&l.classList.add(n.correct?"guess-slot-win":"guess-slot-lose"),e.classList.add(n.correct?"guess-card-win":"guess-card-lose"),c&&(c.classList.add(n.correct?"guess-verdict-ok":"guess-verdict-fail"),c.innerHTML=n.correct?`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg> Верно! У ${p(f(i.tag))} ${n.revealed.count>=o.count?"больше":"меньше"}`:`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg> Мимо! У ${p(f(i.tag))} ${n.revealed.count>=o.count?"больше":"меньше"}`);const h=e.querySelector("#guessScoreVal");h&&(h.textContent=String(n.score)),e.querySelectorAll(".guess-btn").forEach(I=>I.classList.add("guess-btn-dimmed")),u&&n.correct&&(u.innerHTML='<span class="guess-next-label">Следующий раунд…</span><span class="guess-next-bar"><i></i></span>',u.classList.add("guess-next"));const S=n.gameOver?Promise.resolve():t.prepareNext();setTimeout(()=>{s.isConnected&&(n.gameOver?g._renderGameOver(e,s,t,n,o,i,r):S.then(()=>{s.isConnected&&(e.classList.remove("guess-card-win","guess-card-lose"),g._renderRound(e,s,t))}))},n.correct?1800:2200)}static _renderGameOver(e,s,t,n,o,i,r){const a=t.best===n.score&&n.score>0,l=parseInt(localStorage.getItem("r34_guess_best_score")||"0",10)||0;e.classList.remove("guess-card-win","guess-card-lose"),e.innerHTML=`
            <div class="guess-header">
                <div></div>
                <button class="game-close-btn guess-close" id="guessCloseBtn2">${M("x",{size:18})}</button>
            </div>
            <div class="guess-gameover">
                <div class="guess-over-icon ${n.poolExhausted||a?"guess-over-icon-win":""}">
                    ${n.poolExhausted||a?'<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h2.5a2.5 2.5 0 0 1 0 5H17M7 5H4.5a2.5 2.5 0 0 0 0 5H7"/></svg>':'<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9 15s1-1.5 3-1.5S15 15 15 15M9 9h.01M15 9h.01"/></svg>'}
                </div>
                <h2 class="guess-over-title">${n.poolExhausted?"Персонажи закончились!":a?"Новый рекорд!":"Игра окончена"}</h2>
                <div class="guess-over-sub">${n.poolExhausted?"Ты прошёл весь доступный пул":`Серия оборвалась на ${p(f(i.tag))}`}</div>

                <div class="guess-tiles">
                    <div class="guess-tile guess-tile-score"><div class="guess-tile-num">${n.score}</div><div class="guess-tile-label">Счёт</div></div>
                    <div class="guess-tile guess-tile-best"><div class="guess-tile-num">${t.best}</div><div class="guess-tile-label">Рекорд</div></div>
                    <div class="guess-tile"><div class="guess-tile-num">${a?l:t.best}</div><div class="guess-tile-label">Было</div></div>
                </div>

                ${n.poolExhausted?"":`
                <div class="guess-recap">
                    <div class="guess-recap-title">Последний раунд</div>
                    <div class="guess-recap-row">
                        <div class="guess-recap-side">
                            <div class="guess-recap-thumb"><img src="${p(y(o.posts[o.artIndex]||o.posts[0]))}" alt=""></div>
                            <div class="guess-recap-info">
                                <div class="guess-recap-name">${p(f(o.tag))}</div>
                                <div class="guess-recap-num">${w(o.count)}</div>
                            </div>
                        </div>
                        <div class="guess-recap-verdict">${r==="more"?"Ты сказал «больше»":"Ты сказал «меньше»"}</div>
                        <div class="guess-recap-side guess-recap-side-right">
                            <div class="guess-recap-info">
                                <div class="guess-recap-name">${p(f(i.tag))}</div>
                                <div class="guess-recap-num guess-recap-num-win">${w(n.revealed.count)}</div>
                            </div>
                            <div class="guess-recap-thumb guess-recap-thumb-win"><img src="${p(y(i.posts[i.artIndex]||i.posts[0]))}" alt=""></div>
                        </div>
                    </div>
                </div>`}

                <div class="guess-over-actions">
                    <button class="game-btn-primary guess-btn-again" id="guessAgainBtn">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
                        ${n.poolExhausted?"Новый пул":"Играть ещё раз"}
                    </button>
                    <button class="game-btn-secondary" id="guessMenuBtn">В меню игр</button>
                </div>
            </div>
        `,e.querySelector("#guessCloseBtn2").onclick=()=>{s._onEsc&&document.removeEventListener("keydown",s._onEsc),s.remove()},e.querySelector("#guessAgainBtn").onclick=()=>{const c=new B({getGallery:k});g._renderLoading(e),c.startRound().then(u=>{s.isConnected&&(u?g._renderRound(e,s,c):g._renderError(e,s))})},e.querySelector("#guessMenuBtn").onclick=()=>{s._onEsc&&document.removeEventListener("keydown",s._onEsc),s.remove(),g.open()}}}const te=Object.freeze(Object.defineProperty({__proto__:null,GuessUI:g},Symbol.toStringTag,{value:"Module"}));export{B as G,f as a,te as g,y as p};
