/**
 * Android hardware/gesture Back button handling.
 *
 * The Android shell calls window.r34HandleBack() from onBackPressed().
 * The handler steps up one UI level per press:
 *   - open dialogs/viewers/layers close first;
 *   - game lobbies and games return to their setup/menu;
 *   - Favorites returns to the main gallery;
 *   - on the main gallery it returns "exit" so Android can ask for a
 *     second press (double-back to close the app).
 */

import { getSafeScreen } from '../../shared/state/safeScreenState';

function click(selector: string): boolean {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) return false;
    if (el instanceof HTMLButtonElement && el.disabled) return false;
    el.click();
    return true;
}

function clickAny(rootSelector: string, selectors: string[]): boolean {
    if (!document.querySelector(rootSelector)) return false;
    for (const selector of selectors) {
        if (click(`${rootSelector} ${selector}`)) return true;
    }
    return false;
}

function isFavoritesMode(): boolean {
    const desktop = document.getElementById('modeProfileBtn');
    if (desktop) return desktop.classList.contains('active');
    const mobile = document.getElementById('mobileNavFavorites');
    return Boolean(mobile && mobile.classList.contains('active'));
}

type BackStep = () => boolean;

const STEPS: BackStep[] = [
    // Safe Screen overlay (escape-like behavior)
    () => {
        const safeScreen = getSafeScreen();
        if (!safeScreen || !safeScreen.isActive) return false;
        safeScreen.close?.();
        return true;
    },

    // Confirm dialog is always on top of other modals
    () => click('#confirm-modal.open #confirm-modal-cancel'),

    // Guess art viewer
    () => click('#guess-art-viewer .guess-viewer-close'),

    // Gallery fullscreen: info drawer first, then viewer itself
    () => click('.fullscreen-info-drawer.open .fullscreen-info-close'),
    () => click('.media-fullscreen-container .fullscreen-close-btn'),

    // Puzzle nested modals (lightbox -> stats -> library)
    () => click('.puzzle-lightbox-overlay #puzzle-lb-close'),
    () => click('.puzzle-stats-modal-overlay.open .puzzle-stats-close-btn'),
    () => click('.puzzle-lib-modal-overlay.open #puzzle-lib-close'),

    // Main modals
    () => click('#whats-new-modal.open #whatsNewCloseBtn'),
    () => click('#tutorial-modal.open #tutorialCloseBtn'),
    () => click('#settings-modal.open #settings-close-btn'),

    // Game instructions modal (opened from game choice)
    () => click('.instr-modal-overlay:not([data-closing="1"]) #closeInstrBtn'),

    // Game selection modal
    () => click('#game-choice-modal:not([data-closing="1"]) #closeGameChoiceBtn'),

    // Guess online: lobby -> setup, setup -> close
    () =>
        clickAny('#guess-online-modal', [
            '#gzSyncCancelBtn',
            '#gzLeaveRoomBtn',
            '#gzOverMenuBtn',
            '#gzRoundCloseBtn',
            '#gzWaitCloseBtn',
            '#gzOverCloseBtn',
            '#gzCloseBtn',
            '#gzBackBtn',
        ]),

    // Puzzle online: lobby -> setup, setup -> close
    () =>
        clickAny('#puzzle-online-modal', [
            '#pzCancelSyncBtn',
            '#pzLeaveRoomBtn',
            '#pzSetupCloseBtn',
            '#pzFinishOnlineBtn',
            '#pzOnlineCloseBtn',
        ]),

    // Guess solo game (error/round/result states)
    () =>
        clickAny('#guess-game-modal', [
            '#guessBackBtn',
            '#guessCloseBtn',
            '#guessMenuBtn',
            '#guessCloseBtn2',
        ]),

    // Puzzle board (solo and online). Online lobby modal was handled above.
    () => click('.puzzle-overlay .puzzle-close'),

    // Game-specific mode menus: back button returns to game choice
    () => click('#guess-mode-modal #guessModeBackBtn'),
    () => click('#puzzle-mode-menu-modal #pzMenuBackBtn'),

    // Gallery item inspector
    () => click('.r34-grid-inspector.is-open .r34-inspector-close'),

    // Favorites -> main gallery
    () => {
        if (!isFavoritesMode()) return false;
        return click('#modeGalleryBtn');
    },
];

function handleBack(): 'handled' | 'exit' {
    for (const step of STEPS) {
        try {
            if (step()) return 'handled';
        } catch {
            // A broken layer must not block the next one.
        }
    }
    return 'exit';
}

export function initBackHandler(): () => void {
    const host = window as unknown as { r34HandleBack?: () => string };
    host.r34HandleBack = handleBack;
    return () => {
        if (host.r34HandleBack === handleBack) {
            delete host.r34HandleBack;
        }
    };
}
