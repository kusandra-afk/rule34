/**
 * Game Choice Modal & configurable NAT traversal (custom TURN/STUN, Metered.ca preset, STUN-only)
 * plus optional self-hosted PeerJS signaling server.
 */

import '../../styles/features/games/gameChoice.css';
import '../../styles/features/games/onlineRooms.css';
import { icon } from '../../shared/utils/icons';
import { openManagedModal, closeManagedModal, syncModalScrollLock } from '../../modals/modalManager';
import { t } from '../../shared/i18n/i18n';
import { mountOnlineRoomsPanel } from './onlineRoomsPanel';
import { getOnlineGame } from './onlineGames';
import { setPendingRoomJoin } from './pendingRoomJoin';
import {
    clearSignalingConfig,
    clearTurnOverride,
    emitNetworkConfigChanged,
    getSavedRelayKey,
    getSignalingConfig,
    getTurnConfig,
    hasCustomTurnConfigured,
    hasInvalidIceUrl,
    looksLikeJsonInput,
    parseIceUrls,
    parseTurnJsonInput,
    RELAY_KEY_STORAGE_KEY,
    saveSignalingConfig,
    saveTurnConfig,
    testIceRelay,
    type TurnProvider,
} from '../../shared/config/networkConfig';

export function openGameChoiceModal(
    onStartPuzzle?: () => void,
    onStartGuess?: () => void,
    options?: { openTurnSettings?: boolean },
    onStartWatch?: () => void,
): void {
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

    let savedRelayKey = '';
    try {
        savedRelayKey =
            localStorage.getItem(RELAY_KEY_STORAGE_KEY) ||
            localStorage.getItem('r34_metered_key') ||
            localStorage.getItem('gameMeteredKey') ||
            localStorage.getItem('hlMeteredKey') ||
            getSavedRelayKey();
    } catch {
        savedRelayKey = '';
    }
    const initialTurnCfg = getTurnConfig();
    const initialSigCfg = getSignalingConfig();
    const hasRelay = hasCustomTurnConfigured();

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

        <div class="game-choice-tabs" role="tablist" aria-label="${t('Разделы меню игр')}">
            <button type="button" id="gameChoiceGamesTab" class="game-choice-tab" role="tab"
                aria-selected="true" aria-controls="gameChoiceGamesPanel" tabindex="0">${t('Игры')}</button>
            <button type="button" id="gameChoiceOnlineTab" class="game-choice-tab" role="tab"
                aria-selected="false" aria-controls="gameChoiceOnlinePanel" tabindex="-1">
                <span>${t('Онлайн')}</span> <span id="gameChoiceOnlineCount" class="game-choice-tab-count"></span>
            </button>
        </div>

        <div id="gameChoiceGamesPanel" class="custom-scroll game-choice-scroll"
            role="tabpanel" aria-labelledby="gameChoiceGamesTab" tabindex="0">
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
                        <span class="game-choice-btn-arrow" aria-hidden="true">${icon('chevronRight', { size: 18 })}</span>
                    </button>

                    <button type="button" id="selectWatchBtn" class="game-choice-btn game-choice-btn--wide">
                        <span class="game-choice-btn-icon game-choice-btn-icon--watch" aria-hidden="true">${icon('tv', { size: 22 })}</span>
                        <span class="game-choice-btn-body">
                            <span class="game-choice-btn-head">
                                <span class="game-choice-btn-text">Дрочка за ручки</span>
                                <span class="game-choice-beta-badge">${t('БЕТА')}</span>
                            </span>
                            <span class="game-choice-btn-sub">Смотрите галерею и полный экран вместе через P2P</span>
                        </span>
                        <span class="game-choice-btn-arrow" aria-hidden="true">${icon('chevronRight', { size: 18 })}</span>
                    </button>
                </div>
            </section>

            <div class="game-choice-upcoming-strip" aria-label="Скоро в разделе игр">
                <span class="game-choice-upcoming-label">Скоро:</span>
                <span class="game-choice-upcoming-pill">Угадай тег / Персонажа</span>
                <span class="game-choice-upcoming-pill">Детектив</span>
                <span class="game-choice-upcoming-pill">Рейтинг / Драфт артов</span>
            </div>

            <details class="game-choice-api-box game-choice-network-details${hasRelay ? ' has-saved-key' : ''}" id="gameTurnConfigBox">
                <summary class="game-choice-api-top game-choice-network-summary">
                    <span class="game-choice-api-heading">
                        <span class="game-choice-inst-icon" aria-hidden="true">${icon('key', { size: 15 })}</span>
                        <span class="game-choice-inst-tag">Настройки сети для онлайна (STUN / TURN)</span>
                    </span>
                    <span class="game-choice-network-meta">
                        <span class="game-choice-network-pill">${hasRelay ? 'Свой TURN' : 'Только STUN'}</span>
                        <span class="game-choice-network-chevron" aria-hidden="true">${icon('chevronRight', { size: 16 })}</span>
                    </span>
                </summary>

                <div class="game-choice-network-body">
                    <div class="game-choice-network-help-row">
                        <button type="button" id="gameKeyInstructionsBtn" class="game-choice-inst-btn">
                            <span class="game-choice-inst-link">Как настроить?</span>
                            ${icon('chevronRight', { size: 16 })}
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

                    <details class="game-choice-signaling-details" ${initialSigCfg.enabled ? 'open' : ''}>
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
    `;

    modal.appendChild(modalContent);
    document.body.appendChild(modal);

    let isClosing = false;
    let onlineRoomsPanel: ReturnType<typeof mountOnlineRoomsPanel> | null = null;
    const closeModal = () => {
        if (isClosing) return;
        isClosing = true;
        onlineRoomsPanel?.destroy();
        onlineRoomsPanel = null;
        modal.dataset.closing = '1';
        closeManagedModal(modal);
        modal.style.animation = 'fadeOut 0.18s ease-out forwards';
        modalContent.style.animation = 'slideDown 0.18s cubic-bezier(0.4, 0, 0.2, 1) forwards';
        setTimeout(() => {
            modal.remove();
            syncModalScrollLock();
        }, 180);
    };

    const closeBtn = modal.querySelector<HTMLButtonElement>('#closeGameChoiceBtn')!;
    closeBtn.onclick = closeModal;
    modal.onclick = (e) => {
        if (e.target === modal) closeModal();
    };

    openManagedModal({
        element: modal,
        focusContainer: modalContent,
        onClose: closeModal,
        initialFocus: closeBtn,
    });

    const gamesTab = modal.querySelector<HTMLButtonElement>('#gameChoiceGamesTab')!;
    const onlineTab = modal.querySelector<HTMLButtonElement>('#gameChoiceOnlineTab')!;
    const tabs = [gamesTab, onlineTab];
    const gamesPanel = modal.querySelector<HTMLElement>('#gameChoiceGamesPanel')!;
    const onlinePanel = modal.querySelector<HTMLElement>('#gameChoiceOnlinePanel')!;
    const onlineCount = modal.querySelector<HTMLElement>('#gameChoiceOnlineCount')!;
    onlineRoomsPanel = mountOnlineRoomsPanel(onlinePanel, {
        onCountChange: (count) => {
            onlineCount.textContent = count === null ? '' : `\u00a0· ${count}`;
            onlineTab.setAttribute(
                'aria-label',
                count === null ? t('Онлайн') : `${t('Онлайн')} · ${count}`,
            );
        },
        onJoin: (room) => {
            const game = getOnlineGame(room.gameType);
            if (!game) return;
            setPendingRoomJoin({
                gameType: room.gameType,
                id: room.id,
                hasPassword: room.hasPassword,
            });
            closeModal();
            void game.openLobby();
        },
    });

    const selectMenuTab = (index: number) => {
        tabs.forEach((tab, tabIndex) => {
            const selected = tabIndex === index;
            tab.setAttribute('aria-selected', selected ? 'true' : 'false');
            tab.tabIndex = selected ? 0 : -1;
        });
        gamesPanel.hidden = index !== 0;
        onlinePanel.hidden = index !== 1;
        onlineRoomsPanel?.setVisible(index === 1);
    };
    tabs.forEach((tab, index) => tab.addEventListener('click', () => selectMenuTab(index)));
    const tabList = modal.querySelector<HTMLElement>('[role="tablist"]')!;
    tabList.addEventListener('keydown', (event: KeyboardEvent) => {
        const current = tabs.indexOf(document.activeElement as HTMLButtonElement);
        if (current < 0) return;
        let next = current;
        if (event.key === 'ArrowRight') next = (current + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') next = (current + tabs.length - 1) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        else return;
        event.preventDefault();
        selectMenuTab(next);
        tabs[next].focus();
    });

    modal.querySelector<HTMLButtonElement>('#selectPuzzleBtn')!.onclick = () => {
        closeModal();
        if (typeof onStartPuzzle === 'function') {
            onStartPuzzle();
        }
    };

    modal.querySelector<HTMLButtonElement>('#selectGuessBtn')!.onclick = () => {
        closeModal();
        if (typeof onStartGuess === 'function') {
            onStartGuess();
        }
    };

    modal.querySelector<HTMLButtonElement>('#selectWatchBtn')!.onclick = () => {
        closeModal();
        if (typeof onStartWatch === 'function') {
            onStartWatch();
        }
    };

    const apiBox = modal.querySelector<HTMLElement>('#gameTurnConfigBox');
    const keyStatus = modal.querySelector<HTMLElement>('#gameTurnStatus');
    const instrBtn = modal.querySelector<HTMLButtonElement>('#gameKeyInstructionsBtn')!;

    const tabBtns = Array.from(modal.querySelectorAll<HTMLButtonElement>('[data-turn-tab]'));
    const panelCustom = modal.querySelector<HTMLElement>('#gameTurnPanelCustom')!;
    const panelMetered = modal.querySelector<HTMLElement>('#gameTurnPanelMetered')!;
    const panelNone = modal.querySelector<HTMLElement>('#gameTurnPanelNone')!;

    const customUrlsInput = modal.querySelector<HTMLTextAreaElement>('#gameCustomTurnUrls')!;
    const customUserInput = modal.querySelector<HTMLInputElement>('#gameCustomTurnUser')!;
    const customCredInput = modal.querySelector<HTMLInputElement>('#gameCustomTurnCred')!;
    const checkCustomBtn = modal.querySelector<HTMLButtonElement>('#gameCheckCustomTurnBtn')!;
    const clearCustomBtn = modal.querySelector<HTMLButtonElement>('#gameClearCustomTurnBtn')!;

    const keyInput = modal.querySelector<HTMLInputElement>('#gameRelayKeyInput')!;
    const checkBtn = modal.querySelector<HTMLButtonElement>('#gameCheckRelayKeyBtn')!;
    const useStunOnlyBtn = modal.querySelector<HTMLButtonElement>('#gameUseStunOnlyBtn')!;

    const sigHostInput = modal.querySelector<HTMLInputElement>('#gameSigHostInput')!;
    const sigPortInput = modal.querySelector<HTMLInputElement>('#gameSigPortInput')!;
    const sigPathInput = modal.querySelector<HTMLInputElement>('#gameSigPathInput')!;
    const sigSecureCheckbox = modal.querySelector<HTMLInputElement>('#gameSigSecureCheckbox')!;
    const sigSaveBtn = modal.querySelector<HTMLButtonElement>('#gameSigSaveBtn')!;
    const sigResetBtn = modal.querySelector<HTMLButtonElement>('#gameSigResetBtn')!;
    const sigStatus = modal.querySelector<HTMLElement>('#gameSigStatus');

    const showStatus = (el: HTMLElement | null, msg: string, type: 'ok' | 'error' = 'error') => {
        if (!el) return;
        el.textContent = msg;
        el.hidden = false;
        el.classList.toggle('is-ok', type === 'ok');
        el.classList.toggle('is-error', type !== 'ok');
    };

    const showKeyStatus = (msg: string, type: 'ok' | 'error' = 'error') =>
        showStatus(keyStatus, msg, type);

    const networkPill = modal.querySelector<HTMLElement>('.game-choice-network-pill');
    const refreshBoxState = () => {
        const active = hasCustomTurnConfigured();
        if (apiBox) {
            apiBox.classList.toggle('has-saved-key', active);
        }
        if (networkPill) {
            networkPill.textContent = active ? 'Свой TURN' : 'Только STUN';
        }
    };

    const selectTab = (tab: TurnProvider) => {
        tabBtns.forEach((btn) => {
            const active = btn.dataset.turnTab === tab;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        panelCustom.hidden = tab !== 'custom';
        panelMetered.hidden = tab !== 'metered';
        panelNone.hidden = tab !== 'none';
        if (keyStatus) keyStatus.hidden = true;
    };

    let pendingIceServers: RTCIceServer[] | null =
        Array.isArray(initialTurnCfg.iceServers) && initialTurnCfg.iceServers.length > 0
            ? initialTurnCfg.iceServers
            : null;
    let parsedTtlSeconds: number | null = null;

    // Hydrate saved values
    customUrlsInput.value = initialTurnCfg.urls;
    customUserInput.value = initialTurnCfg.username;
    customCredInput.value = initialTurnCfg.credential;
    keyInput.value = savedRelayKey;

    sigHostInput.value = initialSigCfg.host;
    sigPortInput.value = initialSigCfg.port;
    sigPathInput.value = initialSigCfg.path || '/';
    sigSecureCheckbox.checked = initialSigCfg.enabled ? initialSigCfg.secure : true;

    const applyTurnJson = (rawText: string, showError: boolean): boolean => {
        const res = parseTurnJsonInput(rawText);
        if (!res.ok) {
            if (showError) showKeyStatus(res.error);
            return false;
        }
        customUrlsInput.value = res.urls.join('\n');
        customUserInput.value = res.username;
        customCredInput.value = res.credential;
        pendingIceServers = res.hasMixedCredentials ? res.iceServers : null;
        parsedTtlSeconds = res.ttlSeconds;

        if (res.ttlSeconds) {
            const mins = Math.max(1, Math.round(res.ttlSeconds / 60));
            showKeyStatus(
                `✅ JSON распознан (${res.urls.length} URL). Временный ключ действует ~${mins} мин — нажмите «Проверить и сохранить TURN».`,
                'ok',
            );
        } else {
            showKeyStatus(
                `✅ JSON распознан (${res.urls.length} URL). Нажмите «Проверить и сохранить TURN».`,
                'ok',
            );
        }
        return true;
    };

    customUrlsInput.addEventListener('input', () => {
        if (looksLikeJsonInput(customUrlsInput.value)) {
            applyTurnJson(customUrlsInput.value, false);
        } else {
            pendingIceServers = null;
            parsedTtlSeconds = null;
        }
    });
    customUrlsInput.addEventListener('paste', () => {
        setTimeout(() => {
            if (looksLikeJsonInput(customUrlsInput.value)) {
                applyTurnJson(customUrlsInput.value, true);
            }
        }, 0);
    });
    customUserInput.addEventListener('input', () => {
        pendingIceServers = null;
        parsedTtlSeconds = null;
    });
    customUserInput.addEventListener('paste', () => {
        setTimeout(() => {
            if (looksLikeJsonInput(customUserInput.value)) {
                applyTurnJson(customUserInput.value, true);
            }
        }, 0);
    });
    customCredInput.addEventListener('input', () => {
        pendingIceServers = null;
        parsedTtlSeconds = null;
    });

    selectTab(initialTurnCfg.provider);
    tabBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            const tab = btn.dataset.turnTab as TurnProvider;
            selectTab(tab);
        });
    });

    if (options?.openTurnSettings && apiBox instanceof HTMLDetailsElement) {
        apiBox.open = true;
        requestAnimationFrame(() => {
            apiBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
    }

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
                        <h2 id="instrModalTitle" class="instr-modal-title">Настройка TURN и сигналинга</h2>
                    </div>
                    <button type="button" id="closeInstrBtn" class="instr-modal-close" aria-label="Закрыть инструкцию">${icon('x', { size: 18 })}</button>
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
                        ${icon('lightbulb', { size: 14 })}
                        <span>Все сетевые параметры хранятся только локально в вашем браузере.</span>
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
        const closeInstrBtn = overlay.querySelector<HTMLButtonElement>('#closeInstrBtn')!;
        closeInstrBtn.onclick = closeOverlay;
        const okBtn = overlay.querySelector<HTMLButtonElement>('#okInstrBtn');
        if (okBtn) okBtn.onclick = closeOverlay;
        overlay.onclick = (e) => {
            if (e.target === overlay) closeOverlay();
        };

        openManagedModal({
            element: overlay,
            focusContainer: overlay.querySelector<HTMLElement>('.instr-modal-box') || overlay,
            onClose: closeOverlay,
            initialFocus: okBtn || closeInstrBtn,
        });
    };

    // Custom TURN / STUN save & check
    checkCustomBtn.onclick = async () => {
        let rawUrls = customUrlsInput.value.trim();
        if (looksLikeJsonInput(rawUrls)) {
            if (!applyTurnJson(rawUrls, true)) return;
            rawUrls = customUrlsInput.value.trim();
        }
        const username = customUserInput.value.trim();
        const credential = customCredInput.value.trim();

        if (!rawUrls) {
            showKeyStatus('Укажите хотя бы один URL (например turn:host:3478 или stun:host:3478).');
            return;
        }
        const invalidUrl = hasInvalidIceUrl(rawUrls);
        if (invalidUrl) {
            showKeyStatus(`Неверный URL «${invalidUrl}». Адрес должен начинаться с stun:, stuns:, turn: или turns:.`);
            return;
        }
        const urls = parseIceUrls(rawUrls);
        if (urls.length === 0) {
            showKeyStatus('Не найдено корректных STUN/TURN URL.');
            return;
        }

        const turnUrls = urls.filter((u) => /^turns?:/i.test(u));
        saveTurnConfig({
            provider: 'custom',
            urls: urls.join('\n'),
            username,
            credential,
            ...(pendingIceServers && pendingIceServers.length > 0
                ? { iceServers: pendingIceServers }
                : {}),
        });
        refreshBoxState();

        if (turnUrls.length === 0) {
            showKeyStatus('✅ Свои STUN-серверы сохранены.', 'ok');
            return;
        }

        const originalText = checkCustomBtn.textContent;
        checkCustomBtn.textContent = 'Проверка...';
        checkCustomBtn.disabled = true;
        if (keyStatus) keyStatus.hidden = true;

        const iceEntry: RTCIceServer = { urls: turnUrls };
        if (username) iceEntry.username = username;
        if (credential) iceEntry.credential = credential;

        const serversToTest =
            pendingIceServers && pendingIceServers.length > 0
                ? pendingIceServers
                : [iceEntry];
        const ok = await testIceRelay(serversToTest);
        checkCustomBtn.disabled = false;
        checkCustomBtn.textContent = originalText;

        if (ok) {
            if (parsedTtlSeconds) {
                const mins = Math.max(1, Math.round(parsedTtlSeconds / 60));
                showKeyStatus(
                    `✅ TURN-сервер проверен и сохранён (временный ключ ~${mins} мин).`,
                    'ok',
                );
            } else {
                showKeyStatus('✅ TURN-сервер проверен и сохранён.', 'ok');
            }
        } else {
            showKeyStatus(
                '⚠️ Настройки сохранены, но relay-кандидат не получен за 7 сек. Проверьте адрес, порт и логин/пароль.',
            );
        }
    };

    clearCustomBtn.onclick = () => {
        customUrlsInput.value = '';
        customUserInput.value = '';
        customCredInput.value = '';
        pendingIceServers = null;
        parsedTtlSeconds = null;
        clearTurnOverride();
        refreshBoxState();
        showKeyStatus('✅ Свои TURN-настройки сброшены (активен режим «Только STUN»).', 'ok');
    };

    // STUN-only button
    useStunOnlyBtn.onclick = () => {
        clearTurnOverride();
        refreshBoxState();
        showKeyStatus('✅ Включён режим «Только STUN» (без сторонних TURN-аккаунтов).', 'ok');
    };

    // Optional legacy relay preset (username.password)
    checkBtn.onclick = async () => {
        const key = keyInput.value.trim();
        if (!key) {
            showKeyStatus('Введите пару Username.Password для пресета релея.');
            return;
        }
        if (keyStatus) keyStatus.hidden = true;

        if (/^[0-9a-fA-F]{32,120}$/.test(key)) {
            showKeyStatus(
                '⚠️ Похоже, вы вставили API-ключ от Rule34. Нужна пара Username.Password от TURN-сервера.',
            );
            return;
        }

        const dotIdx = key.indexOf('.');
        if (dotIdx === -1 || dotIdx === 0 || dotIdx === key.length - 1) {
            showKeyStatus(
                '⚠️ Неверный формат. Нужно "Username.Password" через точку, без пробелов.',
            );
            return;
        }

        const username = key.slice(0, dotIdx);
        const credential = key.slice(dotIdx + 1);

        const originalText = checkBtn.textContent;
        checkBtn.textContent = 'Проверка...';
        checkBtn.disabled = true;

        try {
            const ok = await testIceRelay([
                { urls: 'turn:global.relay.metered.ca:80', username, credential },
            ]);

            if (ok) {
                try {
                    localStorage.setItem('r34_relay_key', key);
                    localStorage.removeItem('gameMeteredKey');
                    localStorage.removeItem('hlMeteredKey');
                } catch {
                    // ignore storage errors
                }
                saveTurnConfig({
                    provider: 'metered',
                    urls: '',
                    username: '',
                    credential: '',
                });
                emitNetworkConfigChanged();
                refreshBoxState();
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
                showKeyStatus(
                    '❌ Не удалось получить TURN-соединение с этими данными. Проверьте Username/Password в TURN Credentials.',
                );
            }
        } catch {
            checkBtn.disabled = false;
            checkBtn.textContent = originalText;
            showKeyStatus('❌ Не удалось подключиться к Metered.ca. Проверьте интернет-соединение.');
        }
    };

    // Custom PeerJS signaling server
    sigSaveBtn.onclick = () => {
        const host = sigHostInput.value.trim();
        const port = sigPortInput.value.trim();
        const path = sigPathInput.value.trim() || '/';
        const secure = sigSecureCheckbox.checked;

        if (!host) {
            showStatus(sigStatus, 'Укажите хост PeerJS-сервера (или нажмите «Вернуть 0.peerjs.com»).');
            return;
        }
        if (port) {
            const portNum = parseInt(port, 10);
            if (!Number.isFinite(portNum) || portNum <= 0 || portNum > 65535) {
                showStatus(sigStatus, 'Порт должен быть числом от 1 до 65535.');
                return;
            }
        }
        saveSignalingConfig({ enabled: true, host, port, path, secure });
        showStatus(
            sigStatus,
            `✅ Сигналинг сохранён: ${secure ? 'wss' : 'ws'}://${host.replace(/^https?:\/\//i, '')}${port ? ':' + port : ''}${path.startsWith('/') ? path : '/' + path}`,
            'ok',
        );
    };

    sigResetBtn.onclick = () => {
        sigHostInput.value = '';
        sigPortInput.value = '';
        sigPathInput.value = '/';
        sigSecureCheckbox.checked = true;
        clearSignalingConfig();
        showStatus(sigStatus, '✅ Возвращён публичный сервер 0.peerjs.com.', 'ok');
    };
}
