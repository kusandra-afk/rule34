import { icon } from '../icons.js';

export function getGridColumnCount(gallery, gridElement) {
        if (!gridElement) return 1;
        const computed = window.getComputedStyle(gridElement);
        const templateCols = computed.getPropertyValue('grid-template-columns');
        if (templateCols && templateCols !== 'none') {
            const cols = templateCols.trim().split(/\s+/).length;
            if (cols > 0) return cols;
        }
        return 1;
    }

export function ensureDetailsDrawer(gallery, container, targetSourceBlock, targetInfo, index) {
        let drawer = container?._detailsDrawer || null;
        if (!drawer) {
            drawer = document.createElement('div');
            drawer.className = 'media-details-drawer';
            drawer.hidden = true;
            const inner = document.createElement('div');
            inner.className = 'media-details-drawer-inner';
            const card = document.createElement('div');
            card.className = 'media-details-drawer-card';
            inner.appendChild(card);
            drawer.appendChild(inner);
            drawer._inner = inner;
            drawer._card = card;
            drawer._openToken = 0;
            if (container) container._detailsDrawer = drawer;
        }
        drawer.dataset.idx = String(index);
        const card = drawer._card || drawer.querySelector('.media-details-drawer-card') || drawer._inner || drawer.querySelector('.media-details-drawer-inner');
        if (targetSourceBlock) {
            targetSourceBlock.hidden = false;
            if (targetSourceBlock.parentElement !== card) card.appendChild(targetSourceBlock);
        }
        if (targetInfo) {
            targetInfo.hidden = false;
            targetInfo.style.display = '';
            if (targetInfo.parentElement !== card) card.appendChild(targetInfo);
        }
        return drawer;
    }

export function closeDetailsDrawer(gallery, drawer) {
        if (!drawer || drawer.hidden) return;
        drawer._openToken = (Number(drawer._openToken) || 0) + 1;
        if (drawer._openRaf) {
            cancelAnimationFrame(drawer._openRaf);
            drawer._openRaf = null;
        }
        if (drawer._closeTimer) {
            clearTimeout(drawer._closeTimer);
            drawer._closeTimer = null;
        }
        if (drawer._onCloseEnd) {
            drawer.removeEventListener('transitionend', drawer._onCloseEnd);
            drawer._onCloseEnd = null;
        }

        const instant = document.body.classList.contains('r34-low-power-mode')
            || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

        if (instant || !drawer.classList.contains('is-open')) {
            drawer.classList.remove('is-open', 'is-closing');
            drawer.hidden = true;
            return;
        }

        drawer.classList.add('is-closing');
        drawer.classList.remove('is-open');

        const finish = () => {
            if (drawer._closeTimer) {
                clearTimeout(drawer._closeTimer);
                drawer._closeTimer = null;
            }
            if (drawer._onCloseEnd) {
                drawer.removeEventListener('transitionend', drawer._onCloseEnd);
                drawer._onCloseEnd = null;
            }
            drawer.classList.remove('is-closing');
            drawer.hidden = true;
        };

        drawer._onCloseEnd = (e) => {
            if (e.target === drawer && e.propertyName === 'grid-template-rows') {
                finish();
            }
        };
        drawer.addEventListener('transitionend', drawer._onCloseEnd);
        drawer._closeTimer = setTimeout(finish, 420);
    }

export function openDetailsDrawer(gallery, drawer) {
        if (!drawer) return;
        if (drawer._closeTimer) {
            clearTimeout(drawer._closeTimer);
            drawer._closeTimer = null;
        }
        if (drawer._onCloseEnd) {
            drawer.removeEventListener('transitionend', drawer._onCloseEnd);
            drawer._onCloseEnd = null;
        }
        if (drawer._openRaf) {
            cancelAnimationFrame(drawer._openRaf);
            drawer._openRaf = null;
        }

        drawer.classList.remove('is-closing');

        const instant = document.body.classList.contains('r34-low-power-mode')
            || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

        if (instant) {
            drawer.hidden = false;
            drawer.classList.add('is-open');
            return;
        }

        const token = (drawer._openToken = (Number(drawer._openToken) || 0) + 1);
        if (drawer.hidden) {
            drawer.classList.remove('is-open');
            drawer.hidden = false;
        }

        drawer._openRaf = requestAnimationFrame(() => {
            if (drawer._openToken !== token || drawer.hidden) return;
            drawer._openRaf = requestAnimationFrame(() => {
                drawer._openRaf = null;
                if (drawer._openToken !== token || drawer.hidden) return;
                drawer.classList.add('is-open');
            });
        });
    }

