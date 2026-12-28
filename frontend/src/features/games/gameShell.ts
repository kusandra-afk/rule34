/**
 * Общие шаблоны меню игр, настройки комнаты, лобби и единые тексты
 * уведомлений для всех мини-игр (эталон — Пазлы).
 *
 * Каждая игра передаёт только свои уникальные блоки (например, превью
 * картинки в Пазле или выбор цели по очкам в «Больше / Меньше»), а вся
 * общая оболочка (`.gm-*`) и формулировки событий берутся отсюда.
 */
import '../../styles/features/games/shell/shell-layout.css';
import '../../styles/features/games/shell/mode-menu.css';
import '../../styles/features/games/shell/room-setup.css';
import '../../styles/features/games/shell/room-lobby.css';
import '../../styles/features/games/shell/sync-and-rejoin.css';
import '../../styles/features/games/shell/responsive.css';
import { icon } from '../../shared/utils/icons';
import { escapeHtml } from '../../shared/utils/utils';
import type { IceFailureInfo } from '../../shared/services/multiplayerTypes';

export type GameShellVariant = 'menu' | 'setup' | 'lobby' | 'sync';

export interface ShellHeaderOptions {
    titleId: string;
    titleHtml: string;
    subtitle: string;
    iconHtml: string;
    onlineBadge?: boolean;
    backBtnId?: string;
    backTitle?: string;
    closeBtnId?: string;
    closeTitle?: string;
}

export interface ModeCardOptions {
    id: string;
    variant: 'solo' | 'online';
    iconName: string;
    title: string;
    sub: string;
    badge?: string;
    desc: string;
    chipsHtml: string;
    ctaLabel: string;
}

export interface SyncScreenOptions {
    titleId: string;
    title: string;
    subtitle: string;
    logId: string;
    cancelBtnId: string;
}

export interface SetupScreenOptions {
    titleId: string;
    subtitle: string;
    closeBtnId: string;
    nickInputId: string;
    playerName: string;
    hasTurnKey: boolean;
    rejoinBannerHtml?: string;
    joinCodeInputId: string;
    joinPasswordInputId: string;
    joinBtnId: string;
    createDesc: string;
    createExtraHtml: string;
    createPasswordInputId: string;
    createBtnId: string;
    backBtnId: string;
    roomDirectoryId?: string;
}

export interface LobbyScreenOptions {
    titleId: string;
    isHost: boolean;
    subtitle: string;
    iconHtml: string;
    closeBtnId: string;
    roomId: string;
    copyCodeBtnId: string;
    mainSlotHtml: string;
    playerCountId: string;
    maxPlayers: number;
    playersBadgeText: string;
    playerListId: string;
    logId: string;
    leaveBtnId: string;
    footerPrimaryHtml: string;
}

export interface PlayerRowOptions {
    id: string;
    name: string;
    isHost?: boolean;
    ready?: boolean;
    chipText?: string;
    chipClass?: string;
}

export function createGameShellElements(
    modalId: string,
    titleId: string,
    variant: GameShellVariant,
    extraCardClass = ''
): { modal: HTMLDivElement; card: HTMLDivElement } {
    const modal = document.createElement('div');
    modal.id = modalId;
    modal.className = 'game-overlay open gm-overlay gm-overlay--shell';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', titleId);

    const card = document.createElement('div');
    card.className = `game-card gm-modal-shell gm-shell gm-shell--${variant}${extraCardClass ? ` ${extraCardClass}` : ''}`;

    return { modal, card };
}

