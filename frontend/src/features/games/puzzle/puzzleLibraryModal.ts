import { fetchPuzzleCompleted } from '../../../shared/services/api';
import { makeCustomDropdown } from '../../../shared/ui/customDropdown';
import { localeTag, t } from '../../../shared/i18n/i18n';
import { icon } from '../../../shared/utils/icons';
import { showConfirmModal } from '../../../modals/confirmModal';
import { showToast } from '../../../shared/utils/toast';
import { PuzzleStorage } from './puzzleStorage';
import {
    escapeHtml,
    copyTextToClipboard,
    safeVariantList,
    formatTimeFull,
    closeLibraryModalElement,
    releaseModalOpen,
} from './puzzleModalUtils';
import { showPuzzleStats } from './puzzleStatsModal';
import { apiFetch } from '../../../shared/services/backend';

function ruPlural(n: number, one: string, few: string, many: string): string {
    const abs = Math.abs(Math.trunc(Number(n) || 0));
    const mod100 = abs % 100;
    const mod10 = abs % 10;
    if (mod100 >= 11 && mod100 <= 19) return many;
    if (mod10 === 1) return one;
    if (mod10 >= 2 && mod10 <= 4) return few;
    return many;
}

function formatRelativeDate(puzzle: any): string {
    const d = PuzzleStorage.getPuzzleDate(puzzle);
    if (!d) return '—';
    const diffMs = Date.now() - d.getTime();
    if (diffMs < 0) {
        return d.toLocaleDateString(localeTag(), { day: 'numeric', month: 'short', year: 'numeric' });
    }
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'Только что';
    if (diffMin < 60) return `${diffMin} мин. назад`;
    const diffHours = Math.floor(diffMs / 3600000);
    if (diffHours < 24) return `${diffHours} ч. назад`;
    const diffDays = Math.floor(diffMs / 86400000);
    if (diffDays === 1) return 'Вчера';
    if (diffDays < 7) return `${diffDays} дн. назад`;
    return d.toLocaleDateString(localeTag(), { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatExactDate(puzzle: any): string {
    const d = PuzzleStorage.getPuzzleDate(puzzle);
    if (!d) return '';
    return d.toLocaleString(localeTag(), {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function matchesDifficultyFilter(puzzle: any, filterKey: string): boolean {
    if (!filterKey || filterKey === 'all') return true;
    const variants = safeVariantList(puzzle);
    if (!variants.length) return false;
    return variants.some((v: any) => {
        if (filterKey === 'small') return v.pieces < 40;
        if (filterKey === 'medium') return v.pieces >= 40 && v.pieces <= 80;
        if (filterKey === 'large') return v.pieces > 80;
        return true;
    });
}

function setThumbSrc(img: HTMLImageElement, puzzles: any[]): void {
    const pid = img.dataset.postId;
    const puzzle = puzzles.find((p) => PuzzleStorage.getPuzzleId(p) === pid);
    if (!puzzle) return;
    const src = PuzzleStorage.getPuzzleImageUrl(puzzle);
    if (src) {
        img.src = src;
        img.onerror = () => {
            if (!img.dataset.fallback && puzzle.imageUrl && img.src !== puzzle.imageUrl) {
                img.dataset.fallback = '1';
                img.src = puzzle.imageUrl;
            }
        };
    } else if (puzzle?.post?.id || puzzle?.id || puzzle?.postId) {
        PuzzleStorage.resolvePuzzleImageUrl(puzzle)
            .then((r) => {
                if (r) img.src = r;
            })
            .catch(() => {});
    }
}

async function confirmClear(_puzzleGame: any, completedPuzzles: any[]): Promise<any[]> {
    const confirmed = await showConfirmModal(
        t('Очистить библиотеку'),
        t('Удалить все собранные пазлы? Это действие необратимо.'),
        { confirmLabel: t('Очистить всё') }
    );
    if (!confirmed) return completedPuzzles;
    try {
        const resp = await apiFetch('/api/puzzle-completed', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ puzzles: [] }),
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        return [];
    } catch (e) {
        console.error('[Puzzle Library] failed to clear on server:', e);
        showToast(t('Не удалось очистить библиотеку'), 'danger');
        return completedPuzzles;
    }
}

export async function showCompletedModal(puzzleGame: any): Promise<void> {
    if (puzzleGame._animationFrameId) {
        cancelAnimationFrame(puzzleGame._animationFrameId);
        puzzleGame._animationFrameId = null;
    }
    if (puzzleGame.board) {
        puzzleGame.board.style.display = 'none';
    }

    const loadingModal = document.createElement('div');
    loadingModal.className = 'puzzle-loading-overlay';
    loadingModal.innerHTML = `
        <div class="puzzle-loading-content">
            <div class="puzzle-loading-spinner"></div>
            <div class="puzzle-loading-title">Загрузка библиотеки...</div>
            <div class="puzzle-loading-subtext">Синхронизация с базой данных</div>
        </div>`;
    document.body.appendChild(loadingModal);

    let completedPuzzles: any[] = [];
    try {
        completedPuzzles = await fetchPuzzleCompleted();
    } catch (e) {
        console.error('[Puzzle Library] failed to load:', e);
    }
    loadingModal.remove();

    if (!Array.isArray(completedPuzzles)) completedPuzzles = [];

    const modal = document.createElement('div') as HTMLDivElement & {
        _cleanupEsc?: () => void;
        _sortDropdown?: any;
    };
    modal.className = 'puzzle-lib-modal-overlay';
    modal.innerHTML = `
        <div class="puzzle-lib-modal-content" role="dialog" aria-modal="true" aria-label="Библиотека пазлов">
            <div class="puzzle-lib-header">
                <div class="puzzle-lib-title-container" id="puzzle-lib-title-bar" title="Наверх">
                    <h2 class="puzzle-lib-title">${icon('trophy', { size: 22 })} <span>Библиотека Пазлов</span></h2>
                    <span class="puzzle-lib-count-badge" id="puzzle-lib-count">${completedPuzzles.length}</span>
                </div>
                <button type="button" class="puzzle-lib-close-btn" id="puzzle-lib-close" title="Закрыть" aria-label="Закрыть">${icon('x', { size: 18 })}</button>
            </div>
            <div class="puzzle-lib-scroll" id="puzzle-lib-scroll">
                <div class="puzzle-lib-toolbar">
                    <input type="text" class="puzzle-lib-search" id="puzzle-lib-search" placeholder="Поиск по ID..." autocomplete="off">
                    <select class="puzzle-lib-sort" id="puzzle-lib-sort">
                        <option value="recent">Сначала новые</option>
                        <option value="oldest">Сначала старые</option>
                        <option value="pieces_desc">Больше деталей</option>
                        <option value="pieces_asc">Меньше деталей</option>
                        <option value="best">Лучшее время</option>
                    </select>
                    <button type="button" class="puzzle-lib-select-btn" id="puzzle-lib-select" title="Выбрать несколько" aria-label="Выбрать">${icon('checkSquare', { size: 16 })}<span class="puzzle-lib-btn-label">Выбрать</span></button>
                    <button type="button" class="puzzle-lib-trash-btn" id="puzzle-lib-trash" title="Корзина (удалённые пазлы)" aria-label="Корзина">${icon('trash', { size: 16 })}<span class="puzzle-lib-btn-label">Корзина</span></button>
                    <button type="button" class="puzzle-lib-restore-all-btn" id="puzzle-lib-restore-all" title="Восстановить всё" aria-label="Восстановить всё" hidden>${icon('refresh', { size: 16 })}<span class="puzzle-lib-btn-label">Восстановить всё</span></button>
                    <button type="button" class="puzzle-lib-clear-btn" id="puzzle-lib-clear" title="Очистить библиотеку" aria-label="Очистить библиотеку">${icon('broom', { size: 16 })}<span class="puzzle-lib-btn-label">Очистить</span></button>
                </div>
                <div class="puzzle-lib-filters" id="puzzle-lib-filters" role="group" aria-label="Фильтр по деталям">
                    <button type="button" class="puzzle-lib-filter-chip active" data-diff="all">Все</button>
                    <button type="button" class="puzzle-lib-filter-chip" data-diff="small">&lt; 40 дет.</button>
                    <button type="button" class="puzzle-lib-filter-chip" data-diff="medium">40–80 дет.</button>
                    <button type="button" class="puzzle-lib-filter-chip" data-diff="large">80+ дет.</button>
                </div>
                <div class="puzzle-lib-trash-banner" id="puzzle-lib-trash-banner" hidden>
                    ${icon('info', { size: 16 })}
                    <span>Удалённые пазлы хранятся в корзине 20 дней, после чего удаляются автоматически.</span>
                </div>
                <div class="puzzle-lib-summary" id="puzzle-lib-summary"></div>
                <div class="puzzle-lib-grid" id="puzzle-lib-grid"></div>
            </div>
            <div class="puzzle-lib-selection-bar" id="puzzle-lib-selection-bar" hidden>
                <span class="puzzle-lib-selection-count" id="puzzle-lib-selection-count">Выбрано: 0</span>
                <div class="puzzle-lib-selection-actions">
                    <button type="button" class="puzzle-lib-sel-all-btn" id="puzzle-lib-sel-all">Выделить все</button>
                    <button type="button" class="puzzle-lib-sel-action-btn" id="puzzle-lib-sel-action" disabled>Удалить (0)</button>
                    <button type="button" class="puzzle-lib-sel-cancel-btn" id="puzzle-lib-sel-cancel">Отмена</button>
                </div>
            </div>
        </div>`;

    const grid = modal.querySelector('#puzzle-lib-grid') as HTMLDivElement;
    const scrollContainer = modal.querySelector('#puzzle-lib-scroll') as HTMLDivElement | null;
    const titleBar = modal.querySelector('#puzzle-lib-title-bar') as HTMLDivElement | null;
    if (titleBar && scrollContainer) {
        titleBar.onclick = () => {
            if (scrollContainer.scrollTop > 0) {
                scrollContainer.scrollTo({ top: 0, behavior: 'smooth' });
            }
        };
    }
    const summaryEl = modal.querySelector('#puzzle-lib-summary') as HTMLDivElement;
    const filtersEl = modal.querySelector('#puzzle-lib-filters') as HTMLDivElement;
    const trashBannerEl = modal.querySelector('#puzzle-lib-trash-banner') as HTMLDivElement;
    const searchEl = modal.querySelector('#puzzle-lib-search') as HTMLInputElement;
    const sortEl = modal.querySelector('#puzzle-lib-sort') as HTMLSelectElement;
    const countEl = modal.querySelector('#puzzle-lib-count') as HTMLSpanElement;
    const selectBtn = modal.querySelector('#puzzle-lib-select') as HTMLButtonElement;
    const clearBtn = modal.querySelector('#puzzle-lib-clear') as HTMLButtonElement;
    const restoreAllBtn = modal.querySelector('#puzzle-lib-restore-all') as HTMLButtonElement;
    const trashBtn = modal.querySelector('#puzzle-lib-trash') as HTMLButtonElement;
    const titleEl = modal.querySelector('.puzzle-lib-title') as HTMLHeadingElement;
    const selectionBar = modal.querySelector('#puzzle-lib-selection-bar') as HTMLDivElement;
    const selectionCountEl = modal.querySelector('#puzzle-lib-selection-count') as HTMLSpanElement;
    const selectAllBtn = modal.querySelector('#puzzle-lib-sel-all') as HTMLButtonElement;
    const batchActionBtn = modal.querySelector('#puzzle-lib-sel-action') as HTMLButtonElement;
    const cancelSelectBtn = modal.querySelector('#puzzle-lib-sel-cancel') as HTMLButtonElement;

    const state: {
        query: string;
        diff: string;
        sort: string;
        view: 'library' | 'trash';
        trash: any[];
        selectMode: boolean;
        selectedIds: Set<string>;
        visibleList: any[];
    } = {
        query: '',
        diff: 'all',
        sort: 'recent',
        view: 'library',
        trash: [],
        selectMode: false,
        selectedIds: new Set(),
        visibleList: [],
    };

    let activeIo: IntersectionObserver | null = null;

    const syncSelectionBar = () => {
        selectionBar.hidden = !state.selectMode;
        selectBtn.classList.toggle('active', state.selectMode);
        if (!state.selectMode) return;

        const count = state.selectedIds.size;
        selectionCountEl.innerHTML = `Выбрано: ${count}`;

        const visibleIds = state.visibleList.map((p) => PuzzleStorage.getPuzzleId(p)).filter(Boolean);
        const allSelected = visibleIds.length > 0 && visibleIds.every((id) => state.selectedIds.has(id));
        selectAllBtn.innerHTML = allSelected ? 'Снять выбор' : 'Выделить все';
        selectAllBtn.disabled = visibleIds.length === 0;

        batchActionBtn.disabled = count === 0;
        if (state.view === 'trash') {
            batchActionBtn.classList.add('is-restore');
            batchActionBtn.innerHTML = `Восстановить (${count})`;
        } else {
            batchActionBtn.classList.remove('is-restore');
            batchActionBtn.innerHTML = `Удалить (${count})`;
        }
    };

    const setSelectMode = (enabled: boolean) => {
        state.selectMode = !!enabled;
        if (!state.selectMode) state.selectedIds.clear();
        syncSelectionBar();
        applyView();
    };

    const renderSummary = (list: any[]) => {
        if (state.view === 'trash') {
            summaryEl.innerHTML = '';
            return;
        }
        const s = PuzzleStorage.summarize(list);
        if (s.total === 0) {
            summaryEl.innerHTML = '';
            return;
        }
        const best = s.bestTime != null ? formatTimeFull(s.bestTime) : '—';
        summaryEl.innerHTML = `
            <div class="puzzle-lib-summary-item"><span class="puzzle-lib-summary-value">${s.total}</span><span class="puzzle-lib-summary-label">пазлов</span></div>
            <div class="puzzle-lib-summary-item"><span class="puzzle-lib-summary-value">${s.totalVariants}</span><span class="puzzle-lib-summary-label">вариантов</span></div>
            <div class="puzzle-lib-summary-item"><span class="puzzle-lib-summary-value">${formatTimeFull(s.totalTime)}</span><span class="puzzle-lib-summary-label">всего времени</span></div>
            <div class="puzzle-lib-summary-item"><span class="puzzle-lib-summary-value">${s.totalMoves}</span><span class="puzzle-lib-summary-label">всего ходов</span></div>
            <div class="puzzle-lib-summary-item"><span class="puzzle-lib-summary-value">${best}</span><span class="puzzle-lib-summary-label">лучшее время</span></div>`;
    };

    const resetFiltersForView = () => {
        state.query = '';
        state.diff = 'all';
        searchEl.value = '';
        filtersEl.querySelectorAll('.puzzle-lib-filter-chip').forEach((node) => {
            const btn = node as HTMLButtonElement;
            btn.classList.toggle('active', (btn.dataset.diff || 'all') === 'all');
        });
    };

    const syncToolbarVisibility = () => {
        const inTrash = state.view === 'trash';
        const source = inTrash ? state.trash : completedPuzzles;
        trashBtn.classList.toggle('active', inTrash);
        trashBannerEl.hidden = !inTrash;
        selectBtn.hidden = source.length === 0;
        if (source.length === 0 && state.selectMode) {
            state.selectMode = false;
            state.selectedIds.clear();
        }
        clearBtn.hidden = inTrash || completedPuzzles.length === 0;
        restoreAllBtn.hidden = !inTrash || state.trash.length === 0;
        if (titleEl.dataset.view !== state.view) {
            titleEl.dataset.view = state.view;
            titleEl.innerHTML = inTrash
                ? `${icon('trash', { size: 22 })} <span>Корзина</span>`
                : `${icon('trophy', { size: 22 })} <span>Библиотека Пазлов</span>`;
        }
    };

    const openTrash = async () => {
        const trash = await PuzzleStorage.fetchTrash();
        state.view = 'trash';
        state.trash = Array.isArray(trash) ? trash : [];
        state.selectedIds.clear();
        state.selectMode = false;
        resetFiltersForView();
        syncToolbarVisibility();
        syncSelectionBar();
        applyView();
    };

    const exitTrash = () => {
        state.view = 'library';
        state.trash = [];
        state.selectedIds.clear();
        state.selectMode = false;
        resetFiltersForView();
        syncToolbarVisibility();
        syncSelectionBar();
        applyView();
    };

    const renderGrid = (list: any[]) => {
        if (activeIo) {
            activeIo.disconnect();
            activeIo = null;
        }
        grid.innerHTML = '';
        countEl.textContent = String(list.length);
        state.visibleList = list;
        syncToolbarVisibility();
        syncSelectionBar();

        if (list.length === 0) {
            const hasFilters = Boolean(state.query.trim() || state.diff !== 'all');
            let emptyTitle = 'Библиотека пуста';
            let emptySubtitle = 'Начните собирать пазлы, чтобы они появились здесь!';
            let emptyIcon = 'puzzle';

            if (hasFilters) {
                emptyTitle = 'Ничего не найдено';
                emptySubtitle = 'Попробуйте другой ID или фильтр';
                emptyIcon = 'search';
            } else if (state.view === 'trash') {
                emptyTitle = 'Корзина пуста';
                emptySubtitle = 'Удалённые пазлы будут появляться здесь.';
                emptyIcon = 'trash';
            }

            grid.innerHTML = `
                <div class="puzzle-lib-empty-container">
                    <div class="puzzle-lib-empty-icon">${icon(emptyIcon, { size: 48 })}</div>
                    <div class="puzzle-lib-empty-title">${emptyTitle}</div>
                    <div class="puzzle-lib-empty-subtitle">${emptySubtitle}</div>
                </div>`;
            return;
        }

        const fragment = document.createDocumentFragment();

        list.forEach((puzzle, index) => {
            const variants = safeVariantList(puzzle);
            const postId = PuzzleStorage.getPuzzleId(puzzle);
            const bestRaw = PuzzleStorage.getBestVariant(puzzle);
            const bestPieces = bestRaw ? PuzzleStorage.getVariantPieces(bestRaw) : 0;
            const bestTime = bestRaw ? Number(bestRaw.time) : -1;
            const isDeleted = !!puzzle.is_deleted;
            const isSelected = state.selectMode && postId && state.selectedIds.has(postId);

            const card = document.createElement('div');
            card.className =
                'puzzle-lib-card' +
                (isDeleted ? ' is-deleted' : '') +
                (state.selectMode ? ' is-selectable' : '') +
                (isSelected ? ' is-selected' : '');
            card.dataset.postId = postId;

            const variantsHtml = variants
                .map((v: any) => {
                    const isBest = bestRaw && v.pieces === bestPieces && v.time === bestTime;
                    const movesWord = ruPlural(v.moves, 'ход', 'хода', 'ходов');
                    return `<div class="puzzle-lib-variant-info${isBest ? ' is-best' : ''}">
                    <span class="puzzle-lib-variant-size">${v.cols}×${v.rows} <span class="puzzle-lib-variant-pieces">(${v.pieces})</span></span>
                    <span class="puzzle-lib-variant-time">${formatTimeFull(v.time)} • ${v.moves} ${movesWord}${isBest ? ' ' + icon('trophy', { size: 12 }) : ''}</span>
                </div>`;
                })
                .join('');

            const thumbOverlayHtml = state.selectMode
                ? `<div class="puzzle-lib-select-indicator${isSelected ? ' is-checked' : ''}" aria-hidden="true">${isSelected ? icon('check', { size: 14 }) : ''}</div>`
                : `<div class="puzzle-lib-card-badge">#${index + 1}</div>
                   <div class="puzzle-lib-card-actions">
                       ${
                           isDeleted
                               ? `<button type="button" class="puzzle-lib-restore-btn" title="Восстановить пазл" aria-label="Восстановить пазл">${icon('refresh', { size: 15 })}</button>`
                               : `<button type="button" class="puzzle-lib-delete-btn" title="Удалить пазл" aria-label="Удалить пазл">${icon('trash', { size: 15 })}</button>`
                       }
                   </div>`;

            const exactDate = formatExactDate(puzzle);
            const variantWord = ruPlural(variants.length, 'вариант', 'варианта', 'вариантов');

            card.innerHTML = `
                <div class="puzzle-lib-thumb-container">
                    ${thumbOverlayHtml}
                    <img class="puzzle-lib-thumb" alt="Превью пазла" loading="lazy" data-post-id="${escapeHtml(postId)}">
                </div>
                <div class="puzzle-lib-info">
                    <div class="puzzle-lib-variant-count">${icon('box', { size: 14 })} ${variants.length} ${variantWord}</div>
                    <div class="puzzle-lib-date-row">
                        <div class="puzzle-lib-date"${exactDate ? ` title="${escapeHtml(exactDate)}"` : ''}>${icon('clock', { size: 12 })} <span>${escapeHtml(formatRelativeDate(puzzle))}</span></div>
                        ${postId ? `<div class="puzzle-lib-post-badge" title="Нажмите, чтобы скопировать ID">ID: ${escapeHtml(postId)}</div>` : ''}
                    </div>
                    <div class="puzzle-lib-variants-container">${variantsHtml}</div>
                </div>`;

            fragment.appendChild(card);
        });

        grid.appendChild(fragment);

        const pool = state.view === 'trash' ? state.trash : completedPuzzles;
        const thumbs = grid.querySelectorAll('.puzzle-lib-thumb');
        if ('IntersectionObserver' in window) {
            activeIo = new IntersectionObserver(
                (entries) => {
                    entries.forEach((entry) => {
                        if (!entry.isIntersecting) return;
                        const img = entry.target as HTMLImageElement;
                        activeIo?.unobserve(img);
                        setThumbSrc(img, pool);
                    });
                },
                { rootMargin: '200px' }
            );
            thumbs.forEach((img) => activeIo!.observe(img));
        } else {
            thumbs.forEach((img) => setThumbSrc(img as HTMLImageElement, pool));
        }
    };

    const applyView = () => {
        const source = state.view === 'trash' ? state.trash : completedPuzzles;
        let list = source.slice();

        if (state.query) {
            const q = state.query
                .toLowerCase()
                .trim()
                .replace(/^(?:id\s*:?\s*|#)+/i, '')
                .trim();
            if (q) {
                list = list.filter((p) => PuzzleStorage.getPuzzleId(p).toLowerCase().includes(q));
            }
        }
        if (state.diff !== 'all') {
            list = list.filter((p) => matchesDifficultyFilter(p, state.diff));
        }

        list.sort((a, b) => {
            const da = PuzzleStorage.getPuzzleDate(a);
            const db = PuzzleStorage.getPuzzleDate(b);
            const ta = da ? da.getTime() : 0;
            const tb = db ? db.getTime() : 0;
            switch (state.sort) {
                case 'oldest':
                    return ta - tb;
                case 'pieces_desc': {
                    const maxA = Math.max(0, ...safeVariantList(a).map((v: any) => v.pieces));
                    const maxB = Math.max(0, ...safeVariantList(b).map((v: any) => v.pieces));
                    return maxB - maxA;
                }
                case 'pieces_asc': {
                    const minA = Math.min(Infinity, ...safeVariantList(a).map((v: any) => v.pieces));
                    const minB = Math.min(Infinity, ...safeVariantList(b).map((v: any) => v.pieces));
                    return (isFinite(minA) ? minA : 0) - (isFinite(minB) ? minB : 0);
                }
                case 'best': {
                    const ba = PuzzleStorage.summarize([a]).bestTime;
                    const bb = PuzzleStorage.summarize([b]).bestTime;
                    return (ba ?? Infinity) - (bb ?? Infinity);
                }
                case 'recent':
                default:
                    return tb - ta;
            }
        });

        renderGrid(list);
        renderSummary(list);
    };

    searchEl.addEventListener('input', () => {
        state.query = searchEl.value;
        applyView();
    });
    sortEl.addEventListener('change', () => {
        state.sort = sortEl.value;
        applyView();
    });
    filtersEl.addEventListener('click', (e: MouseEvent) => {
        const chip = (e.target as HTMLElement | null)?.closest('.puzzle-lib-filter-chip') as HTMLButtonElement | null;
        if (!chip) return;
        state.diff = chip.dataset.diff || 'all';
        filtersEl.querySelectorAll('.puzzle-lib-filter-chip').forEach((btn) => {
            btn.classList.toggle('active', btn === chip);
        });
        applyView();
    });
    selectBtn.addEventListener('click', () => setSelectMode(!state.selectMode));
    cancelSelectBtn.addEventListener('click', () => setSelectMode(false));
    selectAllBtn.addEventListener('click', () => {
        const visibleIds = state.visibleList.map((p) => PuzzleStorage.getPuzzleId(p)).filter(Boolean);
        const allSelected = visibleIds.length > 0 && visibleIds.every((id) => state.selectedIds.has(id));
        if (allSelected) {
            visibleIds.forEach((id) => state.selectedIds.delete(id));
        } else {
            visibleIds.forEach((id) => state.selectedIds.add(id));
        }
        applyView();
    });
    batchActionBtn.addEventListener('click', async () => {
        if (!state.selectedIds.size) return;
        const pool = state.view === 'trash' ? state.trash : completedPuzzles;
        const targets = pool.filter((p) => state.selectedIds.has(PuzzleStorage.getPuzzleId(p)));
        if (!targets.length) return;

        if (state.view === 'trash') {
            const confirmed = await showConfirmModal(
                t('Восстановить выбранные'),
                t('Вернуть выбранные пазлы в библиотеку?'),
                { confirmLabel: t('Восстановить') }
            );
            if (!confirmed) return;
            batchActionBtn.disabled = true;
            try {
                const restoredIds = new Set(targets.map((p) => PuzzleStorage.getPuzzleId(p)));
                completedPuzzles = await PuzzleStorage.restoreMany(targets);
                state.trash = state.trash.filter((p) => !restoredIds.has(PuzzleStorage.getPuzzleId(p)));
                state.selectedIds.clear();
                state.selectMode = false;
                if (state.trash.length === 0) exitTrash();
                else {
                    syncSelectionBar();
                    applyView();
                }
            } catch (e) {
                console.error('[Puzzle Library] batch restore failed:', e);
                showToast(t('Не удалось восстановить пазл'), 'danger');
            } finally {
                batchActionBtn.disabled = state.selectedIds.size === 0;
            }
        } else {
            const confirmed = await showConfirmModal(
                t('Удалить выбранные'),
                t('Пазл будет перемещён в корзину на 20 дней.'),
                { confirmLabel: t('Удалить') }
            );
            if (!confirmed) return;
            batchActionBtn.disabled = true;
            try {
                completedPuzzles = await PuzzleStorage.deleteMany(targets, completedPuzzles);
                state.selectedIds.clear();
                state.selectMode = false;
                syncSelectionBar();
                applyView();
            } catch (e) {
                console.error('[Puzzle Library] batch delete failed:', e);
                showToast(t('Не удалось удалить пазл'), 'danger');
            } finally {
                batchActionBtn.disabled = state.selectedIds.size === 0;
            }
        }
    });

    trashBtn.addEventListener('click', () => {
        state.view === 'trash' ? exitTrash() : openTrash();
    });

    restoreAllBtn.addEventListener('click', async () => {
        if (state.view !== 'trash' || !state.trash.length) return;
        const confirmed = await showConfirmModal(
            t('Восстановить всё'),
            t('Вернуть все пазлы из корзины в библиотеку?'),
            { confirmLabel: t('Восстановить всё') }
        );
        if (!confirmed) return;
        restoreAllBtn.disabled = true;
        try {
            completedPuzzles = await PuzzleStorage.restoreAll(state.trash);
            state.selectedIds.clear();
            state.selectMode = false;
            exitTrash();
        } catch (e) {
            console.error('[Puzzle Library] restore all failed:', e);
            showToast(t('Не удалось восстановить пазл'), 'danger');
        } finally {
            restoreAllBtn.disabled = false;
        }
    });

    const close = () => {
        if (activeIo) {
            activeIo.disconnect();
            activeIo = null;
        }
        modal.classList.add('closing');
        setTimeout(() => {
            closeLibraryModalElement(modal);
            puzzleGame._libraryOpen = false;
            if (puzzleGame.board) puzzleGame.board.style.display = 'grid';
            if (puzzleGame.status === 'preview' && typeof puzzleGame.initPuzzle === 'function') {
                puzzleGame.initPuzzle();
            }
            releaseModalOpen();
        }, 180);
    };
    (modal.querySelector('#puzzle-lib-close') as HTMLButtonElement).addEventListener('click', close);
    modal.addEventListener('click', (e: MouseEvent) => {
        if (e.target === modal) close();
    });

    const escHandler = (e: KeyboardEvent) => {
        if (e.key !== 'Escape' || e.defaultPrevented) return;
        if (
            document.querySelector(
                '.puzzle-lightbox-overlay, .puzzle-stats-modal-overlay, #confirm-modal.open, .puzzle-lib-dropdown-panel.open'
            )
        )
            return;
        e.preventDefault();
        close();
    };
    document.addEventListener('keydown', escHandler);
    modal._cleanupEsc = () => document.removeEventListener('keydown', escHandler);

    grid.addEventListener('click', async (e: MouseEvent) => {
        const targetEl = e.target as HTMLElement | null;
        if (!targetEl) return;

        const restoreBtn = targetEl.closest('.puzzle-lib-restore-btn');
        if (restoreBtn) {
            e.stopPropagation();
            const card = restoreBtn.closest('.puzzle-lib-card') as HTMLElement | null;
            if (!card || card.classList.contains('is-busy')) return;
            card.classList.add('is-busy');
            const pid = card.dataset.postId || '';
            const target = state.trash.find((p) => PuzzleStorage.getPuzzleId(p) === pid);
            if (!target) {
                card.classList.remove('is-busy');
                return;
            }
            try {
                const restored = await PuzzleStorage.restorePuzzle(target);
                if (restored) completedPuzzles = restored;
                state.trash = state.trash.filter((p) => PuzzleStorage.getPuzzleId(p) !== pid);
                card.classList.remove('is-busy');
                card.classList.add('is-removing');
                setTimeout(() => {
                    if (state.trash.length === 0) exitTrash();
                    else applyView();
                }, 220);
            } catch {
                card.classList.remove('is-busy');
                showToast(t('Не удалось восстановить пазл'), 'danger');
            }
            return;
        }

        const delBtn = targetEl.closest('.puzzle-lib-delete-btn');
        if (delBtn) {
            e.stopPropagation();
            const card = delBtn.closest('.puzzle-lib-card') as HTMLElement | null;
            if (!card || card.classList.contains('is-busy')) return;
            const pid = card.dataset.postId || '';
            const target = completedPuzzles.find((p) => PuzzleStorage.getPuzzleId(p) === pid);
            if (!target) return;
            const confirmed = await showConfirmModal(
                t('Удалить пазл'),
                t('Пазл будет перемещён в корзину на 20 дней.'),
                { confirmLabel: t('Удалить') }
            );
            if (!confirmed || !card.isConnected) return;
            card.classList.add('is-busy');
            try {
                completedPuzzles = await PuzzleStorage.deletePuzzle(target, completedPuzzles);
                card.classList.remove('is-busy');
                card.classList.add('is-removing');
                setTimeout(() => applyView(), 220);
            } catch {
                card.classList.remove('is-busy');
                showToast(t('Не удалось удалить пазл'), 'danger');
            }
            return;
        }

        const idBadge = targetEl.closest('.puzzle-lib-post-badge') as HTMLElement | null;
        if (idBadge) {
            e.stopPropagation();
            const pid = String((idBadge.textContent || '').replace('ID: ', '')).trim();
            if (pid) {
                const ok = await copyTextToClipboard(pid);
                if (ok) {
                    idBadge.classList.add('copied');
                    const old = idBadge.innerHTML;
                    idBadge.innerHTML = 'Скопировано!';
                    setTimeout(() => {
                        idBadge.classList.remove('copied');
                        idBadge.innerHTML = old;
                    }, 1500);
                }
            }
            return;
        }

        const card = targetEl.closest('.puzzle-lib-card') as HTMLElement | null;
        if (!card) return;
        const pid = card.dataset.postId || '';

        if (state.selectMode) {
            if (!pid) return;
            if (state.selectedIds.has(pid)) state.selectedIds.delete(pid);
            else state.selectedIds.add(pid);
            const selectedNow = state.selectedIds.has(pid);
            card.classList.toggle('is-selected', selectedNow);
            const indicator = card.querySelector('.puzzle-lib-select-indicator');
            if (indicator) {
                indicator.classList.toggle('is-checked', selectedNow);
                indicator.innerHTML = selectedNow ? icon('check', { size: 14 }) : '';
            }
            syncSelectionBar();
            return;
        }

        const pool = state.view === 'trash' ? state.trash : completedPuzzles;
        const puzzle = pool.find((p) => PuzzleStorage.getPuzzleId(p) === pid);
        if (puzzle) showPuzzleStats(puzzleGame, puzzle, true);
    });

    clearBtn.addEventListener('click', () => {
        if (state.view === 'trash') return;
        confirmClear(puzzleGame, completedPuzzles).then((next) => {
            completedPuzzles = next;
            state.selectedIds.clear();
            state.selectMode = false;
            syncSelectionBar();
            applyView();
        });
    });

    document.body.classList.add('modal-open');
    document.documentElement.classList.add('modal-open');
    document.body.appendChild(modal);
    requestAnimationFrame(() => modal.classList.add('open'));

    const sortDropdown = makeCustomDropdown(sortEl, { classPrefix: 'puzzle-lib-dropdown', portal: true });
    modal._sortDropdown = sortDropdown;

    applyView();
}
