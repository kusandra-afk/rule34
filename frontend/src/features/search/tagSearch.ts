import { fetchTagCount, fetchAutocomplete } from '../../shared/services/api';
import { formatCount } from '../../shared/utils/utils';
import { icon } from '../../shared/utils/icons';

export interface ActiveTagItem {
    value: string;
    active: boolean;
}

export interface TagSuggestionItem {
    value?: string;
    label?: string;
    count?: number;
}

export interface TagSearchOptions {
    tagInput: HTMLInputElement;
    arrowButton: HTMLElement;
    tagModeToggle?: HTMLElement | null;
    activeTagsContainer: HTMLElement;
    suggestionsContainer: HTMLElement;
    r34ResultsCount?: HTMLElement | null;
    addExcludedTag?: ((tag: string) => void) | null;
    removeExcludedTag?: ((tag: string) => void) | null;
}

export class TagSearch {
    tagInput: HTMLInputElement;
    arrowButton: HTMLElement;
    tagModeToggle: HTMLElement | null;
    activeTagsContainer: HTMLElement;
    suggestionsContainer: HTMLElement;
    r34ResultsCount: HTMLElement | null;
    addExcludedTag: ((tag: string) => void) | null;
    removeExcludedTag: ((tag: string) => void) | null;

    activeTags: ActiveTagItem[];
    tagMode: 'include' | 'exclude';
    activeTagsCounts: Record<string, number | '?'> = {};
    onTagsChange: ((query: string) => void) | null = null;
    excludedTagsCollapsed: boolean;
    includedTagsCollapsed: boolean;
    private _debounceTimer: ReturnType<typeof setTimeout> | null = null;
    private _renderFrame: number | null = null;
    private _activeSuggestionIndex = -1;
    private _suggestionCounter = 0;
    private _autocompleteSeq = 0;
    private _autocompleteAbort: AbortController | null = null;
    private _lastSuggestionsQuery = '';
    private _eventsAbort: AbortController = new AbortController();

    constructor({
        tagInput,
        arrowButton,
        tagModeToggle = null,
        activeTagsContainer,
        suggestionsContainer,
        r34ResultsCount = null,
        addExcludedTag = null,
        removeExcludedTag = null,
    }: TagSearchOptions) {
        this.tagInput = tagInput;
        this.arrowButton = arrowButton;
        this.tagModeToggle = tagModeToggle;
        this.activeTagsContainer = activeTagsContainer;
        this.suggestionsContainer = suggestionsContainer;
        this.r34ResultsCount = r34ResultsCount;
        this.addExcludedTag = typeof addExcludedTag === 'function' ? addExcludedTag : null;
        this.removeExcludedTag = typeof removeExcludedTag === 'function' ? removeExcludedTag : null;

        this.activeTags = this._loadPersistedTags();
        this.tagMode = localStorage.getItem('r34_tag_mode') === 'exclude' ? 'exclude' : 'include';

        const savedExcludedCollapsed = localStorage.getItem('r34_excluded_tags_collapsed');
        this.excludedTagsCollapsed =
            savedExcludedCollapsed === null ? true : savedExcludedCollapsed === 'true';
        this.includedTagsCollapsed = localStorage.getItem('r34_included_tags_collapsed') === 'true';

        this._bindEvents();
        this._updateTagModeButton();

        if (this.activeTags.length > 0) {
            this.updateActiveTagsDisplay();
        }
    }

    destroy(): void {
        this._eventsAbort.abort();
        this.onTagsChange = null;
        this._cancelSuggestionsRequest();
        if (this._renderFrame !== null) {
            cancelAnimationFrame(this._renderFrame);
            this._renderFrame = null;
        }
    }

    private _cancelSuggestionsRequest(): void {
        this._autocompleteSeq++;
        if (this._debounceTimer) {
            clearTimeout(this._debounceTimer);
            this._debounceTimer = null;
        }
        if (this._autocompleteAbort) {
            this._autocompleteAbort.abort();
            this._autocompleteAbort = null;
        }
    }