export function isMultiColumnGrid(gallery, parentGrid) {
        if (!parentGrid) return false;
        if (parentGrid.classList.contains('multi-cols-mode')) return true;
        return gallery.getGridColumnCount(parentGrid) >= 2;
    }

export function ensureGridInspector(gallery) {
        if (gallery._gridInspector && gallery._gridInspector.isConnected) {
            return gallery._gridInspector;
        }

        const backdrop = document.createElement('div');
        backdrop.className = 'r34-grid-inspector-backdrop';
        backdrop.hidden = true;
        backdrop.addEventListener('click', (e) => {
            e.stopPropagation();
            gallery._closeGridInspector();
        });

        const panel = document.createElement('aside');
        panel.className = 'r34-grid-inspector';
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-label', 'Информация о посте');
        panel.setAttribute('aria-hidden', 'true');
        panel.hidden = true;

        const handle = document.createElement('div');
        handle.className = 'r34-grid-inspector-handle';

        const header = document.createElement('div');
        header.className = 'r34-grid-inspector-header';

        const preview = document.createElement('div');
        preview.className = 'r34-inspector-preview';

        const thumbBtn = document.createElement('button');
        thumbBtn.type = 'button';
        thumbBtn.className = 'r34-inspector-thumb-btn';
        thumbBtn.title = 'Открыть на весь экран';
        thumbBtn.setAttribute('aria-label', 'Открыть на весь экран');

        const thumbImg = document.createElement('img');
        thumbImg.className = 'r34-inspector-thumb-img';
        thumbImg.alt = '';
        thumbImg.decoding = 'async';
        thumbBtn.appendChild(thumbImg);

        const thumbBadge = document.createElement('span');
        thumbBadge.className = 'r34-inspector-thumb-badge';
        thumbBadge.hidden = true;
        thumbBtn.appendChild(thumbBadge);

        const titleWrap = document.createElement('div');
        titleWrap.className = 'r34-inspector-title-wrap';
        const kicker = document.createElement('div');
        kicker.className = 'r34-inspector-kicker';
        const submeta = document.createElement('div');
        submeta.className = 'r34-inspector-submeta';
        titleWrap.appendChild(kicker);
        titleWrap.appendChild(submeta);

        preview.appendChild(thumbBtn);
        preview.appendChild(titleWrap);

        const actions = document.createElement('div');
        actions.className = 'r34-inspector-actions';

        const fsBtn = document.createElement('button');
        fsBtn.type = 'button';
        fsBtn.className = 'r34-inspector-icon-btn r34-inspector-fs-btn';
        fsBtn.title = 'Открыть на весь экран';
        fsBtn.setAttribute('aria-label', 'Открыть на весь экран');
        fsBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>';

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'r34-inspector-icon-btn r34-inspector-close';
        closeBtn.title = 'Закрыть';
        closeBtn.setAttribute('aria-label', 'Закрыть панель');
        closeBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
        closeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            gallery._closeGridInspector();
        });

        actions.appendChild(fsBtn);
        actions.appendChild(closeBtn);
        header.appendChild(preview);
        header.appendChild(actions);

        const body = document.createElement('div');
        body.className = 'r34-grid-inspector-body';

        panel.appendChild(handle);
        panel.appendChild(header);
        panel.appendChild(body);

        const launchFullscreen = (e) => {
            e.stopPropagation();
            const activeIdx = gallery._inspectorActiveIndex;
            const activePosts = gallery._inspectorActivePosts;
            gallery._closeGridInspector(true);
            if (activeIdx !== null && activeIdx !== undefined) {
                gallery.openFullscreen(activeIdx, activePosts);
            }
        };
        thumbBtn.addEventListener('click', launchFullscreen);
        fsBtn.addEventListener('click', launchFullscreen);

        // Жест смахивания вниз на мобильном bottom-sheet
        let dragStartY = 0;
        let dragCurrentY = 0;
        let isDraggingSheet = false;
        let dragStartTime = 0;

        const isBottomSheetMode = () => window.innerWidth <= 768;

        const resetSheetDrag = () => {
            if (!isDraggingSheet) return;
            isDraggingSheet = false;
            panel.style.transition = '';
            panel.style.transform = '';
            backdrop.style.transition = '';
            backdrop.style.opacity = '';
        };

        const onTouchStart = (e) => {
            if (!isBottomSheetMode() || !panel.classList.contains('is-open') || e.touches.length !== 1) return;
            const fromHeader = e.target.closest('.r34-grid-inspector-handle, .r34-grid-inspector-header');
            const atBodyTop = body.scrollTop <= 1;
            if (!fromHeader && !atBodyTop) return;
            dragStartY = e.touches[0].clientY;
            dragCurrentY = dragStartY;
            dragStartTime = performance.now();
            isDraggingSheet = false;
        };

        const onTouchMove = (e) => {
            if (!dragStartY || !isBottomSheetMode() || e.touches.length !== 1) return;
            const dy = e.touches[0].clientY - dragStartY;
            if (!isDraggingSheet) {
                if (dy > 10 && (e.target.closest('.r34-grid-inspector-handle, .r34-grid-inspector-header') || body.scrollTop <= 1)) {
                    isDraggingSheet = true;
                    panel.style.transition = 'none';
                    backdrop.style.transition = 'none';
                } else if (dy < -8) {
                    dragStartY = 0;
                    return;
                }
            }
            if (isDraggingSheet) {
                dragCurrentY = Math.max(0, dy);
                if (e.cancelable) e.preventDefault();
                panel.style.transform = `translate3d(0, ${dragCurrentY}px, 0)`;
                const ratio = Math.max(0, 1 - dragCurrentY / 280);
                backdrop.style.opacity = String(ratio);
            }
        };

        const onTouchEnd = () => {
            if (!dragStartY) return;
            const dy = dragCurrentY;
            const dt = Math.max(1, performance.now() - dragStartTime);
            const velocity = dy / dt;
            dragStartY = 0;
            dragCurrentY = 0;
            if (!isDraggingSheet) return;
            isDraggingSheet = false;
            panel.style.transition = '';
            backdrop.style.transition = '';
            backdrop.style.opacity = '';
            if (dy > 90 || (dy > 40 && velocity > 0.45)) {
                panel.style.transform = '';
                gallery._closeGridInspector();
            } else {
                panel.style.transform = '';
            }
        };

        panel.addEventListener('touchstart', onTouchStart, { passive: true });
        panel.addEventListener('touchmove', onTouchMove, { passive: false });
        panel.addEventListener('touchend', onTouchEnd, { passive: true });
        panel.addEventListener('touchcancel', resetSheetDrag, { passive: true });

        document.body.appendChild(backdrop);
        document.body.appendChild(panel);

        panel._refs = { backdrop, thumbImg, thumbBadge, kicker, submeta, body };
        gallery._gridInspector = panel;
        gallery._gridInspectorBackdrop = backdrop;
        gallery._inspectorToken = 0;
        return panel;
    }