export function renderShellHeader(opts: ShellHeaderOptions): string {
    const backBtn = opts.backBtnId
        ? `<button type="button" class="gm-icon-btn" id="${opts.backBtnId}" title="${escapeHtml(opts.backTitle || 'Назад к выбору игр')}" aria-label="${escapeHtml(opts.backTitle || 'Назад к выбору игр')}">
                ${icon('arrowLeft', { size: 18 })}
            </button>`
        : '';
    const closeBtn = opts.closeBtnId
        ? `<button type="button" class="gm-close-btn" id="${opts.closeBtnId}" title="${escapeHtml(opts.closeTitle || 'Закрыть')}" aria-label="${escapeHtml(opts.closeTitle || 'Закрыть')}">
                ${icon('x', { size: 18 })}
            </button>`
        : '';

    return `
        <div class="gm-modal-header">
            <div class="gm-modal-header-main">
                ${backBtn}
                <div class="gm-hero-badge${opts.onlineBadge ? ' gm-hero-badge--online' : ''}" aria-hidden="true">
                    ${opts.iconHtml}
                </div>
                <div class="gm-title-group">
                    <h2 id="${opts.titleId}" class="gm-modal-title">${opts.titleHtml}</h2>
                    <p class="gm-modal-subtitle">${escapeHtml(opts.subtitle)}</p>
                </div>
            </div>
            ${closeBtn}
        </div>
    `;
}

export function renderModeCard(opts: ModeCardOptions): string {
    const badgeHtml = opts.badge ? `<span class="gm-mode-badge">${escapeHtml(opts.badge)}</span>` : '';
    return `
        <button type="button" class="gm-mode gm-mode--${opts.variant}" id="${opts.id}">
            <div class="gm-mode-head">
                <span class="gm-mode-icon">${icon(opts.iconName, { size: 22 })}</span>
                <span class="gm-mode-titles">
                    <span class="gm-mode-head-line">
                        <span class="gm-mode-title">${escapeHtml(opts.title)}</span>
                        ${badgeHtml}
                    </span>
                    <span class="gm-mode-sub">${escapeHtml(opts.sub)}</span>
                </span>
            </div>
            <p class="gm-mode-desc">${escapeHtml(opts.desc)}</p>
            <div class="gm-mode-foot">
                <div class="gm-mode-meta">
                    ${opts.chipsHtml}
                </div>
                <span class="gm-mode-cta">
                    <span class="gm-mode-cta-label">${escapeHtml(opts.ctaLabel)}</span>
                    ${icon('chevronRight', { size: 16 })}
                </span>
            </div>
        </button>
    `;
}

export function renderKeyWarningBox(id?: string): string {
    const idAttr = id ? `id="${id}" ` : '';
    return `
        <div ${idAttr}class="gm-warning-box">
            <span class="gm-warning-icon" aria-hidden="true">${icon('key', { size: 15 })}</span>
            <span>Без TURN-сервера онлайн работает напрямую (STUN) в одной сети; между разными сетями укажите свой TURN (coturn и др.) в меню игр.</span>
        </div>
    `;
}

export function renderSyncScreenHtml(opts: SyncScreenOptions): string {
    return `
        ${renderShellHeader({
            titleId: opts.titleId,
            titleHtml: 'Онлайн режим',
            subtitle: opts.title,
            iconHtml: icon('users', { size: 22 }),
            onlineBadge: true,
        })}
        <div class="gm-modal-body custom-scroll">
            <div class="gm-sync-card">
                <div class="gm-sync-spinner" aria-hidden="true"></div>
                <h3 class="gm-sync-title">${escapeHtml(opts.title)}</h3>
                <p class="gm-sync-desc">${escapeHtml(opts.subtitle)}</p>
                <div class="gm-logs">
                    <div class="gm-logs-title">Статус подключения</div>
                    <div id="${opts.logId}" class="gm-logs-body">Подключение...</div>
                </div>
                <button type="button" id="${opts.cancelBtnId}" class="game-btn-secondary gm-sync-cancel">Отмена</button>
            </div>
        </div>
    `;
}

