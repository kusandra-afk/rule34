/**
 * Экраны синхронизации, создания/входа и комнаты ожидания для онлайн-режима «Больше / Меньше».
 */
import { type ToastType } from '../../../shared/utils/toast';
import { icon } from '../../../shared/utils/icons';
import { copyText } from '../../../shared/utils/clipboard';
import { openGameChoiceModal } from '../gameLaunchers';
import { mountRoomDirectory, type ListedRoom } from '../roomDirectory';
import { consumePendingRoomJoin } from '../pendingRoomJoin';
import {
    ONLINE_SYNC_TEXT,
    formatOnlineRoomError,
    renderLobbyScreenHtml,
    renderPlayersListHtml,
    renderSetupScreenHtml,
    renderSyncScreenHtml,
} from '../gameShell';
import { escapeHtml } from './guessViewer';

const TARGET_SCORE_OPTIONS = [5, 10, 15, 20];

export interface GuessOnlineRoomPlayer {
    id: string;
    name: string;
    isHost?: boolean;
    answered?: boolean;
    score?: number;
    lastCorrect?: boolean;
}

export interface GuessOnlineRoomRound {
    num: number;
    current: { tag: string; count: number; imgs?: string[]; img?: string; copyrightTags?: unknown };
    hidden: { tag: string; count?: number; imgs?: string[]; img?: string; copyrightTags?: unknown };
}

export interface GuessOnlineRoomState {
    targetScore?: number;
    maxPlayers?: number;
    status?: string;
    matchId?: number;
    winnerId?: string;
    winnerIds?: string[];
    players?: Record<string, GuessOnlineRoomPlayer>;
    round?: GuessOnlineRoomRound | null;
}

export interface GuessOnlineManagerLike {
    playerId: string;
    playerName: string;
    isHost: boolean;
    roomId: string | null;
    roomData: GuessOnlineRoomState | null;
    setPlayerName: (name: string) => void;
    leaveRoom: (opts?: { silent?: boolean }) => void;
    createRoom: (targetScore: number, password?: string) => Promise<unknown>;
    joinRoomAs: (code: string, password?: string) => Promise<unknown>;
    hostStartGame: () => void | Promise<void>;
}

export interface GuessOnlineLobbyHost {
    newShell: (
        variant: 'setup' | 'sync' | 'lobby' | 'round' | 'gameover'
    ) => { modal: HTMLDivElement; card: HTMLDivElement };
    getModal: () => HTMLElement | null;
    closeModal: () => void;
    leaveAndClose: (onlineMgr: GuessOnlineManagerLike) => void;
    setEscHandler: (handler: (e: KeyboardEvent) => void) => void;
    setRoomDirectoryCleanup: (cleanup: (() => void) | null) => void;
    showToast: (msg: string, type?: ToastType, iconName?: string) => void;
    hasTurnKey: () => boolean;
    scalesIcon: (size?: number) => string;
    onRoundStart: (onlineMgr: GuessOnlineManagerLike) => void;
    onRoundReveal: (onlineMgr: GuessOnlineManagerLike) => void;
}

export function renderGuessSyncScreen(
    host: GuessOnlineLobbyHost,
    onlineMgr: GuessOnlineManagerLike,
    title: string,
    subtitle: string
): void {
    const { modal, card } = host.newShell('sync');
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
        renderGuessLobbySetupUI(host, onlineMgr);
    };
}

