import { showToast } from '../../../shared/utils/toast';
import { t } from '../../../shared/i18n/i18n';

type WatchChromeRole = 'host' | 'viewer' | null;

const VIEWER_LOCKED_BUTTONS = [
    '#modeGalleryBtn',
    '#modeProfileBtn',
    '#scrollToTopBtn',
    '#mobileNavGallery',
    '#mobileNavFavorites',
];

const GAMES_BUTTON_IDS = new Set(['openGamesBtn', 'mobileNavGames']);
const SESSION_LOCKED_BUTTONS = ['#openGamesBtn', '#mobileNavGames'];

// Settings that change the feed, filters, grid layout or playback timing.
// The host controls all of these, so they are locked for the viewer only.
const LOCKED_SETTINGS = [
    '#settingsScrollModeSelect',
    '#settingsSortSelect',
    '#settingsLikesGroup',
    '#settingsCombineRandomLikesGroup',
    '#settingsOnlyGifsCheckbox',
    '#settingsMinDurationEnabledCheckbox',
    '#settingsMinDurationContainer',
    '#settingsLongImageCheckbox',
    '#settingsColumnsGroup',
    '#settingsGapInput',
    '#settingsGapManual',
    '#settingsColWidthInput',
    '#settingsColWidthManual',
    '#settingsForcedWidth',
    '#settingsForcedHeight',
    '#settingsVideoLoopCheckbox',
    '#settingsAutoSlideCheckbox',
    '#settingsAutoVideoSlideCheckbox',
    '#settingsAutoSlideInterval',
];

const BUTTON_CLASS = 'watch-lock-btn';
const BLOCK_CLASS = 'watch-lock-block';
const MINI_CLASS = 'watch-lock-mini';

type Disableable = HTMLInputElement | HTMLSelectElement;

let currentRole: WatchChromeRole = null;
let clickHandler: ((event: MouseEvent) => void) | null = null;
let disabledSnapshot: Array<{ el: Disableable; wasDisabled: boolean }> = [];
let markedBlocks: HTMLElement[] = [];
let markedButtons: Array<{ el: HTMLElement; prevTitle: string | null }> = [];

function notifySettingsLocked(): void {
    showToast(t('Во время совместного просмотра эта настройка недоступна'), 'info');
}

function notifyGamesLocked(): void {
    showToast(t('Во время совместного просмотра игры недоступны'), 'info');
}

function notifyViewerLocked(): void {
    showToast(t('В совместном просмотре это недоступно: управляет организатор'), 'info');
}

function lockFormControls(root: HTMLElement): void {
    const controls: Disableable[] = [];
    if (root instanceof HTMLInputElement || root instanceof HTMLSelectElement) controls.push(root);
    root.querySelectorAll<Disableable>('input, select').forEach((el) => controls.push(el));
    controls.forEach((el) => {
        disabledSnapshot.push({ el, wasDisabled: el.disabled });
        el.disabled = true;
    });
}

function lockBlock(el: HTMLElement, kind: 'settings' | 'search'): void {
    if (el.classList.contains(BLOCK_CLASS)) return;
    el.classList.add(BLOCK_CLASS);
    el.dataset.watchLockKind = kind;
    if (el.id === 'searchMiniBarWrap') el.classList.add(MINI_CLASS);
    markedBlocks.push(el);
    lockFormControls(el);
}

function lockSettingsElement(el: HTMLElement): void {
    const option = el.closest<HTMLElement>('.settings-option') || el;
    lockBlock(option, 'settings');
}

function lockButtons(selectors: string[]): void {
    selectors.forEach((selector) => {
        document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
            if (el.classList.contains(BUTTON_CLASS)) return;
            el.classList.add(BUTTON_CLASS);
            el.setAttribute('aria-disabled', 'true');
            markedButtons.push({ el, prevTitle: el.getAttribute('title') });
            el.title = t('Недоступно в совместном просмотре');
        });
    });
}

function unlockAll(): void {
    if (clickHandler) {
        document.removeEventListener('click', clickHandler, true);
        clickHandler = null;
    }
    markedButtons.forEach(({ el, prevTitle }) => {
        el.classList.remove(BUTTON_CLASS);
        el.removeAttribute('aria-disabled');
        if (prevTitle) el.title = prevTitle;
        else el.removeAttribute('title');
    });
    markedButtons = [];
    markedBlocks.forEach((el) => {
        el.classList.remove(BLOCK_CLASS, MINI_CLASS);
        delete el.dataset.watchLockKind;
    });
    markedBlocks = [];
    disabledSnapshot.forEach(({ el, wasDisabled }) => {
        el.disabled = wasDisabled;
    });
    disabledSnapshot = [];
}

export function setWatchSessionChromeLocked(role: WatchChromeRole): void {
    if (role === currentRole) return;
    unlockAll();
    currentRole = role;
    document.body.classList.toggle('watch-session-active', role !== null);
    if (!role) return;

    lockButtons(role === 'viewer' ? [...SESSION_LOCKED_BUTTONS, ...VIEWER_LOCKED_BUTTONS] : SESSION_LOCKED_BUTTONS);
    if (role === 'viewer') {
        LOCKED_SETTINGS.forEach((selector) => {
            document.querySelectorAll<HTMLElement>(selector).forEach(lockSettingsElement);
        });
        document.querySelectorAll<HTMLElement>('.r34-search-block, #searchMiniBarWrap').forEach((el) => {
            lockBlock(el, 'search');
        });
    }

    clickHandler = (event: MouseEvent) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        if (target.closest('.info-btn')) return;
        if (target.closest('.r34-mini-action')) return;
        const lockedButton = target.closest<HTMLElement>(`.${BUTTON_CLASS}`);
        if (lockedButton) {
            event.preventDefault();
            event.stopPropagation();
            if (GAMES_BUTTON_IDS.has(lockedButton.id)) notifyGamesLocked();
            else notifyViewerLocked();
            return;
        }
        const block = target.closest<HTMLElement>(`.${BLOCK_CLASS}`);
        if (!block) return;
        event.preventDefault();
        event.stopPropagation();
        if (block.dataset.watchLockKind === 'search') notifyViewerLocked();
        else notifySettingsLocked();
    };
    document.addEventListener('click', clickHandler, true);
}