export function renderSetupScreenHtml(opts: SetupScreenOptions): string {
    const noticeHtml = opts.hasTurnKey
        ? ''
        : `
            <button type="button" class="gm-notice gm-notice--action" data-action="open-turn-settings">
                ${icon('warning', { size: 16 })}
                <span class="gm-notice-text">
                    <b>TURN-релей не настроен.</b> Онлайн использует STUN напрямую; для разных сетей укажите свой TURN-сервер в меню игр.
                </span>
                <span class="gm-notice-cta" aria-hidden="true">Настроить ${icon('chevronRight', { size: 15 })}</span>
            </button>
        `;
    const roomDirectoryHtml = opts.roomDirectoryId
        ? `
            <section id="${escapeHtml(opts.roomDirectoryId)}" class="gm-room-directory" aria-labelledby="${escapeHtml(opts.roomDirectoryId)}Title">
                <div class="gm-room-directory-head">
                    <div>
                        <h3 class="gm-panel-title" id="${escapeHtml(opts.roomDirectoryId)}Title">Открытые комнаты</h3>
                        <p class="gm-panel-desc">Комнаты из веб-версии и локального приложения.</p>
                    </div>
                    <button type="button" class="game-btn-secondary gm-room-directory-refresh" data-room-refresh aria-label="Обновить список комнат">
                        ${icon('refresh', { size: 15 })} Обновить
                    </button>
                </div>
                <p class="gm-room-directory-status" role="status" aria-live="polite">Загружаем комнаты...</p>
                <div class="gm-room-directory-list" role="list"></div>
            </section>
        `
        : '';

    return `
        ${renderShellHeader({
            titleId: opts.titleId,
            titleHtml: 'Онлайн режим',
            subtitle: opts.subtitle,
            iconHtml: icon('users', { size: 22 }),
            onlineBadge: true,
            closeBtnId: opts.closeBtnId,
        })}
        <div class="gm-modal-body custom-scroll">
            <div class="gm-nickbar">
                <div class="gm-nickbar-text">
                    <label class="gm-label" for="${opts.nickInputId}">${icon('user', { size: 14 })} Ваше имя</label>
                    <span class="gm-hint">Так вас увидят остальные игроки.</span>
                </div>
                <input type="text" id="${opts.nickInputId}" class="game-input gm-nick-input" value="${escapeHtml(opts.playerName)}" placeholder="Никнейм" maxlength="20">
            </div>

            ${opts.rejoinBannerHtml || ''}
            ${noticeHtml}

            <div class="gm-setup-grid">
                <section class="gm-panel">
                    <div class="gm-panel-head">
                        <h3 class="gm-panel-title">Присоединиться</h3>
                        <p class="gm-panel-desc">Есть код от друга? Введите его — и вы в комнате.</p>
                    </div>
                    <input type="text" id="${opts.joinCodeInputId}" class="game-input gm-code-input" placeholder="Код комнаты" maxlength="5" autocomplete="off" autocapitalize="characters">
                    <input type="password" id="${opts.joinPasswordInputId}" class="game-input" placeholder="Пароль, если он есть" autocomplete="new-password">
                    <button type="button" class="game-btn-secondary gm-panel-btn" id="${opts.joinBtnId}">
                        ${icon('arrowRight', { size: 16 })} Войти в комнату
                    </button>
                </section>

                <section class="gm-panel gm-panel--accent">
                    <div class="gm-panel-head">
                        <h3 class="gm-panel-title">Создать комнату</h3>
                        <p class="gm-panel-desc">${escapeHtml(opts.createDesc)}</p>
                    </div>
                    ${opts.createExtraHtml}
                    <input type="password" id="${opts.createPasswordInputId}" class="game-input" placeholder="Пароль (необязательно)" autocomplete="new-password">
                    <button type="button" class="game-btn-primary game-create-btn gm-panel-btn" id="${opts.createBtnId}">
                        ${icon('sparkles', { size: 16 })} Создать комнату
                    </button>
                </section>
            </div>
            ${roomDirectoryHtml}
        </div>

        <div class="gm-modal-footer">
            <button type="button" class="game-btn-secondary game-back-btn" id="${opts.backBtnId}">
                ${icon('arrowLeft', { size: 15 })} Назад в меню
            </button>
        </div>
    `;
}

