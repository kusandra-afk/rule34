import { t } from '../../shared/i18n/i18n';
import type { ListedRoom } from './roomDirectory';
import { fetchOpenRooms } from './roomDirectory';
import { ONLINE_GAMES, type OnlineGameIcon, type OnlineGameType } from './onlineGames';

type OnlineRoomFilter = 'all' | OnlineGameType;

interface OnlineRoomsPanelOptions {
    onJoin: (room: ListedRoom) => void;
    onCountChange: (count: number | null) => void;
}

interface OnlineRoomsPanel {
    setVisible(visible: boolean): void;
    destroy(): void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function makeIcon(name: OnlineGameIcon): SVGElement {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    if (name === 'puzzle') {
        const path = document.createElementNS(SVG_NS, 'path');
        path.setAttribute('d', 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z');
        svg.appendChild(path);
    } else if (name === 'scales') {
        const path = document.createElementNS(SVG_NS, 'path');
        path.setAttribute('d', 'M12 3v18M5 7h14M5 7l-3 7h6L5 7zm14 0-3 7h6l-3-7zM8 21h8');
        svg.appendChild(path);
    } else {
        const screen = document.createElementNS(SVG_NS, 'rect');
        screen.setAttribute('x', '3');
        screen.setAttribute('y', '7');
        screen.setAttribute('width', '18');
        screen.setAttribute('height', '14');
        screen.setAttribute('rx', '2');
        const stand = document.createElementNS(SVG_NS, 'path');
        stand.setAttribute('d', 'm7 3 5 4 5-4');
        svg.append(screen, stand);
    }
    return svg;
}

function makeLockIcon(): SVGElement {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    const shackle = document.createElementNS(SVG_NS, 'path');
    shackle.setAttribute('d', 'M7 10V7a5 5 0 0 1 10 0v3');
    const body = document.createElementNS(SVG_NS, 'rect');
    body.setAttribute('x', '4');
    body.setAttribute('y', '10');
    body.setAttribute('width', '16');
    body.setAttribute('height', '11');
    body.setAttribute('rx', '2');
    svg.append(shackle, body);
    return svg;
}

function modeLabel(room: ListedRoom): string {
    if (room.mode === 'coop') return t('Вместе');
    if (room.mode === 'race') return t('Гонка');
    if (room.mode === 'watch') return t('Просмотр');
    return room.mode;
}

function gameTitle(game: { label: string; beta: boolean }): string {
    const label = t(game.label);
    return game.beta ? `${label} ${t('БЕТА')}` : label;
}

function createRoomRow(room: ListedRoom, onJoin: (room: ListedRoom) => void): HTMLElement {
    const game = ONLINE_GAMES.find((entry) => entry.gameType === room.gameType);
    if (!game) return document.createElement('div');

    const row = document.createElement('article');
    row.className = 'game-choice-online-room';
    row.setAttribute('role', 'listitem');

    const icon = document.createElement('span');
    icon.className = 'game-choice-online-room-icon';
    icon.appendChild(makeIcon(game.icon));

    const details = document.createElement('div');
    details.className = 'game-choice-online-room-details';
    const name = document.createElement('strong');
    name.className = 'game-choice-online-room-game';
    name.textContent = gameTitle(game);
    const host = document.createElement('span');
    host.className = 'game-choice-online-room-host';
    host.textContent = room.hostName;
    const meta = document.createElement('span');
    meta.className = 'game-choice-online-room-meta';
    meta.textContent = `${modeLabel(room)} · ${room.players}/${room.maxPlayers}`;
    details.append(name, host, meta);

    const actions = document.createElement('div');
    actions.className = 'game-choice-online-room-actions';
    if (room.hasPassword) {
        const lock = document.createElement('span');
        lock.className = 'game-choice-online-room-lock';
        lock.setAttribute('role', 'img');
        lock.setAttribute('aria-label', t('Защищена паролем'));
        lock.title = t('Защищена паролем');
        lock.appendChild(makeLockIcon());
        actions.appendChild(lock);
    }

    const join = document.createElement('button');
    join.type = 'button';
    join.className = 'game-choice-online-join';
    join.textContent = room.players >= room.maxPlayers ? t('Заполнена') : t('Войти');
    join.disabled = room.players >= room.maxPlayers;
    join.setAttribute('aria-label', `${t('Войти')} · ${gameTitle(game)} · ${room.hostName}`);
    join.addEventListener('click', () => onJoin(room));
    actions.appendChild(join);

    row.append(icon, details, actions);
    return row;
}

export function mountOnlineRoomsPanel(
    container: HTMLElement,
    options: OnlineRoomsPanelOptions,
): OnlineRoomsPanel {
    const toolbar = document.createElement('div');
    toolbar.className = 'game-choice-online-toolbar';
    const title = document.createElement('h3');
    title.className = 'game-choice-online-title';
    title.textContent = t('Открытые комнаты');
    const refresh = document.createElement('button');
    refresh.type = 'button';
    refresh.className = 'game-choice-online-refresh';
    refresh.textContent = t('Обновить');
    refresh.setAttribute('aria-label', t('Обновить список комнат'));
    toolbar.append(title, refresh);

    const filters = document.createElement('div');
    filters.className = 'game-choice-online-filters';
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', t('Фильтр игр'));
    const status = document.createElement('p');
    status.className = 'game-choice-online-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'game-choice-online-retry';
    retry.textContent = t('Повторить');
    retry.hidden = true;
    const list = document.createElement('div');
    list.className = 'game-choice-online-list';
    list.setAttribute('role', 'list');
    container.append(toolbar, filters, status, retry, list);

    let activeFilter: OnlineRoomFilter = 'all';
    let rooms: ListedRoom[] = [];
    let visible = false;
    let disposed = false;
    let interval: ReturnType<typeof setInterval> | null = null;
    let activeRequest: AbortController | null = null;

    const renderFilters = () => {
        const filterOptions: Array<{ key: OnlineRoomFilter; label: string }> = [
            { key: 'all', label: t('Все') },
            ...ONLINE_GAMES.map((game) => ({ key: game.gameType, label: gameTitle(game) })),
        ];
        filters.replaceChildren(...filterOptions.map(({ key, label }) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'game-choice-online-filter';
            button.textContent = label;
            button.setAttribute('aria-pressed', key === activeFilter ? 'true' : 'false');
            button.addEventListener('click', () => {
                activeFilter = key;
                renderFilters();
                renderRooms();
            });
            return button;
        }));
    };

    const renderRooms = () => {
        const filtered = activeFilter === 'all'
            ? rooms
            : rooms.filter((room) => room.gameType === activeFilter);
        list.replaceChildren(...filtered.map((room) => createRoomRow(room, options.onJoin)));
        if (rooms.length > 0 && filtered.length === 0) {
            status.textContent = t('Открытых комнат пока нет.');
        }
    };

    const refreshRooms = async () => {
        if (disposed || !visible) return;
        activeRequest?.abort();
        const controller = new AbortController();
        activeRequest = controller;
        refresh.disabled = true;
        retry.hidden = true;
        status.textContent = t('Загружаем комнаты...');
        status.dataset.state = 'loading';
        list.replaceChildren();
        try {
            rooms = await fetchOpenRooms(undefined, controller.signal);
            if (disposed || controller.signal.aborted) return;
            options.onCountChange(rooms.length);
            renderRooms();
            status.textContent = rooms.length === 0
                ? t('Открытых комнат пока нет.')
                : t('Найдено комнат:') + ` ${rooms.length}`;
            status.dataset.state = rooms.length === 0 ? 'empty' : 'ready';
        } catch (error) {
            if (controller.signal.aborted) return;
            console.error('[OnlineRooms] Failed to load rooms:', error);
            status.textContent = t('Не удалось загрузить список. Проверьте соединение и обновите.');
            status.dataset.state = 'error';
            retry.hidden = false;
        } finally {
            if (activeRequest === controller) {
                activeRequest = null;
                if (!disposed) refresh.disabled = false;
            }
        }
    };

    const stopRefresh = () => {
        if (interval) {
            clearInterval(interval);
            interval = null;
        }
        activeRequest?.abort();
        activeRequest = null;
    };

    refresh.addEventListener('click', () => void refreshRooms());
    retry.addEventListener('click', () => void refreshRooms());
    renderFilters();

    return {
        setVisible(nextVisible) {
            if (disposed || visible === nextVisible) return;
            visible = nextVisible;
            if (visible) {
                void refreshRooms();
                interval = setInterval(() => void refreshRooms(), 15_000);
            } else {
                stopRefresh();
            }
        },
        destroy() {
            if (disposed) return;
            disposed = true;
            visible = false;
            stopRefresh();
            container.replaceChildren();
            options.onCountChange(null);
        },
    };
}
