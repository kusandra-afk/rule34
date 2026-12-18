import { icon } from '../icons.js';
import { fetchPuzzleCompleted } from '../api.js';
import { PuzzleStorage } from './puzzleStorage.js?v=2.5.14';
import { makeCustomDropdown } from '../components/customDropdown.js';
import { localeTag, t } from '../i18n/i18n.js?v=1.0.9';
import { showToast } from '../utils/toast.js';
import { showConfirmModal } from '../modals/confirmModal.js?v=1.0.1';

const CSS = {
    escape: (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c])
};

const QUICK_REPLAY_TARGETS = [25, 36, 49, 64, 100];

function ruPlural(n, one, few, many) {
    const abs = Math.abs(Math.trunc(Number(n) || 0));
    const mod100 = abs % 100;
    const mod10 = abs % 10;
    if (mod100 >= 11 && mod100 <= 19) return many;
    if (mod10 === 1) return one;
    if (mod10 >= 2 && mod10 <= 4) return few;
    return many;
}

async function copyTextToClipboard(text) {
    if (!text) return false;
    // В APK WebView буфер обмена иногда недоступен — сначала мост в Android.
    try {
        const bridge = window.R34Clipboard;
        if (bridge && typeof bridge.copyText === 'function' && bridge.copyText(String(text))) {
            return true;
        }
    } catch (_) {}
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (_) {}
    }
    try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
    } catch (_) {
        return false;
    }
}

// Помощник: безопасный разбор вариантов пазла в читаемые строки.
function safeVariantList(puzzle) {
    const variants = Array.isArray(puzzle?.variants) ? puzzle.variants : [];
    return variants.map(v => {
        const { cols, rows } = PuzzleStorage.getVariantGrid(v);
        const pieces = PuzzleStorage.getVariantPieces(v);
        const targetPieces = PuzzleStorage.getVariantTargetPieces(v);
        return {
            cols,
            rows,
            pieces,
            targetPieces,
            time: Number(v.time),
            moves: Number(v.moves)
        };
    }).filter(v => v.pieces > 0);
}