export function renderLobbyScreenHtml(opts: LobbyScreenOptions): string {
    const waitingBanner = opts.isHost
        ? ''
        : `
            <div class="game-waiting-indicator gm-waiting">
                ${icon('hourglass', { size: 16 })} <span>Ждём, пока организатор начнёт игру</span>
            </div>
        `;

    return `
        ${renderShellHeader({
            titleId: opts.titleId,
            titleHtml: opts.isHost ? 'Лобби Хоста' : 'Комната',
            subtitle: opts.subtitle,
            iconHtml: opts.iconHtml,
            closeBtnId: opts.closeBtnId,
        })}
        <div class="gm-modal-body custom-scroll">
            <div class="gm-lobby">
                <div class="gm-lobby-col">
                    <div class="gm-room">
                        <div class="gm-room-info">
                            <span class="gm-label">Код комнаты</span>
                            <strong class="gm-room-code">${escapeHtml(opts.roomId)}</strong>
                        </div>
                        <button type="button" id="${opts.copyCodeBtnId}" class="game-btn-secondary gm-btn-sm">
                            ${icon('clipboard', { size: 15 })} <span>Копировать</span>
                        </button>
                    </div>

                    ${opts.mainSlotHtml}
                </div>

                <div class="gm-lobby-col gm-lobby-col--side">
                    <div class="gm-card gm-card--players">
                        <div class="gm-card-head">
                            <span class="gm-label">Участники <b class="gm-player-count"><span id="${opts.playerCountId}">1</span>/${opts.maxPlayers}</b></span>
                            <span class="gm-chip gm-chip--accent">${escapeHtml(opts.playersBadgeText)}</span>
                        </div>
                        <div id="${opts.playerListId}" class="gm-players"></div>
                    </div>

                    ${waitingBanner}

                    <div class="gm-logs">
                        <div class="gm-logs-title">Логи подключения</div>
                        <div id="${opts.logId}" class="gm-logs-body">Ожидание игроков...</div>
                    </div>
                </div>
            </div>
        </div>

        <div class="gm-modal-footer gm-modal-footer--lobby">
            ${opts.footerPrimaryHtml}
            <button type="button" class="game-btn-secondary gm-leave" id="${opts.leaveBtnId}">
                ${icon('arrowLeft', { size: 15 })} Выйти из комнаты
            </button>
        </div>
    `;
}

export function renderPlayersListHtml(players: PlayerRowOptions[], currentPlayerId: string): string {
    return players
        .map((p) => {
            const isMe = p.id === currentPlayerId;
            const chipClass = p.chipClass !== undefined ? p.chipClass : p.isHost ? ' gm-chip--host' : p.ready ? ' gm-chip--ready' : '';
            const chipText = p.chipText !== undefined ? p.chipText : p.isHost ? 'Хост' : p.ready ? 'Готов' : 'Не готов';
            return `
                <div class="gm-player${isMe ? ' gm-player--me' : ''}">
                    <div class="gm-player-name">
                        ${p.isHost ? icon('crown', { size: 16, className: 'game-host-crown' }) : icon('user', { size: 16 })}
                        <span>${escapeHtml(p.name)}</span>
                        ${isMe ? '<small class="gm-you">(Вы)</small>' : ''}
                    </div>
                    <span class="gm-chip${chipClass}">${escapeHtml(chipText)}</span>
                </div>
            `;
        })
        .join('');
}

export const ONLINE_SYNC_TEXT = {
    createTitle: 'Создание комнаты...',
    createSubtitle: 'Подключаемся к серверу комнат...',
    joinTitle: 'Подключение...',
    joinSubtitle: (code: string) => `Подключаемся к комнате ${code}...`,
    hostClosedToast: 'Комната закрыта организатором. Соединение разорвано.',
    hostClosedModalTitle: 'Комната закрыта',
    hostClosedModalBody: 'Организатор закрыл комнату. Соединение отключено.',
    hostDisconnectedToast: 'Соединение с организатором потеряно — можно переподключиться.',
} as const;

export function formatIceFailureToast(info: IceFailureInfo): string {
    if (info.isHost) {
        if (info.reason === 'ice_failed_host_no_turn') {
            return 'Игрок не смог подключиться: у вас не включён TURN, а у игрока он включён. Включите TURN в настройках сети игр.';
        }
        if (info.reason === 'ice_failed_client_no_turn') {
            return 'Игрок не смог подключиться: у него не включён TURN (у вас включён). Попросите игрока включить TURN в настройках сети игр.';
        }
        if (info.reason === 'ice_failed_no_turn') {
            return 'Игрок не смог подключиться напрямую (ICE failed). Включите TURN-сервер в настройках сети игр.';
        }
        return 'Игрок не смог подключиться (ICE failed). Проверьте настройки TURN-сервера и сеть.';
    }
    if (info.reason === 'ice_failed_host_no_turn') {
        return 'Не удалось подключиться: у хоста не включён TURN, а у вас он включён. Попросите хоста включить TURN в настройках сети игр.';
    }
    if (info.reason === 'ice_failed_client_no_turn') {
        return 'Не удалось подключиться: у вас не включён TURN, а у хоста он включён. Включите TURN в настройках сети игр.';
    }
    if (info.reason === 'ice_failed_no_turn') {
        return 'Прямое подключение не удалось (ICE failed). Включите TURN-сервер в настройках сети игр.';
    }
    return 'Подключение через TURN не удалось (ICE failed). Проверьте настройки TURN-сервера и сеть.';
}