    private _bindEvents(): void {
        const { signal } = this._eventsAbort;
        if (this.tagModeToggle) {
            this.tagModeToggle.addEventListener('click', () => {
                this.tagMode = this.tagMode === 'include' ? 'exclude' : 'include';
                localStorage.setItem('r34_tag_mode', this.tagMode);
                this._updateTagModeButton();
            }, { signal });
        }

        this.arrowButton.addEventListener('click', () => {
            if (this.tagInput.value.trim()) {
                this.addTag();
            }
            this._submitSearch();
        }, { signal });

        this.tagInput.addEventListener('keydown', (e) => {
            const suggestionsVisible =
                this.suggestionsContainer && this.suggestionsContainer.style.display === 'block';
            const items = suggestionsVisible
                ? Array.from(
                      this.suggestionsContainer.querySelectorAll<HTMLElement>('.suggestion-item'),
                  )
                : [];

            if (e.key === 'ArrowDown' && items.length > 0) {
                e.preventDefault();
                this._setActiveSuggestion(this._activeSuggestionIndex + 1, items);
                return;
            }
            if (e.key === 'ArrowUp' && items.length > 0) {
                e.preventDefault();
                const nextIdx =
                    this._activeSuggestionIndex <= 0
                        ? items.length - 1
                        : this._activeSuggestionIndex - 1;
                this._setActiveSuggestion(nextIdx, items);
                return;
            }
            if (e.key === 'Escape' && suggestionsVisible) {
                e.preventDefault();
                e.stopPropagation();
                this.hideSuggestions();
                return;
            }
            if (e.key === 'Enter') {
                e.preventDefault();
                this._cancelSuggestionsRequest();
                if (
                    suggestionsVisible &&
                    this._activeSuggestionIndex >= 0 &&
                    items[this._activeSuggestionIndex]
                ) {
                    const activeItem = items[this._activeSuggestionIndex];
                    const tagVal = activeItem.dataset.tagValue;
                    const parsedCount = activeItem.dataset.tagCount;
                    if (tagVal) {
                        this.addTag(
                            tagVal,
                            parsedCount !== undefined ? parseInt(parsedCount, 10) : undefined,
                        );
                    }
                } else if (this.tagInput.value.trim()) {
                    this.addTag();
                }
                this._submitSearch();
            }
        }, { signal });

        this.tagInput.addEventListener('input', () => {
            const start = this.tagInput.selectionStart;
            const end = this.tagInput.selectionEnd;
            const originalValue = this.tagInput.value;
            const newValue = originalValue.replace(/ /g, '_');

            if (originalValue !== newValue) {
                this.tagInput.value = newValue;
                this.tagInput.setSelectionRange(start, end);
            }

            this._cancelSuggestionsRequest();
            const val = this.tagInput.value.trim();
            if (!val) {
                this._lastSuggestionsQuery = '';
                this.hideSuggestions();
                return;
            }
            this._debounceTimer = setTimeout(() => {
                this._debounceTimer = null;
                this.loadTagSuggestions(val);
            }, 180);
        }, { signal });

        this.tagInput.addEventListener('focus', () => {
            const val = this.tagInput.value.trim();
            if (val) {
                const isVisible =
                    this.suggestionsContainer.style.display === 'block' &&
                    this._lastSuggestionsQuery === val;
                if (!isVisible) {
                    this.loadTagSuggestions(val);
                }
            } else {
                this._cancelSuggestionsRequest();
                this.hideSuggestions();
            }
        }, { signal });

        document.addEventListener('click', (e) => {
            const target = e.target as Node | null;
            if (
                target &&
                !this.tagInput.contains(target) &&
                !this.suggestionsContainer.contains(target)
            ) {
                this.hideSuggestions();
            }
        }, { signal });
    }

