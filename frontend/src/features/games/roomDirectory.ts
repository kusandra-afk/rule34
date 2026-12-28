import { apiCredentials, apiFetch } from '../../shared/services/backend';
import { getOnlineGame, type OnlineGameType } from './onlineGames';

export interface ListedRoom {
  id: string;
  hostName: string;
  gameType: OnlineGameType;
  mode: string;
  players: number;
  maxPlayers: number;
  hasPassword: boolean;
}

type RoomJoinHandler = (room: ListedRoom) => void;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseListedRoom(value: unknown, expectedGameType: OnlineGameType): ListedRoom {
  if (!isRecord(value)) throw new Error('invalid_room_entry');
  if (value.gameType !== expectedGameType) throw new Error('room_game_type_mismatch');

  const id = typeof value.id === 'string' ? value.id.trim().toUpperCase() : '';
  const players = value.players;
  const maxPlayers = value.maxPlayers;
  const hasPassword = value.hasPassword;
  if (
    !/^[A-Z0-9]{5}$/.test(id) ||
    typeof players !== 'number' ||
    !Number.isInteger(players) ||
    players < 1 ||
    typeof maxPlayers !== 'number' ||
    !Number.isInteger(maxPlayers) ||
    maxPlayers < 2 ||
    (typeof hasPassword !== 'boolean' && hasPassword !== 0 && hasPassword !== 1)
  ) {
    throw new Error('invalid_room_entry');
  }

  return {
    id,
    hostName: typeof value.hostName === 'string' && value.hostName.trim() ? value.hostName.trim() : 'Игрок',
    gameType: expectedGameType,
    mode: typeof value.mode === 'string' ? value.mode.trim() : '',
    players,
    maxPlayers,
    hasPassword: hasPassword === true || hasPassword === 1,
  };
}

export function parseRoomDirectoryResponse(
  value: unknown,
  gameType?: OnlineGameType,
): ListedRoom[] {
  if (!isRecord(value) || value.ok !== true || !Array.isArray(value.rooms)) {
    throw new Error('invalid_room_directory_response');
  }
  const rooms: ListedRoom[] = [];
  for (const room of value.rooms) {
    if (!isRecord(room)) throw new Error('invalid_room_entry');
    const game = getOnlineGame(typeof room.gameType === 'string' ? room.gameType : '');
    if (!game) continue;
    if (gameType && game.gameType !== gameType) throw new Error('room_game_type_mismatch');
    rooms.push(parseListedRoom(room, game.gameType));
  }
  return rooms;
}

export async function fetchOpenRooms(
  gameType?: OnlineGameType,
  signal?: AbortSignal,
): Promise<ListedRoom[]> {
  const query = gameType ? `?gameType=${encodeURIComponent(gameType)}` : '';
  const path = `/api/rooms/list${query}`;
  const response = await apiFetch(path, {
    signal,
    credentials: apiCredentials(path),
  });
  if (!response.ok) throw new Error(`room_directory_http_${response.status}`);
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) throw new Error('room_directory_unexpected_html');
  return parseRoomDirectoryResponse(await response.json(), gameType);
}

function createRoomRow(room: ListedRoom, onJoin: RoomJoinHandler): HTMLElement {
  const row = document.createElement('div');
  row.className = 'gm-room-directory-row';
  row.setAttribute('role', 'listitem');

  const details = document.createElement('div');
  details.className = 'gm-room-directory-details';

  const title = document.createElement('div');
  title.className = 'gm-room-directory-title';
  const host = document.createElement('span');
  host.className = 'gm-room-directory-host';
  host.textContent = room.hostName;
  const code = document.createElement('strong');
  code.className = 'gm-room-directory-code';
  code.textContent = room.id;
  title.append(host, code);

  const meta = document.createElement('p');
  meta.className = 'gm-room-directory-meta';
  const mode = room.mode === 'coop'
    ? ' · Совместно'
    : room.mode === 'race'
      ? ' · Гонка'
      : room.mode === 'watch'
        ? ' · Просмотр'
        : '';
  const password = room.hasPassword ? ' · С паролем' : '';
  meta.textContent = `${room.players}/${room.maxPlayers} игроков${mode}${password}`;
  details.append(title, meta);

  const joinButton = document.createElement('button');
  joinButton.type = 'button';
  joinButton.className = 'game-btn-secondary gm-room-directory-join';
  joinButton.textContent = room.players >= room.maxPlayers ? 'Заполнена' : 'Войти';
  joinButton.disabled = room.players >= room.maxPlayers;
  joinButton.setAttribute('aria-label', `Присоединиться к комнате ${room.id}`);
  joinButton.addEventListener('click', () => onJoin(room));

  row.append(details, joinButton);
  return row;
}

export function mountRoomDirectory(
  container: HTMLElement,
  gameType: OnlineGameType,
  onJoin: RoomJoinHandler,
): () => void {
  const status = container.querySelector<HTMLElement>('.gm-room-directory-status');
  const list = container.querySelector<HTMLElement>('.gm-room-directory-list');
  const refreshButton = container.querySelector<HTMLButtonElement>('[data-room-refresh]');
  if (!status || !list || !refreshButton) {
    throw new Error('room_directory_markup_missing');
  }

  let disposed = false;
  let activeRequest: AbortController | null = null;
  const refresh = async () => {
    activeRequest?.abort();
    const controller = new AbortController();
    activeRequest = controller;
    refreshButton.disabled = true;
    status.textContent = 'Загружаем комнаты...';
    list.replaceChildren();

    try {
      const rooms = await fetchOpenRooms(gameType, controller.signal);
      if (disposed) return;

      if (rooms.length === 0) {
        status.textContent = 'Открытых комнат пока нет.';
        return;
      }

      status.textContent = `Найдено комнат: ${rooms.length}`;
      list.replaceChildren(...rooms.map((room) => createRoomRow(room, onJoin)));
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error('[RoomDirectory] Failed to load rooms:', error);
      if (!disposed) status.textContent = 'Не удалось загрузить список. Проверьте соединение и обновите.';
    } finally {
      if (activeRequest === controller) {
        activeRequest = null;
        if (!disposed) refreshButton.disabled = false;
      }
    }
  };

  const onRefresh = () => {
    void refresh();
  };
  refreshButton.addEventListener('click', onRefresh);
  void refresh();

  return () => {
    disposed = true;
    activeRequest?.abort();
    refreshButton.removeEventListener('click', onRefresh);
  };
}
