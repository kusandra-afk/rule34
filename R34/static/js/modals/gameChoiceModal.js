/**
 * Game Choice Modal & Metered.ca API Key configuration
 */

import { icon } from '../icons.js';
import { openManagedModal, closeManagedModal, syncModalScrollLock } from './modalManager.js';

export function openGameChoiceModal(onStartPuzzle) {
    const existing = document.getElementById('game-choice-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'game-choice-modal';
    modal.className = 'game-choice-modal-overlay';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'gameChoiceTitle');

    const modalContent = document.createElement('div');
    modalContent.className = 'game-choice-modal-content';

    const savedKey = localStorage.getItem('gameMeteredKey') || localStorage.getItem('hlMeteredKey') || '';

    modalContent.innerHTML = `
        <div class="game-choice-header">
            <div class="game-choice-header-main">
                <div class="game-choice-hero-badge" aria-hidden="true">${icon('gamepad', { size: 22 })}</div>
                <div class="game-choice-title-group">
                    <h2 id="gameChoiceTitle" class="game-choice-title">Выбор Игры</h2>
                    <p class="game-choice-subtitle">Выберите во что хотите сыграть:</p>
                </div>
            </div>
            <button id="closeGameChoiceBtn" type="button" class="game-choice-close-btn" aria-label="Закрыть выбор игры">${icon('x', { size: 18 })}</button>
        </div>

        <div class="custom-scroll game-choice-scroll">
            <section class="game-choice-section">
                <div class="game-choice-section-title">Доступно сейчас</div>
                <div class="game-choice-cards-grid">
                    <button type="button" id="selectPuzzleBtn" class="game-choice-btn">
                        <span class="game-choice-btn-icon" aria-hidden="true">${icon('puzzle', { size: 22 })}</span>
                        <span class="game-choice-btn-body">
                            <span class="game-choice-btn-head">
                                <span class="game-choice-btn-text">Пазл</span>
                            </span>
                            <span class="game-choice-btn-sub">Соберите картинку из элементов</span>
                        </span>
                        <span class="game-choice-btn-arrow" aria-hidden="true">${icon('chevronRight', { size: 18 })}</span>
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
                        <span class="game-choice-btn-arrow" aria-hidden="true">${icon('chevronRight', { size: 18 })}</span>
                    </button>
                </div>
            </section>

            <section class="game-choice-section">
                <div class="game-choice-section-title muted">Новые игры (планируется)</div>
                <div class="game-choice-upcoming-grid">
                    <button type="button" disabled class="game-choice-btn-disabled">
                        <span class="game-choice-btn-icon disabled" aria-hidden="true">${icon('tag', { size: 18 })}</span>
                        <span class="game-choice-btn-body">
                            <span class="game-choice-btn-text game-choice-btn-text-muted">Угадай тег / Персонажа</span>
                            <span class="game-choice-btn-sub">Викторина на знание тегов наперегонки</span>
                        </span>
                    </button>

                    <button type="button" disabled class="game-choice-btn-disabled">
                        <span class="game-choice-btn-icon disabled" aria-hidden="true">${icon('search', { size: 18 })}</span>
                        <span class="game-choice-btn-body">
                            <span class="game-choice-btn-text game-choice-btn-text-muted">Детектив: Найди фрагмент</span>
                            <span class="game-choice-btn-sub">Игра на внимательность наперегонки</span>
                        </span>
                    </button>

                    <button type="button" disabled class="game-choice-btn-disabled">
                        <span class="game-choice-btn-icon disabled" aria-hidden="true">${icon('star', { size: 18 })}</span>
                        <span class="game-choice-btn-body">
                            <span class="game-choice-btn-text game-choice-btn-text-muted">Рейтинг / Драфт артов</span>
                            <span class="game-choice-btn-sub">Совместный выбор лучших артов</span>
                        </span>
                    </button>
                </div>
            </section>

            <!-- Ключ Metered.ca нужен только для онлайн-режимов, поэтому вынесен
                 в аккуратный нижний блок, не разрывающий каталог игр. -->
            <section class="game-choice-api-box${savedKey ? ' has-saved-key' : ''}">
                <div class="game-choice-api-top">
                    <div class="game-choice-api-heading">
                        <span class="game-choice-inst-icon" aria-hidden="true">${icon('key', { size: 15 })}</span>
                        <span class="game-choice-inst-tag">Обязательно для онлайн-игр</span>
                    </div>
                    <button type="button" id="gameKeyInstructionsBtn" class="game-choice-inst-btn">
                        <span class="game-choice-inst-link">Как получить ключ Metered.ca?</span>
                        ${icon('chevronRight', { size: 16 })}
                    </button>
                </div>

                <div class="game-choice-key-stack">
                    <input type="text" id="gameMeteredKeyInput" class="game-choice-input" placeholder="имяПриложения.apiKey" autocomplete="off" spellcheck="false" aria-label="Ключ Metered.ca">
                    <button type="button" id="gameCheckMeteredKeyBtn" class="game-choice-check-btn">Проверить и сохранить ключ</button>
                </div>
                <div id="gameMeteredKeyStatus" class="game-choice-key-status" role="status" aria-live="polite" hidden></div>
            </section>
        </div>
    `;

    modal.appendChild(modalContent);
    document.body.appendChild(modal);

    let isClosing = false;
    const closeModal = () => {
        if (isClosing) return;
        isClosing = true;
        modal.dataset.closing = '1';
        closeManagedModal(modal);
        modal.style.animation = 'fadeOut 0.18s ease-out forwards';
        modalContent.style.animation = 'slideDown 0.18s cubic-bezier(0.4, 0, 0.2, 1) forwards';
        setTimeout(() => {
            modal.remove();
            syncModalScrollLock();
        }, 180);
    };

    const closeBtn = modal.querySelector('#closeGameChoiceBtn');
    closeBtn.onclick = closeModal;
    modal.onclick = (e) => {
        if (e.target === modal) closeModal();
    };

    openManagedModal({
        element: modal,
        focusContainer: modalContent,
        onClose: closeModal,
        initialFocus: closeBtn
    });

    modal.querySelector('#selectPuzzleBtn').onclick = () => {
        closeModal();
        if (typeof onStartPuzzle === 'function') {
            onStartPuzzle();
        } else if (typeof window.startPuzzleGame === 'function') {
            window.startPuzzleGame();
        } else if (typeof window.openPuzzleMenu === 'function') {
            window.openPuzzleMenu();
        } else {
            console.error('[GameChoiceModal] Puzzle launcher function not found on window.');
        }
    };

    modal.querySelector('#selectGuessBtn').onclick = () => {
        closeModal();
        if (typeof window.startGuessGame === 'function') {
            window.startGuessGame();
        } else {
            console.error('[GameChoiceModal] Guess game launcher function not found on window.');
        }
    };

    // --- Metered.ca Key Logic ---
    const keyInput = modal.querySelector('#gameMeteredKeyInput');
    const checkBtn = modal.querySelector('#gameCheckMeteredKeyBtn');
    const keyStatus = modal.querySelector('#gameMeteredKeyStatus');
    const instrBtn = modal.querySelector('#gameKeyInstructionsBtn');
    const apiBox = modal.querySelector('.game-choice-api-box');

    const showKeyStatus = (msg, type = 'error') => {
        if (!keyStatus) return;
        keyStatus.textContent = msg;
        keyStatus.hidden = false;
        keyStatus.classList.toggle('is-ok', type === 'ok');
        keyStatus.classList.toggle('is-error', type !== 'ok');
    };

    keyInput.value = savedKey;
    keyInput.addEventListener('input', () => {
        if (apiBox) {
            apiBox.classList.toggle('has-saved-key', Boolean(keyInput.value.trim()));
        }
    });

    instrBtn.onclick = () => {
        const overlay = document.createElement('div');
        overlay.className = 'instr-modal-overlay';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-labelledby', 'instrModalTitle');
        overlay.innerHTML = `
            <div class="instr-modal-box">
                <div class="instr-modal-header">
                    <div class="instr-modal-header-left">
                        <div class="instr-modal-icon" aria-hidden="true">${icon('key', { size: 16 })}</div>
                        <h2 id="instrModalTitle" class="instr-modal-title">Инструкция (API Ключ)</h2>
                    </div>
                    <button type="button" id="closeInstrBtn" class="instr-modal-close" aria-label="Закрыть инструкцию">${icon('x', { size: 18 })}</button>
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
                        <p class="instr-modal-warning-p">💡 <b>Важное упоминание:</b> У каждого игрока в идеале должен быть зарегистрирован свой ключ, но можно сделать и так, что кто-то один создаст его и просто даст код ключа остальным игрокам — он будет работать у всех! Бесплатного тарифа (20 ГБ TURN-трафика в месяц) с запасом хватает для игры с друзьями.</p>
                    </div>

                    <div class="instr-modal-footer-note">
                        ${icon('lightbulb', { size: 14 })}
                        <span>Ключ сохраняется в памяти вашего браузера, поэтому вводить его повторно при следующем заходе не потребуется.</span>
                    </div>
                </div>

                <div class="instr-modal-footer">
                    <button type="button" id="okInstrBtn" class="instr-modal-ok-btn">Понятно</button>
                </div>
            </div>
        `;

        document.body.appendChild(overlay);
        requestAnimationFrame(() => overlay.classList.add('is-visible'));
        
        let instrClosing = false;
        const closeOverlay = () => {
            if (instrClosing) return;
            instrClosing = true;
            overlay.dataset.closing = '1';
            closeManagedModal(overlay);
            overlay.classList.remove('is-visible');
            overlay.style.opacity = '0';
            setTimeout(() => {
                overlay.remove();
                syncModalScrollLock();
            }, 240);
        };
        const closeInstrBtn = overlay.querySelector('#closeInstrBtn');
        closeInstrBtn.onclick = closeOverlay;
        const okBtn = overlay.querySelector('#okInstrBtn');
        if (okBtn) okBtn.onclick = closeOverlay;
        overlay.onclick = (e) => { if (e.target === overlay) closeOverlay(); };

        openManagedModal({
            element: overlay,
            focusContainer: overlay.querySelector('.instr-modal-box') || overlay,
            onClose: closeOverlay,
            initialFocus: okBtn || closeInstrBtn
        });
    };

    checkBtn.onclick = async () => {
        const key = keyInput.value.trim();
        if (!key) {
            showKeyStatus('Введите пару Username.Password от Metered.ca.');
            return;
        }
        if (keyStatus) keyStatus.hidden = true;

        if (/^[0-9a-fA-F]{32,120}$/.test(key)) {
            showKeyStatus('⚠️ Вы вставили API-ключ от Rule34! Требуется пара Username.Password из Metered TURN Credentials.');
            return;
        }

        const dotIdx = key.indexOf('.');
        if (dotIdx === -1 || dotIdx === 0 || dotIdx === key.length - 1) {
            showKeyStatus('⚠️ Неверный формат. Нужно "Username.Password" — из таблицы TURN Credentials, через точку, без пробелов.');
            return;
        }

        const username = key.slice(0, dotIdx);
        const credential = key.slice(dotIdx + 1);

        const originalText = checkBtn.textContent;
        checkBtn.textContent = 'Проверка...';
        checkBtn.disabled = true;

        // Настоящей REST-проверки для статичной пары username/credential нет —
        // проверяем по-честному: пробуем реально собрать ICE-кандидат типа
        // "relay" через TURN с этими данными (если сервер их не принял,
        // relay-кандидат просто не появится).
        try {
            const ok = await new Promise((resolve) => {
                const pc = new RTCPeerConnection({
                    iceServers: [{ urls: 'turn:global.relay.metered.ca:80', username, credential }]
                });
                let done = false;
                const finish = (result) => {
                    if (done) return;
                    done = true;
                    try { pc.close(); } catch (e) {}
                    resolve(result);
                };
                pc.onicecandidate = (e) => {
                    if (e.candidate && e.candidate.type === 'relay') finish(true);
                };
                pc.createDataChannel('test');
                pc.createOffer().then(offer => pc.setLocalDescription(offer)).catch(() => finish(false));
                setTimeout(() => finish(false), 7000);
            });

            if (ok) {
                localStorage.setItem('gameMeteredKey', key);
                localStorage.setItem('hlMeteredKey', key);
                checkBtn.textContent = '✅ Сохранено!';
                checkBtn.style.background = '#10b981';
                showKeyStatus('✅ Ключ проверен и сохранён.', 'ok');
                setTimeout(() => {
                    checkBtn.textContent = originalText;
                    checkBtn.style.background = '';
                    checkBtn.disabled = false;
                }, 3000);
            } else {
                checkBtn.disabled = false;
                checkBtn.textContent = originalText;
                showKeyStatus('❌ Не удалось получить TURN-соединение с этими данными. Проверьте Username/Password в TURN Credentials.');
            }
        } catch (e) {
            checkBtn.disabled = false;
            checkBtn.textContent = originalText;
            showKeyStatus('❌ Не удалось подключиться к Metered.ca. Проверьте интернет-соединение.');
        }
    };
}
