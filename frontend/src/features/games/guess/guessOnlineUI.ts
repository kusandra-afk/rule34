/**
 * UI для онлайн-режима "Больше / Меньше".
 */
import { showToast, type ToastType } from '../../../shared/utils/toast';
import { IS_WEB } from '../../../shared/runtime';
import {
    requestGuessClassification,
    type GuessClassificationResult,
} from './guessClassification';
import { prettifyTag } from './guessGame';
import { icon } from '../../../shared/utils/icons';
import { hasCustomTurnConfigured } from '../../../shared/config/networkConfig';
import { localeTag } from '../../../shared/i18n/i18n';
import { copyText } from '../../../shared/utils/clipboard';
import { lockPageScroll, releasePageScroll } from '../../../shared/utils/backgroundPause';
import { openGameChoiceModal } from '../gameLaunchers';
import { mountRoomDirectory, type ListedRoom } from '../roomDirectory';
import {
    ONLINE_SYNC_TEXT,
    createGameShellElements,
    formatOnlineRoomError,
    renderLobbyScreenHtml,
    renderPlayersListHtml,
    renderSetupScreenHtml,
    renderShellHeader,
    renderSyncScreenHtml,
} from '../gameShell';
// GuessOnlineManager НЕ импортируется здесь намеренно — избегаем циклической зависимости.

const TYPE_META: Record<string, { label: string; icon: string }> = {
    anime: { label: 'Аниме', icon: 'tv' },
    manga: { label: 'Манга', icon: 'book' },
    game: { label: 'Игра', icon: 'pad' },
    visual_novel: { label: 'Визуальная новелла', icon: 'chat' },
    cartoon: { label: 'Мультсериал', icon: 'tv' },
    comic: { label: 'Комикс', icon: 'book' },
    franchise: { label: 'Франшиза', icon: 'pad' },
    original: { label: 'Ориджинал', icon: 'pencil' },
};

const TYPE_ICONS: Record<string, string> = {
    tv: '<rect x="2" y="7" width="20" height="12" rx="4"/><path d="M8 3l4 4 4-4"/>',
    book: '<path d="M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3z"/><path d="M18 16H7a3 3 0 0 0-3 3"/>',
    pad: '<rect x="2" y="7" width="20" height="12" rx="4"/><path d="M7 11v4M5 13h4M16 12h.01M19 15h.01"/>',
    chat: '<path d="M21 12a8 8 0 0 1-8 8H7l-4 3v-6.5A8 8 0 1 1 21 12z"/>',
    pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
};

function typeIcon(name: string, size = 12): string {
    return `<svg class="guess-type-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${TYPE_ICONS[name] || TYPE_ICONS.tv}</svg>`;
}

const TARGET_SCORE_OPTIONS = [5, 10, 15, 20];
let webClassificationNoticeShown = false;

function escapeHtml(str: unknown): string {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
}

async function classifyEntry(entry: any): Promise<GuessClassificationResult | null> {
    try {
        const outcome = await requestGuessClassification(entry.tag, entry.copyrightTags);
        if (!outcome.result) {
            if (IS_WEB && outcome.status === 503 && !webClassificationNoticeShown) {
                webClassificationNoticeShown = true;
                showToast('Определение франшизы временно недоступно в веб-версии.', 'info');
            }
            return null;
        }
        return outcome.result;
    } catch {
        return null;
    }
}

export class GuessOnlineUI {
    static showToast(msg: string, type: ToastType = 'info', iconName?: string): void {
        showToast(msg, type, iconName);
    }

    static getModal(): HTMLElement | null {
        return document.getElementById('guess-online-modal');
    }

    static _escHandler: ((e: KeyboardEvent) => void) | null = null;
    static _roomDirectoryCleanup: (() => void) | null = null;

    static closeModal(): void {
        GuessOnlineUI._roomDirectoryCleanup?.();
        GuessOnlineUI._roomDirectoryCleanup = null;
        if (GuessOnlineUI._escHandler) {
            document.removeEventListener('keydown', GuessOnlineUI._escHandler);
            GuessOnlineUI._escHandler = null;
        }
        const existing = GuessOnlineUI.getModal();
        if (existing) existing.remove();
        releasePageScroll();
    }

    static _newShell(_onlineMgr: any, variant: 'setup' | 'sync' | 'lobby' | 'round' | 'gameover' = 'round'): { modal: HTMLDivElement; card: HTMLDivElement } {
        GuessOnlineUI.closeModal();
        let modal: HTMLDivElement;
        let card: HTMLDivElement;
        if (variant === 'round') {
            modal = document.createElement('div');
            modal.id = 'guess-online-modal';
            modal.className = 'game-overlay guess-mobile-shell open';
            card = document.createElement('div');
            card.className = 'game-card guess-shell';
        } else {
            const shellVariant = variant === 'gameover' ? 'sync' : variant;
            const created = createGameShellElements('guess-online-modal', 'gzShellTitle', shellVariant);
            modal = created.modal;
            card = created.card;
        }
        modal.appendChild(card);
        document.body.appendChild(modal);
        if (variant !== 'round') lockPageScroll();

        return { modal, card };
    }