export function formatOnlineRoomError(err: any, action: 'create' | 'join'): string {
    const errMsg = err && err.message ? err.message : '';
    const errType = err && err.type ? err.type : '';

    if (action === 'create') {
        if (
            errMsg === 'peer_broker_timeout' ||
            errType === 'network' ||
            errType === 'socket-error' ||
            errType === 'server-error'
        ) {
            return 'Сервер сигналинга не отвечает. Проверьте интернет, VPN или укажите свой PeerJS-сервер в меню игр.';
        }
        if (errType === 'unavailable-id') {
            return 'Свободный код комнаты занят, попробуйте ещё раз.';
        }
        if (err instanceof TypeError) {
            return 'Не удалось создать комнату. Проверьте соединение.';
        }
        return errMsg || 'Не удалось создать комнату. Проверьте соединение.';
    }

    if (errMsg === 'password_required') {
        return 'Комната защищена паролем — введите его.';
    }
    if (errMsg === 'invalid_password') {
        return 'Неверный пароль комнаты.';
    }
    if (errMsg === 'peer_unavailable' || errType === 'peer-unavailable') {
        return 'Комната не найдена. Проверьте код и что организатор сейчас в сети.';
    }
    if (errMsg === 'room_full') {
        return 'Комната заполнена. Попробуйте присоединиться позже.';
    }
    if (errMsg === 'room_not_responding') {
        return 'Хост не отвечает. Проверьте код комнаты и интернет-соединение.';
    }
    if (
        errMsg === 'ice_failed_host_no_turn' ||
        errMsg === 'ice_failed_client_no_turn' ||
        errMsg === 'ice_failed_no_turn' ||
        errMsg === 'ice_failed_with_turn'
    ) {
        return formatIceFailureToast({
            reason: errMsg,
            isHost: false,
            peerId: '',
            hostHasTurn: errMsg === 'ice_failed_client_no_turn' || errMsg === 'ice_failed_with_turn',
            clientHasTurn: errMsg === 'ice_failed_host_no_turn' || errMsg === 'ice_failed_with_turn',
        });
    }
    if (errMsg === 'wrong_game_type') {
        return 'Этот код относится к другой игре.';
    }
    if (err instanceof TypeError) {
        return 'Не удалось подключиться. Проверьте соединение.';
    }
    return errMsg || 'Комната не найдена или недоступна.';
}

export function formatRoomClosedToast(roomId: string, wasHost: boolean): { message: string; iconName: string } {
    if (wasHost) {
        return { message: `Комната ${roomId} закрыта. Соединение отключено.`, iconName: 'ban' };
    }
    return { message: `Вы покинули комнату ${roomId}. Соединение отключено.`, iconName: 'logOut' };
}

export function formatPlayerEventToast(
    playerName: string,
    event: 'joined' | 'left' | 'disconnected',
    inGame: boolean
): { message: string; type: 'info' | 'danger'; iconName: string } {
    if (event === 'joined') {
        const actionStr = inGame ? 'подключился к игре' : 'вошел в лобби';
        return { message: `Игрок "${playerName}" ${actionStr}`, type: 'info', iconName: 'user' };
    }
    if (event === 'disconnected') {
        return { message: `Игрок "${playerName}" отключился`, type: 'danger', iconName: 'logOut' };
    }
    const actionStr = inGame ? 'вышел из игры' : 'покинул лобби';
    return { message: `Игрок "${playerName}" ${actionStr}`, type: 'danger', iconName: 'logOut' };
}
