import '../../../styles/features/lobby/lobby.css';
import '../../../styles/features/games/watch.css';
import '../../../styles/features/games/watchHud.css';
import '../../../styles/features/games/watchParticipants.css';
import '../../../styles/features/games/watchChat.css';
import { lockPageScroll, releasePageScroll } from '../../../shared/utils/backgroundPause';
import { copyText } from '../../../shared/utils/clipboard';
import { hasCustomTurnConfigured } from '../../../shared/config/networkConfig';
import { showToast } from '../../../shared/utils/toast';
import { showConfirmModal } from '../../../modals/confirmModal';
import {
    ONLINE_SYNC_TEXT,
    createGameShellElements,
    formatOnlineRoomError,
    formatPlayerEventToast,
    formatRoomClosedToast,
} from '../gameShell';
import { mountRoomDirectory, type ListedRoom } from '../roomDirectory';
import { consumePendingRoomJoin } from '../pendingRoomJoin';
import { openGameChoiceModal } from '../gameLaunchers';
import { WATCH_MAX_PLAYERS, type WatchServices } from './watchTypes';
import { WatchRoomManager } from './watchRoom';
import { WatchGallerySync } from './watchGallerySync';
import { WatchHud } from './watchHud';
import type { WatchParticipant } from './watchParticipants';
import { t } from '../../../shared/i18n/i18n';

const MODAL_ID = 'watch-online-modal';

interface WatchControllerState {
    room: WatchRoomManager | null;
    sync: WatchGallerySync | null;
    hud: WatchHud;
    modal: HTMLDivElement | null;
    escHandler: ((e: KeyboardEvent) => void) | null;
    roomDirectoryCleanup: (() => void) | null;
    services: WatchServices;
}

const state: WatchControllerState = {
    room: null,
    sync: null,
    hud: new WatchHud(),
    modal: null,
    escHandler: null,
    roomDirectoryCleanup: null,
    services: {},
};

function makeEl<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className?: string,
    text?: string,
): HTMLElementTagNameMap[K] {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
}

function closeModal(): void {
    if (state.roomDirectoryCleanup) {
        state.roomDirectoryCleanup();
        state.roomDirectoryCleanup = null;
    }
    if (state.escHandler) {
        document.removeEventListener('keydown', state.escHandler);
        state.escHandler = null;
    }
    if (state.modal) {
        state.modal.remove();
        state.modal = null;
        releasePageScroll();
    }
    const stale = document.getElementById(MODAL_ID);
    if (stale) stale.remove();
}

function buildHeader(
    titleId: string,
    title: string,
    subtitle: string,
    onClose?: () => void,
): HTMLDivElement {
    const header = makeEl('div', 'gm-modal-header');
    const main = makeEl('div', 'gm-modal-header-main');

    const badge = makeEl('div', 'gm-hero-badge gm-hero-badge--online', 'P2P');
    badge.setAttribute('aria-hidden', 'true');

    const titleGroup = makeEl('div', 'gm-title-group');
    const h2 = makeEl('h2', 'gm-modal-title', title);
    h2.id = titleId;
    h2.appendChild(makeEl('span', 'watch-beta-badge', t('БЕТА')));
    const sub = makeEl('p', 'gm-modal-subtitle', subtitle);
    titleGroup.append(h2, sub);

    main.append(badge, titleGroup);
    header.appendChild(main);

    if (onClose) {
        const closeBtn = makeEl('button', 'gm-close-btn', '×');
        closeBtn.type = 'button';
        closeBtn.title = 'Закрыть';
        closeBtn.setAttribute('aria-label', 'Закрыть');
        closeBtn.addEventListener('click', onClose);
        header.appendChild(closeBtn);
    }

    return header;
}

