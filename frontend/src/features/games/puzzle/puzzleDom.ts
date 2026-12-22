import { fetchPostById } from '../../../shared/services/api';
import { icon } from '../../../shared/utils/icons';
import { copyText } from '../../../shared/utils/clipboard';
import { playSound } from './puzzleAudio';
import { showConfirmModal } from '../../../modals/confirmModal';

export function createPuzzleUI(game: any): void {
    const overlay = document.createElement('div');
    game.overlay = overlay;
    overlay.className = 'puzzle-overlay';

    const svgDefs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svgDefs.setAttribute('class', 'pz-svg-defs');
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    svgDefs.appendChild(defs);
    overlay.appendChild(svgDefs);
    game.svgDefsContainer = defs;

    const card = document.createElement('div');
    game.card = card;
    const isBoardBottom = () => localStorage.getItem('r34_puzzle_board_bottom') !== 'false';
    card.className = `puzzle-card ${Math.max(game.cols, game.rows) >= 6 ? 'size-large' : ''} mode-complex${isBoardBottom() ? ' puzzle-card--board-bottom' : ''}`;
    overlay.appendChild(card);

    const leftPanel = document.createElement('div');
    leftPanel.className = 'puzzle-left-panel';
    card.appendChild(leftPanel);

    const rightPanel = document.createElement('div');
    rightPanel.className = 'puzzle-right-panel';
    card.appendChild(rightPanel);

    const header = document.createElement('div');
    header.className = 'puzzle-header';
    const title = document.createElement('div');
    title.className = 'puzzle-title';
    title.innerHTML = `${icon('puzzle', { size: 20 })} <span>Настольный Пазл</span>`;
    const closeBtn = document.createElement('button');
    closeBtn.className = 'puzzle-close';
    closeBtn.innerHTML = icon('x', { size: 18 });
    let confirmingExit = false;
    closeBtn.onclick = async () => {
        if (confirmingExit) return;
        if (game.isPlaying && !game.hasWon) {
            confirmingExit = true;
            try {
                const confirmed = await showConfirmModal(
                    'Выйти из пазла?',
                    'Вы уверены, что хотите выйти из пазла?'
                );
                if (confirmed) game.destroy();
            } finally {
                confirmingExit = false;
            }
            return;
        }
        game.destroy();
    };

    const layoutToggle = document.createElement('button');
    layoutToggle.type = 'button';
    layoutToggle.className = 'puzzle-layout-toggle';
    const syncLayoutToggle = (bottom: boolean) => {
        card.classList.toggle('puzzle-card--board-bottom', bottom);
        layoutToggle.classList.toggle('active', bottom);
        layoutToggle.setAttribute('aria-pressed', String(bottom));
        const label = bottom ? 'Поле сверху' : 'Поле снизу';
        layoutToggle.title = label;
        layoutToggle.setAttribute('aria-label', label);
    };
    layoutToggle.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/></svg>`;
    syncLayoutToggle(isBoardBottom());
    layoutToggle.onclick = () => {
        const nextBottom = !card.classList.contains('puzzle-card--board-bottom');
        localStorage.setItem('r34_puzzle_board_bottom', nextBottom ? 'true' : 'false');
        syncLayoutToggle(nextBottom);
        game._cachedBoardRect = null;
        game._cachedTrayRect = null;
        game._layoutBoardRect = null;
        game._layoutTrayRect = null;
        game._trayGridDirty = true;
        playSound('click');
        game.updateBoardSize(false);
    };

    const setupToggle = document.createElement('button');
    setupToggle.type = 'button';
    setupToggle.className = 'puzzle-setup-toggle';
    setupToggle.title = 'Настройки пазла';
    setupToggle.setAttribute('aria-label', 'Настройки пазла');
    setupToggle.setAttribute('aria-expanded', 'false');
    setupToggle.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;
    setupToggle.onclick = () => {
        const open = card.classList.toggle('setup-open');
        setupToggle.classList.toggle('active', open);
        setupToggle.setAttribute('aria-expanded', String(open));
        setupToggle.title = open ? 'Скрыть настройки' : 'Настройки пазла';
        playSound('click');
        game.updateBoardSize(true);
    };

    const headerActions = document.createElement('div');
    headerActions.className = 'puzzle-header-actions';
    headerActions.appendChild(layoutToggle);
    headerActions.appendChild(setupToggle);
    headerActions.appendChild(closeBtn);

    header.appendChild(title);
    header.appendChild(headerActions);
    leftPanel.appendChild(header);

    const statsRow = document.createElement('div');
    statsRow.className = 'puzzle-stats-row';
    const timerBadge = document.createElement('div');
    timerBadge.className = 'puzzle-badge';
    timerBadge.id = 'puzzle-timer-badge';
    timerBadge.innerHTML = `${icon('clock', { size: 16 })} <span>00:00</span>`;
    const movesBadge = document.createElement('div');
    movesBadge.className = 'puzzle-badge';
    movesBadge.id = 'puzzle-moves-badge';
    movesBadge.innerHTML = `${icon('refresh', { size: 16 })} Ходы: <span>0</span>`;
    const recordBadge = document.createElement('div');
    recordBadge.className = 'puzzle-badge';
    recordBadge.id = 'puzzle-record-badge';
    recordBadge.innerHTML = `${icon('trophy', { size: 16 })} Рекорд: <span>--</span>`;

    const completedBtn = document.createElement('button');
    completedBtn.className = 'puzzle-badge puzzle-completed-btn';
    completedBtn.id = 'puzzle-completed-btn';
    completedBtn.innerHTML = `${icon('clipboard', { size: 16 })} Библиотека`;
    completedBtn.title = 'Собранное';
    completedBtn.onclick = () => {
        const isFolding = game.tiles && game.tiles.some((t: any) => { const el = game.tileElements.get(t.id); return el && el.classList.contains('folding-to-tray'); });
        const isCutting = game.board && game.board.classList.contains('cutting');
        if (isFolding || isCutting) return;
        game._libraryOpen = true;
        if (game.introCutTimer) { clearTimeout(game.introCutTimer); game.introCutTimer = null; }
        if (game.introAnimTimer) { clearTimeout(game.introAnimTimer); game.introAnimTimer = null; }
        if (game._animationFrameId) { cancelAnimationFrame(game._animationFrameId); game._animationFrameId = null; }
        if (game.board) { game.board.style.display = 'none'; }
        game.showCompletedModal();
    };

    const updateButtonState = () => {
        const isFolding = game.tiles && game.tiles.some((t: any) => { const el = game.tileElements.get(t.id); return el && el.classList.contains('folding-to-tray'); });
        const isCutting = game.board && game.board.classList.contains('cutting');
        if (game.isOnline || isFolding || isCutting) {
            completedBtn.classList.add('pz-disabled');
            completedBtn.disabled = true;
        } else {
            completedBtn.classList.remove('pz-disabled');
            completedBtn.disabled = false;
        }
    };
    game.updateLibraryButtonState = updateButtonState;
    updateButtonState();

    statsRow.appendChild(timerBadge);
    statsRow.appendChild(movesBadge);
    statsRow.appendChild(recordBadge);
    if (game.isOnline) {
        completedBtn.disabled = true;
        completedBtn.classList.add('pz-disabled');
        completedBtn.title = 'Библиотека недоступна в онлайн-режиме';
    }
    statsRow.appendChild(completedBtn);

    leftPanel.appendChild(statsRow);

    const diffSelector = document.createElement('div');
    diffSelector.className = 'puzzle-difficulty-selector';
    const baseTargets = [16, 25, 36, 49, 64, 81, 100, 121, 144, 169, 196, 225, 256, 324, 400];
    const diffs: Array<{ target: number; cols: number; rows: number; label: string }> = [];
    const seenSizes = new Set<string>();
    baseTargets.forEach(target => {
        const { cols: c, rows: r } = game.calculateGrid(target, game.aspectRatio || 1.0);
        const exactPieces = c * r;
        const sizeKey = `${c}x${r}`;
        if (!seenSizes.has(sizeKey)) {
            seenSizes.add(sizeKey);
            diffs.push({ target, cols: c, rows: r, label: `${c}x${r} (${exactPieces} дет.)` });
        }
    });
    diffs.forEach(d => {
        const btn = document.createElement('button');
        btn.className = `puzzle-diff-btn ${d.target === game.targetPieces ? 'active' : ''}`;
        btn.dataset.target = String(d.target);
        btn.innerHTML = `<span class="puzzle-diff-full">${d.label}</span><span class="puzzle-diff-short">${d.cols * d.rows}</span>`;
        btn.onclick = () => game.changeDifficulty(d.target);
        diffSelector.appendChild(btn);
    });
    if (game.isOnline) {
        diffSelector.classList.add('pz-disabled');
        diffSelector.title = 'Сложность нельзя менять в онлайн-режиме';
    }
    game._bindHorizontalWheel(game.overlay);
    leftPanel.appendChild(diffSelector);

    // Tray Columns Selector
    const trayColsSelector = document.createElement('div');
    trayColsSelector.className = 'puzzle-tray-cols-selector';

    const rightControlsContainer = document.createElement('div');
    rightControlsContainer.className = 'puzzle-tray-cols-right';

    const trayColsLabel = document.createElement('span');
    trayColsLabel.innerHTML = `<span>${icon('box', { size: 16 })} Лоток:</span>`;
    trayColsLabel.className = 'puzzle-tray-cols-label';
    const trayColsSelect = document.createElement('select');
    trayColsSelect.className = 'puzzle-tray-cols-select';

    const autoOption = document.createElement('option');
    autoOption.value = '';
    autoOption.textContent = 'Авто';
    trayColsSelect.appendChild(autoOption);
    for (let cols = 2; cols <= 12; cols++) {
        const option = document.createElement('option');
        option.value = cols.toString();
        option.textContent = `${cols} столб.`;
        if (game.trayColsUser === cols) option.selected = true;
        trayColsSelect.appendChild(option);
    }
    trayColsSelect.onchange = () => {
        const val = trayColsSelect.value;
        if (val === 'auto' || val === '') {
            game.trayColsUser = null;
            localStorage.removeItem('r34_tray_cols');
            localStorage.removeItem('puzzleTrayCols');
        } else {
            game.trayColsUser = parseInt(val, 10);
            localStorage.setItem('r34_tray_cols', val);
            localStorage.removeItem('puzzleTrayCols');
        }
        game._trayGridDirty = true;
        game._layoutTrayRect = null;
        const total = game.cols * game.rows;
        game.tiles.forEach((tile: any) => {
            if (tile.currentPos >= total) {
                const el = game.tileElements.get(tile.id);
                if (el) { el.getAnimations().forEach((anim: Animation) => anim.cancel()); game.updateTileElementPosition(el, tile, true); }
            }
        });
        game.updateBoardSize(true);
        playSound('click');
    };
    rightControlsContainer.appendChild(trayColsLabel);
    rightControlsContainer.appendChild(trayColsSelect);

    const currentPostId = game.post?.id || '';
    const rightIdContainer = document.createElement('div');
    rightIdContainer.className = 'puzzle-hud-id-container';
    rightIdContainer.title = 'Нажмите, чтобы скопировать ID';
    const idBadge = document.createElement('div');
    idBadge.className = 'puzzle-hud-id-badge';
    idBadge.innerHTML = `<span>${icon('tag', { size: 12 })}</span><span>ID: ${currentPostId || 'N/A'}</span>`;
    if (currentPostId) {
        rightIdContainer.onclick = () => {
            copyText(String(currentPostId)).then(() => {
                const oldHtml = idBadge.innerHTML;
                idBadge.classList.add('copied');
                idBadge.innerHTML = '<span>Скопировано!</span>';
                setTimeout(() => {
                    idBadge.classList.remove('copied');
                    idBadge.innerHTML = oldHtml;
                }, 1500);
            }).catch(err => {
                console.error('Failed to copy ID:', err);
            });
        };
    }
    rightIdContainer.appendChild(idBadge);
    game.trayIdContainer = rightIdContainer;
    game.trayIdBadge = idBadge;

    trayColsSelector.appendChild(rightControlsContainer);
    trayColsSelector.appendChild(rightIdContainer);
    leftPanel.appendChild(trayColsSelector);

    // ID Selector
    const idSelector = document.createElement('div');
    idSelector.className = 'puzzle-id-selector';
    const idLabel = document.createElement('span');
    idLabel.innerHTML = `${icon('search', { size: 14 })} ID:`;
    idLabel.className = 'puzzle-id-label';
    const idInput = document.createElement('input');
    idInput.type = 'text';
    idInput.placeholder = 'Открыть по ID (например, 10142981)';
    idInput.className = 'puzzle-id-input';
    const showErrorFeedback = (msg: string) => {
        const oldPlaceholder = idInput.placeholder;
        idInput.value = '';
        idInput.placeholder = msg;
        idInput.classList.add('puzzle-id-input--error');
        setTimeout(() => { idInput.placeholder = oldPlaceholder; idInput.classList.remove('puzzle-id-input--error'); }, 3000);
    };
    const idLoadBtn = document.createElement('button');
    idLoadBtn.textContent = 'Открыть';
    idLoadBtn.className = 'puzzle-id-load-btn';
    idInput.onkeydown = (e) => { if (e.key === 'Enter') { idLoadBtn.click(); } };
    idLoadBtn.onclick = async () => {
        const rawId = idInput.value.trim();
        if (!rawId) { showErrorFeedback('Введите ID!'); return; }
        idLoadBtn.disabled = true;
        idLoadBtn.textContent = 'Поиск...';
        try {
            const post = await fetchPostById(rawId);
            if (post && post.file_url) {
                const isVideo = (p: any) => p && p.file_url && (p.file_url.endsWith('.webm') || p.file_url.endsWith('.mp4'));
                const allowLong = localStorage.getItem('r34_puzzle_allow_long_images') === 'true';
                const isTooTall = (p: any) => {
                    if (allowLong) return false;
                    return p && p.width && p.height && (p.height / p.width > 2.5);
                };
                if (isVideo(post)) { showErrorFeedback('Это видео (нельзя)!'); return; }
                if (isTooTall(post)) { showErrorFeedback('Медиа слишком высокое!'); return; }

                if (!localStorage.getItem('puzzleTargetPieces')) {
                    const weightedTargets = [36, 36, 36, 49, 49, 49, 64, 64, 81, 81, 100, 100];
                    const targetPool = (game.lowPowerMode || game.puzzlePerfMode || game.reducedMotion) ? [25, 36, 36, 49, 49] : weightedTargets;
                    game.targetPieces = targetPool[Math.floor(Math.random() * targetPool.length)];
                }

                const imageUrl = game._resolvePostImageUrl(post);
                await game.loadPostAndStart(post, game.targetPieces, imageUrl);
                game.updateBoardSize();
                idInput.value = '';
            } else { showErrorFeedback('ID не найден!'); }
        } catch (err) { console.error(err); showErrorFeedback('Ошибка загрузки!'); }
        finally { idLoadBtn.disabled = false; idLoadBtn.textContent = 'Открыть'; }
    };
    idSelector.appendChild(idLabel);
    idSelector.appendChild(idInput);
    idSelector.appendChild(idLoadBtn);
    if (game.isOnline) {
        idSelector.classList.add('pz-disabled');
        idSelector.title = 'Поиск по ID недоступен в онлайн-режиме';
    }
    leftPanel.appendChild(idSelector);

    // Allow Long Images Toggle
    const allowLongContainer = document.createElement('div');
    allowLongContainer.className = 'puzzle-allow-long-container';

    if (game.isOnline) {
        allowLongContainer.classList.add('pz-disabled');
        allowLongContainer.title = 'Опция недоступна в онлайн-режиме';
    }

    const allowLongLeft = document.createElement('div');
    allowLongLeft.className = 'puzzle-allow-long-left';
    allowLongLeft.innerHTML = `${icon('image', { size: 16 })} <span>Разрешить длинные изображения</span>`;

    const allowLongToggle = document.createElement('label');
    allowLongToggle.className = 'r34-toggle-switch';
    const allowLongInput = document.createElement('input');
    allowLongInput.type = 'checkbox';
    if (game.isOnline) {
        allowLongInput.checked = false;
        allowLongInput.disabled = true;
    } else {
        allowLongInput.checked = localStorage.getItem('r34_puzzle_allow_long_images') === 'true';
    }
    allowLongInput.onchange = () => {
        localStorage.setItem('r34_puzzle_allow_long_images', allowLongInput.checked ? 'true' : 'false');
        playSound('click');
    };
    const allowLongSlider = document.createElement('span');
    allowLongSlider.className = 'r34-slider';
    allowLongToggle.appendChild(allowLongInput);
    allowLongToggle.appendChild(allowLongSlider);

    const infoBtn = document.createElement('button');
    infoBtn.className = 'puzzle-info-btn';
    infoBtn.textContent = '!';
    infoBtn.title = 'Инструкция';

    const infoBox = document.createElement('div');
    infoBox.id = 'puzzle-long-image-info';
    infoBox.className = 'info-help-box info-help-box--warn puzzle-info-warn-box';
    infoBox.innerHTML = `<strong>Разрешить длинные изображения:</strong><br>• Отключает фильтр вертикальных картинок<br>• <svg class="warn-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg> <b>Внимание:</b> могут попадаться очень длинные изображения!`;

    infoBtn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const currentDisplay = infoBox.style.display;
        infoBox.style.display = currentDisplay === 'none' ? 'block' : 'none';
    };

    infoBtn.addEventListener('mouseenter', () => {
        if (!document.body.classList.contains('can-hover')) return;
        infoBox.style.display = 'block';
    });
    const hidePuzzleInfoUnlessMovingBetweenBoth = (e: MouseEvent) => {
        if (!document.body.classList.contains('can-hover')) return;
        const to = e.relatedTarget as Node | null;
        if (to === infoBtn || to === infoBox || (to && infoBox.contains(to))) return;
        infoBox.style.display = 'none';
    };
    infoBtn.addEventListener('mouseleave', hidePuzzleInfoUnlessMovingBetweenBoth);
    infoBox.addEventListener('mouseleave', hidePuzzleInfoUnlessMovingBetweenBoth);

    allowLongLeft.appendChild(infoBtn);
    allowLongContainer.appendChild(allowLongLeft);
    allowLongContainer.appendChild(allowLongToggle);
    leftPanel.appendChild(allowLongContainer);
    leftPanel.appendChild(infoBox);

    // Board Container
    const boardContainer = document.createElement('div');
    game.boardContainer = boardContainer;
    boardContainer.className = 'puzzle-board-container';
    const boardRatio = (game.cols && game.rows) ? (game.cols / game.rows) : game.aspectRatio;
    boardContainer.style.aspectRatio = `${boardRatio}`;
    const board = document.createElement('div');
    game.board = board;
    board.className = 'puzzle-board';
    board.style.setProperty('--bw', '480px');
    board.style.setProperty('--bh', '480px');
    boardContainer.appendChild(board);

    if (window.ResizeObserver) {
        game.resizeObserver = new ResizeObserver(() => {
            if (game._resizeRAF) cancelAnimationFrame(game._resizeRAF);
            game._resizeRAF = requestAnimationFrame(() => { game.updateBoardSize(); });
        });
        game.resizeObserver.observe(boardContainer);
    }
    game._resizeHandler = () => {
        if (game._resizeRAF) cancelAnimationFrame(game._resizeRAF);
        game._resizeRAF = requestAnimationFrame(() => { game._trayGridDirty = true; game.updateBoardSize(); });
    };
    window.addEventListener('resize', game._resizeHandler);

    const hintOverlay = document.createElement('div');
    game.hintOverlay = hintOverlay;
    hintOverlay.className = 'puzzle-hint-overlay';
    const hintImg = document.createElement('img');
    hintImg.src = game.displayUrl || game.imgUrl;
    hintImg.className = 'puzzle-hint-img';
    hintImg.decoding = 'async';
    hintImg.setAttribute('draggable', 'false');
    hintOverlay.appendChild(hintImg);
    boardContainer.appendChild(hintOverlay);

    const trayDiv = document.createElement('div');
    trayDiv.className = 'puzzle-tray';

    const statusIndicator = document.createElement('div');
    statusIndicator.id = 'puzzle-status-indicator';
    statusIndicator.className = 'puzzle-status-indicator is-waiting';
    statusIndicator.dataset.stage = 'preview';
    statusIndicator.innerHTML = `<span id="puzzle-status-icon">${icon('target', { size: 28 })}</span><span id="puzzle-status-text">Предпросмотр</span><div class="puzzle-status-tap-hint" id="puzzle-status-tap-hint"><span class="puzzle-tap-icon" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg></span><span>Нажмите, чтобы начать</span></div><div class="puzzle-status-steps" aria-hidden="true"><span class="puzzle-status-dot is-active" data-step="preview"></span><span class="puzzle-status-dot" data-step="cutting"></span><span class="puzzle-status-dot" data-step="scattering"></span></div>`;
    const handlePreviewAdvance = () => {
        if (game.status === 'preview') {
            game.advanceFromPreview?.();
        }
    };
    statusIndicator.onclick = handlePreviewAdvance;
    trayDiv.onclick = handlePreviewAdvance;
    boardContainer.addEventListener('click', (e) => {
        if (game.status === 'preview') {
            e.preventDefault();
            e.stopPropagation();
            game.advanceFromPreview?.();
        }
    });
    trayDiv.appendChild(statusIndicator);

    const trayProgressBar = document.createElement('div');
    trayProgressBar.id = 'puzzle-progress-bar';
    trayProgressBar.className = 'puzzle-tray-progress-bar';
    const progressFill = document.createElement('div');
    progressFill.id = 'puzzle-progress-fill';
    progressFill.className = 'puzzle-tray-progress-fill';
    trayProgressBar.appendChild(progressFill);
    trayDiv.appendChild(trayProgressBar);

    const dockBar = document.createElement('div');
    dockBar.className = 'puzzle-dock-bar';
    const dockCount = document.createElement('span');
    dockCount.className = 'puzzle-dock-count';
    dockCount.innerHTML = `В лотке: <strong>0</strong>`;
    const dockHandle = document.createElement('span');
    dockHandle.className = 'puzzle-dock-handle';
    dockHandle.setAttribute('aria-hidden', 'true');
    const dockActions = document.createElement('div');
    dockActions.className = 'puzzle-dock-actions';

    const storedDockMode = localStorage.getItem('r34_puzzle_dock_mode');
    game._dockMode = (storedDockMode === 'collapsed' || storedDockMode === 'expanded') ? storedDockMode : 'normal';

    const dockExpandBtn = document.createElement('button');
    dockExpandBtn.type = 'button';
    dockExpandBtn.className = 'puzzle-dock-btn puzzle-dock-expand-btn';
    dockExpandBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg>`;

    const dockCollapseBtn = document.createElement('button');
    dockCollapseBtn.type = 'button';
    dockCollapseBtn.className = 'puzzle-dock-btn puzzle-dock-collapse-btn';
    dockCollapseBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`;

    const bottomDock = document.createElement('div');
    bottomDock.className = 'puzzle-bottom-dock';

    const syncDockState = () => {
        const mode = game._dockMode;
        bottomDock.classList.toggle('puzzle-bottom-dock--collapsed', mode === 'collapsed');
        bottomDock.classList.toggle('puzzle-bottom-dock--expanded', mode === 'expanded');
        dockExpandBtn.classList.toggle('active', mode === 'expanded');
        dockCollapseBtn.classList.toggle('active', mode === 'collapsed');
        const expandLabel = mode === 'expanded' ? 'Обычный размер' : 'Увеличить лоток';
        const collapseLabel = mode === 'collapsed' ? 'Показать лоток' : 'Свернуть лоток';
        dockExpandBtn.title = expandLabel;
        dockExpandBtn.setAttribute('aria-label', expandLabel);
        dockExpandBtn.setAttribute('aria-pressed', String(mode === 'expanded'));
        dockCollapseBtn.title = collapseLabel;
        dockCollapseBtn.setAttribute('aria-label', collapseLabel);
        dockCollapseBtn.setAttribute('aria-pressed', String(mode === 'collapsed'));
    };

    const setDockMode = (nextMode: 'collapsed' | 'normal' | 'expanded') => {
        game._dockMode = nextMode;
        localStorage.setItem('r34_puzzle_dock_mode', nextMode);
        syncDockState();
        game._cachedBoardRect = null;
        game._cachedTrayRect = null;
        game._layoutBoardRect = null;
        game._layoutTrayRect = null;
        game._trayGridDirty = true;
        playSound('click');
        game.updateBoardSize(false);
    };

    dockExpandBtn.onclick = () => setDockMode(game._dockMode === 'expanded' ? 'normal' : 'expanded');
    dockCollapseBtn.onclick = () => setDockMode(game._dockMode === 'collapsed' ? 'normal' : 'collapsed');
    dockHandle.onclick = () => setDockMode(game._dockMode === 'collapsed' ? 'normal' : 'collapsed');

    dockActions.appendChild(dockExpandBtn);
    dockActions.appendChild(dockCollapseBtn);
    dockBar.appendChild(dockCount);
    dockBar.appendChild(dockHandle);
    dockBar.appendChild(dockActions);
    syncDockState();

    bottomDock.appendChild(dockBar);
    bottomDock.appendChild(trayDiv);
    leftPanel.appendChild(bottomDock);
    game.bottomDock = bottomDock;
    game.dockCountLabel = dockCount.querySelector('strong');
    game.trayDiv = trayDiv;

    // Win Overlay
    const winOverlay = document.createElement('div');
    game.winOverlay = winOverlay;
    winOverlay.className = 'puzzle-win-overlay';
    const winTitle = document.createElement('div');
    winTitle.className = 'puzzle-win-title';
    winTitle.innerHTML = `${icon('partyPopper', { size: 20 })} Пазл Собран!`;
    const winText = document.createElement('div');
    winText.className = 'puzzle-win-text';
    const winBtn = document.createElement('button');
    winBtn.className = 'puzzle-btn puzzle-btn-primary puzzle-win-btn';
    winBtn.innerHTML = `Следующее медиа ${icon('arrowRight', { size: 16 })}`;
    winBtn.onclick = () => { game.destroy(); if (game.onNext) game.onNext(); };
    winOverlay.appendChild(winTitle);
    winOverlay.appendChild(winText);
    winOverlay.appendChild(winBtn);
    trayDiv.appendChild(winOverlay);

    // Loader Overlay
    const loaderOverlay = document.createElement('div');
    game.loaderOverlay = loaderOverlay;
    loaderOverlay.className = 'puzzle-loader-overlay';
    const spinner = document.createElement('div');
    spinner.className = 'puzzle-loader-spinner';
    const loaderText = document.createElement('div');
    game.loaderText = loaderText;
    loaderText.className = 'puzzle-loader-text';
    loaderText.textContent = 'Подготовка...';
    const progressContainer = document.createElement('div');
    progressContainer.className = 'puzzle-loader-progress-container';
    const progressBar = document.createElement('div');
    game.loaderProgressBar = progressBar;
    progressBar.className = 'puzzle-loader-progress-bar';
    progressContainer.appendChild(progressBar);
    loaderOverlay.appendChild(spinner);
    loaderOverlay.appendChild(loaderText);
    loaderOverlay.appendChild(progressContainer);
    boardContainer.appendChild(loaderOverlay);
    rightPanel.appendChild(boardContainer);

    // Controls
    const controls = document.createElement('div');
    controls.className = 'puzzle-controls';
    const resetBtn = document.createElement('button');
    game.resetBtn = resetBtn;
    resetBtn.className = 'puzzle-btn';
    resetBtn.innerHTML = `<span>${icon('refresh', { size: 16 })}</span><span>Заново</span>`;
    resetBtn.onclick = async () => {
        if (game.isOnline && game.onlineManager) {
            game.onlineManager.requestAction('RESTART');
            return;
        }
        const confirmed = await showConfirmModal('Начать заново?', 'Вы уверены, что хотите начать заново? Текущий прогресс будет потерян.');
        if (confirmed) game.initPuzzle();
    };
    const hintBtn = document.createElement('button');
    game.hintBtn = hintBtn;
    hintBtn.className = 'puzzle-btn';
    hintBtn.id = 'puzzle-hint-btn';
    hintBtn.innerHTML = `<span>${icon('eye', { size: 16 })}</span><span>Исходник</span>`;
    hintBtn.onclick = () => game.toggleHint();
    const solveBtn = document.createElement('button');
    game.solveBtn = solveBtn;
    solveBtn.className = 'puzzle-btn';
    solveBtn.id = 'puzzle-solve-btn';
    solveBtn.innerHTML = `<span>${icon('bot', { size: 16 })}</span><span>Собрать</span>`;
    solveBtn.onclick = async () => {
        if (game.isOnline && game.onlineManager) {
            if (game.onlineMode === 'race') {
                const msg = 'Вы действительно хотите запустить автосбор? В соревновательном режиме "Гонка" использование автосбора означает, что вы СДАЕТЕСЬ. Вы закончите сборку автоматически, но в таблице результатов будет указано, что вы сдались.';
                const confirmed = await showConfirmModal('Сдаться и собрать?', msg);
                if (confirmed) {
                    game.isSurrendered = true;
                    game.autoSolve();
                }
            } else {
                game.onlineManager.requestAction('SOLVE');
            }
            return;
        }
        const confirmed = await showConfirmModal('Автоматически собрать?', 'Вы уверены, что хотите автоматически собрать пазл?');
        if (confirmed) game.autoSolve();
    };
    const skipBtn = document.createElement('button');
    skipBtn.className = 'puzzle-btn';
    skipBtn.id = 'puzzle-skip-btn';
    skipBtn.innerHTML = `<span>${icon('skipForward', { size: 16 })}</span><span>Пропустить</span>`;
    if (game.isOnline) {
        skipBtn.disabled = true;
        skipBtn.classList.add('pz-disabled');
        skipBtn.title = 'Нельзя пропустить в онлайн-режиме';
    }
    skipBtn.onclick = async () => {
        const confirmed = await showConfirmModal('Пропустить пазл?', 'Вы уверены, что хотите пропустить этот пазл и перейти к следующему?');
        if (confirmed) { game.destroy(); if (game.onNext) game.onNext(); }
    };
    controls.appendChild(resetBtn);
    controls.appendChild(hintBtn);
    controls.appendChild(solveBtn);
    controls.appendChild(skipBtn);
    bottomDock.appendChild(controls);
    document.body.classList.add('modal-open');
    document.documentElement.classList.add('modal-open');
    document.body.appendChild(overlay);

    game.board = board;
    game.hintOverlay = hintOverlay;
    game.winOverlay = winOverlay;
    game.winText = winText;
    game.timerLabel = timerBadge.querySelector('span');
    game.movesLabel = movesBadge.querySelector('span');
    game.recordLabel = recordBadge.querySelector('span');
    game.loadRecord();
}