export function restoreInspectorBodyNodes(gallery) {
        const panel = gallery._gridInspector;
        if (!panel || !panel._refs) return;
        const { body } = panel._refs;
        const children = Array.from(body.children);
        children.forEach((el) => {
            el.hidden = true;
            el.remove();
        });
    }

export function openGridInspector(gallery, { index, post, targetContainer, targetSourceBlock, targetInfo, isFav }) {
        const panel = gallery._ensureGridInspector();
        const { backdrop, thumbImg, thumbBadge, kicker, submeta, body } = panel._refs;

        if (panel._closeTimer) {
            clearTimeout(panel._closeTimer);
            panel._closeTimer = null;
        }
        if (panel._openRaf) {
            cancelAnimationFrame(panel._openRaf);
            panel._openRaf = null;
        }

        if (gallery._inspectedCardEl && gallery._inspectedCardEl !== targetContainer) {
            gallery._inspectedCardEl.classList.remove('is-inspected');
        }
        gallery._inspectedCardEl = targetContainer || null;
        if (gallery._inspectedCardEl) {
            gallery._inspectedCardEl.classList.add('is-inspected');
        }

        gallery._restoreInspectorBodyNodes();

        gallery._inspectorActiveIndex = index;
        gallery._inspectorActivePosts = isFav ? gallery.favoritesPosts : gallery.currentPosts;

        const ext = (post?.file_url?.split('.').pop() || '').toLowerCase().split('?')[0];
        const isVideo = ['mp4', 'webm', 'mov'].includes(ext);
        const isGif = ext === 'gif';
        const thumbUrl = post?.preview_url || post?.sample_url || post?.file_url || '';

        if (thumbUrl) {
            thumbImg.src = thumbUrl;
            thumbImg.hidden = false;
        } else {
            thumbImg.removeAttribute('src');
            thumbImg.hidden = true;
        }
        if (isVideo) {
            thumbBadge.textContent = 'VIDEO';
            thumbBadge.hidden = false;
        } else if (isGif) {
            thumbBadge.textContent = 'GIF';
            thumbBadge.hidden = false;
        } else {
            thumbBadge.hidden = true;
        }

        kicker.textContent = post?.id ? `Пост #${post.id}` : 'Информация о посте';
        if (post?.width && post?.height) {
            const typeLabel = isVideo ? 'Видео' : isGif ? 'GIF' : 'Изображение';
            submeta.textContent = `${typeLabel} · ${post.width} × ${post.height}`;
        } else {
            submeta.textContent = isVideo ? 'Видео' : isGif ? 'GIF' : 'Изображение';
        }

        if (targetInfo) {
            targetInfo.hidden = false;
            targetInfo.style.display = '';
            body.appendChild(targetInfo);
        }
        if (targetSourceBlock) {
            targetSourceBlock.hidden = false;
            body.appendChild(targetSourceBlock);
        }
        body.scrollTop = 0;

        const instant = document.body.classList.contains('r34-low-power-mode')
            || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

        panel.style.transform = '';
        panel.setAttribute('aria-hidden', 'false');

        if (panel.hidden) {
            panel.hidden = false;
            backdrop.hidden = false;
            if (instant) {
                panel.classList.add('is-open');
                backdrop.classList.add('visible');
                return;
            }
            void panel.offsetWidth;
            const token = (panel._token = (panel._token || 0) + 1);
            panel._openRaf = requestAnimationFrame(() => {
                panel._openRaf = null;
                if (panel._token !== token) return;
                panel.classList.add('is-open');
                backdrop.classList.add('visible');
            });
        } else {
            panel.classList.add('is-open');
            backdrop.hidden = false;
            backdrop.classList.add('visible');
        }
    }

