/* Compact search header and scroll behavior. */

export interface InitCompactHeaderOptions {
    tagInput: HTMLInputElement | null;
}

interface HeaderSettings {
    behavior: string;
    revealThreshold: number;
    touchOnly: boolean;
    twoStep: boolean;
}

interface MiniActionItem {
    btn: HTMLButtonElement;
    source: HTMLElement;
}

export function initCompactHeader({ tagInput }: InitCompactHeaderOptions): () => void {
    const searchContainer = document.getElementById('searchContainer');
    const searchBlock = document.getElementById('searchBlock');

    if (!searchContainer || !searchBlock) {
        return () => {};
    }

    const miniBar = document.getElementById('searchMiniBar');
    const miniTags = document.getElementById('searchMiniTags');
    const miniWrap = document.getElementById('searchMiniBarWrap');
    const miniActions = document.getElementById('miniActions');
    const filtersBtn = document.getElementById('searchFiltersBtn');
    const HIDE_DELTA = 8;
    const HIDE_AFTER = 120;

    const isTouchDevice = () =>
        (typeof window.matchMedia === 'function' &&
            window.matchMedia('(pointer: coarse)').matches) ||
        (navigator.maxTouchPoints || 0) > 0;

    const readSettings = (): HeaderSettings => {
        const behavior = localStorage.getItem('r34_header_behavior') || 'smart';
        const thresholdKey = localStorage.getItem('r34_header_reveal_threshold') || 'auto';
        const touchOnly = localStorage.getItem('r34_header_touch_only') !== 'false';
        const twoStep = localStorage.getItem('r34_header_two_step') === 'true';
        const thresholds: Record<string, number> = { small: 16, medium: 60, large: 120 };
        let revealThreshold = thresholds[thresholdKey];
        if (!revealThreshold) revealThreshold = isTouchDevice() ? 60 : 24;
        return { behavior, revealThreshold, touchOnly, twoStep };
    };

    let settings = readSettings();

    const miniActionButtons: MiniActionItem[] = [];
    const observers: MutationObserver[] = [];

    const syncMiniActions = () => {
        miniActionButtons.forEach(({ btn, source }) => {
            btn.classList.toggle('active', source.classList.contains('active'));
        });
    };

    if (miniActions) {
        miniActions.innerHTML = '';
        [
            { id: 'modeGalleryBtn', label: 'Галерея' },
            { id: 'modeProfileBtn', label: 'Избранное' },
            { id: 'openGamesBtn', label: 'Игры' },
            { id: 'settingsBtn', label: 'Настройки' },
        ].forEach(({ id, label }) => {
            const source = document.getElementById(id);
            if (!source) return;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'r34-mini-action';
            btn.title = label;
            btn.setAttribute('aria-label', label);

            const svg = source.querySelector('svg');
            btn.innerHTML = svg ? svg.outerHTML : label;

            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                source.dispatchEvent(new MouseEvent('click', { bubbles: false, cancelable: true }));
                requestAnimationFrame(syncMiniActions);
            });

            miniActions.appendChild(btn);
            miniActionButtons.push({ btn, source });
        });

        if (typeof MutationObserver !== 'undefined') {
            const observer = new MutationObserver(syncMiniActions);
            ['modeGalleryBtn', 'modeProfileBtn'].forEach((id) => {
                const el = document.getElementById(id);
                if (el) observer.observe(el, { attributes: true, attributeFilter: ['class'] });
            });
            observers.push(observer);
        }
        syncMiniActions();
    }

    let lastScrollY = window.scrollY;
    let ticking = false;
    let hidden = false;
    let peek = false;
    let compactOpen = false;
    let touchActive = false;
    let accumulatedScrollDelta = 0;

    const readActiveTagsText = () => {
        if (!miniTags) return;
        const tags = document.querySelectorAll('#activeTags .tag');
        if (!tags.length) {
            miniTags.textContent = 'Все посты';
            return;
        }
        const parts: string[] = [];
        tags.forEach((t) => {
            const label = (t.textContent || '').trim().replace(/\s+/g, ' ');
            if (!label) return;
            const excluded = t.classList.contains('inactive') || t.classList.contains('tag-exclude');
            parts.push((excluded ? '-' : '') + label);
        });
        miniTags.textContent = parts.join(' · ');
    };

    let floatingThreshold = Infinity;

    const docTop = (el: HTMLElement) => {
        let y = 0;
        let node: HTMLElement | null = el;
        while (node) {
            y += node.offsetTop || 0;
            node = node.offsetParent as HTMLElement | null;
        }
        return y;
    };

    let cachedStickyOffset = parseFloat(getComputedStyle(searchContainer).top) || 0;

    const updateFloatingState = () => {
        if (searchContainer.offsetParent && window.scrollY <= floatingThreshold + 0.5) {
            floatingThreshold = Math.max(0, docTop(searchContainer) - cachedStickyOffset);
        }
        const stuck = window.scrollY > floatingThreshold + 0.5;
        const isFloating = searchContainer.classList.contains('is-floating');
        if (stuck && !isFloating) {
            searchContainer.style.minHeight = `${searchContainer.getBoundingClientRect().height}px`;
            searchContainer.classList.add('is-floating');
        } else if (!stuck && isFloating) {
            searchContainer.classList.remove('is-floating');
            searchContainer.style.removeProperty('min-height');
        }
    };

    const refreshStickyMetrics = () => {
        cachedStickyOffset = parseFloat(getComputedStyle(searchContainer).top) || 0;
        updateFloatingState();
    };

    const setHidden = (next: boolean) => {
        if (hidden === next) return;
        hidden = next;
        searchContainer.classList.toggle('is-scrolled-away', next);
        if (next) {
            peek = false;
            searchContainer.classList.remove('is-peek');
        }
        if (miniWrap) {
            miniWrap.classList.toggle('is-visible', next);
        }
        if (miniBar) {
            if (next) readActiveTagsText();
            miniBar.classList.toggle('is-visible', next);
            miniBar.setAttribute('aria-hidden', String(!next));
        }
        if (miniActions) {
            miniActions.setAttribute('aria-hidden', String(!next));
        }
    };

    const setPeek = (next: boolean) => {
        if (next) setHidden(false);
        peek = next;
        searchContainer.classList.toggle('is-peek', next);
    };

    const revealBlock = () => {
        setHidden(false);
        setPeek(false);
        lastScrollY = window.scrollY;
        accumulatedScrollDelta = 0;
        updateFloatingState();
    };

    const revealStep = () => {
        if (settings.twoStep) {
            setPeek(true);
            lastScrollY = window.scrollY;
            accumulatedScrollDelta = 0;
            updateFloatingState();
        } else {
            revealBlock();
        }
    };

    let suppressHideUntil = 0;

    const holdPanelOpen = () => {
        suppressHideUntil = performance.now() + 800;
        lastScrollY = window.scrollY;
        accumulatedScrollDelta = 0;
    };

    const onScroll = () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
            ticking = false;

            const y = window.scrollY;
            const delta = y - lastScrollY;

            if (settings.behavior === 'compact' || settings.behavior === 'always') {
                lastScrollY = y;
                updateFloatingState();
                return;
            }

            if (performance.now() < suppressHideUntil) {
                accumulatedScrollDelta = 0;
                lastScrollY = y;
                updateFloatingState();
                return;
            }

            if (y <= HIDE_AFTER) {
                if (hidden || peek) revealBlock();
                accumulatedScrollDelta = 0;
                lastScrollY = y;
                updateFloatingState();
                return;
            }

            const inputFocused = tagInput && document.activeElement === tagInput;

            if (inputFocused && delta > 0) {
                accumulatedScrollDelta = 0;
            } else if (delta !== 0) {
                if (Math.sign(delta) !== Math.sign(accumulatedScrollDelta)) {
                    accumulatedScrollDelta = delta;
                } else {
                    accumulatedScrollDelta += delta;
                }
            }

            if (accumulatedScrollDelta > HIDE_DELTA && !hidden && !inputFocused) {
                setHidden(true);
                accumulatedScrollDelta = 0;
            } else if (accumulatedScrollDelta < -settings.revealThreshold && hidden) {
                const inertiaBlocked = settings.touchOnly && isTouchDevice() && !touchActive;
                if (settings.behavior === 'smart' && !inertiaBlocked) {
                    revealStep();
                    accumulatedScrollDelta = 0;
                }
            }

            lastScrollY = y;
            updateFloatingState();
        });
    };

    const applyMode = () => {
        const behavior = settings.behavior;
        searchContainer.classList.toggle('is-compact', behavior === 'compact');
        if (behavior !== 'compact') {
            compactOpen = false;
            searchContainer.classList.remove('is-compact-open');
        } else {
            searchContainer.classList.toggle('is-compact-open', compactOpen);
        }

        if (behavior === 'compact' || behavior === 'always') {
            setHidden(false);
            setPeek(false);
        } else {
            revealBlock();
        }

        lastScrollY = window.scrollY;
        accumulatedScrollDelta = 0;
        updateFloatingState();
    };

    const refreshFloating = () => {
        if (searchContainer.classList.contains('is-floating')) {
            searchContainer.classList.remove('is-floating');
            searchContainer.style.removeProperty('min-height');
        }
        updateFloatingState();
    };

    const onTouchStart = () => {
        touchActive = true;
    };
    const onTouchEnd = () => {
        touchActive = false;
        accumulatedScrollDelta = 0;
    };
    const onHeaderSettingsChanged = () => {
        settings = readSettings();
        applyMode();
    };
    const onMiniBarClick = () => {
        revealStep();
    };
    const onFiltersClick = (e: MouseEvent) => {
        e.stopPropagation();
        if (settings.behavior === 'compact') {
            compactOpen = !compactOpen;
            searchContainer.classList.toggle('is-compact-open', compactOpen);
            refreshFloating();
        } else {
            revealBlock();
        }
    };
    const onTagInputKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape' && tagInput) {
            tagInput.blur();
            revealBlock();
        }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', refreshStickyMetrics, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('r34:header-settings-changed', onHeaderSettingsChanged);

    searchContainer.addEventListener('pointerdown', holdPanelOpen, { passive: true });
    searchContainer.addEventListener('click', holdPanelOpen, { passive: true });
    searchContainer.addEventListener('focusin', holdPanelOpen);

    if (miniBar) {
        miniBar.addEventListener('click', onMiniBarClick);
    }
    if (filtersBtn) {
        filtersBtn.addEventListener('click', onFiltersClick);
    }
    if (tagInput) {
        tagInput.addEventListener('focus', revealBlock);
        tagInput.addEventListener('keydown', onTagInputKeyDown);
    }

    const activeTagsEl = document.getElementById('activeTags');
    if (activeTagsEl && miniTags && typeof MutationObserver !== 'undefined') {
        const observer = new MutationObserver(() => {
            if (hidden) readActiveTagsText();
        });
        observer.observe(activeTagsEl, {
            childList: true,
            subtree: true,
            characterData: true,
            attributes: true,
            attributeFilter: ['class'],
        });
        observers.push(observer);
    }

    applyMode();

    return () => {
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', refreshStickyMetrics);
        window.removeEventListener('touchstart', onTouchStart);
        window.removeEventListener('touchend', onTouchEnd);
        window.removeEventListener('touchcancel', onTouchEnd);
        window.removeEventListener('r34:header-settings-changed', onHeaderSettingsChanged);
        searchContainer.removeEventListener('pointerdown', holdPanelOpen);
        searchContainer.removeEventListener('click', holdPanelOpen);
        searchContainer.removeEventListener('focusin', holdPanelOpen);
        miniBar?.removeEventListener('click', onMiniBarClick);
        filtersBtn?.removeEventListener('click', onFiltersClick);
        tagInput?.removeEventListener('focus', revealBlock);
        tagInput?.removeEventListener('keydown', onTagInputKeyDown);
        observers.forEach((o) => o.disconnect());
    };
}