    static _leaveAndClose(onlineMgr: any): void {
        try {
            if (onlineMgr && onlineMgr.roomId) onlineMgr.leaveRoom();
        } catch {
            // ignore
        }
        setTimeout(() => GuessOnlineUI.closeModal(), 0);
    }

    static _hasTurnKey(): boolean {
        return hasCustomTurnConfigured();
    }

    static _scalesIcon(size = 21): string {
        return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><path d="M5 7h14"/><path d="M5 7 2 14h6z"/><path d="M19 7l-3 7h6z"/><path d="M8 21h8"/></svg>`;
    }

    static renderSyncScreen(onlineMgr: any, title: string, subtitle: string): void {
        const { modal, card } = GuessOnlineUI._newShell(onlineMgr, 'sync');
        modal.setAttribute('aria-labelledby', 'gzSyncModalTitle');
        card.dataset.screen = 'sync';
        card.innerHTML = renderSyncScreenHtml({
            titleId: 'gzSyncModalTitle',
            title,
            subtitle,
            logId: 'guess-sync-logs',
            cancelBtnId: 'gzSyncCancelBtn',
        });
        (card.querySelector('#gzSyncCancelBtn') as HTMLButtonElement).onclick = () => {
            try {
                if (onlineMgr && onlineMgr.roomId) onlineMgr.leaveRoom({ silent: true });
            } catch {
                // ignore
            }
            GuessOnlineUI.renderLobbySetupUI(onlineMgr);
        };
    }

    static renderLobbySetupUI(onlineMgr: any): void {
        const { modal, card } = GuessOnlineUI._newShell(onlineMgr, 'setup');
        modal.setAttribute('aria-labelledby', 'gzSetupModalTitle');
        card.dataset.screen = 'setup';
        const hasTurnKey = GuessOnlineUI._hasTurnKey();

        const scoreSelectorHtml = `
            <div class="guess-score-picker">
                <div class="guess-score-switches" id="gzTargetScorePills" role="group" aria-label="Очков до победы">
                    ${TARGET_SCORE_OPTIONS.map(
                        (v, i) => `
                        <button type="button" class="gm-switch guess-score-switch ${i === 0 ? 'active' : ''}" data-score="${v}" aria-pressed="${i === 0 ? 'true' : 'false'}">
                            <span class="gm-switch-text">
                                <b>${v}</b>
                                <small>очков</small>
                            </span>
                        </button>
                    `
                    ).join('')}
                </div>
                <div class="guess-score-custom">
                    <label class="gm-hint" for="gzCustomScoreInput">Своё количество (1–999)</label>
                    <input type="number" id="gzCustomScoreInput" class="game-input guess-score-custom-input" min="1" max="999" step="1" inputmode="numeric" placeholder="Например, 25">
                </div>
            </div>
        `;

        card.innerHTML = renderSetupScreenHtml({
            titleId: 'gzSetupModalTitle',
            subtitle: 'Больше / Меньше · Создайте комнату или войдите по коду',
            closeBtnId: 'gzCloseBtn',
            nickInputId: 'gzNickInput',
            playerName: onlineMgr.playerName,
            hasTurnKey,
            joinCodeInputId: 'gzJoinCodeInput',
            joinPasswordInputId: 'gzJoinPasswordInput',
            joinBtnId: 'gzJoinBtn',
            createDesc: 'Выберите цель по очкам или введите свою — код появится сразу.',
            createExtraHtml: scoreSelectorHtml,
            createPasswordInputId: 'gzCreatePasswordInput',
            createBtnId: 'gzCreateBtn',
            backBtnId: 'gzBackBtn',
            roomDirectoryId: 'gzRoomDirectory',
        });

        let targetScore = TARGET_SCORE_OPTIONS[0];
        const pillButtons = Array.from(card.querySelectorAll<HTMLButtonElement>('#gzTargetScorePills .guess-score-switch'));
        const customScoreInput = card.querySelector('#gzCustomScoreInput') as HTMLInputElement;

        const activatePill = (activeBtn: HTMLButtonElement) => {
            pillButtons.forEach((p) => {
                const isActive = p === activeBtn;
                p.classList.toggle('active', isActive);
                p.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            });
            customScoreInput.value = '';
            customScoreInput.classList.remove('is-active');
            targetScore = parseInt(activeBtn.dataset.score || String(TARGET_SCORE_OPTIONS[0]), 10);
        };

        pillButtons.forEach((btn) => {
            btn.onclick = () => activatePill(btn);
        });

        customScoreInput.oninput = () => {
            const raw = customScoreInput.value.trim();
            if (!raw) {
                activatePill(pillButtons[0]);
                return;
            }
            pillButtons.forEach((p) => {
                p.classList.remove('active');
                p.setAttribute('aria-pressed', 'false');
            });
            customScoreInput.classList.add('is-active');
            const parsed = Number(raw);
            if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 999) {
                targetScore = parsed;
            }
        };

        const nickInput = card.querySelector('#gzNickInput') as HTMLInputElement;
        nickInput.oninput = () => onlineMgr.setPlayerName(nickInput.value);

        GuessOnlineUI._escHandler = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                GuessOnlineUI._leaveAndClose(onlineMgr);
            }
        };
        document.addEventListener('keydown', GuessOnlineUI._escHandler);

        modal.onclick = (e: MouseEvent) => {
            if (e.target === modal) GuessOnlineUI._leaveAndClose(onlineMgr);
        };

        (card.querySelector('#gzCloseBtn') as HTMLButtonElement).onclick = () =>
            GuessOnlineUI._leaveAndClose(onlineMgr);
        (card.querySelector('#gzBackBtn') as HTMLButtonElement).onclick = async () => {
            GuessOnlineUI.closeModal();
            try {
                const { GuessUI } = await import('./guessUI');
                GuessUI.open();
            } catch (error) {
                console.error('[GuessOnline] Failed to reopen game menu:', error);
                GuessOnlineUI.showToast('Не удалось открыть меню игр. Обновите страницу.', 'danger');
            }
        };

        const turnNoticeBtn = card.querySelector<HTMLButtonElement>('[data-action="open-turn-settings"]');
        if (turnNoticeBtn) {
            turnNoticeBtn.onclick = () => {
                GuessOnlineUI._leaveAndClose(onlineMgr);
                void openGameChoiceModal(undefined, undefined, { openTurnSettings: true });
            };
        }

        const handleCreate = async () => {
            const rawCustom = customScoreInput.value.trim();
            let chosenTarget = targetScore;
            if (rawCustom) {
                const parsed = Number(rawCustom);
                if (!/^\d+$/.test(rawCustom) || !Number.isInteger(parsed) || parsed < 1 || parsed > 999) {
                    GuessOnlineUI.showToast('Укажите целое число очков от 1 до 999.', 'danger');
                    customScoreInput.focus();
                    return;
                }
                chosenTarget = parsed;
            }
            const password = (card.querySelector('#gzCreatePasswordInput') as HTMLInputElement).value;
            GuessOnlineUI.renderSyncScreen(onlineMgr, ONLINE_SYNC_TEXT.createTitle, ONLINE_SYNC_TEXT.createSubtitle);
            try {
                const ok = await onlineMgr.createRoom(chosenTarget, password);
                if (ok) GuessOnlineUI.renderWaitingRoom(onlineMgr);
                else {
                    GuessOnlineUI.showToast('Не удалось создать комнату. Попробуйте ещё раз.', 'danger');
                    GuessOnlineUI.renderLobbySetupUI(onlineMgr);
                }
            } catch (err: any) {
                GuessOnlineUI.showToast(formatOnlineRoomError(err, 'create'), 'danger');
                GuessOnlineUI.renderLobbySetupUI(onlineMgr);
            }
        };

        (card.querySelector('#gzCreateBtn') as HTMLButtonElement).onclick = handleCreate;
        customScoreInput.onkeydown = (e: KeyboardEvent) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                handleCreate();
            }
        };

        (card.querySelector('#gzJoinBtn') as HTMLButtonElement).onclick = async () => {
            const code = (card.querySelector('#gzJoinCodeInput') as HTMLInputElement).value.trim().toUpperCase();
            const password = (card.querySelector('#gzJoinPasswordInput') as HTMLInputElement).value;
            if (!code) {
                GuessOnlineUI.showToast('Введите код комнаты!', 'danger');
                return;
            }
            GuessOnlineUI.renderSyncScreen(onlineMgr, ONLINE_SYNC_TEXT.joinTitle, ONLINE_SYNC_TEXT.joinSubtitle(code));
            try {
                await onlineMgr.joinRoomAs(code, password);
                if (onlineMgr.roomData && onlineMgr.roomData.round) {
                    GuessOnlineUI.onRoundStart(onlineMgr);
                } else {
                    GuessOnlineUI.renderWaitingRoom(onlineMgr);
                }
            } catch (err: any) {
                const errCode = err && err.message;
                const msg =
                    errCode === 'room_not_responding'
                        ? 'Хост не отвечает. Проверьте код комнаты и что хост сейчас в сети.'
                        : formatOnlineRoomError(err, 'join');
                GuessOnlineUI.showToast(msg, 'danger');
                GuessOnlineUI.renderLobbySetupUI(onlineMgr);
            }
        };

        const roomDirectory = card.querySelector<HTMLElement>('#gzRoomDirectory');
        if (roomDirectory) {
            GuessOnlineUI._roomDirectoryCleanup = mountRoomDirectory(
                roomDirectory,
                'guess',
                (room: ListedRoom) => {
                    const codeInput = card.querySelector<HTMLInputElement>('#gzJoinCodeInput');
                    const passwordInput = card.querySelector<HTMLInputElement>('#gzJoinPasswordInput');
                    const joinButton = card.querySelector<HTMLButtonElement>('#gzJoinBtn');
                    if (!codeInput || !passwordInput || !joinButton) return;
                    codeInput.value = room.id;
                    passwordInput.value = '';
                    if (room.hasPassword) passwordInput.focus();
                    else joinButton.click();
                },
            );
        }
    }

    static renderWaitingRoom(onlineMgr: any): void {
        const { modal, card } = GuessOnlineUI._newShell(onlineMgr, 'lobby');
        modal.setAttribute('aria-labelledby', 'gzLobbyModalTitle');
        card.dataset.screen = 'waiting';
        const targetScore = onlineMgr.roomData?.targetScore ?? '?';
        const maxPlayers = onlineMgr.roomData?.maxPlayers || 8;

        const paramsCardHtml = `
            <div class="gm-card">
                <div class="gm-card-head">
                    <span class="gm-label">${icon('target', { size: 14 })} Параметры комнаты</span>
                    <span class="gm-chip gm-chip--accent">Больше / Меньше</span>
                </div>
                <div class="guess-room-params">
                    <div class="guess-room-param">
                        <span class="gm-hint">Очков до победы</span>
                        <strong>${escapeHtml(String(targetScore))}</strong>
                    </div>
                    <div class="guess-room-param">
                        <span class="gm-hint">Формат</span>
                        <strong>Общие раунды</strong>
                    </div>
                </div>
                <p class="gm-panel-desc">Все игроки одновременно видят одну и ту же пару персонажей. За верный ответ начисляется 1 очко — побеждает первый, кто дойдёт до цели.</p>
            </div>
        `;

        card.innerHTML = renderLobbyScreenHtml({
            titleId: 'gzLobbyModalTitle',
            isHost: !!onlineMgr.isHost,
            subtitle: `Больше / Меньше · До ${targetScore} очков`,
            iconHtml: GuessOnlineUI._scalesIcon(22),
            closeBtnId: 'gzWaitCloseBtn',
            roomId: onlineMgr.roomId || '',
            copyCodeBtnId: 'gzCopyCodeBtn',
            mainSlotHtml: paramsCardHtml,
            playerCountId: 'gzPlayerCount',
            maxPlayers,
            playersBadgeText: 'Онлайн',
            playerListId: 'gzPlayerList',
            logId: 'guess-sync-logs',
            leaveBtnId: 'gzLeaveRoomBtn',
            footerPrimaryHtml: onlineMgr.isHost
                ? `<button type="button" class="game-btn-primary game-start-btn gm-start" id="gzStartBtn">${icon('sparkles', { size: 16 })} Начать игру</button>`
                : '',
        });

        const handleLeaveToSetup = () => {
            try {
                if (onlineMgr && onlineMgr.roomId) onlineMgr.leaveRoom();
            } catch {
                // ignore
            }
            GuessOnlineUI.renderLobbySetupUI(onlineMgr);
        };

        (card.querySelector('#gzLeaveRoomBtn') as HTMLButtonElement).onclick = handleLeaveToSetup;
        (card.querySelector('#gzWaitCloseBtn') as HTMLButtonElement).onclick = () =>
            GuessOnlineUI._leaveAndClose(onlineMgr);

        GuessOnlineUI._escHandler = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                GuessOnlineUI._leaveAndClose(onlineMgr);
            }
        };
        document.addEventListener('keydown', GuessOnlineUI._escHandler);

        const copyBtn = card.querySelector('#gzCopyCodeBtn') as HTMLButtonElement | null;
        let copyTimer: number | null = null;
        if (copyBtn) {
            copyBtn.onclick = () => {
                copyText(onlineMgr.roomId || '');
                GuessOnlineUI.showToast('Код комнаты скопирован!', 'success');
                if (copyTimer) clearTimeout(copyTimer);
                copyBtn.classList.add('is-copied');
                copyBtn.innerHTML = `${icon('check', { size: 15 })} <span>Скопировано!</span>`;
                copyTimer = window.setTimeout(() => {
                    if (document.body.contains(copyBtn)) {
                        copyBtn.classList.remove('is-copied');
                        copyBtn.innerHTML = `${icon('clipboard', { size: 15 })} <span>Копировать</span>`;
                    }
                }, 1600);
            };
        }

        if (onlineMgr.isHost) {
            const startBtn = card.querySelector('#gzStartBtn') as HTMLButtonElement | null;
            if (startBtn) startBtn.onclick = () => onlineMgr.hostStartGame();
        }

        GuessOnlineUI._renderWaitingPlayerList(onlineMgr);
    }

    static _renderWaitingPlayerList(onlineMgr: any): void {
        const card = GuessOnlineUI.getModal()?.querySelector('.game-card') as HTMLElement | null;
        if (!card || card.dataset.screen !== 'waiting') return;
        const list = card.querySelector('#gzPlayerList');
        const countEl = card.querySelector('#gzPlayerCount');
        if (!list || !onlineMgr.roomData) return;

        const players: any[] = Object.values(onlineMgr.roomData.players || {});
        if (countEl) countEl.textContent = String(players.length);

        list.innerHTML =
            renderPlayersListHtml(
                players.map((p) => ({
                    id: p.id,
                    name: p.name,
                    isHost: !!p.isHost,
                    chipText: p.isHost ? 'Хост' : 'В комнате',
                    chipClass: p.isHost ? ' gm-chip--host' : '',
                })),
                onlineMgr.playerId
            ) || '<div class="gm-waiting">Ожидание игроков...</div>';

        const startBtn = card.querySelector('#gzStartBtn') as HTMLButtonElement | null;
        if (startBtn) {
            startBtn.disabled = players.length < 1;
        }
    }

    static onRoomUpdate(onlineMgr: any): void {
        const card = GuessOnlineUI.getModal()?.querySelector('.game-card') as HTMLElement | null;
        if (!card) return;
        if (card.dataset.screen === 'waiting') {
            GuessOnlineUI._renderWaitingPlayerList(onlineMgr);
        } else if (card.dataset.screen === 'round') {
            GuessOnlineUI._renderPlayerStatusList(onlineMgr);
        }
    }

    static _renderPlayerStatusList(onlineMgr: any): void {
        const card = GuessOnlineUI.getModal()?.querySelector('.game-card');
        if (!card || !onlineMgr.roomData) return;
        const players: any[] = Object.values(onlineMgr.roomData.players || {}).sort(
            (a: any, b: any) => (b.score || 0) - (a.score || 0)
        );
        const revealed = onlineMgr.roomData.round?.hidden?.count !== undefined;

        const topStrip = card.querySelector('#gzTopPlayers');
        if (topStrip) {
            topStrip.innerHTML = players
                .map((p) => {
                    const isMe = p.id === onlineMgr.playerId;
                    let stateClass = 'is-thinking';
                    let badgeHtml = '<span class="guess-op-dot" aria-hidden="true"></span>';
                    if (revealed) {
                        if (p.lastCorrect === true) {
                            stateClass = 'is-correct';
                            badgeHtml = '<span class="guess-op-delta is-win">✓ +1</span>';
                        } else if (p.lastCorrect === false) {
                            stateClass = 'is-wrong';
                            badgeHtml = '<span class="guess-op-delta is-lose">✕</span>';
                        } else {
                            stateClass = 'is-idle';
                            badgeHtml = '';
                        }
                    } else if (p.answered) {
                        stateClass = 'is-answered';
                        badgeHtml = '<span class="guess-op-delta is-ready">✓</span>';
                    }
                    return `
                        <div class="guess-op-chip ${stateClass}${isMe ? ' is-me' : ''}" title="${escapeHtml(p.name)}">
                            <span class="guess-op-name">${p.isHost ? '👑 ' : ''}${escapeHtml(p.name)}</span>
                            <b class="guess-op-score">${p.score || 0}</b>
                            ${badgeHtml}
                        </div>
                    `;
                })
                .join('');
        }

        const list = card.querySelector('#gzRoundPlayerList');
        if (!list) return;
        list.innerHTML = players
            .map((p, idx) => {
                const isMe = p.id === onlineMgr.playerId;
                let rowState = '';
                let statusHtml: string;
                if (revealed) {
                    if (p.lastCorrect === true) {
                        rowState = ' is-correct';
                        statusHtml = '<span class="game-player-status game-status-done">✓ +1 Верно</span>';
                    } else if (p.lastCorrect === false) {
                        rowState = ' is-wrong';
                        statusHtml = '<span class="game-player-status game-status-missed">✕ Мимо</span>';
                    } else {
                        statusHtml = '';
                    }
                } else if (p.answered) {
                    rowState = ' is-answered';
                    statusHtml = '<span class="game-player-status game-status-done">✓ Ответил</span>';
                } else {
                    statusHtml = '<span class="game-player-status game-status-answering">Думает...</span>';
                }
                return `
                <div class="game-player-row guess-online-row${rowState}${isMe ? ' is-me' : ''}">
                    <div class="game-player-name">
                        <span class="guess-row-rank">${idx + 1}</span>
                        <span>${p.isHost ? '👑 ' : ''}${escapeHtml(p.name)}${isMe ? ' <small class="guess-row-me">вы</small>' : ''}</span>
                    </div>
                    <div class="game-player-score">${p.score || 0}</div>
                    ${statusHtml}
                </div>
            `;
            })
            .join('');
    }

    static onRoundStart(onlineMgr: any): void {
        const { card } = GuessOnlineUI._newShell(onlineMgr);
        card.className = 'game-card guess-shell guess-online-shell';
        card.dataset.screen = 'round';

        const round = onlineMgr.roomData.round;
        const cur = round.current;
        const hid = round.hidden;

        card.innerHTML = `
            <div class="guess-header">
                <div class="guess-stats">
                    <div class="guess-chip guess-chip-score"><span>Раунд</span><b>${round.num}</b></div>
                    <div class="guess-stats-spacer"></div>
                    <div class="guess-chip guess-chip-best"><span>Цель</span><b>${onlineMgr.roomData.targetScore}</b></div>
                </div>
                <button class="game-close-btn guess-close" id="gzRoundCloseBtn">${icon('x', { size: 18 })}</button>
            </div>
            <div class="guess-op-strip" id="gzTopPlayers" aria-label="Игроки"></div>
            <div class="guess-question" id="gzQuestion">У кого больше постов на Rule34?</div>
            <div class="guess-vs-row">
                ${GuessOnlineUI._slotHtml(cur, 'left', false)}
                <div class="guess-vs-badge"><span>VS</span></div>
                ${GuessOnlineUI._slotHtml(hid, 'right', true)}
            </div>
            <div class="guess-prompt">
                <span class="guess-prompt-subject">У <b>${escapeHtml(prettifyTag(hid.tag))}</b></span>
                <span class="guess-prompt-question">больше или меньше постов, чем</span>
                <span class="guess-prompt-answer"><span class="guess-prompt-num">${cur.count.toLocaleString(localeTag())}</span>?</span>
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
            <div class="game-leaderboard guess-online-board" id="gzRoundPlayerList"></div>
        `;

        (card.querySelector('#gzRoundCloseBtn') as HTMLButtonElement).onclick = () =>
            GuessOnlineUI._leaveAndClose(onlineMgr);

        GuessOnlineUI._wireSlot(card, 'left', cur);
        GuessOnlineUI._wireSlot(card, 'right', hid);

        classifyEntry(cur).then((res) => {
            if (!onlineMgr.roomData || onlineMgr.roomData.round !== round) return;
            GuessOnlineUI._applyType(card, 'gzTypeLeft', res);
        });
        classifyEntry(hid).then((res) => {
            if (!onlineMgr.roomData || onlineMgr.roomData.round !== round) return;
            GuessOnlineUI._applyType(card, 'gzTypeRight', res);
        });

        const buttons = Array.from(card.querySelectorAll<HTMLButtonElement>('.guess-btn'));
        const myAnswered = !!onlineMgr.roomData.players[onlineMgr.playerId]?.answered;
        if (myAnswered) {
            buttons.forEach((b) => {
                b.disabled = true;
                b.classList.add('guess-btn-dimmed');
            });
            const feedback = card.querySelector('#gzFeedback');
            if (feedback) {
                feedback.textContent = 'Ответ отправлен, ждём остальных...';
                feedback.className = 'guess-feedback guess-feedback-wait';
            }
        }

        buttons.forEach((b) => {
            b.onclick = () => {
                buttons.forEach((x) => {
                    x.disabled = true;
                    x.classList.add('guess-btn-dimmed');
                });
                const direction: 'more' | 'less' = b.id === 'gzMoreBtn' ? 'more' : 'less';
                onlineMgr.submitAnswer(direction);
                const feedback = card.querySelector('#gzFeedback');
                if (feedback) {
                    feedback.textContent = 'Ответ отправлен, ждём остальных...';
                    feedback.className = 'guess-feedback guess-feedback-wait';
                }
            };
        });

        GuessOnlineUI._renderPlayerStatusList(onlineMgr);
    }

    static _applyType(card: HTMLDivElement, elId: string, res: any): void {
        if (!card.isConnected) return;
        const el = card.querySelector('#' + elId) as HTMLElement | null;
        if (!el) return;
        const meta = res && TYPE_META[res.type];
        if (!meta) {
            el.innerHTML = '';
            el.classList.add('guess-type-empty');
            return;
        }
        el.classList.remove('guess-type-empty');
        const label = res.title || meta.label;
        const resolvedKey = `${res.type}:${label}`;
        if (el.dataset.resolvedKey === resolvedKey) return;
        el.dataset.resolvedKey = resolvedKey;
        el.innerHTML = `<span class="guess-type-chip guess-type-typed is-resolved" data-type="${escapeHtml(res.type)}" title="${escapeHtml(label)}">${typeIcon(meta.icon)}<span>${escapeHtml(label)}</span></span>`;
    }

    static _slotHtml(entry: any, side: 'left' | 'right', isRiddle: boolean): string {
        const imgs: string[] = Array.isArray(entry.imgs) && entry.imgs.length ? entry.imgs : entry.img ? [entry.img] : [];
        entry._imgs = imgs;
        entry._artIndex = 0;
        const total = imgs.length;
        const hidden = total > 1 ? '' : ' guess-art-hidden';
        const nav = `
            <button class="guess-art-nav guess-art-prev${hidden}" data-side="${side}" data-dir="-1" aria-label="Предыдущий арт">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <button class="guess-art-nav guess-art-next${hidden}" data-side="${side}" data-dir="1" aria-label="Следующий арт">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>
            </button>
            <div class="guess-art-counter${hidden}" id="gzCounter-${side}">1 / ${Math.max(total, 1)}</div>`;
        return `
            <div class="guess-slot ${isRiddle ? 'guess-slot-riddle' : 'guess-slot-known'}">
                <div class="guess-img-wrap">
                    <img src="${escapeHtml(imgs[0] || '')}" class="guess-img-bg" id="gzImgBg-${side}" aria-hidden="true" alt="">
                    <img src="${escapeHtml(imgs[0] || '')}" class="guess-img" id="gzImg-${side}" loading="lazy" alt="">
                    ${
                        isRiddle
                            ? '<div class="guess-riddle-badge">Угадай</div>'
                            : '<div class="guess-known-badge">Известно</div>'
                    }${nav}
                </div>
                <div class="guess-name">${escapeHtml(prettifyTag(entry.tag))}</div>
                <div class="guess-type" id="gzType${side === 'left' ? 'Left' : 'Right'}"><span class="guess-type-skeleton"></span></div>
                ${
                    isRiddle
                        ? '<div class="guess-count guess-count-hidden" id="gzHiddenCount">? ? ?</div>'
                        : `<div class="guess-count">${Number(entry.count || 0).toLocaleString(localeTag())}</div>`
                }
                <div class="guess-count-label">постов</div>
            </div>
        `;
    }

    static _wireSlot(card: HTMLDivElement, side: 'left' | 'right', entry: any): void {
        const wrap = card.querySelectorAll('.guess-img-wrap')[side === 'left' ? 0 : 1] as
            | (HTMLElement & { _slotWired?: boolean })
            | undefined;
        if (!wrap || wrap._slotWired) return;
        wrap._slotWired = true;
        wrap.classList.add('guess-img-zoomable');

        wrap.addEventListener('click', async (e: MouseEvent) => {
            const imgs: string[] = entry._imgs || [];
            const nav = (e.target as HTMLElement | null)?.closest('.guess-art-nav') as HTMLElement | null;
            if (nav) {
                e.preventDefault();
                e.stopPropagation();
                if (imgs.length < 2) return;
                const dir = parseInt(nav.dataset.dir || '0', 10);
                entry._artIndex = (entry._artIndex + dir + imgs.length) % imgs.length;
                const img = card.querySelector(`#gzImg-${side}`);
                const bg = card.querySelector(`#gzImgBg-${side}`);
                const counter = card.querySelector(`#gzCounter-${side}`);
                if (img) img.setAttribute('src', imgs[entry._artIndex]);
                if (bg) bg.setAttribute('src', imgs[entry._artIndex]);
                if (counter) counter.textContent = `${entry._artIndex + 1} / ${imgs.length}`;
                return;
            }
            if (!imgs.length) return;
            try {
                const { GuessUI } = await import('./guessUI');
                GuessUI._openViewer(imgs, entry._artIndex || 0, prettifyTag(entry.tag));
            } catch (error) {
                console.error('[GuessOnline] Failed to open art viewer:', error);
            }
        });
    }

    static onRoundReveal(onlineMgr: any): void {
        const modal = GuessOnlineUI.getModal();
        const card = modal?.querySelector('.game-card') as HTMLElement | null;
        if (!card || card.dataset.screen !== 'round') return;

        const round = onlineMgr.roomData.round;
        const myResult = onlineMgr.roomData.players[onlineMgr.playerId];
        const isCorrect = myResult?.lastCorrect === true;
        const isWrong = myResult?.lastCorrect === false;
        const hiddenCount = Number(round.hidden.count || 0);
        const curCount = Number(round.current.count || 0);

        const hiddenCountEl = card.querySelector('#gzHiddenCount');
        if (hiddenCountEl) {
            hiddenCountEl.textContent = hiddenCount.toLocaleString(localeTag());
            hiddenCountEl.classList.remove('guess-count-hidden', 'guess-count-win', 'guess-count-lose');
            if (isCorrect) hiddenCountEl.classList.add('guess-count-win');
            else if (isWrong) hiddenCountEl.classList.add('guess-count-lose');
        }

        const riddleSlot = card.querySelector('.guess-slot-riddle');
        if (riddleSlot) {
            riddleSlot.classList.remove('guess-slot-win', 'guess-slot-lose');
            if (isCorrect) riddleSlot.classList.add('guess-slot-win');
            else if (isWrong) riddleSlot.classList.add('guess-slot-lose');
            const badge = riddleSlot.querySelector('.guess-riddle-badge');
            if (badge) badge.remove();
            const wrap = riddleSlot.querySelector('.guess-img-wrap');
            if (wrap && (isCorrect || isWrong)) {
                wrap.querySelector('.guess-result-stamp')?.remove();
                const stamp = document.createElement('div');
                stamp.className = `guess-result-stamp ${isCorrect ? 'is-win' : 'is-lose'}`;
                stamp.innerHTML = isCorrect
                    ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg> Верно +1'
                    : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg> Мимо';
                wrap.appendChild(stamp);
            }
        }

        card.classList.remove('guess-card-win', 'guess-card-lose');
        if (isCorrect) card.classList.add('guess-card-win');
        else if (isWrong) card.classList.add('guess-card-lose');

        const question = card.querySelector('#gzQuestion');
        if (question && (isCorrect || isWrong)) {
            const cmp = hiddenCount >= curCount ? 'больше' : 'меньше';
            question.classList.remove('guess-verdict-ok', 'guess-verdict-fail');
            question.classList.add(isCorrect ? 'guess-verdict-ok' : 'guess-verdict-fail');
            question.innerHTML = isCorrect
                ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg> Верно! У ${escapeHtml(prettifyTag(round.hidden.tag))} ${cmp}`
                : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg> Мимо! У ${escapeHtml(prettifyTag(round.hidden.tag))} ${cmp}`;
        }

        card.querySelectorAll<HTMLButtonElement>('.guess-btn').forEach((b) => {
            b.disabled = true;
            b.classList.add('guess-btn-dimmed');
        });

        const feedback = card.querySelector('#gzFeedback');
        if (feedback && (isCorrect || isWrong)) {
            const allPlayers: any[] = Object.values(onlineMgr.roomData.players || {});
            const rightCount = allPlayers.filter((p) => p.lastCorrect === true).length;
            const totalCount = allPlayers.filter((p) => typeof p.lastCorrect === 'boolean').length;
            const summary = totalCount > 1 ? ` · Угадали ${rightCount} из ${totalCount}` : '';
            feedback.innerHTML = isCorrect
                ? `<span>✓ Верно! +1 очко${summary}</span>`
                : `<span>✕ Неверно${summary}</span>`;
            feedback.className = 'guess-feedback ' + (isCorrect ? 'guess-feedback-ok' : 'guess-feedback-fail');
        }

        GuessOnlineUI._renderPlayerStatusList(onlineMgr);

        if (onlineMgr.roomData.status === 'finished') {
            setTimeout(() => GuessOnlineUI.renderGameOver(onlineMgr), 1800);
        }
    }

    static renderGameOver(onlineMgr: any): void {
        const { modal, card } = GuessOnlineUI._newShell(onlineMgr, 'gameover');
        modal.setAttribute('aria-labelledby', 'gzOverModalTitle');
        card.dataset.screen = 'gameover';

        const winner = onlineMgr.roomData.players[onlineMgr.roomData.winnerId];
        const iWon = onlineMgr.roomData.winnerId === onlineMgr.playerId;
        const players: any[] = Object.values(onlineMgr.roomData.players || {}).sort(
            (a: any, b: any) => (b.score || 0) - (a.score || 0)
        );

        card.innerHTML = `
            ${renderShellHeader({
                titleId: 'gzOverModalTitle',
                titleHtml: iWon ? 'Вы победили!' : `Победил ${escapeHtml(winner?.name || '?')}`,
                subtitle: 'Больше / Меньше · Итоги матча',
                iconHtml: icon(iWon ? 'trophy' : 'gamepad', { size: 22 }),
                onlineBadge: true,
                closeBtnId: 'gzOverCloseBtn',
            })}
            <div class="gm-modal-body custom-scroll">
                <div class="gm-card gm-card--players">
                    <div class="gm-card-head">
                        <span class="gm-label">Результаты</span>
                        <span class="gm-chip gm-chip--accent">До ${onlineMgr.roomData?.targetScore ?? '?'}</span>
                    </div>
                    <div class="gm-players">
                        ${renderPlayersListHtml(
                            players.map((p) => {
                                const isWinner = p.id === onlineMgr.roomData.winnerId;
                                return {
                                    id: p.id,
                                    name: p.name,
                                    isHost: isWinner,
                                    chipText: String(p.score || 0),
                                    chipClass: isWinner ? ' gm-chip--host' : '',
                                };
                            }),
                            onlineMgr.playerId
                        )}
                    </div>
                </div>
            </div>
            <div class="gm-modal-footer gm-modal-footer--lobby">
                <button type="button" class="game-btn-primary game-start-btn gm-start" id="gzPlayAgainBtn">${icon('sparkles', { size: 16 })} Играть ещё раз</button>
                <button type="button" class="game-btn-secondary gm-leave" id="gzOverMenuBtn">${icon('arrowLeft', { size: 15 })} Выйти из комнаты</button>
            </div>
        `;

        (card.querySelector('#gzOverCloseBtn') as HTMLButtonElement).onclick = () =>
            GuessOnlineUI._leaveAndClose(onlineMgr);
        (card.querySelector('#gzOverMenuBtn') as HTMLButtonElement).onclick = () =>
            GuessOnlineUI._leaveAndClose(onlineMgr);
        const againBtn = card.querySelector('#gzPlayAgainBtn') as HTMLButtonElement;
        if (onlineMgr.isHost) {
            againBtn.onclick = () => onlineMgr.hostStartGame();
        } else {
            againBtn.disabled = true;
            againBtn.textContent = 'Ждём хоста...';
        }
    }
}
