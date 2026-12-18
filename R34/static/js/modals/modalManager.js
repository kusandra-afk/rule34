import { appRefs } from '../state/refs.js';
import { rememberScrollAt, restoreScroll } from '../scrollState.js?v=2.5.6';
/**
 * Unified Accessible Modal & Focus-Trap Manager
 * Handles modal stacking, scroll-lock, Escape dismissal, backdrop click,
 * Tab focus trapping, and focus restoration across all application dialogs.
 */

const FOCUSABLE_SELECTOR = [
    'a[href]',
    'button:not([disabled]):not([aria-hidden="true"])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
    '[contenteditable="true"]'
].join(', ');

const EXTERNAL_MODAL_SELECTOR = [
    '#settings-modal.open',
    '#tutorial-modal.open',
    '#whats-new-modal.open',
    '#confirm-modal.open',
    '#game-choice-modal:not([data-closing="1"])',
    '.instr-modal-overlay:not([data-closing="1"])',
    '.puzzle-overlay',
    '.puzzle-lib-modal-overlay.open',
    '.puzzle-stats-modal-overlay.open',
    '.puzzle-lightbox-overlay.open',
    '.guess-overlay'
].join(', ');

const modalStack = [];
let listenersBound = false;
let pageScrollLocked = false;

function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    return el.getClientRects().length > 0;
}

function getFocusableElements(container) {
    if (!container) return [];
    return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(el => {
        if (el.hasAttribute('disabled')) return false;
        if (el.closest('[hidden], [aria-hidden="true"]')) return false;
        return isElementVisible(el);
    });
}

export function syncModalScrollLock() {
    const hasOpenModal = modalStack.length > 0 || Boolean(document.querySelector(EXTERNAL_MODAL_SELECTOR));
    if (hasOpenModal && !pageScrollLocked) {
        pageScrollLocked = true;
        rememberScrollAt('modalLock', window.scrollY || window.pageYOffset || 0);
    }
    document.body.classList.toggle('modal-open', hasOpenModal);
    document.documentElement.classList.toggle('modal-open', hasOpenModal);
    if (!hasOpenModal && pageScrollLocked) {
        pageScrollLocked = false;
        restoreScroll('modalLock');
    }
    document.dispatchEvent(new CustomEvent('r34:modals-changed', { detail: { hasOpenModal } }));
}

function handleGlobalKeydown(e) {
    if (modalStack.length === 0) return;

    // Do not hijack keys while higher-priority portals or overlays are active
    if (appRefs.safeScreen && appRefs.safeScreen.isActive) return;

    const top = modalStack[modalStack.length - 1];
    if (!top || !top.element || !top.element.isConnected) {
        modalStack.pop();
        syncModalScrollLock();
        return;
    }

    if (e.key === 'Escape') {
        if (e.defaultPrevented) return;
        // Let custom dropdown menu or fullscreen settings preview close first
        if (document.querySelector('.r34-select-menu.open') || document.querySelector('.preview-fullscreen-active')) {
            return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (typeof top.onClose === 'function') {
            top.onClose('escape');
        }
        return;
    }

    if (e.key === 'Tab') {
        const focusScope = top.focusContainer || top.element;
        const focusables = getFocusableElements(focusScope);
        if (focusables.length === 0) {
            e.preventDefault();
            return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (!focusScope.contains(active)) {
            e.preventDefault();
            (e.shiftKey ? last : first).focus({ preventScroll: true });
            return;
        }

        if (e.shiftKey) {
            if (active === first || active === focusScope) {
                e.preventDefault();
                last.focus({ preventScroll: true });
            }
        } else if (active === last) {
            e.preventDefault();
            first.focus({ preventScroll: true });
        }
    }
}

function ensureGlobalListeners() {
    if (listenersBound) return;
    listenersBound = true;
    document.addEventListener('keydown', handleGlobalKeydown, false);
}

/**
 * Push a modal onto the active stack, lock scroll, and focus initial target.
 */
export function openManagedModal(options = {}) {
    const {
        element,
        focusContainer = null,
        onClose = null,
        initialFocus = null,
        restoreFocusTo = null
    } = options;

    if (!element) return null;
    ensureGlobalListeners();

    const previousFocus = restoreFocusTo || (document.activeElement instanceof HTMLElement ? document.activeElement : null);

    // Deduplicate if already in stack
    const existingIdx = modalStack.findIndex(entry => entry.element === element);
    if (existingIdx !== -1) {
        modalStack.splice(existingIdx, 1);
    }

    const entry = {
        element,
        focusContainer: focusContainer || element,
        onClose,
        previousFocus
    };

    modalStack.push(entry);
    syncModalScrollLock();

    requestAnimationFrame(() => {
        // Ensure entry is still top of stack before focusing
        if (modalStack[modalStack.length - 1] !== entry) return;
        let target = typeof initialFocus === 'function' ? initialFocus() : initialFocus;
        if (!target || !isElementVisible(target)) {
            const focusables = getFocusableElements(entry.focusContainer);
            target = focusables[0] || entry.focusContainer;
        }
        if (target && typeof target.focus === 'function') {
            if (!target.hasAttribute('tabindex') && target === entry.focusContainer) {
                target.setAttribute('tabindex', '-1');
            }
            try {
                target.focus({ preventScroll: true });
            } catch (err) {}
        }
    });

    return entry;
}

/**
 * Remove a modal from the stack, update scroll lock, and restore prior focus.
 */
export function closeManagedModal(element, { restoreFocus = true } = {}) {
    if (!element) {
        syncModalScrollLock();
        return;
    }

    const idx = modalStack.findIndex(entry => entry.element === element);
    let entry = null;
    if (idx !== -1) {
        entry = modalStack.splice(idx, 1)[0];
    }

    syncModalScrollLock();

    if (restoreFocus && entry?.previousFocus && document.body.contains(entry.previousFocus)) {
        const target = entry.previousFocus;
        requestAnimationFrame(() => {
            if (!document.body.contains(target)) return;
            try {
                target.focus({ preventScroll: true });
            } catch (err) {}
        });
    }
}
