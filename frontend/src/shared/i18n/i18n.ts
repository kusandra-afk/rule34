/**
 * Interface localization (RU / EN).
 * 1:1 port of R34/static/js/i18n/i18n.js preserving r34_language storage key
 * and /api/app-language server sync.
 */

import type { Language } from '../types/index';
import { apiFetch } from '../services/backend';

const STORAGE_KEY = 'r34_language';
const SUPPORTED: readonly Language[] = ['ru', 'en'];

function getInitialLanguageSync(): Language {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isLanguage(stored)) return stored;
  } catch {
    // Private mode / unavailable storage
  }
  return 'en';
}

let currentLanguage: Language = getInitialLanguageSync();
let enDictionary: Record<string, string> | null = null;
let enLoadPromise: Promise<Record<string, string>> | null = null;
let dictionaryVersion = 0;
let initialized = false;
let initInFlight: Promise<Language> | null = null;
let observer: MutationObserver | null = null;
let observerStarted = false;
let serverLanguagePromise: Promise<Language | null> | null = null;

async function ensureEnDictionary(): Promise<Record<string, string>> {
  if (enDictionary) return enDictionary;
  if (!enLoadPromise) {
    enLoadPromise = import('./locales/en').then((mod) => {
      enDictionary = mod.EN;
      dictionaryVersion += 1;
      return mod.EN;
    });
  }
  return enLoadPromise;
}

const textOriginals = new Map<Text, string>();
const attrOriginals = new Map<Element, Record<string, string>>();

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT']);
const TRANSLATED_ATTRS = ['placeholder', 'title', 'aria-label', 'alt', 'value'] as const;

type PatternRule = [RegExp, (match: RegExpMatchArray) => string];

function isLanguage(value: unknown): value is Language {
  return value === 'ru' || value === 'en';
}

function normalize(value: string): string {
  return String(value).replace(/\s+/g, ' ').trim();
}

function hasCyrillic(value: string): boolean {
  return /[А-Яа-яЁё]/.test(value);
}

function englishDetail(value: string): string {
  return hasCyrillic(value) ? 'check the server for details' : value;
}