    private _setActiveSuggestion(index: number, items: HTMLElement[]): void {
        if (!items || items.length === 0) {
            this._activeSuggestionIndex = -1;
            this.tagInput.removeAttribute('aria-activedescendant');
            return;
        }
        const count = items.length;
        this._activeSuggestionIndex = ((index % count) + count) % count;
        items.forEach((el, i) => {
            const active = i === this._activeSuggestionIndex;
            el.classList.toggle('kb-active', active);
            el.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        const activeEl = items[this._activeSuggestionIndex];
        if (activeEl) {
            this.tagInput.setAttribute('aria-activedescendant', activeEl.id);
            activeEl.scrollIntoView({ block: 'nearest' });
        }
    }

    private _updateTagModeButton(): void {
        if (!this.tagModeToggle) return;

        const plusIcon = this.tagModeToggle.querySelector<HTMLElement>('.tag-mode-icon-plus');
        const minusIcon = this.tagModeToggle.querySelector<HTMLElement>('.tag-mode-icon-minus');

        if (this.tagMode === 'exclude') {
            this.tagModeToggle.classList.add('mode-exclude');
            if (plusIcon) plusIcon.style.display = 'none';
            if (minusIcon) minusIcon.style.display = 'block';
            this.tagModeToggle.title = 'Режим исключения тегов';
            this.tagModeToggle.setAttribute('aria-pressed', 'true');
            this.tagModeToggle.setAttribute(
                'aria-label',
                'Режим исключения тегов (нажмите для включения)',
            );
        } else {
            this.tagModeToggle.classList.remove('mode-exclude');
            if (plusIcon) plusIcon.style.display = 'block';
            if (minusIcon) minusIcon.style.display = 'none';
            this.tagModeToggle.title = 'Режим включения тегов';
            this.tagModeToggle.setAttribute('aria-pressed', 'false');
            this.tagModeToggle.setAttribute(
                'aria-label',
                'Режим включения тегов (нажмите для исключения)',
            );
        }
    }

    addTag(manualTag?: string, knownCount?: number): void {
        this._cancelSuggestionsRequest();
        this._lastSuggestionsQuery = '';
        const tag = (manualTag || this.tagInput.value).trim().replace(/ /g, '_');
        if (!tag || this.activeTags.some((t) => t.value === tag)) {
            this.tagInput.value = '';
            this.hideSuggestions();
            return;
        }
        const isActive = this.tagMode === 'include';
        const hasKnownCount = typeof knownCount === 'number' && Number.isFinite(knownCount);
        if (hasKnownCount) {
            this.activeTagsCounts[tag] = knownCount;
        }
        this.activeTags.push({ value: tag, active: isActive });
        this.tagInput.value = '';
        this.updateActiveTagsDisplay();
        this.hideSuggestions();
        this._persistTags();
        if (!hasKnownCount) {
            this._fetchAndStoreTagCount(tag);
        }

        if (!isActive && this.addExcludedTag) {
            this.addExcludedTag(tag);
        }
    }

    private _persistTags(): void {
        const persisted = this.activeTags.map((tagObj) => ({
            value: tagObj.value,
            active: tagObj.active,
        }));
        try {
            localStorage.setItem('r34_active_tags', JSON.stringify(persisted));
        } catch (e) {
            console.warn('Failed to persist active tags:', e);
        }
    }

    private _loadPersistedTags(): ActiveTagItem[] {
        try {
            const raw = localStorage.getItem('r34_active_tags');
            if (!raw) return [];
            const parsed = JSON.parse(raw) as unknown;
            if (!Array.isArray(parsed)) return [];
            return parsed
                .filter(
                    (tag): tag is { value: string; active?: boolean } =>
                        Boolean(tag) && typeof (tag as { value?: unknown }).value === 'string',
                )
                .map((tag) => ({
                    value: tag.value,
                    active: tag.active !== false,
                }));
        } catch (e) {
            console.warn('Failed to load persisted active tags:', e);
            return [];
        }
    }

    updateActiveTagsDisplay(): void {
        if (this._renderFrame !== null) {
            return;
        }

        this._renderFrame = requestAnimationFrame(() => {
            this._renderFrame = null;
            this._persistTags();

            const activeTags = this.activeTags.filter((t) => t.active);
            const inactiveTags = this.activeTags.filter((t) => !t.active);

            if (activeTags.length === 0 && inactiveTags.length === 0) {
                this.activeTagsContainer.innerHTML = '';
                return;
            }

            const existingTagsMap = new Map<string, HTMLElement>();
            this.activeTagsContainer.querySelectorAll<HTMLElement>('.tag').forEach((el) => {
                if (el.dataset.tagValue) {
                    existingTagsMap.set(el.dataset.tagValue, el);
                }
            });

            const renderTagList = (tagObjs: ActiveTagItem[], container: HTMLElement | null) => {
                if (!container) return;
                tagObjs.forEach((tagObj) => {
                    let tagEl = existingTagsMap.get(tagObj.value);
                    if (tagEl) {
                        existingTagsMap.delete(tagObj.value);

                        tagEl.className = 'tag' + (tagObj.active ? '' : ' inactive');
                        tagEl.style.animation = 'none';

                        const iconSpan = tagEl.querySelector('.tag-icon');
                        if (iconSpan) {
                            iconSpan.className =
                                'tag-icon' + (tagObj.active ? ' active-icon' : ' inactive-icon');
                            iconSpan.innerHTML = tagObj.active
                                ? icon('check', { size: 10, strokeWidth: 3 })
                                : icon('x', { size: 10, strokeWidth: 3 });
                        }

                        const countSpan = tagEl.querySelector('.tag-count');
                        if (countSpan) {
                            const tagCount = this.activeTagsCounts[tagObj.value];
                            if (tagCount !== undefined) {
                                countSpan.textContent = String(formatCount(tagCount));
                            }
                        }
                        container.appendChild(tagEl);
                    } else {
                        const originalIndex = this.activeTags.indexOf(tagObj);
                        tagEl = this.createTagDOMElement(tagObj, originalIndex);
                        container.appendChild(tagEl);
                    }
                });
            };

            // Excluded tags group
            let inactiveWrapper = this.activeTagsContainer.querySelector<HTMLElement>(
                '.tags-group-wrapper-inactive',
            );
            if (inactiveTags.length > 0) {
                if (!inactiveWrapper) {
                    inactiveWrapper = document.createElement('div');
                    inactiveWrapper.className = 'tags-group-wrapper tags-group-wrapper-inactive';

                    const groupHeader = document.createElement('div');
                    groupHeader.className = 'tags-group-label';

                    const ignoreExcluded =
                        localStorage.getItem('r34_ignore_excluded_tags') === 'true';

                    groupHeader.innerHTML = `
                        <button type="button" class="tags-group-title tags-group-collapse-btn" aria-expanded="${this.excludedTagsCollapsed ? 'false' : 'true'}">
                            <span class="group-dot inactive-dot"></span>
                            Исключенные теги
                            <svg class="tags-group-toggle ${this.excludedTagsCollapsed ? 'collapsed' : ''}" viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <polyline points="6 9 12 15 18 9"></polyline>
                            </svg>
                        </button>
                        <div class="tags-group-ignore-wrap">
                            <span class="tags-group-ignore-text">Игнорировать</span>
                            <label class="r34-toggle-switch r34-toggle-switch--compact">
                                <input type="checkbox" id="ignoreExcludedToggle" ${ignoreExcluded ? 'checked' : ''} aria-label="Игнорировать исключённые теги">
                                <span class="r34-slider"></span>
                            </label>
                        </div>
                    `;

                    const collapseButton = groupHeader.querySelector<HTMLButtonElement>(
                        '.tags-group-collapse-btn',
                    )!;
                    collapseButton.addEventListener('click', () => {
                        this.excludedTagsCollapsed = !this.excludedTagsCollapsed;
                        localStorage.setItem(
                            'r34_excluded_tags_collapsed',
                            this.excludedTagsCollapsed ? 'true' : 'false',
                        );
                        const toggle = groupHeader.querySelector('.tags-group-toggle');
                        const listWrapper = groupHeader.nextElementSibling;
                        if (toggle) toggle.classList.toggle('collapsed', this.excludedTagsCollapsed);
                        if (listWrapper) {
                            listWrapper.classList.toggle('collapsed', this.excludedTagsCollapsed);
                        }
                        collapseButton.setAttribute(
                            'aria-expanded',
                            this.excludedTagsCollapsed ? 'false' : 'true',
                        );
                    });

                    const ignoreToggle =
                        groupHeader.querySelector<HTMLInputElement>('#ignoreExcludedToggle')!;
                    ignoreToggle.onclick = (e) => {
                        e.stopPropagation();
                        localStorage.setItem(
                            'r34_ignore_excluded_tags',
                            ignoreToggle.checked ? 'true' : 'false',
                        );
                        if (this.onTagsChange) this.onTagsChange(this.getTagsQuery());
                    };

                    inactiveWrapper.appendChild(groupHeader);

                    const listWrapper = document.createElement('div');
                    listWrapper.className =
                        'tags-group-list-wrapper' + (this.excludedTagsCollapsed ? ' collapsed' : '');

                    const tagsContainer = document.createElement('div');
                    tagsContainer.className = 'tags-group-list';

                    listWrapper.appendChild(tagsContainer);
                    inactiveWrapper.appendChild(listWrapper);
                }

                renderTagList(inactiveTags, inactiveWrapper.querySelector('.tags-group-list'));
                this.activeTagsContainer.appendChild(inactiveWrapper);
            } else if (inactiveWrapper) {
                inactiveWrapper.remove();
            }

            // Included tags group
            let activeWrapper = this.activeTagsContainer.querySelector<HTMLElement>(
                '.tags-group-wrapper-active',
            );
            if (activeTags.length > 0) {
                if (!activeWrapper) {
                    activeWrapper = document.createElement('div');
                    activeWrapper.className = 'tags-group-wrapper tags-group-wrapper-active';

                    const groupHeader = document.createElement('div');
                    groupHeader.className = 'tags-group-label';

                    const ignoreIncluded =
                        localStorage.getItem('r34_ignore_included_tags') === 'true';

                    groupHeader.innerHTML = `
                        <button type="button" class="tags-group-title tags-group-collapse-btn" aria-expanded="${this.includedTagsCollapsed ? 'false' : 'true'}">
                            <span class="group-dot active-dot"></span>
                            Включенные теги
                            <svg class="tags-group-toggle ${this.includedTagsCollapsed ? 'collapsed' : ''}" viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                <polyline points="6 9 12 15 18 9"></polyline>
                            </svg>
                        </button>
                        <div class="tags-group-ignore-wrap">
                            <span class="tags-group-ignore-text">Игнорировать</span>
                            <label class="r34-toggle-switch r34-toggle-switch--compact">
                                <input type="checkbox" id="ignoreIncludedToggle" ${ignoreIncluded ? 'checked' : ''} aria-label="Игнорировать включённые теги">
                                <span class="r34-slider"></span>
                            </label>
                        </div>
                    `;

                    const collapseButton = groupHeader.querySelector<HTMLButtonElement>(
                        '.tags-group-collapse-btn',
                    )!;
                    collapseButton.addEventListener('click', () => {
                        this.includedTagsCollapsed = !this.includedTagsCollapsed;
                        localStorage.setItem(
                            'r34_included_tags_collapsed',
                            this.includedTagsCollapsed ? 'true' : 'false',
                        );
                        const toggle = groupHeader.querySelector('.tags-group-toggle');
                        const listWrapper = groupHeader.nextElementSibling;
                        if (toggle) toggle.classList.toggle('collapsed', this.includedTagsCollapsed);
                        if (listWrapper) {
                            listWrapper.classList.toggle('collapsed', this.includedTagsCollapsed);
                        }
                        collapseButton.setAttribute(
                            'aria-expanded',
                            this.includedTagsCollapsed ? 'false' : 'true',
                        );
                    });

                    const ignoreToggle =
                        groupHeader.querySelector<HTMLInputElement>('#ignoreIncludedToggle')!;
                    ignoreToggle.onclick = (e) => {
                        e.stopPropagation();
                        localStorage.setItem(
                            'r34_ignore_included_tags',
                            ignoreToggle.checked ? 'true' : 'false',
                        );
                        if (this.onTagsChange) this.onTagsChange(this.getTagsQuery());
                    };

                    activeWrapper.appendChild(groupHeader);

                    const listWrapper = document.createElement('div');
                    listWrapper.className =
                        'tags-group-list-wrapper' + (this.includedTagsCollapsed ? ' collapsed' : '');

                    const tagsContainer = document.createElement('div');
                    tagsContainer.className = 'tags-group-list';

                    listWrapper.appendChild(tagsContainer);
                    activeWrapper.appendChild(listWrapper);
                }

                renderTagList(activeTags, activeWrapper.querySelector('.tags-group-list'));
                this.activeTagsContainer.appendChild(activeWrapper);
            } else if (activeWrapper) {
                activeWrapper.remove();
            }

            existingTagsMap.forEach((el) => el.remove());
        });
    }

    createTagDOMElement(tagObj: ActiveTagItem, _i?: number): HTMLDivElement {
        const tagEl = document.createElement('div');
        tagEl.className = 'tag' + (tagObj.active ? '' : ' inactive');
        tagEl.dataset.tagValue = tagObj.value;

        const iconSpan = document.createElement('span');
        iconSpan.className = 'tag-icon' + (tagObj.active ? ' active-icon' : ' inactive-icon');
        iconSpan.innerHTML = tagObj.active
            ? icon('check', { size: 10, strokeWidth: 3 })
            : icon('x', { size: 10, strokeWidth: 3 });
        tagEl.appendChild(iconSpan);

        tagEl.appendChild(document.createTextNode(tagObj.value));

        const countSpan = document.createElement('span');
        countSpan.className = 'tag-count';

        const tagCount = this.activeTagsCounts[tagObj.value];
        countSpan.textContent = tagCount !== undefined ? String(formatCount(tagCount)) : '...';
        if (tagCount === undefined) {
            fetchTagCount(tagObj.value)
                .then((cnt) => {
                    this.activeTagsCounts[tagObj.value] = cnt;
                    countSpan.textContent = String(formatCount(cnt));
                })
                .catch(() => {
                    countSpan.textContent = '?';
                });
        }
        tagEl.appendChild(countSpan);

        const handleExclude = (obj: ActiveTagItem) => {
            if (!obj || obj.active === false) return;
            obj.active = false;
            if (this.addExcludedTag) {
                this.addExcludedTag(obj.value);
            }
            this._persistTags();
            this.updateActiveTagsDisplay();
        };

        const handleInclude = (obj: ActiveTagItem) => {
            if (!obj || obj.active === true) return;
            obj.active = true;
            if (this.removeExcludedTag) {
                this.removeExcludedTag(obj.value);
            }
            this._persistTags();
            this.updateActiveTagsDisplay();
        };

        const handleRemove = (obj: ActiveTagItem) => {
            const currentIdx = this.activeTags.indexOf(obj);
            if (currentIdx === -1) return;
            if (!obj.active && this.removeExcludedTag) {
                this.removeExcludedTag(obj.value);
            }
            this.activeTags.splice(currentIdx, 1);
            this._persistTags();
            this.updateActiveTagsDisplay();
        };

        const behavior = localStorage.getItem('r34_tag_click_behavior') || 'default';

        let pressTimer: ReturnType<typeof setTimeout> | null = null;
        let isLongPress = false;
        let startX = 0;
        let startY = 0;

        const startUniversalPress = (e: TouchEvent | MouseEvent) => {
            isLongPress = false;
            const touch = 'touches' in e && e.touches[0] ? e.touches[0] : (e as MouseEvent);
            if (!touch) return;
            startX = touch.clientX;
            startY = touch.clientY;

            pressTimer = setTimeout(() => {
                isLongPress = true;
                const currentIdx = this.activeTags.indexOf(tagObj);
                if (currentIdx !== -1) {
                    if (behavior === 'longpress') {
                        if (tagObj.active) {
                            handleExclude(tagObj);
                        } else {
                            handleInclude(tagObj);
                        }
                        if (navigator.vibrate) {
                            try {
                                navigator.vibrate(40);
                            } catch {
                                // ignore
                            }
                        }
                        tagEl.classList.add('long-pressed-feedback');
                        setTimeout(() => tagEl.classList.remove('long-pressed-feedback'), 300);
                    } else if (!tagObj.active) {
                        handleInclude(tagObj);
                        if (navigator.vibrate) {
                            try {
                                navigator.vibrate(40);
                            } catch {
                                // ignore
                            }
                        }
                        tagEl.classList.add('long-pressed-feedback');
                        setTimeout(() => tagEl.classList.remove('long-pressed-feedback'), 300);
                    }
                }
            }, 500);
        };

        const cancelUniversalPress = () => {
            if (pressTimer) {
                clearTimeout(pressTimer);
                pressTimer = null;
            }
        };

        const moveUniversalPress = (e: TouchEvent) => {
            if (!pressTimer) return;
            const touch = e.touches && e.touches[0];
            if (!touch) return;
            if (Math.hypot(touch.clientX - startX, touch.clientY - startY) > 10) {
                cancelUniversalPress();
            }
        };

        tagEl.addEventListener('touchstart', (e) => startUniversalPress(e), { passive: true });
        tagEl.addEventListener(
            'touchend',
            (e) => {
                cancelUniversalPress();
                if (isLongPress) {
                    e.preventDefault();
                    e.stopPropagation();
                }
            },
            { passive: false },
        );
        tagEl.addEventListener('touchmove', moveUniversalPress, { passive: true });
        tagEl.addEventListener('touchcancel', cancelUniversalPress, { passive: true });

        tagEl.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            startUniversalPress(e);
        });
        tagEl.addEventListener('mouseup', cancelUniversalPress);
        tagEl.addEventListener('mouseleave', cancelUniversalPress);

        if (behavior === 'default') {
            tagEl.onclick = (e) => {
                e.stopPropagation();
                if (isLongPress) {
                    isLongPress = false;
                    return;
                }
                if (this.activeTags.indexOf(tagObj) === -1) return;

                if (e.shiftKey && !tagObj.active) {
                    handleInclude(tagObj);
                } else if (tagObj.active) {
                    handleExclude(tagObj);
                } else {
                    handleRemove(tagObj);
                }
            };
        } else if (behavior === 'dblclick') {
            let clickTimer: ReturnType<typeof setTimeout> | null = null;
            tagEl.onclick = (e) => {
                e.stopPropagation();
                if (isLongPress) {
                    isLongPress = false;
                    return;
                }
                if (this.activeTags.indexOf(tagObj) === -1) return;

                if (e.shiftKey && !tagObj.active) {
                    handleInclude(tagObj);
                    return;
                }

                if (clickTimer === null) {
                    clickTimer = setTimeout(() => {
                        clickTimer = null;
                        handleRemove(tagObj);
                    }, 250);
                } else {
                    clearTimeout(clickTimer);
                    clickTimer = null;
                    handleExclude(tagObj);
                }
            };
        } else if (behavior === 'longpress') {
            tagEl.onclick = (e) => {
                e.stopPropagation();
                if (isLongPress) {
                    isLongPress = false;
                    return;
                }
                if (this.activeTags.indexOf(tagObj) === -1) return;

                if (e.shiftKey && !tagObj.active) {
                    handleInclude(tagObj);
                } else {
                    handleRemove(tagObj);
                }
            };
        }

        return tagEl;
    }