export function closeGridInspector(gallery, immediate = false) {
        if (gallery._inspectedCardEl) {
            gallery._inspectedCardEl.classList.remove('is-inspected');
            gallery._inspectedCardEl = null;
        }
        if (gallery._inspectorActiveIndex !== null && gallery._inspectorActiveIndex !== undefined) {
            if (gallery.openedInfoIndex === gallery._inspectorActiveIndex) {
                gallery.openedInfoIndex = null;
            }
            gallery._inspectorActiveIndex = null;
            gallery._inspectorActivePosts = null;
        }

        const panel = gallery._gridInspector;
        const backdrop = gallery._gridInspectorBackdrop;
        if (!panel) return;

        panel._token = (panel._token || 0) + 1;
        if (panel._openRaf) {
            cancelAnimationFrame(panel._openRaf);
            panel._openRaf = null;
        }
        if (panel._closeTimer) {
            clearTimeout(panel._closeTimer);
            panel._closeTimer = null;
        }

        const instant = immediate
            || document.body.classList.contains('r34-low-power-mode')
            || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

        panel.classList.remove('is-open');
        panel.setAttribute('aria-hidden', 'true');
        if (backdrop) backdrop.classList.remove('visible');

        if (instant || panel.hidden) {
            panel.hidden = true;
            panel.style.transform = '';
            if (backdrop) backdrop.hidden = true;
            gallery._restoreInspectorBodyNodes();
            return;
        }

        panel._closeTimer = setTimeout(() => {
            panel._closeTimer = null;
            if (!panel.classList.contains('is-open')) {
                panel.hidden = true;
                panel.style.transform = '';
                if (backdrop) backdrop.hidden = true;
                gallery._restoreInspectorBodyNodes();
            }
        }, 320);
    }