const PATTERNS: PatternRule[] = [
  [/^(\d+)\/(\d+) игроков(?: · (Совместно|Гонка))?(?: · С паролем)?$/, (m) => {
    const mode = m[3] ? ` · ${m[3] === 'Совместно' ? 'Co-op' : 'Race'}` : '';
    const password = m[0].includes('С паролем') ? ' · Password protected' : '';
    return `${m[1]}/${m[2]} players${mode}${password}`;
  }],
  [/^Присоединиться к комнате (.+)$/, (m) => `Join room ${m[1]}`],
  [/^Найдено комнат: (\d+)$/, (m) => `Rooms found: ${m[1]}`],
  [/^(.+) \(из тегов поста\)$/, (m) => `${m[1]} (from post tags)`],
  [/^Подключение есть, но не удалось загрузить данные \(избранное: HTTP (\d+), пазлы: HTTP (\d+)\)\.$/, (m) => `Connected, but data could not be loaded (favorites: HTTP ${m[1]}, puzzles: HTTP ${m[2]}).`],
  [/^Подключение есть, но синхронизация данных не прошла: (.+)$/, (m) => `Connected, but data sync failed: ${m[1] === 'неверный ответ API' ? 'invalid API response' : englishDetail(m[1])}`],
  [/^✓ Синхронизация активна\. Избранное: (\d+), пазлы: (\d+)\.(.*)$/, (m) => {
    const detail = m[3].replace(' Избранное и пазлы доступны для чтения.', ' Favorites and puzzles are available to read.');
    const safeDetail = hasCyrillic(detail) ? ' The server returned a localized message.' : detail;
    return `✓ Sync is active. Favorites: ${m[1]}, puzzles: ${m[2]}.${safeDetail}`;
  }],
  [/^Подключение есть, но не удалось проверить загрузку: (.+)$/, (m) => `Connected, but data loading could not be checked: ${englishDetail(m[1])}`],
  [/^⚠ Соединение есть, но переключатель выключен\.(.*)$/, (m) => {
    const detail = m[1].replace(' Избранное и пазлы доступны для чтения.', ' Favorites and puzzles are available to read.');
    const safeDetail = hasCyrillic(detail) ? ' The server returned a localized message.' : detail;
    return `⚠ Connection is available, but sync is off.${safeDetail}`;
  }],
  [/^Настройки сохранены, но проверка БД не пройдена: (.+)$/, (m) => `Settings were saved, but the database check failed: ${m[1] === 'проверьте параметры' ? 'check your settings' : englishDetail(m[1])}`],
  [/^Не удалось проверить настройки: (.+)$/, (m) => `Could not verify settings: ${englishDetail(m[1])}`],
  [/^Сеть: (.+)$/, (m) => `Network: ${englishDetail(m[1])}`],
  [/^Найдено ([\d\s.,]+) публикаци[йия] • Страница (\d+) из (\d+)$/, (m) => `Found ${m[1]} posts • Page ${m[2]} of ${m[3]}`],
  [/^([\d.,\s]+[KMkm]?)\s+результат(?:ов|а)?$/, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'result' : 'results'}`],
  [/^Всего постов в избранном: (\d+)$/, (m) => `Total favorites: ${m[1]}`],
  [/^Собрано всей командой: (\d+)$/, (m) => `Collected by the team: ${m[1]}`],
  [/^Теги: (\d+)$/, (m) => `Tags: ${m[1]}`],
  [/^Показать все теги \(\+(\d+)\)$/, (m) => `Show all tags (+${m[1]})`],
  [/^Раунд (\d+) · До победы: (\d+)$/, (m) => `Round ${m[1]} · To win: ${m[2]}`],
  [/^Победитель: (.+)$/, (m) => `Winner: ${m[1]}`],
  [/^Участники \((\d+)\)$/, (m) => `Players (${m[1]})`],
  [/^Решено пазлов: (\d+)$/, (m) => `Puzzles solved: ${m[1]}`],
  [/^Загрузка (\d+)%$/, (m) => `Loading ${m[1]}%`],
  [/^(\d+) деталей \((\d+)x(\d+)\)$/, (m) => `${m[1]} pieces (${m[2]}x${m[3]})`],
  [/^(\d+) деталь \((\d+)x(\d+)\)$/, (m) => `${m[1]} piece (${m[2]}x${m[3]})`],
  [/^(\d+) деталей$/, (m) => `${m[1]} pieces`],
  [/^(\d+) деталь$/, (m) => `${m[1]} piece`],
  [/^(\d+) столб\.$/, (m) => `${m[1]} cols`],
  [/^(\d+) подряд$/, (m) => `${m[1]} in a row`],
  [/^(\d+):(\d+) \((\d+)х\)$/, (m) => `${m[1]}:${m[2]} (${m[3]} moves)`],
  [/^(\d+)x(\d+) \((\d+) дет\.\)$/, (m) => `${m[1]}x${m[2]} (${m[3]} pcs)`],
  [/^(\d+) вариант(?:а|ов|\(ов\))?$/, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'variant' : 'variants'}`],
  [/^(Рекорд|Опубликовано|Теги|Карточек|Отрисовано|Видео|Предзагрузка|Загрузка): (.+)$/, (m) => {
    const labels: Record<string, string> = {
      'Рекорд': 'Record',
      'Опубликовано': 'Published',
      'Теги': 'Tags',
      'Карточек': 'Cards',
      'Отрисовано': 'Rendered',
      'Видео': 'Videos',
      'Предзагрузка': 'Preload',
      'Загрузка': 'Loading',
    };
    return `${labels[m[1]]}: ${m[2]}`;
  }],
  [/^Рекорд: (.*)$/, (m) => `Record: ${m[1]}`],
  [/^Загрузка: (.+)$/, (m) => `Loading: ${m[1]}`],
  [/^Загрузка #(.+)\.\.\.$/, (m) => `Loading #${m[1]}...`],
  [/^Очищено \((.+)\)$/, (m) => `Cleared (${m[1]})`],
  [/^Всего постов в избранном: (.+)$/, (m) => `Total favorites: ${m[1]}`],
  [/^Собрано всей командой: (.+)$/, (m) => `Collected by the team: ${m[1]}`],
  [/^Раунд (\d+) · До победы:$/, (m) => `Round ${m[1]} · To win:`],
  [/^Раунд (\d+) &middot; До победы:$/, (m) => `Round ${m[1]} · To win:`],
  [/^Комната ([\w-]+)$/, (m) => `Room ${m[1]}`],
  [/^При такой ширине экрана отображается не больше (\d+) колонок$/, (m) => `At this window width no more than ${m[1]} columns fit`],
  [/^Ваш экран слишком мал для (\d+) колонок — сейчас доступно максимум (\d+)$/, (m) => `Your screen is too small for ${m[1]} columns — the maximum is ${m[2]}`],
  [/^Нажмите на поиск (.+) для загрузки медиа$/, (m) => `Tap search ${m[1]} to load media`],
  [/^Safe Screen • Нажмите (.+) или Esc, чтобы выйти$/, (m) => `Safe Screen • Press ${m[1]} or Esc to exit`],
  [/^Верно! У (.+) (больше|меньше)$/, (m) => `Correct! ${m[1]} has ${m[2] === 'больше' ? 'more' : 'less'}`],
  [/^Мимо! У (.+) (больше|меньше)$/, (m) => `Missed! ${m[1]} has ${m[2] === 'больше' ? 'more' : 'less'}`],
  [/^Серия оборвалась на (.+)$/, (m) => `Streak ended at ${m[1]}`],
  [/^Игрок "(.+)" (вошёл|вошел) в лобби$/, (m) => `Player "${m[1]}" joined the lobby`],
  [/^Игрок (.+) (вошёл|вошел) в лобби$/, (m) => `Player ${m[1]} joined the lobby`],
  [/^Игрок "(.+)" покинул лобби$/, (m) => `Player "${m[1]}" left the lobby`],
  [/^Игрок (.+) покинул лобби$/, (m) => `Player ${m[1]} left the lobby`],
  [/^Игрок "(.+)" (подключился к игре|вышел из игры)$/, (m) => `Player "${m[1]}" ${m[2] === 'подключился к игре' ? 'joined the game' : 'left the game'}`],
  [/^Игрок "(.+)" сдался \(автосбор\)$/, (m) => `Player "${m[1]}" gave up (auto-solve)`],
  [/^Игрок "(.+)" первым собрал пазл!$/, (m) => `Player "${m[1]}" finished the puzzle first!`],
  [/^Игрок (.+) хочет (.+) пазл\. Вы согласны\?$/, (m) => {
    const action = /ПЕРЕЗАПУСТИТЬ|перезапуск/.test(m[2]) ? 'restart' : 'auto-solve';
    return `Player ${m[1]} wants to ${action} the puzzle. Do you agree?`;
  }],
  [/^ПОБЕДА! Вы первым собрали пазл за (.+)!$/, (m) => `VICTORY! You finished the puzzle first in ${m[1]}!`],
  [/^Игра началась! Режим: (.+)$/, (m) => `Game started! Mode: ${m[1] === 'Совместный сбор' ? 'team build' : 'speed race'}`],
  [/^Запрос на (.+)\.\.\.$/, (m) => `Request: ${m[1] === 'перезапуск' ? 'restart' : 'auto-solve'}...`],
  [/^⌛ Запрос на (.+) отправлен команде\.\.\.$/, (m) => `⌛ Sent to the team: ${m[1] === 'перезапуск' ? 'restart' : 'auto-solve'}...`],
  [/^Действие (.+) одобрено (всеми|командой)!$/, (m) => `Approved: ${m[1] === 'перезапуск' ? 'restart' : 'auto-solve'}!`],
  [/^Уже идет голосование за (.+)$/, (m) => `A vote is already running for ${m[1] === 'перезапуск' ? 'restart' : 'auto-solve'}`],
  [/^Комната (.+) закрыта\. Соединение отключено\.$/, (m) => `Room ${m[1]} closed. Connection closed.`],
  [/^Вы покинули комнату (.+)\. Соединение отключено\.$/, (m) => `You left room ${m[1]}. Connection closed.`],
  [/^Подключаемся к комнате (.+)\.\.\.$/, (m) => `Connecting to room ${m[1]}...`],
  [/^ID пазла (\d+) скопирован!$/, (m) => `Puzzle ID ${m[1]} copied!`],
  [/^🏁 Гонка на скорость \((.+)\)$/, (m) => `🏁 Speed race (${m[1]})`],
  [/^🤝 Совместная сборка \((.+)\)$/, (m) => `🤝 Team build (${m[1]})`],
  [/^Собрано всей командой: (\d+) \/ (\d+) \((\d+)%\)$/, (m) => `Collected by the team: ${m[1]} / ${m[2]} (${m[3]}%)`],
  [/^Вы собрали пазл \((\d+) дет\.\) за (.+)$/, (m) => `You solved the puzzle (${m[1]} pcs) in ${m[2]}`],
  [/^Вы собрали пазл \((\d+) дет\.\) за$/, (m) => `You solved the puzzle (${m[1]} pcs) in`],
  [/^Ждём готовности (\d+)\/(\d+)$/, (m) => `Waiting for players: ${m[1]}/${m[2]} ready`],
  [/^Есть незакрытая комната ([A-Z0-9]+)$/, (m) => `You have an open room ${m[1]}`],
  [/^Комната ([A-Z0-9]+) переоткрывается с тем же кодом\.$/, (m) => `Room ${m[1]} is reopening with the same code`],
  [/^Комната ([A-Z0-9]+) восстановлена после перезагрузки\.$/, (m) => `Room ${m[1]} restored after reload`],
  [/^Соединение: через релей \(TURN\)$/, () => 'Connection: via relay (TURN)'],
  [/^Соединение: напрямую \(P2P\)$/, () => 'Connection: direct (P2P)'],
  [/^(\d+) из (\d+) деталей уже на месте$/, (m) => `${m[1]} of ${m[2]} pieces already placed`],
  [/^Недопустимый тип файла \((.+)\)\. Разрешены только изображения и видео\.$/, (m) => `Unsupported file type (${m[1] === 'без расширения' ? 'no extension' : m[1]}). Only images and videos are allowed.`],
  [/^(\d+) ход(?:а|ов)?$/, (m) => `${m[1]} ${Number(m[1]) === 1 ? 'move' : 'moves'}`],
  [/^Игрок "(.+)" отключился$/, (m) => `Player "${m[1]}" disconnected`],
  [/^Игрок (.+) отключился \(соединение закрыто\)$/, (m) => `Player ${m[1]} disconnected (connection closed)`],
  [/^Игрок (.+) отключился$/, (m) => `Player ${m[1]} disconnected`],
  [/^Создана комната (.+)\. Режим хоста\.$/, (m) => `Room ${m[1]} created. Host mode.`],
  [/^Код ответа (\d+) (.+)$/, (m) => `Response code ${m[1]} ${m[2]}`],
  [/^(.+) • (\d+) ход(?:а|ов)?$/, (m) => `${m[1]} • ${m[2]} ${Number(m[2]) === 1 ? 'move' : 'moves'}`],
  [/^(\d+)% \((\d+) ходов\)$/, (m) => `${m[1]}% (${m[2]} moves)`],
  [/^(\d+) мин\. назад$/, (m) => `${m[1]} min ago`],
  [/^(\d+) ч\. назад$/, (m) => `${m[1]} h ago`],
  [/^(\d+) дн\. назад$/, (m) => `${m[1]} d ago`],
  [/^(\d+) дет\.$/, (m) => `${m[1]} pcs`],
  [/^Поле ввода\.\.\.$/, () => 'Input field...'],
  [/^(\d+)с$/, (m) => `${m[1]}s`],
  [/^(\d+)м$/, (m) => `${m[1]}m`],
  [/^Выбрано: (\d+)$/, (m) => `Selected: ${m[1]}`],
  [/^Удалить \((\d+)\)$/, (m) => `Delete (${m[1]})`],
  [/^Восстановить \((\d+)\)$/, (m) => `Restore (${m[1]})`],
  [/^Страница (\d+)$/, (m) => `Page ${m[1]}`],
  [/^Ошибка загрузки избранного: (.+)$/, (m) => `Failed to load favorites: ${m[1]}`],
  [/^Загружено: (\d+)$/, (m) => `Uploaded: ${m[1]}`],
  [/^([\d.]+)\s*\/\s*([\d.]+)\s*МБ$/, (m) => `${m[1]} / ${m[2]} MB`],
  [/^(--[A-Za-z0-9_-]+) палитра$/, (m) => `${m[1]} color picker`],
  [/^(--[A-Za-z0-9_-]+) прозрачность$/, (m) => `${m[1]} opacity`],
  [/^(--[A-Za-z0-9_-]+) ползунок$/, (m) => `${m[1]} slider`],
  [/^Пост #(.+)$/, (m) => `Post #${m[1]}`],
  [/^(Видео|Изображение) · (\d+) × (\d+)$/, (m) => `${m[1] === 'Видео' ? 'Video' : 'Image'} · ${m[2]} × ${m[3]}`],
  [/^Больше \/ Меньше · До (\d+|\?) очков$/, (m) => `Higher / Lower · First to ${m[1]} pts`],
  [/^Победил (.+)$/, (m) => `${m[1]} won`],
  [/^До (\d+|\?)$/, (m) => `First to ${m[1]}`],
  [/^Доступна версия (.+)$/, (m) => `Version ${m[1]} available`],
  [/^Новая версия: (.+?)(?: \(([\d.]+) МБ\))?\. Приложение скачает файл и откроет установщик\. Настройки и вход сохранятся\.$/, (m) => `New version: ${m[1]}${m[2] ? ` (${m[2]} MB)` : ''}. The app will download the file and open the installer. Settings and sign-in will remain.`],
  [/^Скачивание… (\d+)%$/, (m) => `Downloading… ${m[1]}%`],
  [/^Заменить текущий список исключенных тегов \((\d+)\) на список из файла \((\d+)\)\?$/, (m) => `Replace the current excluded tags list (${m[1]}) with the list from the file (${m[2]})?`],
  [/^Импортировано исключенных тегов: (\d+)$/, (m) => `Imported excluded tags: ${m[1]}`],
  [/^Заменить текущие CSS-токены экспертного редактора \((\d+)\) на токены из файла \((\d+)\)\?$/, (m) => `Replace current expert editor CSS tokens (${m[1]}) with tokens from the file (${m[2]})?`],
  [/^Импортировано CSS-токенов: (\d+)$/, (m) => `Imported CSS tokens: ${m[1]}`],
  [/^Что нового в (.+)$/, (m) => `What's new in ${m[1]}`],
  [/^\[PeerJS\] Ошибка: (.+)$/, (m) => `[PeerJS] Error: ${m[1]}`],
  [/^\[PeerJS\] Входящее соединение от (.+)\.\.\.$/, (m) => `[PeerJS] Incoming connection from ${m[1]}...`],
  [/^\[PeerJS\] Соединение с (.+) закрыто$/, (m) => `[PeerJS] Connection with ${m[1]} closed`],
  [/^Отправить эмоцию (.+)$/, (m) => `Send emote ${m[1]}`],
  [/^\((\d+) ходов\)$/, (m) => `(${m[1]} ${Number(m[1]) === 1 ? 'move' : 'moves'})`],
  [/^Подключение к комнате (.+)\.\.\.$/, (m) => `Connecting to room ${m[1]}...`],
  [/^В последнем релизе нет файла APK\.$/, () => 'No APK file found in the latest release.'],
  [/^Не удалось проверить обновления\.$/, () => 'Could not check for updates.'],
  [/^Ссылка обновления не разрешена\.$/, () => 'Update URL is not allowed.'],
  [/^Ошибка загрузки: (.+)$/, (m) => `Download error: ${m[1]}`],
  [/^Скачался пустой файл\. Попробуйте ещё раз\.$/, () => 'Downloaded file is empty. Please try again.'],
  [/^Файл обновления повреждён\. Попробуйте ещё раз\.$/, () => 'The update file is corrupted. Please try again.'],
  [/^Файл принадлежит другому приложению\.$/, () => 'The file belongs to a different application.'],
  [/^В релизе нет версии новее установленной\.$/, () => 'No version newer than the installed one was found in the release.'],
  [/^✅ JSON распознан \((\d+) URL\)\. Нажмите «Проверить и сохранить TURN»\.$/, (m) => `✅ JSON parsed (${m[1]} URLs). Click "Verify and save TURN".`],
  [/^✅ JSON распознан \((\d+) URL\)\. Временный ключ действует ~(\d+) мин — нажмите «Проверить и сохранить TURN»\.$/, (m) => `✅ JSON parsed (${m[1]} URLs). Temporary credentials expire in ~${m[2]} min — click "Verify and save TURN".`],
  [/^✅ TURN-сервер проверен и сохранён \(временный ключ ~(\d+) мин\)\.$/, (m) => `✅ TURN server verified and saved (temporary key ~${m[1]} min).`],
];

function translateString(text: string): string | null {
  if (!text || !hasCyrillic(text)) return null;
  const key = normalize(text);
  if (!key) return null;

  const direct = enDictionary ? enDictionary[key] : undefined;
  if (direct) return direct;

  for (const [re, make] of PATTERNS) {
    const match = key.match(re);
    if (match) return make(match);
  }
  return null;
}

function withOriginalSpacing(original: string, translated: string): string {
  const lead = (original.match(/^\s*/) || [''])[0];
  const trail = (original.match(/\s*$/) || [''])[0];
  return lead + translated + trail;
}

function translateTextNode(node: Text): void {
  const parent = node.parentNode as Element | null;
  if (parent && parent.tagName && SKIP_TAGS.has(parent.tagName)) return;

  if (!textOriginals.has(node)) {
    const original = node.nodeValue;
    if (!original || !hasCyrillic(original)) return;
    const translated = translateString(original);
    if (translated === null) return;
    textOriginals.set(node, original);
    node.nodeValue = withOriginalSpacing(original, translated);
    return;
  }

  let original = textOriginals.get(node)!;
  if (currentLanguage === 'en') {
    const currentVal = node.nodeValue;
    if (currentVal && hasCyrillic(currentVal) && currentVal !== original) {
      const fresh = translateString(currentVal);
      if (fresh !== null) {
        original = currentVal;
        textOriginals.set(node, currentVal);
      }
    }
    const translated = translateString(original);
    if (translated === null) return;
    const value = withOriginalSpacing(original, translated);
    if (node.nodeValue !== value) node.nodeValue = value;
  } else if (node.nodeValue !== original) {
    node.nodeValue = original;
  }
}

function translateAttributes(el: Element): void {
  if (!el.getAttributeNames) return;
  let stored = attrOriginals.get(el);
  for (const attr of TRANSLATED_ATTRS) {
    const value = el.getAttribute(attr);
    if (value === null || (!hasCyrillic(value) && !(stored && stored[attr]))) continue;
    if (!stored) {
      stored = {};
      attrOriginals.set(el, stored);
    }
    if (!(attr in stored)) {
      if (!hasCyrillic(value)) continue;
      const translated = translateString(value);
      if (translated === null) continue;
      stored[attr] = value;
      if (currentLanguage === 'en' && value !== translated) el.setAttribute(attr, translated);
    } else if (currentLanguage === 'en') {
      if (hasCyrillic(value) && value !== stored[attr]) {
        const fresh = translateString(value);
        if (fresh !== null) stored[attr] = value;
      }
      const translated = translateString(stored[attr]);
      if (translated !== null && value !== translated) el.setAttribute(attr, translated);
    } else if (value !== stored[attr]) {
      el.setAttribute(attr, stored[attr]);
    }
  }
}

export function applyLanguage(root: Node | null = document.body): void {
  if (!root) return;

  if (root.nodeType === Node.TEXT_NODE) {
    translateTextNode(root as Text);
    return;
  }

  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return;

  if (root.nodeType === Node.ELEMENT_NODE) {
    const el = root as Element;
    if (SKIP_TAGS.has(el.tagName)) return;
    translateAttributes(el);
  }

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let node = walker.nextNode();
  while (node) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as Element;
      if (SKIP_TAGS.has(el.tagName)) {
        node = walker.nextSibling();
        continue;
      }
      translateAttributes(el);
    } else {
      translateTextNode(node as Text);
    }
    node = walker.nextNode();
  }
}