    private _fetchAndStoreTagCount(tag: string): void {
        fetchTagCount(tag)
            .then((cnt) => {
                this.activeTagsCounts[tag] = cnt;
                const formatted = String(formatCount(cnt));
                if (this.activeTagsContainer) {
                    this.activeTagsContainer.querySelectorAll<HTMLElement>('.tag').forEach((el) => {
                        if (el.dataset.tagValue === tag) {
                            const countSpan = el.querySelector('.tag-count');
                            if (countSpan) countSpan.textContent = formatted;
                        }
                    });
                }
            })
            .catch(() => {});
    }

    getTagsQuery(): string {
        const ignoreExcluded = localStorage.getItem('r34_ignore_excluded_tags') === 'true';
        const ignoreIncluded = localStorage.getItem('r34_ignore_included_tags') === 'true';

        const normalizeTagForQuery = (tagValue: string) => {
            const trimmed = (tagValue || '').trim();
            return trimmed.startsWith('creator:') ? trimmed.replace('creator:', '') : trimmed;
        };

        const active = this.activeTags
            .filter((t) => t.active)
            .map((t) => normalizeTagForQuery(t.value));
        const inactive = this.activeTags
            .filter((t) => !t.active)
            .map((t) => normalizeTagForQuery(t.value));

        const activeToUse = ignoreIncluded ? [] : active.filter(Boolean);
        const inactiveToUse = ignoreExcluded ? [] : inactive.filter(Boolean);

        const apiInactive = inactiveToUse.slice(0, 4);
        const apiTags = [...activeToUse, ...apiInactive.map((t) => '-' + t)];
        return apiTags.join(' ');
    }

