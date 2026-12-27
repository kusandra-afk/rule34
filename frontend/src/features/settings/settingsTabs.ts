import { t } from '../../shared/i18n/i18n';
import { setRangeGradient } from '../../shared/utils/utils';
import { ensureExpertStylesEditor } from './expert/expertStylesEditorLoader';

export interface SettingsTabsDeps {
    mountLivePreview: () => void;
    stopDemoScroll?: () => void;
    stopDemoScrollImpl: () => void;
    updateLikesGroupVisibility: () => void;
}

export interface SettingsTabsApi {
    activateSettingsTab: (btn: HTMLElement | null, moveFocus?: boolean) => void;
    resetSettingsSearch: () => void;
    setMobilePreviewExpanded: (expanded: boolean) => void;
    updateTabColors: () => void;
}

export function initSettingsTabs({
    mountLivePreview,
    stopDemoScroll,
    stopDemoScrollImpl,
    updateLikesGroupVisibility
}: SettingsTabsDeps): SettingsTabsApi {
    // --- ОБРАБОТЧИКИ ВКЛАДОК, ПОИСКА И МОБИЛЬНОГО ПРЕВЬЮ ---
    const tr = (text: string): string => (typeof t === 'function' ? t(text) : text);
    const tabBtns = Array.from(document.querySelectorAll<HTMLElement>('.settings-tab-btn'));
    const tabPanes = Array.from(document.querySelectorAll<HTMLElement>('.settings-tab-pane'));
    const settingsShell = document.querySelector<HTMLElement>('.settings-shell');
    const settingsBody = document.getElementById('settingsModalBody');
    const settingsSearchInput = document.getElementById('settingsSearchInput') as HTMLInputElement | null;
    const settingsSearchClearBtn = document.getElementById('settingsSearchClearBtn') as HTMLButtonElement | null;
    const settingsSearchEmpty = document.getElementById('settingsSearchEmpty');

    const appearancePreviewCol = document.getElementById('appearancePreviewCol');
    const mobilePreviewToggleBtn = document.getElementById('mobilePreviewToggleBtn');
    const mobilePreviewToggleState = document.getElementById('mobilePreviewToggleState');
    const mobilePreviewFullscreenBtn = document.getElementById('mobilePreviewFullscreenBtn');

    function setMobilePreviewExpanded(expanded: boolean): void {
        if (!appearancePreviewCol) return;
        const isExpanded = Boolean(expanded);
        appearancePreviewCol.classList.toggle('is-mobile-expanded', isExpanded);
        if (mobilePreviewToggleBtn) {
            mobilePreviewToggleBtn.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
        }
        if (mobilePreviewToggleState) {
            mobilePreviewToggleState.textContent = tr(isExpanded ? 'Скрыть превью' : 'Показать превью');
        }
        if (isExpanded) {
            mountLivePreview();
        } else {
            stopDemoScrollImpl();
        }
    }

    if (mobilePreviewToggleBtn) {
        mobilePreviewToggleBtn.addEventListener('click', () => {
            const next = !appearancePreviewCol?.classList.contains('is-mobile-expanded');
            setMobilePreviewExpanded(next);
        });
    }

    if (mobilePreviewFullscreenBtn) {
        mobilePreviewFullscreenBtn.addEventListener('click', () => {
            mountLivePreview();
            document.getElementById('settingsPreviewExpandBtn')?.click();
        });
    }

    const collectSearchableText = (optionEl: Element | null): string => {
        if (!optionEl) return '';
        const parts = [optionEl.textContent || ''];
        optionEl.querySelectorAll('[title]').forEach((el) => parts.push(el.getAttribute('title') || ''));
        optionEl.querySelectorAll('.info-btn[data-info]').forEach((btn) => {
            const box = document.getElementById(`info-${btn.getAttribute('data-info')}`);
            if (box) parts.push(box.textContent || '');
        });
        return parts.join(' ').toLowerCase();
    };

    const updateSectionTitlesForSearch = (pane: HTMLElement, isSearching: boolean): void => {
        const titles = Array.from(pane.querySelectorAll<HTMLElement>('.settings-section-title'));
        titles.forEach((titleEl) => {
            if (!isSearching) {
                titleEl.classList.remove('search-hidden');
                return;
            }
            const parent = titleEl.parentElement;
            if (!parent) return;
            const siblings = Array.from(parent.children) as HTMLElement[];
            const startIdx = siblings.indexOf(titleEl);
            let hasVisibleOption = false;
            for (let i = startIdx + 1; i < siblings.length; i++) {
                const sib = siblings[i];
                if (sib.classList.contains('settings-section-title')) break;
                if (sib.classList.contains('search-hidden')) continue;
                if (
                    sib.classList.contains('settings-option') ||
                    sib.classList.contains('settings-perf-block') ||
                    sib.classList.contains('settings-logout-group')
                ) {
                    if (sib.style.display !== 'none') {
                        hasVisibleOption = true;
                        break;
                    }
                }
            }
            titleEl.classList.toggle('search-hidden', !hasVisibleOption);
        });
    };

    function applySettingsSearch(rawQuery: string): void {
        const q = String(rawQuery || '').trim().toLowerCase();
        if (settingsSearchClearBtn) {
            settingsSearchClearBtn.hidden = !q;
        }
        if (settingsShell) {
            settingsShell.classList.toggle('is-searching', Boolean(q));
        }

        if (!q) {
            if (settingsSearchEmpty) settingsSearchEmpty.hidden = true;
            document.querySelectorAll('.settings-modal .search-hidden').forEach((el) => el.classList.remove('search-hidden'));
            document.querySelectorAll('.settings-modal .settings-search-pane-title').forEach((el) => el.remove());

            const activeBtn = tabBtns.find((b) => b.classList.contains('active')) || tabBtns[0];
            tabPanes.forEach((p) => {
                const activePaneId = activeBtn
                    ? activeBtn.getAttribute('data-pane') || activeBtn.id.replace('tab-', 'pane-')
                    : 'settings-pane-search';
                p.style.display = p.id === activePaneId ? 'flex' : 'none';
            });
            updateLikesGroupVisibility();
            return;
        }

        let totalMatches = 0;

        tabPanes.forEach((pane) => {
            let existingHeading = pane.querySelector<HTMLElement>('.settings-search-pane-title');
            const paneLabel = tr(pane.getAttribute('data-category-label') || '');

            if (pane.id === 'settings-pane-css') {
                const cssText = (pane.textContent || '').toLowerCase();
                const matchesCss =
                    cssText.includes(q) ||
                    q.includes('css') ||
                    q.includes('--') ||
                    q.includes('токен') ||
                    q.includes('стил');
                pane.style.display = matchesCss ? 'flex' : 'none';
                if (matchesCss) {
                    totalMatches += 1;
                    void ensureExpertStylesEditor(true);
                    if (!existingHeading && paneLabel) {
                        existingHeading = document.createElement('div');
                        existingHeading.className = 'settings-search-pane-title';
                        existingHeading.textContent = paneLabel;
                        pane.prepend(existingHeading);
                    }
                } else if (existingHeading) {
                    existingHeading.remove();
                }
                return;
            }

            let paneMatches = 0;
            const directOptions = Array.from(pane.querySelectorAll<HTMLElement>('.settings-option'));
            directOptions.forEach((opt) => {
                if (opt.classList.contains('preview-wrapper')) return;
                if (opt.closest('.settings-perf-block')) return;
                const matched = collectSearchableText(opt).includes(q);
                opt.classList.toggle('search-hidden', !matched);
                if (matched) paneMatches++;
            });

            pane.querySelectorAll<HTMLElement>('.settings-perf-block').forEach((block) => {
                const blockTitle = (block.querySelector('.settings-perf-block-title')?.textContent || '').toLowerCase();
                const blockHeaderMatches =
                    blockTitle.includes(q) ||
                    q.includes('оптимиз') ||
                    q.includes('производит') ||
                    q.includes('optimiz') ||
                    q.includes('perf');
                let nestedMatches = 0;
                block.querySelectorAll<HTMLElement>('.settings-option').forEach((opt) => {
                    const matched = blockHeaderMatches || collectSearchableText(opt).includes(q);
                    opt.classList.toggle('search-hidden', !matched);
                    if (matched) nestedMatches++;
                });
                const blockVisible = blockHeaderMatches || nestedMatches > 0;
                block.classList.toggle('search-hidden', !blockVisible);
                if (blockVisible) paneMatches += Math.max(1, nestedMatches);
            });

            const logoutGroup = pane.querySelector<HTMLElement>('.settings-logout-group');
            if (logoutGroup) {
                const logoutMatched = collectSearchableText(logoutGroup).includes(q);
                logoutGroup.classList.toggle('search-hidden', !logoutMatched);
                if (logoutMatched) paneMatches++;
            }

            updateSectionTitlesForSearch(pane, true);

            if (paneMatches > 0) {
                pane.style.display = 'flex';
                if (!existingHeading && paneLabel) {
                    existingHeading = document.createElement('div');
                    existingHeading.className = 'settings-search-pane-title';
                    existingHeading.textContent = paneLabel;
                    pane.prepend(existingHeading);
                }
                totalMatches += paneMatches;
            } else {
                pane.style.display = 'none';
                if (existingHeading) existingHeading.remove();
            }
        });

        if (settingsSearchEmpty) {
            settingsSearchEmpty.hidden = totalMatches > 0;
        }
        if (settingsBody) {
            settingsBody.scrollTop = 0;
        }
    }

    function activateSettingsTab(btn: HTMLElement | null, moveFocus = false): void {
        if (!btn) return;
        if (settingsSearchInput && settingsSearchInput.value.trim()) {
            settingsSearchInput.value = '';
            applySettingsSearch('');
        }
        tabBtns.forEach((b) => {
            const isTarget = b === btn;
            b.classList.toggle('active', isTarget);
            b.setAttribute('aria-selected', isTarget ? 'true' : 'false');
            b.setAttribute('tabindex', isTarget ? '0' : '-1');
            b.style.color = '';
            b.style.borderBottomColor = '';
        });
        tabPanes.forEach((p) => {
            p.style.display = 'none';
        });

        const paneTarget = btn.getAttribute('data-pane') || btn.id.replace('tab-', 'pane-');
        if (paneTarget === 'settings-pane-appearance') {
            mountLivePreview();
        }
        if (paneTarget === 'settings-pane-css') {
            void ensureExpertStylesEditor(true);
        }

        const targetPane = document.getElementById(paneTarget);
        if (targetPane) {
            targetPane.style.display = 'flex';
        }

        if (paneTarget !== 'settings-pane-appearance') {
            stopDemoScrollImpl();
            if (typeof stopDemoScroll === 'function') stopDemoScroll();
        }

        if (settingsBody) {
            settingsBody.scrollTop = 0;
        }
        if (targetPane) {
            targetPane.scrollTop = 0;
        }

        document.querySelectorAll<HTMLInputElement>('.settings-modal input[type="range"]').forEach((input) => {
            setRangeGradient(input);
        });

        if (window.innerWidth <= 900 && typeof btn.scrollIntoView === 'function') {
            try {
                btn.scrollIntoView({ block: 'nearest', inline: 'center' });
            } catch {
                /* ignore scroll errors */
            }
        }

        if (moveFocus) {
            btn.focus({ preventScroll: true });
        }
    }

    const tabsStrip = document.querySelector<HTMLElement>('.settings-tabs');
    if (tabsStrip) {
        const updateTabsScrollMask = (): void => {
            const atEnd = tabsStrip.scrollWidth - tabsStrip.clientWidth - tabsStrip.scrollLeft <= 6;
            tabsStrip.classList.toggle('is-scrolled-end', atEnd);
        };
        tabsStrip.addEventListener('scroll', updateTabsScrollMask, { passive: true });
        window.addEventListener('resize', updateTabsScrollMask, { passive: true });
        updateTabsScrollMask();
    }

    if (tabBtns.length > 0) {
        tabBtns.forEach((btn, idx) => {
            btn.addEventListener('click', () => activateSettingsTab(btn, false));
            btn.addEventListener('keydown', (e: KeyboardEvent) => {
                let nextIdx = -1;
                if (e.key === 'ArrowRight' || e.key === 'ArrowDown') nextIdx = (idx + 1) % tabBtns.length;
                else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp')
                    nextIdx = (idx - 1 + tabBtns.length) % tabBtns.length;
                else if (e.key === 'Home') nextIdx = 0;
                else if (e.key === 'End') nextIdx = tabBtns.length - 1;
                if (nextIdx !== -1) {
                    e.preventDefault();
                    activateSettingsTab(tabBtns[nextIdx], true);
                }
            });
        });
    }

    function resetSettingsSearch(): void {
        if (settingsSearchInput) settingsSearchInput.value = '';
        applySettingsSearch('');
    }

    if (settingsSearchInput) {
        settingsSearchInput.addEventListener('input', () => {
            applySettingsSearch(settingsSearchInput.value);
        });
        settingsSearchInput.addEventListener('keydown', (e: KeyboardEvent) => {
            if (e.key === 'Escape' && settingsSearchInput.value) {
                e.stopPropagation();
                resetSettingsSearch();
            }
        });
    }

    if (settingsSearchClearBtn) {
        settingsSearchClearBtn.addEventListener('click', () => {
            resetSettingsSearch();
            settingsSearchInput?.focus({ preventScroll: true });
        });
    }

    document.addEventListener('r34:language-changed', () => {
        if (mobilePreviewToggleState && appearancePreviewCol) {
            const isExpanded = appearancePreviewCol.classList.contains('is-mobile-expanded');
            mobilePreviewToggleState.textContent = tr(isExpanded ? 'Скрыть превью' : 'Показать превью');
        }
    });

    // --- ОБРАБОТЧИКИ ДИНАМИЧЕСКИХ НАСТРОЕК КАСТОМИЗАЦИИ (Customization bindings) ---

    // Цвета вкладок теперь полностью управляются CSS через .settings-tab-btn.active
    function updateTabColors(): void {
        tabBtns.forEach((b) => {
            b.style.color = '';
            b.style.borderBottomColor = '';
        });
    }

    return {
        activateSettingsTab,
        resetSettingsSearch,
        setMobilePreviewExpanded,
        updateTabColors
    };
}