let pendingNodes: Set<Node> | null = null;
let pendingFrame = 0;

function flushPending(): void {
  pendingFrame = 0;
  const nodes = pendingNodes;
  pendingNodes = null;
  if (!nodes || currentLanguage !== 'en') return;
  for (const node of nodes) {
    if (!node.isConnected) continue;
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as Element;
      if (!SKIP_TAGS.has(el.tagName)) applyLanguage(el);
    } else if (node.nodeType === Node.TEXT_NODE) {
      translateTextNode(node as Text);
    }
  }
}

function queueNode(node: Node): void {
  if (!pendingNodes) pendingNodes = new Set();
  pendingNodes.add(node);
  if (!pendingFrame) pendingFrame = window.setTimeout(flushPending, 0);
}

function startObserver(): void {
  if (observerStarted || !document.body) return;
  observerStarted = true;
  observer = new MutationObserver((mutations) => {
    if (currentLanguage !== 'en') return;
    for (const mutation of mutations) {
      if (mutation.type === 'characterData' || mutation.type === 'attributes') {
        queueNode(mutation.target);
        continue;
      }
      for (const added of mutation.addedNodes) {
        if (added.nodeType === Node.ELEMENT_NODE || added.nodeType === Node.TEXT_NODE) {
          queueNode(added);
        }
      }
    }
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...TRANSLATED_ATTRS],
  });
}