export async function toggleExtraInfo(gallery, index, targetContainer) {
        const parentGrid = targetContainer ? targetContainer.parentElement : (gallery.isFavoritesActive ? gallery.profileResultsDiv : gallery.resultsDiv);
        const isFav = Boolean(targetContainer?._isFavoriteCard || targetContainer?.dataset?.fav === '1' || gallery.isFavoritesActive);
        const postsList = isFav ? gallery.favoritesPosts : gallery.currentPosts;
        const post = targetContainer?._post || postsList?.[index] || null;
        let targetInfo = targetContainer ? targetContainer.extraInfo : (parentGrid ? parentGrid.querySelector(`.media-extra-info[data-idx="${index}"]`) : null);
        let targetSourceBlock = targetContainer ? targetContainer._sourceBlock : null;

        if (!targetInfo && post && targetContainer) {
            targetInfo = gallery.createExtraInfo(post, index);
            targetInfo._post = post;
            targetContainer.extraInfo = targetInfo;
        }
        if (!targetSourceBlock && post && targetContainer) {
            targetSourceBlock = gallery.createSourceBlock(post);
            targetContainer._sourceBlock = targetSourceBlock;
        }

        const isMultiCol = gallery._isMultiColumnGrid(parentGrid);

        if (parentGrid) {
            parentGrid.querySelectorAll('.media-details-drawer').forEach(el => {
                if (isMultiCol || el !== targetContainer?._detailsDrawer) {
                    gallery._closeDetailsDrawer(el);
                }
            });
        }

        if (isMultiCol) {
            const sameOpen = gallery.openedInfoIndex === index
                && gallery._gridInspector
                && !gallery._gridInspector.hidden
                && gallery._gridInspector.classList.contains('is-open');
            if (sameOpen) {
                gallery._closeGridInspector();
                gallery.openedInfoIndex = null;
                return;
            }

            gallery.openedInfoIndex = index;
            if (targetInfo && targetInfo.dataset.categorized !== "1") {
                await gallery.categorizeTagsForCard(targetInfo, index);
            }
            if (gallery.openedInfoIndex === index && post) {
                gallery._openGridInspector({
                    index,
                    post,
                    targetContainer,
                    targetSourceBlock,
                    targetInfo,
                    isFav
                });
            }
            return;
        }

        gallery._closeGridInspector(true);

        const drawer = (targetContainer || targetInfo || targetSourceBlock)
            ? gallery._ensureDetailsDrawer(targetContainer, targetSourceBlock, targetInfo, index)
            : null;

        if (gallery.openedInfoIndex === index) {
            if (drawer) gallery._closeDetailsDrawer(drawer);
            gallery.openedInfoIndex = null;
        } else {
            if (targetContainer && parentGrid && drawer) {
                const cards = Array.from(parentGrid.querySelectorAll('.media-container, .media-placeholder-slot'));
                const cardIndex = cards.indexOf(targetContainer);
                if (cardIndex !== -1) {
                    const numCols = gallery.getGridColumnCount(parentGrid);
                    const rowEndIndex = Math.min(cards.length - 1, Math.floor(cardIndex / numCols) * numCols + numCols - 1);
                    const lastCardInRow = cards[rowEndIndex];
                    if (lastCardInRow) {
                        lastCardInRow.after(drawer);
                    }
                }
            }

            gallery.openedInfoIndex = index;

            if (targetInfo && targetInfo.dataset.categorized !== "1") {
                await gallery.categorizeTagsForCard(targetInfo, index);
            }

            if (gallery.openedInfoIndex === index && drawer) {
                gallery._openDetailsDrawer(drawer);
            }
        }
    }