function updateHud(): void {
    const room = state.room;
    const sync = state.sync;
    if (!room || !room.active || !room.roomId || !sync || sync.getMode() === 'idle') return;
    const participants: WatchParticipant[] = Object.values(room.roomData?.players || {}).map((player) => ({
        id: player.id,
        name: player.name,
        isHost: Boolean(player.isHost),
        isSelf: player.id === room.playerId,
        connectionType: room.connectionTypesByPlayer.get(player.id) || null,
    }));
    state.hud.update({
        isHost: room.isHost,
        roomId: room.roomId,
        hostName: room.getHostName(),
        playerCount: room.getPlayerCount(),
        maxPlayers: WATCH_MAX_PLAYERS,
        queryLabel: room.isHost
            ? (state.services.gallery?.isFavoritesActive ? 'Избранное' : 'Лента')
            : sync.getViewerQueryLabel(),
        participants,
        fullscreenDetached: sync.isViewerFullscreenDetached(),
        fullscreenOverlay: sync.isViewerFullscreenOverlay(),
        autoplayBlocked: sync.isAutoplayBlocked(),
    });
}

function startActiveWatchSession(): void {
    const room = state.room;
    const sync = state.sync;
    if (!room || !sync) return;

    closeModal();
    if (room.isHost) {
        sync.startHost();
        if (!room.inSession) {
            room.startHostSession();
        }
    } else if (sync.getMode() !== 'viewer') {
        sync.startViewer();
        room.requestSyncFromHost();
    }

    state.hud.mount({
        onCopyCode: () => {
            if (!room.roomId) return;
            void copyText(room.roomId).then(() => {
                showToast(`Код комнаты ${room.roomId} скопирован`, 'success');
            });
        },
        onOpenLobby: () => {
            renderLobbyScreen();
        },
        onReattachFullscreen: () => {
            sync.reattachFullscreen();
            updateHud();
        },
        onResumeVideo: () => {
            sync.resumeBlockedVideo();
            updateHud();
        },
        onRequestSync: () => {
            room.requestSyncFromHost();
            showToast('Запрашиваем текущее состояние у организатора', 'info');
        },
        onSendChat: (text: string) => {
            room.sendChatMessage(text);
        },
        onLeave: () => {
            void confirmAndLeave();
        },
    });
    state.hud.setChatMessages(room.getChatMessages(), room.playerId);
    updateHud();
}

async function confirmAndLeave(): Promise<void> {
    const room = state.room;
    if (!room) return;
    const isHost = room.isHost;
    const confirmed = await showConfirmModal(
        isHost ? 'Завершить показ?' : 'Выйти из просмотра?',
        isHost
            ? 'Комната будет закрыта для всех зрителей.'
            : 'Ваша прежняя лента галереи будет восстановлена.',
        { confirmLabel: isHost ? 'Завершить' : 'Выйти' },
    );
    if (!confirmed) return;
    teardownRoom(true);
}

function teardownRoom(leaveNetwork: boolean): void {
    const prevRoom = state.room;
    const wasHost = Boolean(prevRoom?.isHost);
    const prevRoomId = prevRoom?.roomId || '';

    state.hud.destroy();
    closeModal();

    if (state.sync) {
        state.sync.stop(true);
        state.sync = null;
    }

    state.room = null;
    if (leaveNetwork && prevRoom) {
        prevRoom.leaveRoom();
        if (prevRoomId) {
            const toast = formatRoomClosedToast(prevRoomId, wasHost);
            showToast(toast.message, 'info');
        }
    }
}