export function getLanguage(): Language {
  return currentLanguage;
}

export function getDictionaryVersion(): number {
  return dictionaryVersion;
}

export function localeTag(): string {
  return currentLanguage === 'ru' ? 'ru-RU' : 'en-US';
}

export function t(text: string, vars?: Record<string, string | number>): string {
  let out = text;
  if (currentLanguage === 'en') {
    const translated = translateString(text);
    if (translated !== null) out = translated;
  }
  if (vars) {
    for (const [key, value] of Object.entries(vars)) {
      out = out.replaceAll(`{${key}}`, String(value));
    }
  }
  return out;
}

async function persistLanguage(lang: Language, notifyServer = true): Promise<void> {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // Private mode
  }
  if (notifyServer) {
    try {
      await apiFetch('/api/app-language', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lang }),
      });
    } catch {
      // Server may be offline; choice stays local
    }
  }
}

export async function setLanguage(
  lang: Language,
  options: { notifyServer?: boolean } = {}
): Promise<Language> {
  if (!SUPPORTED.includes(lang)) return currentLanguage;
  if (lang === 'en' && !enDictionary) {
    await ensureEnDictionary();
  }
  if (lang === currentLanguage) {
    if (lang === 'en') {
      applyLanguage(document.body);
      startObserver();
    }
    await persistLanguage(lang, options.notifyServer !== false);
    document.dispatchEvent(
      new CustomEvent('r34:language-changed', { detail: { lang, dictVersion: dictionaryVersion } })
    );
    return currentLanguage;
  }

  currentLanguage = lang;
  document.documentElement.lang = lang;

  applyLanguage(document.body);
  if (lang === 'en') startObserver();

  await persistLanguage(lang, options.notifyServer !== false);
  document.dispatchEvent(
    new CustomEvent('r34:language-changed', { detail: { lang, dictVersion: dictionaryVersion } })
  );
  return currentLanguage;
}