    private _submitSearch(): void {
        this._cancelSuggestionsRequest();
        this.hideSuggestions();
        const query = this.getTagsQuery();
        if (this.onTagsChange) this.onTagsChange(query);
    }

    loadTagSuggestions(value: string): void {
        const trimmed = (value || '').trim();
        this._cancelSuggestionsRequest();
        if (!trimmed) {
            this._lastSuggestionsQuery = '';
            this.hideSuggestions();
            return;
        }

        const seq = this._autocompleteSeq;
        const controller = new AbortController();
        this._autocompleteAbort = controller;
        this._lastSuggestionsQuery = trimmed;

        fetchAutocomplete(trimmed, '', controller.signal)
            .then((data) => {
                if (seq !== this._autocompleteSeq) return;
                if (this._autocompleteAbort === controller) {
                    this._autocompleteAbort = null;
                }
                this.displaySuggestions(data as TagSuggestionItem[]);
            })
            .catch((e) => {
                if ((e as Error)?.name === 'AbortError' || seq !== this._autocompleteSeq) {
                    return;
                }
                console.error('Error loading suggestions:', e);
                this.hideSuggestions();
            });
    }

    async getSuggestions(value: string): Promise<TagSuggestionItem[]> {
        if (!value) return [];
        try {
            return (await fetchAutocomplete(value, '')) as TagSuggestionItem[];
        } catch {
            return [];
        }
    }