function ensureRoomInstance(): WatchRoomManager {
    if (state.room) return state.room;

    const room = new WatchRoomManager({
        onRoomUpdate: () => {
            refreshLobbyParticipants();
            updateHud();
        },
        onPlayerEvent: (event, player) => {
            const toast = formatPlayerEventToast(player.name, event, room.inSession);
            showToast(toast.message, toast.type);
            const action = event === 'joined'
                ? t('присоединился')
                : event === 'left'
                    ? t('вышел')
                    : t('отключился');
            state.hud.appendSystemLine(`${t('Участник')} ${player.name} ${action}`);
            refreshLobbyParticipants();
            updateHud();
        },
        onState: (watchState) => {
            state.sync?.applyHostColumns(watchState.columnCount || 0);
            state.sync?.applySafeScreen(watchState.safeScreen || null);
            if (!room.isHost && watchState.sessionActive && state.modal && state.sync) {
                startActiveWatchSession();
            }
            updateHud();
        },
        onPosts: (posts, meta) => {
            state.sync?.applyPosts(posts, meta);
            updateHud();
        },
        onScroll: (ratio, postIndex, offsetRatio, anchorPostIndex, anchorProgress, anchorMode) => {
            state.sync?.applyScroll(ratio, postIndex, offsetRatio, 'offset', anchorPostIndex, anchorProgress, false, anchorMode);
        },
        onFullscreen: (fs) => {
            state.sync?.applyFullscreen(fs, false);
            updateHud();
        },
        onVideo: (payload) => {
            state.sync?.applyVideo(payload);
        },
        onMedia: (payload) => {
            state.sync?.applyMedia(payload);
        },
        onInspector: (index) => {
            state.sync?.applyInspector(index);
        },
        onSafeScreen: (payload) => {
            state.sync?.applySafeScreen(payload.safeScreen);
        },
        onChatMessage: (message, isSelf) => {
            state.hud.appendChatMessage(message, isSelf, room.playerId);
        },
        onChatHistory: (messages) => {
            state.hud.setChatMessages(messages, room.playerId);
        },
        onClosed: (_reason, wasHost) => {
            const isActiveCleanup = state.room === room;
            if (!isActiveCleanup) return;
            state.hud.destroy();
            closeModal();
            if (state.sync) {
                state.sync.stop(true);
                state.sync = null;
            }
            state.room = null;
            if (!wasHost) {
                showToast(ONLINE_SYNC_TEXT.hostClosedToast, 'danger');
            }
        },
        onHostDisconnected: () => {
            if (state.room !== room) return;
            teardownRoom(false);
            showToast('Организатор отключился, просмотр завершён', 'info');
        },
        onError: (msg) => {
            showToast(msg, 'danger');
        },
    });

    const sync = new WatchGallerySync(room, state.services, {
        onStatusChange: () => updateHud(),
        onAutoplayBlocked: () => updateHud(),
        onViewerFullscreenDetached: () => updateHud(),
    });

    state.room = room;
    state.sync = sync;
    return room;
}

function renderSyncScreen(title: string, subtitle: string): void {
    closeModal();
    const { modal, card } = createGameShellElements(MODAL_ID, 'watchSyncTitle', 'sync');
    card.appendChild(buildHeader('watchSyncTitle', 'Дрочка за ручки', title));

    const body = makeEl('div', 'gm-modal-body custom-scroll');
    const syncCard = makeEl('div', 'gm-sync-card');
    const spinner = makeEl('div', 'gm-sync-spinner');
    spinner.setAttribute('aria-hidden', 'true');
    const h3 = makeEl('h3', 'gm-sync-title', title);
    const desc = makeEl('p', 'gm-sync-desc', subtitle);

    const logs = makeEl('div', 'gm-logs');
    const logsTitle = makeEl('div', 'gm-logs-title', 'Статус подключения');
    const logsBody = makeEl('div', 'gm-logs-body', 'Подключение...');
    logsBody.id = 'watch-sync-logs';
    logs.append(logsTitle, logsBody);

    const cancelBtn = makeEl('button', 'game-btn-secondary gm-sync-cancel', 'Отмена');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', () => {
        teardownRoom(true);
        renderSetupScreen();
    });

    syncCard.append(spinner, h3, desc, logs, cancelBtn);
    body.appendChild(syncCard);
    card.appendChild(body);
    modal.appendChild(card);
    document.body.appendChild(modal);
    state.modal = modal;
    lockPageScroll();
}