// Формат относительной даты («Только что», «5 мин. назад», «Вчера») с защитой от битых записей.
function formatRelativeDate(puzzle) {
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

function formatExactDate(puzzle) {
    const d = PuzzleStorage.getPuzzleDate(puzzle);
    if (!d) return '';
    return d.toLocaleString(localeTag(), {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// Формат времени: HH:MM:SS если час и больше.
function formatTimeFull(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const mm = String(m).padStart(2, '0');
    const ss = String(s).padStart(2, '0');
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function matchesDifficultyFilter(puzzle, filterKey) {
    if (!filterKey || filterKey === 'all') return true;
    const variants = safeVariantList(puzzle);
    if (!variants.length) return false;
    return variants.some(v => {
        if (filterKey === 'small') return v.pieces < 40;
        if (filterKey === 'medium') return v.pieces >= 40 && v.pieces <= 80;
        if (filterKey === 'large') return v.pieces > 80;
        return true;
    });
}

function closeLibraryModalElement(modal) {
    if (!modal) return;
    modal._cleanupEsc?.();
    if (modal._sortDropdown && modal._sortDropdown._portalPanel) {
        modal._sortDropdown._portalPanel.remove();
    }
    modal.remove();
}

export class PuzzleUI {
    static async showCompletedModal(puzzleGame) {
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

        let completedPuzzles = [];
        try {
            completedPuzzles = await fetchPuzzleCompleted();
        } catch (e) {
            console.error('[Puzzle Library] failed to load:', e);
        }
        loadingModal.remove();

        if (!Array.isArray(completedPuzzles)) completedPuzzles = [];

        const modal = document.createElement('div');
        modal.className = 'puzzle-lib-modal-overlay';
        modal.innerHTML = `
            <div class="puzzle-lib-modal-content" role="dialog" aria-modal="true" aria-label="Библиотека пазлов">
                <div class="puzzle-lib-header">
                    <div class="puzzle-lib-title-container">
                        <h2 class="puzzle-lib-title">${icon('trophy', { size: 22 })} <span>Библиотека Пазлов</span></h2>
                        <span class="puzzle-lib-count-badge" id="puzzle-lib-count">${completedPuzzles.length}</span>
                    </div>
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
                        <button type="button" class="puzzle-lib-close-btn" id="puzzle-lib-close" title="Закрыть" aria-label="Закрыть">${icon('x', { size: 18 })}</button>
                    </div>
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
                <div class="puzzle-lib-selection-bar" id="puzzle-lib-selection-bar" hidden>
                    <span class="puzzle-lib-selection-count" id="puzzle-lib-selection-count">Выбрано: 0</span>
                    <div class="puzzle-lib-selection-actions">
                        <button type="button" class="puzzle-lib-sel-all-btn" id="puzzle-lib-sel-all">Выделить все</button>
                        <button type="button" class="puzzle-lib-sel-action-btn" id="puzzle-lib-sel-action" disabled>Удалить (0)</button>
                        <button type="button" class="puzzle-lib-sel-cancel-btn" id="puzzle-lib-sel-cancel">Отмена</button>
                    </div>
                </div>
            </div>`;

        const grid = modal.querySelector('#puzzle-lib-grid');
        const summaryEl = modal.querySelector('#puzzle-lib-summary');
        const filtersEl = modal.querySelector('#puzzle-lib-filters');
        const trashBannerEl = modal.querySelector('#puzzle-lib-trash-banner');
        const searchEl = modal.querySelector('#puzzle-lib-search');
        const sortEl = modal.querySelector('#puzzle-lib-sort');
        const countEl = modal.querySelector('#puzzle-lib-count');
        const selectBtn = modal.querySelector('#puzzle-lib-select');
        const clearBtn = modal.querySelector('#puzzle-lib-clear');
        const restoreAllBtn = modal.querySelector('#puzzle-lib-restore-all');
        const trashBtn = modal.querySelector('#puzzle-lib-trash');
        const titleEl = modal.querySelector('.puzzle-lib-title');
        const selectionBar = modal.querySelector('#puzzle-lib-selection-bar');
        const selectionCountEl = modal.querySelector('#puzzle-lib-selection-count');
        const selectAllBtn = modal.querySelector('#puzzle-lib-sel-all');
        const batchActionBtn = modal.querySelector('#puzzle-lib-sel-action');
        const cancelSelectBtn = modal.querySelector('#puzzle-lib-sel-cancel');

        const state = {
            query: '',
            diff: 'all',
            sort: 'recent',
            view: 'library',
            trash: [],
            selectMode: false,
            selectedIds: new Set(),
            visibleList: []
        };

        let activeIo = null;

        const syncSelectionBar = () => {
            selectionBar.hidden = !state.selectMode;
            selectBtn.classList.toggle('active', state.selectMode);
            if (!state.selectMode) return;

            const count = state.selectedIds.size;
            selectionCountEl.innerHTML = `Выбрано: ${count}`;

            const visibleIds = state.visibleList.map(p => PuzzleStorage.getPuzzleId(p)).filter(Boolean);
            const allSelected = visibleIds.length > 0 && visibleIds.every(id => state.selectedIds.has(id));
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

        const setSelectMode = (enabled) => {
            state.selectMode = !!enabled;
            if (!state.selectMode) state.selectedIds.clear();
            syncSelectionBar();
            applyView();
        };

        const renderSummary = (list) => {
            if (state.view === 'trash') {
                summaryEl.innerHTML = '';
                return;
            }
            const s = PuzzleStorage.summarize(list);
            if (s.total === 0) { summaryEl.innerHTML = ''; return; }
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
            filtersEl.querySelectorAll('.puzzle-lib-filter-chip').forEach(btn => {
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

        const renderGrid = (list) => {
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
                card.className = 'puzzle-lib-card'
                    + (isDeleted ? ' is-deleted' : '')
                    + (state.selectMode ? ' is-selectable' : '')
                    + (isSelected ? ' is-selected' : '');
                card.dataset.postId = postId;

                const variantsHtml = variants.map(v => {
                    const isBest = bestRaw && v.pieces === bestPieces && v.time === bestTime;
                    const movesWord = ruPlural(v.moves, 'ход', 'хода', 'ходов');
                    return `<div class="puzzle-lib-variant-info${isBest ? ' is-best' : ''}">
                        <span class="puzzle-lib-variant-size">${v.cols}×${v.rows} <span class="puzzle-lib-variant-pieces">(${v.pieces})</span></span>
                        <span class="puzzle-lib-variant-time">${formatTimeFull(v.time)} • ${v.moves} ${movesWord}${isBest ? ' ' + icon('trophy', { size: 12 }) : ''}</span>
                    </div>`;
                }).join('');

                const thumbOverlayHtml = state.selectMode
                    ? `<div class="puzzle-lib-select-indicator${isSelected ? ' is-checked' : ''}" aria-hidden="true">${isSelected ? icon('check', { size: 14 }) : ''}</div>`
                    : `<div class="puzzle-lib-card-badge">#${index + 1}</div>
                       <div class="puzzle-lib-card-actions">
                           ${isDeleted
                               ? `<button type="button" class="puzzle-lib-restore-btn" title="Восстановить пазл" aria-label="Восстановить пазл">${icon('refresh', { size: 15 })}</button>`
                               : `<button type="button" class="puzzle-lib-delete-btn" title="Удалить пазл" aria-label="Удалить пазл">${icon('trash', { size: 15 })}</button>`}
                       </div>`;

                const exactDate = formatExactDate(puzzle);
                const variantWord = ruPlural(variants.length, 'вариант', 'варианта', 'вариантов');

                card.innerHTML = `
                    <div class="puzzle-lib-thumb-container">
                        ${thumbOverlayHtml}
                        <img class="puzzle-lib-thumb" alt="Превью пазла" loading="lazy" data-post-id="${CSS.escape(postId)}">
                    </div>
                    <div class="puzzle-lib-info">
                        <div class="puzzle-lib-variant-count">${icon('box', { size: 14 })} ${variants.length} ${variantWord}</div>
                        <div class="puzzle-lib-date-row">
                            <div class="puzzle-lib-date"${exactDate ? ` title="${CSS.escape(exactDate)}"` : ''}>${icon('clock', { size: 12 })} <span>${CSS.escape(formatRelativeDate(puzzle))}</span></div>
                            ${postId ? `<div class="puzzle-lib-post-badge" title="Нажмите, чтобы скопировать ID">ID: ${CSS.escape(postId)}</div>` : ''}
                        </div>
                        <div class="puzzle-lib-variants-container">${variantsHtml}</div>
                    </div>`;

                fragment.appendChild(card);
            });

            grid.appendChild(fragment);

            const pool = state.view === 'trash' ? state.trash : completedPuzzles;
            const thumbs = grid.querySelectorAll('.puzzle-lib-thumb');
            if ('IntersectionObserver' in window) {
                activeIo = new IntersectionObserver((entries) => {
                    entries.forEach(entry => {
                        if (!entry.isIntersecting) return;
                        const img = entry.target;
                        activeIo?.unobserve(img);
                        PuzzleUI._setThumbSrc(img, pool);
                    });
                }, { rootMargin: '200px' });
                thumbs.forEach(img => activeIo.observe(img));
            } else {
                thumbs.forEach(img => PuzzleUI._setThumbSrc(img, pool));
            }
        };

        const applyView = () => {
            const source = state.view === 'trash' ? state.trash : completedPuzzles;
            let list = source.slice();

            if (state.query) {
                const q = state.query.toLowerCase().trim().replace(/^(?:id\s*:?\s*|#)+/i, '').trim();
                if (q) {
                    list = list.filter(p => PuzzleStorage.getPuzzleId(p).toLowerCase().includes(q));
                }
            }
            if (state.diff !== 'all') {
                list = list.filter(p => matchesDifficultyFilter(p, state.diff));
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
                        const maxA = Math.max(0, ...safeVariantList(a).map(v => v.pieces));
                        const maxB = Math.max(0, ...safeVariantList(b).map(v => v.pieces));
                        return maxB - maxA;
                    }
                    case 'pieces_asc': {
                        const minA = Math.min(Infinity, ...safeVariantList(a).map(v => v.pieces));
                        const minB = Math.min(Infinity, ...safeVariantList(b).map(v => v.pieces));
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
        filtersEl.addEventListener('click', (e) => {
            const chip = e.target.closest('.puzzle-lib-filter-chip');
            if (!chip) return;
            state.diff = chip.dataset.diff || 'all';
            filtersEl.querySelectorAll('.puzzle-lib-filter-chip').forEach(btn => {
                btn.classList.toggle('active', btn === chip);
            });
            applyView();
        });
        selectBtn.addEventListener('click', () => setSelectMode(!state.selectMode));
        cancelSelectBtn.addEventListener('click', () => setSelectMode(false));
        selectAllBtn.addEventListener('click', () => {
            const visibleIds = state.visibleList.map(p => PuzzleStorage.getPuzzleId(p)).filter(Boolean);
            const allSelected = visibleIds.length > 0 && visibleIds.every(id => state.selectedIds.has(id));
            if (allSelected) {
                visibleIds.forEach(id => state.selectedIds.delete(id));
            } else {
                visibleIds.forEach(id => state.selectedIds.add(id));
            }
            applyView();
        });
        batchActionBtn.addEventListener('click', async () => {
            if (!state.selectedIds.size) return;
            const pool = state.view === 'trash' ? state.trash : completedPuzzles;
            const targets = pool.filter(p => state.selectedIds.has(PuzzleStorage.getPuzzleId(p)));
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
                    const restoredIds = new Set(targets.map(p => PuzzleStorage.getPuzzleId(p)));
                    completedPuzzles = await PuzzleStorage.restoreMany(targets);
                    state.trash = state.trash.filter(p => !restoredIds.has(PuzzleStorage.getPuzzleId(p)));
                    state.selectedIds.clear();
                    state.selectMode = false;
                    if (state.trash.length === 0) exitTrash();
                    else { syncSelectionBar(); applyView(); }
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
                PuzzleUI._releaseModalOpen();
            }, 180);
        };
        modal.querySelector('#puzzle-lib-close').addEventListener('click', close);
        modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

        const escHandler = (e) => {
            if (e.key !== 'Escape' || e.defaultPrevented) return;
            if (document.querySelector('.puzzle-lightbox-overlay, .puzzle-stats-modal-overlay, #confirm-modal.open, .puzzle-lib-dropdown-panel.open')) return;
            e.preventDefault();
            close();
        };
        document.addEventListener('keydown', escHandler);
        modal._cleanupEsc = () => document.removeEventListener('keydown', escHandler);

        grid.addEventListener('click', async (e) => {
            const restoreBtn = e.target.closest('.puzzle-lib-restore-btn');
            if (restoreBtn) {
                e.stopPropagation();
                const card = restoreBtn.closest('.puzzle-lib-card');
                if (!card || card.classList.contains('is-busy')) return;
                card.classList.add('is-busy');
                const pid = card.dataset.postId || '';
                const target = state.trash.find(p => PuzzleStorage.getPuzzleId(p) === pid);
                if (!target) { card.classList.remove('is-busy'); return; }
                try {
                    completedPuzzles = await PuzzleStorage.restorePuzzle(target);
                    state.trash = state.trash.filter(p => PuzzleStorage.getPuzzleId(p) !== pid);
                    card.classList.remove('is-busy');
                    card.classList.add('is-removing');
                    setTimeout(() => {
                        if (state.trash.length === 0) exitTrash();
                        else applyView();
                    }, 220);
                } catch (err) {
                    card.classList.remove('is-busy');
                    showToast(t('Не удалось восстановить пазл'), 'danger');
                }
                return;
            }

            const delBtn = e.target.closest('.puzzle-lib-delete-btn');
            if (delBtn) {
                e.stopPropagation();
                const card = delBtn.closest('.puzzle-lib-card');
                if (!card || card.classList.contains('is-busy')) return;
                const pid = card.dataset.postId || '';
                const target = completedPuzzles.find(p => PuzzleStorage.getPuzzleId(p) === pid);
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
                } catch (err) {
                    card.classList.remove('is-busy');
                    showToast(t('Не удалось удалить пазл'), 'danger');
                }
                return;
            }

            const idBadge = e.target.closest('.puzzle-lib-post-badge');
            if (idBadge) {
                e.stopPropagation();
                const pid = String(idBadge.textContent.replace('ID: ', '')).trim();
                if (pid) {
                    const ok = await copyTextToClipboard(pid);
                    if (ok) {
                        idBadge.classList.add('copied');
                        const old = idBadge.innerHTML;
                        idBadge.innerHTML = 'Скопировано!';
                        setTimeout(() => { idBadge.classList.remove('copied'); idBadge.innerHTML = old; }, 1500);
                    }
                }
                return;
            }

            const card = e.target.closest('.puzzle-lib-card');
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
            const puzzle = pool.find(p => PuzzleStorage.getPuzzleId(p) === pid);
            if (puzzle) PuzzleUI.showPuzzleStats(puzzleGame, puzzle, true);
        });

        clearBtn.addEventListener('click', () => {
            if (state.view === 'trash') return;
            PuzzleUI._confirmClear(puzzleGame, completedPuzzles).then(next => {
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

    // Выставляет src превью: сначала сохранённый URL, при промахе — резолв.
    static _setThumbSrc(img, puzzles) {
        const pid = img.dataset.postId;
        const puzzle = puzzles.find(p => PuzzleStorage.getPuzzleId(p) === pid);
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
            PuzzleStorage.resolvePuzzleImageUrl(puzzle).then(r => { if (r) img.src = r; }).catch(() => {});
        }
    }

    static _releaseModalOpen() {
        if (!document.querySelector('#settings-modal.open, .puzzle-overlay, .puzzle-stats-modal, .puzzle-stats-modal-overlay, .puzzle-lib-modal-overlay, .puzzle-lightbox-overlay')) {
            document.body.classList.remove('modal-open');
            document.documentElement.classList.remove('modal-open');
        }
    }

    static async _confirmClear(puzzleGame, completedPuzzles) {
        const confirmed = await showConfirmModal(
            t('Очистить библиотеку'),
            t('Удалить все собранные пазлы? Это действие необратимо.'),
            { confirmLabel: t('Очистить всё') }
        );
        if (!confirmed) return completedPuzzles;
        try {
            const resp = await fetch('/api/puzzle-completed', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ puzzles: [] })
            });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            return [];
        } catch (e) {
            console.error('[Puzzle Library] failed to clear on server:', e);
            showToast(t('Не удалось очистить библиотеку'), 'danger');
            return completedPuzzles;
        }
    }

    static showFullImage(src, postId = '', puzzle = null) {
        if (document.querySelector('.puzzle-lightbox-overlay')) return;

        const overlay = document.createElement('div');
        overlay.className = 'puzzle-lightbox-overlay';
        overlay.innerHTML = `
            <div class="puzzle-lightbox-dialog" role="dialog" aria-modal="true" aria-label="Полный просмотр">
                <div class="puzzle-lightbox-topbar">
                    <div class="puzzle-lightbox-meta">
                        ${postId ? `<span class="puzzle-lightbox-id-badge">ID: ${CSS.escape(postId)}</span>` : ''}
                        <span class="puzzle-lightbox-zoom-label" id="puzzle-lb-zoom">100%</span>
                    </div>
                    <div class="puzzle-lightbox-controls">
                        <button type="button" class="puzzle-lightbox-btn" id="puzzle-lb-out" title="Отдалить" aria-label="Отдалить">${icon('zoomOut', { size: 18 })}</button>
                        <button type="button" class="puzzle-lightbox-btn" id="puzzle-lb-reset" title="Сбросить масштаб" aria-label="Сбросить масштаб">${icon('rotateCcw', { size: 18 })}</button>
                        <button type="button" class="puzzle-lightbox-btn" id="puzzle-lb-in" title="Приблизить" aria-label="Приблизить">${icon('zoomIn', { size: 18 })}</button>
                        <button type="button" class="puzzle-lightbox-btn is-close" id="puzzle-lb-close" title="Закрыть" aria-label="Закрыть">${icon('x', { size: 20 })}</button>
                    </div>
                </div>
                <div class="puzzle-lightbox-stage" id="puzzle-lb-stage">
                    <img class="puzzle-lightbox-img" id="puzzle-lb-img" alt="Превью пазла" draggable="false">
                </div>
            </div>`;

        const stage = overlay.querySelector('#puzzle-lb-stage');
        const img = overlay.querySelector('#puzzle-lb-img');
        const zoomLabel = overlay.querySelector('#puzzle-lb-zoom');
        const btnOut = overlay.querySelector('#puzzle-lb-out');
        const btnReset = overlay.querySelector('#puzzle-lb-reset');
        const btnIn = overlay.querySelector('#puzzle-lb-in');

        img.onerror = () => {
            if (!img.dataset.fallback && puzzle?.imageUrl && img.src !== puzzle.imageUrl) {
                img.dataset.fallback = '1';
                img.src = puzzle.imageUrl;
            } else if (!img.dataset.resolved && puzzle) {
                img.dataset.resolved = '1';
                PuzzleStorage.resolvePuzzleImageUrl(puzzle).then(r => { if (r && img.isConnected) img.src = r; }).catch(() => {});
            }
        };

        if (src) {
            img.src = src;
        } else if (puzzle) {
            PuzzleStorage.resolvePuzzleImageUrl(puzzle).then(r => { if (r && img.isConnected) img.src = r; }).catch(() => {});
        }

        const MIN_SCALE = 1;
        const MAX_SCALE = 5;
        let scale = 1;
        let tx = 0;
        let ty = 0;
        let dragging = false;
        let movedDuringDrag = false;
        let startX = 0;
        let startY = 0;
        let startTx = 0;
        let startTy = 0;
        let pinchStartDist = 0;
        let pinchStartScale = 1;
        let lastTapTime = 0;

        // offsetWidth / offsetHeight не зависят от CSS transform: scale(...),
        // поэтому корректно задают базовый 1x-размер до анимации/отрисовки.
        const clampTranslate = (nextX, nextY, nextScale) => {
            if (nextScale <= 1) return { x: 0, y: 0 };
            const rect = stage.getBoundingClientRect();
            const baseW = img.offsetWidth || rect.width;
            const baseH = img.offsetHeight || rect.height;
            const maxX = Math.max(0, (baseW * nextScale - rect.width) / 2 + 40);
            const maxY = Math.max(0, (baseH * nextScale - rect.height) / 2 + 40);
            return {
                x: Math.min(maxX, Math.max(-maxX, nextX)),
                y: Math.min(maxY, Math.max(-maxY, nextY))
            };
        };

        const renderTransform = () => {
            const clamped = clampTranslate(tx, ty, scale);
            tx = clamped.x;
            ty = clamped.y;
            img.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
            stage.classList.toggle('is-zoomed', scale > 1.01);
            zoomLabel.textContent = `${Math.round(scale * 100)}%`;
            btnOut.disabled = scale <= 1.01;
            btnReset.disabled = scale <= 1.01 && tx === 0 && ty === 0;
            btnIn.disabled = scale >= MAX_SCALE - 0.01;
        };

        const setScale = (nextScale) => {
            scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, nextScale));
            if (scale <= 1.01) {
                scale = 1;
                tx = 0;
                ty = 0;
            }
            renderTransform();
        };

        img.addEventListener('load', renderTransform);

        const escHandler = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                close();
            }
        };
        document.addEventListener('keydown', escHandler, true);
        overlay._cleanupEsc = () => document.removeEventListener('keydown', escHandler, true);

        btnIn.addEventListener('click', () => setScale(scale * 1.35));
        btnOut.addEventListener('click', () => setScale(scale / 1.35));
        btnReset.addEventListener('click', () => setScale(1));

        stage.addEventListener('wheel', (e) => {
            e.preventDefault();
            const factor = e.deltaY < 0 ? 1.18 : 0.85;
            setScale(scale * factor);
        }, { passive: false });

        stage.addEventListener('dblclick', (e) => {
            if (e.target !== img && e.target !== stage) return;
            setScale(scale > 1.2 ? 1 : 2.5);
        });

        stage.addEventListener('mousedown', (e) => {
            if (e.button !== 0 || scale <= 1) return;
            dragging = true;
            movedDuringDrag = false;
            startX = e.clientX;
            startY = e.clientY;
            startTx = tx;
            startTy = ty;
            stage.classList.add('is-dragging');
        });

        const onMouseMove = (e) => {
            if (!dragging) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            if (Math.abs(dx) > 4 || Math.abs(dy) > 4) movedDuringDrag = true;
            tx = startTx + dx;
            ty = startTy + dy;
            renderTransform();
        };
        const onMouseUp = () => {
            if (!dragging) return;
            dragging = false;
            stage.classList.remove('is-dragging');
            if (movedDuringDrag) {
                setTimeout(() => { movedDuringDrag = false; }, 0);
            }
        };
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);

        const touchDistance = (t1, t2) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

        stage.addEventListener('touchstart', (e) => {
            if (e.touches.length === 2) {
                dragging = false;
                pinchStartDist = touchDistance(e.touches[0], e.touches[1]);
                pinchStartScale = scale;
            } else if (e.touches.length === 1) {
                const now = Date.now();
                if (now - lastTapTime < 280 && e.target === img) {
                    lastTapTime = 0;
                    setScale(scale > 1.2 ? 1 : 2.5);
                    return;
                }
                lastTapTime = now;
                if (scale > 1) {
                    dragging = true;
                    movedDuringDrag = false;
                    startX = e.touches[0].clientX;
                    startY = e.touches[0].clientY;
                    startTx = tx;
                    startTy = ty;
                }
            }
        }, { passive: true });

        stage.addEventListener('touchmove', (e) => {
            if (e.touches.length === 2 && pinchStartDist > 0) {
                e.preventDefault();
                const dist = touchDistance(e.touches[0], e.touches[1]);
                setScale(pinchStartScale * (dist / pinchStartDist));
            } else if (e.touches.length === 1 && dragging) {
                e.preventDefault();
                const dx = e.touches[0].clientX - startX;
                const dy = e.touches[0].clientY - startY;
                if (Math.abs(dx) > 4 || Math.abs(dy) > 4) movedDuringDrag = true;
                tx = startTx + dx;
                ty = startTy + dy;
                renderTransform();
            }
        }, { passive: false });

        stage.addEventListener('touchend', () => {
            dragging = false;
            pinchStartDist = 0;
        });

        stage.addEventListener('click', (e) => {
            if (movedDuringDrag) {
                movedDuringDrag = false;
                return;
            }
            if (e.target === stage) close();
        });

        function close() {
            document.removeEventListener('keydown', escHandler, true);
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', onMouseUp);
            overlay.classList.add('closing');
            setTimeout(() => {
                overlay.remove();
                PuzzleUI._releaseModalOpen();
            }, 160);
        }
        overlay.querySelector('#puzzle-lb-close').addEventListener('click', close);

        renderTransform();
        document.body.classList.add('modal-open');
        document.documentElement.classList.add('modal-open');
        document.body.appendChild(overlay);
        requestAnimationFrame(() => overlay.classList.add('open'));
    }

    static async showPuzzleStats(puzzleGame, puzzle, fromLibrary = false) {
        if (puzzleGame.board) { puzzleGame.board.style.display = 'none'; }
        const libraryModal = fromLibrary ? document.querySelector('.puzzle-lib-modal-overlay') : null;
        if (libraryModal) libraryModal.style.display = 'none';

        const variants = safeVariantList(puzzle);
        const best = PuzzleStorage.getBestVariant(puzzle);
        const bestPieces = best ? PuzzleStorage.getVariantPieces(best) : 0;
        const bestTime = best ? Number(best.time) : -1;
        const postId = PuzzleStorage.getPuzzleId(puzzle);
        const launchPost = PuzzleStorage.getLaunchPost(puzzle);
        const solvedPieceSet = new Set();
        variants.forEach(v => {
            solvedPieceSet.add(v.pieces);
            solvedPieceSet.add(v.targetPieces);
        });

        const quickButtonsHtml = QUICK_REPLAY_TARGETS.map(target => {
            const solved = solvedPieceSet.has(target);
            return `<button type="button" class="puzzle-stats-quick-btn${solved ? ' is-solved' : ''}" data-target="${target}">${solved ? icon('check', { size: 13 }) : ''}<span>${target} дет.</span></button>`;
        }).join('');

        const modal = document.createElement('div');
        modal.className = 'puzzle-stats-modal-overlay';
        modal.innerHTML = `
            <div class="puzzle-stats-modal-content" role="dialog" aria-modal="true" aria-label="Статистика пазла">
                <div class="puzzle-stats-header">
                    <div class="puzzle-stats-title-container">
                        <h2 class="puzzle-stats-title">${icon('barChart', { size: 22 })} <span>Статистика</span></h2>
                        ${postId ? `<button type="button" class="puzzle-lib-post-badge puzzle-stats-id-badge" title="Нажмите, чтобы скопировать ID">ID: ${CSS.escape(postId)}</button>` : ''}
                    </div>
                    <button type="button" class="puzzle-stats-close-btn" title="Закрыть" aria-label="Закрыть">${icon('x', { size: 18 })}</button>
                </div>
                <div class="puzzle-stats-content-container">
                    <div class="puzzle-stats-media-col">
                        <button type="button" class="puzzle-stats-image-container" id="puzzle-stats-zoom-trigger" title="Открыть на весь экран" aria-label="Открыть на весь экран">
                            <img class="puzzle-stats-image" alt="Превью пазла">
                            <span class="puzzle-stats-zoom-hint">${icon('zoomIn', { size: 15 })} <span>Полный просмотр</span></span>
                        </button>
                        <div class="puzzle-stats-quick-replay">
                            <div class="puzzle-stats-quick-title">${icon('zap', { size: 15 })} <span>Быстрый перезапуск</span></div>
                            <div class="puzzle-stats-quick-grid">${quickButtonsHtml}</div>
                        </div>
                    </div>
                    <div class="puzzle-stats-variants">${variants.length ? '' : '<div class="puzzle-lib-empty-subtitle puzzle-stats-empty-msg">Нет сохранённых вариантов</div>'}</div>
                </div>
            </div>`;

        const imageEl = modal.querySelector('.puzzle-stats-image');
        const zoomTrigger = modal.querySelector('#puzzle-stats-zoom-trigger');
        const variantsList = modal.querySelector('.puzzle-stats-variants');
        const idBadge = modal.querySelector('.puzzle-stats-id-badge');

        const imgSrc = PuzzleStorage.getPuzzleImageUrl(puzzle);
        if (imgSrc) {
            imageEl.src = imgSrc;
            imageEl.onerror = () => {
                if (!imageEl.dataset.fallback && puzzle.imageUrl && imageEl.src !== puzzle.imageUrl) {
                    imageEl.dataset.fallback = '1';
                    imageEl.src = puzzle.imageUrl;
                }
            };
        } else if (puzzle?.post?.id || puzzle?.id || puzzle?.postId) {
            PuzzleStorage.resolvePuzzleImageUrl(puzzle).then(r => { if (r) imageEl.src = r; }).catch(() => {});
        }

        zoomTrigger.addEventListener('click', () => {
            const currentSrc = imageEl.getAttribute('src') || PuzzleStorage.getPuzzleImageUrl(puzzle);
            PuzzleUI.showFullImage(currentSrc, postId, puzzle);
        });

        if (idBadge) {
            idBadge.addEventListener('click', async () => {
                const ok = await copyTextToClipboard(postId);
                if (ok) {
                    idBadge.classList.add('copied');
                    const old = idBadge.innerHTML;
                    idBadge.innerHTML = 'Скопировано!';
                    setTimeout(() => { idBadge.classList.remove('copied'); idBadge.innerHTML = old; }, 1500);
                }
            });
        }

        const launchVariant = (targetPieces) => {
            modal._cleanupEsc?.();
            modal.classList.add('closing');
            setTimeout(() => {
                modal.remove();
                if (libraryModal) closeLibraryModalElement(libraryModal);
                PuzzleUI._releaseModalOpen();
                const currentSrc = imageEl.getAttribute('src') || PuzzleStorage.getPuzzleImageUrl(puzzle);
                puzzleGame.launchLibraryPuzzle(launchPost, targetPieces, currentSrc);
            }, 180);
        };

        modal.querySelectorAll('.puzzle-stats-quick-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const target = parseInt(btn.dataset.target, 10);
                if (target > 0) launchVariant(target);
            });
        });

        variants.forEach(variant => {
            const isBest = best && variant.pieces === bestPieces && variant.time === bestTime;
            const card = document.createElement('div');
            card.className = 'puzzle-stats-variant-card' + (isBest ? ' is-best' : '');
            card.innerHTML = `
                <div class="puzzle-stats-variant-header">
                    <div class="puzzle-stats-size-wrap">
                        <div class="puzzle-stats-size-label">${variant.cols} × ${variant.rows}</div>
                        ${isBest ? `<span class="puzzle-stats-best-badge">${icon('trophy', { size: 12 })} <span>Лучший</span></span>` : ''}
                    </div>
                    <div class="puzzle-stats-pieces">${variant.pieces} деталей</div>
                </div>
                <div class="puzzle-stats-grid">
                    <div class="puzzle-stats-box"><span>${icon('clock', { size: 14 })} Время</span><b>${formatTimeFull(variant.time)}</b></div>
                    <div class="puzzle-stats-box"><span>${icon('target', { size: 14 })} Ходов</span><b>${variant.moves}</b></div>
                </div>
                <div class="puzzle-stats-variant-actions">
                    <button type="button" class="puzzle-stats-play-btn">${icon('play', { size: 18 })} Играть снова</button>
                    <button type="button" class="puzzle-stats-copy-btn" title="Скопировать рекорд" aria-label="Скопировать рекорд">${icon('copy', { size: 16 })}<span>Скопировать рекорд</span></button>
                </div>`;

            card.querySelector('.puzzle-stats-play-btn').addEventListener('click', () => launchVariant(variant.targetPieces || variant.pieces));

            const copyBtn = card.querySelector('.puzzle-stats-copy-btn');
            copyBtn.addEventListener('click', async () => {
                const recordSummary = [
                    postId ? `ID #${postId}` : t('Пазл'),
                    `${variant.cols}×${variant.rows} (${t(`${variant.pieces} деталей`)})`,
                    formatTimeFull(variant.time),
                    `${variant.moves} ${t('Ходов').toLowerCase()}`
                ].filter(Boolean).join(' • ');
                const ok = await copyTextToClipboard(recordSummary);
                if (ok) {
                    copyBtn.classList.add('copied');
                    const old = copyBtn.innerHTML;
                    copyBtn.innerHTML = `${icon('check', { size: 16 })}<span>Скопировано!</span>`;
                    setTimeout(() => {
                        copyBtn.classList.remove('copied');
                        copyBtn.innerHTML = old;
                    }, 1500);
                }
            });

            variantsList.appendChild(card);
        });

        const close = () => {
            modal._cleanupEsc?.();
            modal.classList.add('closing');
            setTimeout(() => {
                modal.remove();
                if (libraryModal) {
                    libraryModal.style.display = '';
                    libraryModal.classList.add('open');
                } else {
                    puzzleGame.board && (puzzleGame.board.style.display = 'grid');
                }
                PuzzleUI._releaseModalOpen();
            }, 180);
        };
        modal.querySelector('.puzzle-stats-close-btn').addEventListener('click', close);
        modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
        const escHandler = (e) => {
            if (e.key !== 'Escape' || e.defaultPrevented) return;
            if (document.querySelector('.puzzle-lightbox-overlay, #confirm-modal.open')) return;
            e.preventDefault();
            close();
        };
        document.addEventListener('keydown', escHandler);
        modal._cleanupEsc = () => document.removeEventListener('keydown', escHandler);

        document.body.classList.add('modal-open');
        document.documentElement.classList.add('modal-open');
        document.body.appendChild(modal);
        requestAnimationFrame(() => modal.classList.add('open'));
    }
}
