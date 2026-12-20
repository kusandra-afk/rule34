// ============================================================
// R34 GALLERY — CUSTOM DROPDOWN COMPONENT
// Создание кастомного, плавающего, полностью стилизованного
// выпадающего списка с анимацией вместо стандартного select
// ============================================================

import { icon } from '../../shared/utils/icons';

export interface CustomDropdownOptions {
    classPrefix?: string;
    portal?: boolean;
}

export interface CustomDropdownWrapper extends HTMLDivElement {
    _portalPanel?: HTMLDivElement;
}

const portalRepositionCallbacks = new Set<() => void>();
let portalListenersBound = false;
let dropdownSeq = 0;

function ensurePortalListeners(): void {
    if (portalListenersBound) return;
    portalListenersBound = true;
    const reposition = () => portalRepositionCallbacks.forEach((fn) => fn());
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
}

export function makeCustomDropdown(
    selectEl: HTMLSelectElement | null,
    { classPrefix = 'game-custom-dropdown', portal = false }: CustomDropdownOptions = {},
): CustomDropdownWrapper | null {
    if (!selectEl || selectEl.dataset.customized === 'true') return null;
    selectEl.dataset.customized = 'true';
    selectEl.style.display = 'none';

    const wrapper = document.createElement('div') as CustomDropdownWrapper;
    wrapper.className = classPrefix;
    selectEl.classList.forEach((cls) => {
        if (
            cls !== 'r34-select' &&
            cls !== 'game-select' &&
            cls !== 'game-input' &&
            cls !== 'puzzle-lib-sort'
        ) {
            wrapper.classList.add(cls);
        }
    });

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = `${classPrefix}-trigger`;

    const labelSpan = document.createElement('span');
    const updateTriggerLabel = () => {
        const curOpt = selectEl.options[selectEl.selectedIndex] || selectEl.options[0];
        labelSpan.textContent = curOpt ? curOpt.textContent : '';
    };
    updateTriggerLabel();

    const arrowSpan = document.createElement('span');
    arrowSpan.className = `${classPrefix}-arrow`;
    arrowSpan.innerHTML = icon('chevronDown', { size: 16 });

    trigger.appendChild(labelSpan);
    trigger.appendChild(arrowSpan);

    const panel = document.createElement('div');
    panel.className = `${classPrefix}-panel`;
    panel.id = `${classPrefix}-panel-${++dropdownSeq}`;
    panel.setAttribute('role', 'listbox');
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', panel.id);

    let activeIndex = -1;

    const renderItems = () => {
        panel.innerHTML = '';
        Array.from(selectEl.options).forEach((opt, idx) => {
            const item = document.createElement('div');
            item.className =
                `${classPrefix}-item` +
                (idx === selectEl.selectedIndex ? ' selected' : '') +
                (idx === activeIndex ? ' kb-active' : '');
            item.id = `${panel.id}-opt-${idx}`;
            item.setAttribute('role', 'option');
            item.setAttribute('aria-selected', idx === selectEl.selectedIndex ? 'true' : 'false');
            item.style.setProperty('--i', String(Math.min(idx, 8)));

            const itemText = document.createElement('span');
            itemText.textContent = opt.textContent;
            item.appendChild(itemText);

            if (idx === selectEl.selectedIndex) {
                const checkSpan = document.createElement('span');
                checkSpan.className = `${classPrefix}-item-check`;
                checkSpan.innerHTML = icon('check', { size: 14 });
                item.appendChild(checkSpan);
            }

            item.addEventListener('click', (e) => {
                e.stopPropagation();
                selectIndex(idx);
            });

            panel.appendChild(item);
        });
    };

    const positionPanel = () => {
        if (!portal) return;
        const rect = trigger.getBoundingClientRect();
        const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - 14);
        const spaceAbove = Math.max(0, rect.top - 14);
        const naturalH = panel.scrollHeight || 260;
        const openUp = spaceBelow < Math.min(naturalH, 260) && spaceAbove > spaceBelow;
        const maxH = Math.max(96, Math.min(260, openUp ? spaceAbove : spaceBelow));
        panel.style.maxHeight = `${Math.floor(maxH)}px`;
        const panelH = Math.min(naturalH, maxH);
        panel.style.top = openUp
            ? Math.max(8, rect.top - panelH - 6) + 'px'
            : rect.bottom + 6 + 'px';
        panel.style.left =
            Math.max(8, Math.min(rect.left, window.innerWidth - rect.width - 8)) + 'px';
        panel.style.width = rect.width + 'px';
        panel.style.minWidth = rect.width + 'px';
        panel.classList.toggle('up', openUp);
    };

    const setExpanded = (open: boolean) => {
        trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (!open) trigger.removeAttribute('aria-activedescendant');
    };

    const closePanel = (refocus = false) => {
        const wasOpen = wrapper.classList.contains('open');
        wrapper.classList.remove('open');
        panel.classList.remove('open');
        activeIndex = -1;
        setExpanded(false);
        if (refocus && wasOpen) trigger.focus();
    };

    const setActive = (idx: number) => {
        const count = selectEl.options.length;
        if (!count) return;
        activeIndex = ((idx % count) + count) % count;
        Array.from(panel.children).forEach((el, i) => {
            el.classList.toggle('kb-active', i === activeIndex);
        });
        const activeEl = panel.children[activeIndex] as HTMLElement | undefined;
        if (activeEl) {
            trigger.setAttribute('aria-activedescendant', activeEl.id);
            activeEl.scrollIntoView({ block: 'nearest' });
        }
    };

    const selectIndex = (idx: number) => {
        if (idx < 0 || idx >= selectEl.options.length) return;
        const changed = selectEl.selectedIndex !== idx;
        selectEl.selectedIndex = idx;
        selectEl.value = selectEl.options[idx].value;
        updateTriggerLabel();
        if (changed) selectEl.dispatchEvent(new Event('change', { bubbles: true }));
        closePanel();
        renderItems();
    };

    renderItems();

    const openPanel = () => {
        document.querySelectorAll(`.${classPrefix}.open`).forEach((d) => {
            if (d !== wrapper) d.classList.remove('open');
        });
        document.querySelectorAll(`.${classPrefix}-panel.open`).forEach((p) => {
            if (p !== panel) p.classList.remove('open');
        });
        wrapper.classList.add('open');
        if (portal) document.body.appendChild(panel);
        positionPanel();
        panel.classList.add('open');
        setExpanded(true);
        setActive(selectEl.selectedIndex >= 0 ? selectEl.selectedIndex : 0);
    };

    const syncDisabledState = () => {
        trigger.disabled = selectEl.disabled;
        trigger.classList.toggle('disabled', selectEl.disabled);
    };
    syncDisabledState();

    trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        if (selectEl.disabled) return;
        if (wrapper.classList.contains('open')) closePanel();
        else openPanel();
    });

    let typeBuffer = '';
    let typeTimer: ReturnType<typeof setTimeout> | undefined;
    trigger.addEventListener('keydown', (e) => {
        if (selectEl.disabled) return;
        const isOpen = wrapper.classList.contains('open');
        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault();
                if (!isOpen) openPanel();
                else setActive(activeIndex + 1);
                return;
            case 'ArrowUp':
                e.preventDefault();
                if (!isOpen) openPanel();
                else setActive(activeIndex - 1);
                return;
            case 'Home':
                if (isOpen) {
                    e.preventDefault();
                    setActive(0);
                }
                return;
            case 'End':
                if (isOpen) {
                    e.preventDefault();
                    setActive(selectEl.options.length - 1);
                }
                return;
            case 'Enter':
            case ' ':
                e.preventDefault();
                if (!isOpen) openPanel();
                else if (activeIndex >= 0) selectIndex(activeIndex);
                return;
            case 'Tab':
                if (isOpen) closePanel();
                return;
            case 'Escape':
                if (isOpen) {
                    e.preventDefault();
                    closePanel(true);
                }
                return;
        }
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
            typeBuffer += e.key.toLowerCase();
            if (typeTimer) clearTimeout(typeTimer);
            typeTimer = setTimeout(() => {
                typeBuffer = '';
            }, 500);
            const opts = Array.from(selectEl.options);
            const found = opts.findIndex((o) =>
                (o.textContent || '').trim().toLowerCase().startsWith(typeBuffer),
            );
            if (found !== -1) {
                e.preventDefault();
                if (!isOpen) openPanel();
                setActive(found);
            }
        }
    });

    let portalRepositionFn: (() => void) | null = null;
    if (portal) {
        portalRepositionFn = () => {
            if (!document.body.contains(wrapper)) {
                cleanupDetached();
                return;
            }
            if (panel.classList.contains('open')) positionPanel();
        };
        portalRepositionCallbacks.add(portalRepositionFn);
        ensurePortalListeners();
    }

    wrapper.appendChild(trigger);
    if (!portal) wrapper.appendChild(panel);

    if (selectEl.parentNode) {
        selectEl.parentNode.insertBefore(wrapper, selectEl.nextSibling);
    }
    if (portal) {
        panel.style.position = 'fixed';
        document.body.appendChild(panel);
        wrapper._portalPanel = panel;
    }

    const onOutsideClick = (e: Event) => {
        if (!document.body.contains(wrapper)) {
            cleanupDetached();
            return;
        }
        const target = e.target as Node | null;
        if (target && !wrapper.contains(target) && !panel.contains(target)) {
            closePanel();
        }
    };
    document.addEventListener('click', onOutsideClick);
    document.addEventListener('touchstart', onOutsideClick, { passive: true });

    const onEscKey = (e: KeyboardEvent) => {
        if (!document.body.contains(wrapper)) {
            cleanupDetached();
            return;
        }
        if (e.key === 'Escape' && panel.classList.contains('open')) {
            e.stopPropagation();
            closePanel(true);
        }
    };
    document.addEventListener('keydown', onEscKey, true);

    const observer = new MutationObserver(() => {
        updateTriggerLabel();
        renderItems();
        syncDisabledState();
    });
    observer.observe(selectEl, { childList: true, subtree: true, attributes: true });

    function cleanupDetached(): void {
        document.removeEventListener('click', onOutsideClick);
        document.removeEventListener('touchstart', onOutsideClick);
        document.removeEventListener('keydown', onEscKey, true);
        if (portalRepositionFn) portalRepositionCallbacks.delete(portalRepositionFn);
        observer.disconnect();
        if (portal && panel.parentNode) panel.remove();
    }

    const nativeValueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    const nativeIndexDesc = Object.getOwnPropertyDescriptor(
        HTMLSelectElement.prototype,
        'selectedIndex',
    );
    if (nativeValueDesc?.get && nativeValueDesc?.set) {
        Object.defineProperty(selectEl, 'value', {
            configurable: true,
            get() {
                return nativeValueDesc.get!.call(selectEl) as string;
            },
            set(v: string) {
                nativeValueDesc.set!.call(selectEl, v);
                updateTriggerLabel();
                renderItems();
            },
        });
    }
    if (nativeIndexDesc?.get && nativeIndexDesc?.set) {
        Object.defineProperty(selectEl, 'selectedIndex', {
            configurable: true,
            get() {
                return nativeIndexDesc.get!.call(selectEl) as number;
            },
            set(v: number) {
                nativeIndexDesc.set!.call(selectEl, v);
                updateTriggerLabel();
                renderItems();
            },
        });
    }

    return wrapper;
}

export function initR34SelectDropdowns(root: Document | HTMLElement = document): void {
    const selects = root.querySelectorAll<HTMLSelectElement>('select.r34-select');
    selects.forEach((select) =>
        makeCustomDropdown(select, { classPrefix: 'r34-custom-dropdown', portal: true }),
    );
}