function renderSetupScreen(): void {
    closeModal();
    const room = ensureRoomInstance();
    const { modal, card } = createGameShellElements(MODAL_ID, 'watchSetupTitle', 'setup');

    const closeSetup = () => {
        if (room.active) {
            closeModal();
            return;
        }
        teardownRoom(false);
    };

    card.appendChild(buildHeader(
        'watchSetupTitle',
        'Дрочка за ручки',
        'Смотрите галерею и полный экран вместе через P2P',
        closeSetup,
    ));

    const body = makeEl('div', 'gm-modal-body custom-scroll');

    const nickbar = makeEl('div', 'gm-nickbar');
    const nickText = makeEl('div', 'gm-nickbar-text');
    const nickLabel = makeEl('label', 'gm-label', 'Ваше имя');
    nickLabel.htmlFor = 'watchNickInput';
    const nickHint = makeEl('span', 'gm-hint', 'Так вас увидят участники комнаты.');
    nickText.append(nickLabel, nickHint);

    const nickInput = makeEl('input', 'game-input gm-nick-input');
    nickInput.id = 'watchNickInput';
    nickInput.type = 'text';
    nickInput.maxLength = 20;
    nickInput.placeholder = 'Никнейм';
    nickInput.value = room.playerName;
    nickInput.addEventListener('input', () => room.setPlayerName(nickInput.value));
    nickbar.append(nickText, nickInput);
    body.appendChild(nickbar);

    if (!hasCustomTurnConfigured()) {
        const noticeBtn = makeEl('button', 'gm-notice gm-notice--action');
        noticeBtn.type = 'button';
        const noticeText = makeEl('span', 'gm-notice-text');
        noticeText.append(
            makeEl('b', undefined, 'TURN-релей не настроен.'),
            ' Онлайн использует STUN напрямую; для разных сетей укажите свой TURN-сервер в меню игр.',
        );
        const noticeCta = makeEl('span', 'gm-notice-cta', 'Настроить');
        noticeBtn.append(noticeText, noticeCta);
        noticeBtn.addEventListener('click', () => {
            closeSetup();
            void openGameChoiceModal(undefined, undefined, { openTurnSettings: true });
        });
        body.appendChild(noticeBtn);
    }

    const grid = makeEl('div', 'watch-setup-grid');

    const joinPanel = makeEl('section', 'gm-panel');
    const joinHead = makeEl('div', 'gm-panel-head');
    joinHead.append(
        makeEl('h3', 'gm-panel-title', 'Присоединиться'),
        makeEl('p', 'gm-panel-desc', 'Можно войти по коду даже после начала просмотра.'),
    );
    const joinCode = makeEl('input', 'game-input gm-code-input');
    joinCode.id = 'watchJoinCodeInput';
    joinCode.type = 'text';
    joinCode.maxLength = 5;
    joinCode.placeholder = 'Код комнаты';
    joinCode.autocomplete = 'off';

    const joinPass = makeEl('input', 'game-input');
    joinPass.id = 'watchJoinPasswordInput';
    joinPass.type = 'password';
    joinPass.placeholder = 'Пароль, если он есть';
    joinPass.autocomplete = 'new-password';

    const joinBtn = makeEl('button', 'game-btn-secondary gm-panel-btn', 'Войти в комнату');
    joinBtn.id = 'watchJoinBtn';
    joinBtn.type = 'button';

    const doJoin = async () => {
        const code = joinCode.value.trim().toUpperCase();
        if (!code) {
            showToast('Введите код комнаты', 'danger');
            return;
        }
        renderSyncScreen(ONLINE_SYNC_TEXT.joinTitle, ONLINE_SYNC_TEXT.joinSubtitle(code));
        try {
            const data = await room.joinWatchRoom(code, joinPass.value);
            if (data?.status === 'watching') {
                startActiveWatchSession();
                showToast('Вы подключились к просмотру', 'success');
            } else {
                renderLobbyScreen();
            }
        } catch (err) {
            showToast(formatOnlineRoomError(err, 'join'), 'danger');
            renderSetupScreen();
        }
    };
    joinBtn.addEventListener('click', () => {
        void doJoin();
    });
    joinCode.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') void doJoin();
    });
    joinPanel.append(joinHead, joinCode, joinPass, joinBtn);

    const createPanel = makeEl('section', 'gm-panel gm-panel--accent');
    const createHead = makeEl('div', 'gm-panel-head');
    createHead.append(
        makeEl('h3', 'gm-panel-title', 'Создать комнату'),
        makeEl('p', 'gm-panel-desc', 'Вы управляете лентой, поиском, скроллом и полным экраном. Зрители видят всё синхронно.'),
    );
    const createNote = makeEl(
        'p',
        'watch-room-notice',
        'Друзья смогут подключаться в любой момент — как из лобби, так и во время просмотра.',
    );
    const createPass = makeEl('input', 'game-input');
    createPass.id = 'watchCreatePasswordInput';
    createPass.type = 'password';
    createPass.placeholder = 'Пароль (необязательно)';
    createPass.autocomplete = 'new-password';

    const createBtn = makeEl('button', 'game-btn-primary game-create-btn gm-panel-btn', 'Создать комнату');
    createBtn.id = 'watchCreateBtn';
    createBtn.type = 'button';
    createBtn.addEventListener('click', async () => {
        createBtn.disabled = true;
        renderSyncScreen(ONLINE_SYNC_TEXT.createTitle, ONLINE_SYNC_TEXT.createSubtitle);
        try {
            await room.createWatchRoom(createPass.value);
            renderLobbyScreen();
        } catch (err) {
            showToast(formatOnlineRoomError(err, 'create'), 'danger');
            renderSetupScreen();
        }
    });
    createPanel.append(createHead, createNote, createPass, createBtn);

    grid.append(joinPanel, createPanel);
    body.appendChild(grid);

    const dirSection = makeEl('section', 'gm-room-directory');
    dirSection.id = 'watchRoomDirectory';
    dirSection.setAttribute('aria-labelledby', 'watchRoomDirectoryTitle');

    const dirHead = makeEl('div', 'gm-room-directory-head');
    const dirTitles = makeEl('div');
    const dirTitle = makeEl('h3', 'gm-panel-title', 'Открытые комнаты');
    dirTitle.id = 'watchRoomDirectoryTitle';
    const dirDesc = makeEl('p', 'gm-panel-desc', 'Комнаты из веб-версии и локального приложения.');
    dirTitles.append(dirTitle, dirDesc);

    const refreshBtn = makeEl('button', 'game-btn-secondary gm-room-directory-refresh', 'Обновить');
    refreshBtn.type = 'button';
    refreshBtn.setAttribute('data-room-refresh', '');
    refreshBtn.setAttribute('aria-label', 'Обновить список комнат');
    dirHead.append(dirTitles, refreshBtn);

    const dirStatus = makeEl('p', 'gm-room-directory-status', 'Загружаем комнаты...');
    dirStatus.setAttribute('role', 'status');
    dirStatus.setAttribute('aria-live', 'polite');

    const dirList = makeEl('div', 'gm-room-directory-list');
    dirList.setAttribute('role', 'list');

    dirSection.append(dirHead, dirStatus, dirList);
    body.appendChild(dirSection);

    const footer = makeEl('div', 'gm-modal-footer');
    const backBtn = makeEl('button', 'game-btn-secondary game-back-btn', 'Назад в меню');
    backBtn.type = 'button';
    backBtn.addEventListener('click', () => {
        closeSetup();
        void openGameChoiceModal();
    });
    footer.appendChild(backBtn);

    card.append(body, footer);
    modal.appendChild(card);
    document.body.appendChild(modal);
    state.modal = modal;
    lockPageScroll();

    state.escHandler = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            closeSetup();
        }
    };
    document.addEventListener('keydown', state.escHandler);
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeSetup();
    });

    state.roomDirectoryCleanup = mountRoomDirectory(dirSection, 'watch', (listed: ListedRoom) => {
        joinCode.value = listed.id;
        joinPass.value = '';
        if (listed.hasPassword) {
            joinPass.focus();
        } else {
            void doJoin();
        }
    });
    const pendingJoin = consumePendingRoomJoin('watch');
    if (pendingJoin) {
        joinCode.value = pendingJoin.id;
        joinPass.value = '';
        if (pendingJoin.hasPassword) joinPass.focus();
        else void doJoin();
    }
}