export function renderGuessLobbySetupUI(
    host: GuessOnlineLobbyHost,
    onlineMgr: GuessOnlineManagerLike
): void {
    const { modal, card } = host.newShell('setup');
    modal.setAttribute('aria-labelledby', 'gzSetupModalTitle');
    card.dataset.screen = 'setup';
    const hasTurnKey = host.hasTurnKey();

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

    const onEsc = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            host.leaveAndClose(onlineMgr);
        }
    };
    host.setEscHandler(onEsc);
    document.addEventListener('keydown', onEsc);

    modal.onclick = (e: MouseEvent) => {
        if (e.target === modal) host.leaveAndClose(onlineMgr);
    };

    (card.querySelector('#gzCloseBtn') as HTMLButtonElement).onclick = () => host.leaveAndClose(onlineMgr);
    (card.querySelector('#gzBackBtn') as HTMLButtonElement).onclick = async () => {
        host.closeModal();
        try {
            const { GuessUI } = await import('./guessUI');
            GuessUI.open();
        } catch (error) {
            console.error('[GuessOnline] Failed to reopen game menu:', error);
            host.showToast('Не удалось открыть меню игр. Обновите страницу.', 'danger');
        }
    };

    const turnNoticeBtn = card.querySelector<HTMLButtonElement>('[data-action="open-turn-settings"]');
    if (turnNoticeBtn) {
        turnNoticeBtn.onclick = () => {
            host.leaveAndClose(onlineMgr);
            void openGameChoiceModal(undefined, undefined, { openTurnSettings: true });
        };
    }

    const handleCreate = async () => {
        const rawCustom = customScoreInput.value.trim();
        let chosenTarget = targetScore;
        if (rawCustom) {
            const parsed = Number(rawCustom);
            if (!/^\d+$/.test(rawCustom) || !Number.isInteger(parsed) || parsed < 1 || parsed > 999) {
                host.showToast('Укажите целое число очков от 1 до 999.', 'danger');
                customScoreInput.focus();
                return;
            }
            chosenTarget = parsed;
        }
        const password = (card.querySelector('#gzCreatePasswordInput') as HTMLInputElement).value;
        renderGuessSyncScreen(host, onlineMgr, ONLINE_SYNC_TEXT.createTitle, ONLINE_SYNC_TEXT.createSubtitle);
        try {
            const ok = await onlineMgr.createRoom(chosenTarget, password);
            if (ok) renderGuessWaitingRoom(host, onlineMgr);
            else {
                host.showToast('Не удалось создать комнату. Попробуйте ещё раз.', 'danger');
                renderGuessLobbySetupUI(host, onlineMgr);
            }
        } catch (err: unknown) {
            host.showToast(formatOnlineRoomError(err, 'create'), 'danger');
            renderGuessLobbySetupUI(host, onlineMgr);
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
            host.showToast('Введите код комнаты!', 'danger');
            return;
        }
        renderGuessSyncScreen(host, onlineMgr, ONLINE_SYNC_TEXT.joinTitle, ONLINE_SYNC_TEXT.joinSubtitle(code));
        try {
            await onlineMgr.joinRoomAs(code, password);
            if (onlineMgr.roomData && onlineMgr.roomData.round) {
                host.onRoundStart(onlineMgr);
                if (onlineMgr.roomData.round.hidden?.count !== undefined) {
                    host.onRoundReveal(onlineMgr);
                }
            } else {
                renderGuessWaitingRoom(host, onlineMgr);
            }
        } catch (err: unknown) {
            const errCode = err instanceof Error ? err.message : '';
            const msg =
                errCode === 'room_not_responding'
                    ? 'Хост не отвечает. Проверьте код комнаты и что хост сейчас в сети.'
                    : formatOnlineRoomError(err, 'join');
            host.showToast(msg, 'danger');
            renderGuessLobbySetupUI(host, onlineMgr);
        }
    };

    const joinListedRoom = (id: string, hasPassword: boolean) => {
        const codeInput = card.querySelector<HTMLInputElement>('#gzJoinCodeInput');
        const passwordInput = card.querySelector<HTMLInputElement>('#gzJoinPasswordInput');
        const joinButton = card.querySelector<HTMLButtonElement>('#gzJoinBtn');
        if (!codeInput || !passwordInput || !joinButton) return;
        codeInput.value = id;
        passwordInput.value = '';
        if (hasPassword) passwordInput.focus();
        else joinButton.click();
    };

    const roomDirectory = card.querySelector<HTMLElement>('#gzRoomDirectory');
    if (roomDirectory) {
        host.setRoomDirectoryCleanup(
            mountRoomDirectory(roomDirectory, 'guess', (room: ListedRoom) => {
                joinListedRoom(room.id, room.hasPassword);
            }),
        );
    }
    const pendingJoin = consumePendingRoomJoin('guess');
    if (pendingJoin) joinListedRoom(pendingJoin.id, pendingJoin.hasPassword);
}

export function renderGuessWaitingRoom(
    host: GuessOnlineLobbyHost,
    onlineMgr: GuessOnlineManagerLike
): void {
    const { modal, card } = host.newShell('lobby');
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
        iconHtml: host.scalesIcon(22),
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
        renderGuessLobbySetupUI(host, onlineMgr);
    };

    (card.querySelector('#gzLeaveRoomBtn') as HTMLButtonElement).onclick = handleLeaveToSetup;
    (card.querySelector('#gzWaitCloseBtn') as HTMLButtonElement).onclick = () => host.leaveAndClose(onlineMgr);

    const onEsc = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            host.leaveAndClose(onlineMgr);
        }
    };
    host.setEscHandler(onEsc);
    document.addEventListener('keydown', onEsc);

    const copyBtn = card.querySelector('#gzCopyCodeBtn') as HTMLButtonElement | null;
    let copyTimer: number | null = null;
    if (copyBtn) {
        copyBtn.onclick = () => {
            copyText(onlineMgr.roomId || '');
            host.showToast('Код комнаты скопирован!', 'success');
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

    renderGuessWaitingPlayerList(host, onlineMgr);
}

export function renderGuessWaitingPlayerList(
    host: GuessOnlineLobbyHost,
    onlineMgr: GuessOnlineManagerLike
): void {
    const card = host.getModal()?.querySelector('.game-card') as HTMLElement | null;
    if (!card || card.dataset.screen !== 'waiting') return;
    const list = card.querySelector('#gzPlayerList');
    const countEl = card.querySelector('#gzPlayerCount');
    if (!list || !onlineMgr.roomData) return;

    const players: GuessOnlineRoomPlayer[] = Object.values(onlineMgr.roomData.players || {});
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