    displaySuggestions(suggestions: TagSuggestionItem[]): void {
        this.suggestionsContainer.innerHTML = '';
        this._activeSuggestionIndex = -1;
        this.tagInput.removeAttribute('aria-activedescendant');
        if (!suggestions || suggestions.length === 0) {
            this.hideSuggestions();
            return;
        }
        const fragment = document.createDocumentFragment();
        suggestions.forEach((suggestion) => {
            const item = document.createElement('div');
            item.className = 'suggestion-item';
            item.id = `r34-suggestion-${++this._suggestionCounter}`;
            item.setAttribute('role', 'option');
            item.setAttribute('aria-selected', 'false');

            const displayValue = suggestion.value || suggestion.label || '';
            const tagValue = suggestion.value || suggestion.label || '';
            item.dataset.tagValue = tagValue;

            item.appendChild(document.createTextNode(displayValue));
            const countSpan = document.createElement('span');

            let count: number | null = null;
            if (suggestion.label) {
                const match = suggestion.label.match(/\((\d+)\)$/);
                if (match) {
                    count = parseInt(match[1], 10);
                }
            }
            if (count === null && suggestion.count !== undefined) {
                count = suggestion.count;
            }

            if (count !== null && Number.isFinite(count)) {
                item.dataset.tagCount = String(count);
                countSpan.textContent = String(formatCount(count));
            } else {
                countSpan.style.display = 'none';
            }
            item.appendChild(countSpan);
            item.onclick = (e) => {
                e.stopPropagation();
                e.preventDefault();
                this.addTag(tagValue, count !== null && Number.isFinite(count) ? count : undefined);
            };
            fragment.appendChild(item);
        });
        this.suggestionsContainer.appendChild(fragment);
        this.suggestionsContainer.style.display = 'block';
        this.suggestionsContainer.classList.add('visible');
        this.tagInput.setAttribute('aria-expanded', 'true');
    }

    hideSuggestions(): void {
        this.suggestionsContainer.style.display = 'none';
        this.suggestionsContainer.classList.remove('visible');
        this._activeSuggestionIndex = -1;
        this.tagInput.setAttribute('aria-expanded', 'false');
        this.tagInput.removeAttribute('aria-activedescendant');
    }
}