function refreshLobbyParticipants(): void {
    const room = state.room;
    if (!room || !state.modal) return;
    const countEl = state.modal.querySelector<HTMLElement>('#watchPlayerCount');
    const listEl = state.modal.querySelector<HTMLElement>('#watchPlayerList');
    if (!listEl) return;

    const players = Object.values(room.roomData?.players || {});
    const logsEl = state.modal.querySelector<HTMLElement>('#watch-sync-logs');
    if (logsEl) {
        const logs = room.syncLogs.slice(-6);
        logsEl.textContent = logs.join('\n')
            || (!room.isHost ? 'Подключено к организатору' : 'Ожидание участников...');
    }
    if (countEl) {
        countEl.textContent = String(Math.max(1, players.length));
    }

    listEl.replaceChildren();
    players.forEach((player) => {
        const isMe = player.id === room.playerId;
        const row = makeEl('div', `gm-player${isMe ? ' gm-player--me' : ''}`);
        const nameWrap = makeEl('div', 'gm-player-name');
        const nameEl = makeEl('span', undefined, player.name);
        nameWrap.appendChild(nameEl);
        if (isMe) {
            nameWrap.appendChild(makeEl('small', 'gm-you', ' (Вы)'));
        }
        const chip = makeEl(
            'span',
            `gm-chip${player.isHost ? ' gm-chip--host' : ' gm-chip--ready'}`,
            player.isHost ? 'Хост' : 'Зритель',
        );
        row.append(nameWrap, chip);
        listEl.appendChild(row);
    });
}