export async function initI18n(): Promise<Language> {
  if (initialized) {
    if (currentLanguage === 'en' && !enDictionary) {
      await ensureEnDictionary();
      applyLanguage(document.body);
      document.dispatchEvent(
        new CustomEvent('r34:language-changed', { detail: { lang: currentLanguage, dictVersion: dictionaryVersion } })
      );
    }
    return currentLanguage;
  }
  if (initInFlight) return initInFlight;

  initInFlight = (async () => {
    let lang: string | null = null;
    try {
      lang = localStorage.getItem(STORAGE_KEY);
    } catch {
      lang = null;
    }

    if (!isLanguage(lang)) {
      if (!serverLanguagePromise) {
        serverLanguagePromise = apiFetch('/api/app-language')
          .then(async (response) => {
            if (!response.ok) return null;
            const data = (await response.json()) as { lang?: unknown };
            return isLanguage(data.lang) ? data.lang : null;
          })
          .catch(() => null);
      }
      const serverLang = await serverLanguagePromise;
      if (isLanguage(serverLang)) lang = serverLang;
    }

    const resolvedLang: Language = isLanguage(lang) ? lang : 'en';
    if (resolvedLang === 'en') {
      await ensureEnDictionary();
    }

    currentLanguage = resolvedLang;
    initialized = true;
    document.documentElement.lang = currentLanguage;

    if (currentLanguage === 'en') {
      applyLanguage(document.body);
      startObserver();
    } else if (textOriginals.size > 0 || attrOriginals.size > 0) {
      applyLanguage(document.body);
    }
    document.dispatchEvent(
      new CustomEvent('r34:language-changed', {
        detail: { lang: currentLanguage, dictVersion: dictionaryVersion },
      })
    );
    return currentLanguage;
  })().finally(() => {
    initInFlight = null;
  });

  return initInFlight;
}

function stopI18nObserver(): void {
  if (observer) {
    observer.disconnect();
    observer = null;
    observerStarted = false;
  }
}