function renderLobbyScreen(): void {
    const room = state.room;
    if (!room || !room.roomId) return;
    closeModal();

    const { modal, card } = createGameShellElements(MODAL_ID, 'watchLobbyTitle', 'lobby');
    const hideLobbyOnly = () => {
        closeModal();
        if (room.inSession) {
            updateHud();
        }
    };

    card.appendChild(buildHeader(
        'watchLobbyTitle',
        'Комната просмотра',
        room.inSession
            ? 'Показ уже идёт — новые зрители могут войти по коду в любой момент'
            : 'Поделитесь кодом комнаты с друзьями',
        room.inSession ? hideLobbyOnly : undefined,
    ));

    const body = makeEl('div', 'gm-modal-body custom-scroll');
    const lobby = makeEl('div', 'gm-lobby');

    const mainCol = makeEl('div', 'gm-lobby-col');
    const roomBox = makeEl('div', 'gm-room');
    const roomInfo = makeEl('div', 'gm-room-info');
    roomInfo.append(
        makeEl('span', 'gm-label', 'Код комнаты'),
        makeEl('strong', 'gm-room-code', room.roomId),
    );
    const copyBtn = makeEl('button', 'game-btn-secondary gm-btn-sm', 'Копировать');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', () => {
        if (!room.roomId) return;
        void copyText(room.roomId).then(() => {
            showToast(`Код комнаты ${room.roomId} скопирован`, 'success');
        });
    });
    roomBox.append(roomInfo, copyBtn);

    const banner = makeEl('div', 'watch-live-banner');
    const dot = makeEl('span', 'watch-live-dot');
    dot.setAttribute('aria-hidden', 'true');
    const bannerText = makeEl(
        'span',
        undefined,
        room.isHost
            ? 'Комната остаётся открытой после старта: зрители увидят вашу ленту, поиск, прокрутку, полный экран и видео.'
            : 'Вы подключены к организатору. Как только начнётся просмотр, галерея синхронизируется автоматически.',
    );
    banner.append(dot, bannerText);

    const metaGrid = makeEl('div', 'watch-lobby-meta-grid');
    const statMode = makeEl('div', 'watch-lobby-stat');
    statMode.append(
        makeEl('span', 'watch-lobby-stat-label', 'Режим'),
        makeEl('span', 'watch-lobby-stat-value', room.inSession ? 'В эфире' : 'Ожидание'),
    );
    const statLimit = makeEl('div', 'watch-lobby-stat');
    statLimit.append(
        makeEl('span', 'watch-lobby-stat-label', 'Участники'),
        makeEl('span', 'watch-lobby-stat-value', t('До 12 участников')),
    );
    metaGrid.append(statMode, statLimit);

    mainCol.append(roomBox, banner, metaGrid);

    const sideCol = makeEl('div', 'gm-lobby-col gm-lobby-col--side');
    const playersCard = makeEl('div', 'gm-card gm-card--players');
    const cardHead = makeEl('div', 'gm-card-head');
    const countLabel = makeEl('span', 'gm-label', 'Участники ');
    const countWrap = makeEl('b', 'gm-player-count');
    const countNum = makeEl('span', undefined, '1');
    countNum.id = 'watchPlayerCount';
    countWrap.append(countNum, `/${WATCH_MAX_PLAYERS}`);
    countLabel.appendChild(countWrap);
    cardHead.append(countLabel, makeEl('span', 'gm-chip gm-chip--accent', 'P2P'));

    const playersList = makeEl('div', 'gm-players');
    playersList.id = 'watchPlayerList';
    playersCard.append(cardHead, playersList);
    sideCol.appendChild(playersCard);

    if (!room.isHost && !room.inSession) {
        const waiting = makeEl('div', 'game-waiting-indicator gm-waiting');
        waiting.textContent = 'Ждём, пока организатор начнёт просмотр';
        sideCol.appendChild(waiting);
    }

    const logs = makeEl('div', 'gm-logs');
    const logsTitle = makeEl('div', 'gm-logs-title', 'Логи подключения');
    const logsBody = makeEl(
        'div',
        'gm-logs-body',
        room.syncLogs.slice(-6).join('\n')
            || (!room.isHost ? 'Подключено к организатору' : 'Ожидание участников...'),
    );
    logsBody.id = 'watch-sync-logs';
    logs.append(logsTitle, logsBody);
    sideCol.appendChild(logs);

    lobby.append(mainCol, sideCol);
    body.appendChild(lobby);

    const footer = makeEl('div', 'gm-modal-footer gm-modal-footer--lobby');
    if (room.isHost) {
        const startBtn = makeEl(
            'button',
            'game-btn-primary',
            room.inSession ? 'Вернуться к просмотру' : 'Начать просмотр',
        );
        startBtn.id = 'watchStartBtn';
        startBtn.type = 'button';
        startBtn.addEventListener('click', () => startActiveWatchSession());
        footer.appendChild(startBtn);
    } else if (room.inSession) {
        const backToViewBtn = makeEl('button', 'game-btn-primary', 'Вернуться к просмотру');
        backToViewBtn.type = 'button';
        backToViewBtn.addEventListener('click', () => startActiveWatchSession());
        footer.appendChild(backToViewBtn);
    }

    const leaveBtn = makeEl('button', 'game-btn-secondary gm-leave', room.isHost ? 'Закрыть комнату' : 'Выйти из комнаты');
    leaveBtn.type = 'button';
    leaveBtn.addEventListener('click', () => {
        void confirmAndLeave();
    });
    footer.appendChild(leaveBtn);

    card.append(body, footer);
    modal.appendChild(card);
    document.body.appendChild(modal);
    state.modal = modal;
    lockPageScroll();
    refreshLobbyParticipants();

    state.escHandler = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && room.inSession) {
            e.preventDefault();
            hideLobbyOnly();
        }
    };
    document.addEventListener('keydown', state.escHandler);
}

export function openWatchTogether(services: WatchServices = {}): void {
    state.services = { ...state.services, ...services };
    if (state.room && state.room.active && state.room.roomId) {
        renderLobbyScreen();
        return;
    }
    renderSetupScreen();
}
