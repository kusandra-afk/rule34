import { StorageManager } from '../storage.js';
import { getMaxAllowedColumns } from '../utils.js';
import { showToast } from '../utils/toast.js';

export class FavoritesManager {
    static async syncFavorites(gallery) {
        try {
            const myResp = await fetch('/api/my-favorites');
            if (myResp.ok) {
                const myData = await myResp.json();
                if (myData.ok && Array.isArray(myData.favorites)) {
                    myData.favorites.forEach(post => {
                        if (post && post.id) {
                            StorageManager.setItem(`liked_${post.id}`, 'true');
                        }
                    });
                }
            }
        } catch (e) {
            console.error('Failed to sync my-favorites on init:', e);
        }

        try {
            const response = await fetch('/api/favorites');
            if (response.ok) {
                const favorites = await response.json();
                if (Array.isArray(favorites)) {
                    favorites.forEach(post => {
                        if (post && post.id) {
                            StorageManager.setItem(`liked_${post.id}`, 'true');
                        }
                    });
                }
            }
        } catch (e) {
            // Rule34 API key might not be set
        }
    }

    static getDisplayedFavoritesColumns(gallery) {
        const cols = parseInt(localStorage.getItem('r34_favorites_cols'), 10) || 2;
        const width = window.innerWidth;
        if (width < 600) {
            return Math.min(cols, 2);
        }
        if (width < 900) {
            return Math.min(cols, 3);
        }
        return cols;
    }

    static showFavoritesView(gallery, resetPage = false) {
        if (typeof gallery._closeGridInspector === 'function') gallery._closeGridInspector(true);
        gallery.isFavoritesActive = true;
        if (gallery.resultsDiv) gallery.resultsDiv.style.display = 'none';
        
        // Remove data-gallery-cols from body so it doesn't affect favorites styling!
        const bodyCols = document.body.getAttribute('data-gallery-cols');
        if (bodyCols) {
            document.body.dataset.savedGalleryCols = bodyCols;
            document.body.removeAttribute('data-gallery-cols');
        }

        if (!gallery.profileResultsDiv) {
            gallery.profileResultsDiv = document.getElementById('profile-results');
        }
        if (gallery.profileResultsDiv) {
            gallery.profileResultsDiv.style.display = 'block';
            FavoritesManager.renderProfileFavorites(gallery, resetPage);
        }
    }

    static showGalleryView(gallery) {
        if (typeof gallery._closeGridInspector === 'function') gallery._closeGridInspector(true);
        gallery.isFavoritesActive = false;
        
        // Restore data-gallery-cols to body!
        const savedCols = document.body.dataset.savedGalleryCols;
        if (savedCols) {
            document.body.setAttribute('data-gallery-cols', savedCols);
            delete document.body.dataset.savedGalleryCols;
        } else {
            const cols = localStorage.getItem('r34_gallery_cols') || '1';
            document.body.setAttribute('data-gallery-cols', cols);
        }

        if (!gallery.profileResultsDiv) {
            gallery.profileResultsDiv = document.getElementById('profile-results');
        }
        if (gallery.profileResultsDiv) {
            gallery.profileResultsDiv.style.display = 'none';
        }
        if (gallery.resultsDiv) {
            gallery.resultsDiv.style.display = 'grid';
            // Re-observe cards in resultsDiv so IntersectionObserver reloads images/videos without turning black
            const cards = gallery.resultsDiv.querySelectorAll('.media-container');
            cards.forEach(card => {
                card.dataset.loaded = "0";
                if (gallery.observer) {
                    gallery.observer.unobserve(card);
                    gallery.observer.observe(card);
                }
            });
        }
        if (gallery.r34ResultsCount) {
            gallery.updateCountDisplay();
        }
    }

    static async renderProfileFavorites(gallery, resetPage = false) {
        if (resetPage) gallery.favoritesPage = 0;
        if (!gallery.profileResultsDiv) {
            gallery.profileResultsDiv = document.getElementById('profile-results');
        }
        if (!gallery.profileResultsDiv) return;

        const scrollMode = localStorage.getItem('r34_scroll_mode') || 'infinite';
        const apiLimit = parseInt(localStorage.getItem('r34_api_limit') || '40', 10);
        const limit = Math.min(Math.max(apiLimit, 1), 1000);

        gallery.profileResultsDiv.innerHTML = `
            <div class="profile-fav-header">
                <div class="profile-fav-icon-box">
                    <svg width="48" height="48" viewBox="0 0 24 24" fill="var(--accent, #ff3b6b)"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
                </div>
                <h2 class="profile-fav-title">Мои Избранные Посты</h2>
                <p id="profileStatusText" class="profile-fav-desc">
                    Все посты, добавленные вами в избранное, возможно надежно хранятся :3
                </p>
                <p id="profileCountText" class="profile-fav-count">
                    Загрузка...
                </p>
                <div class="fav-toolbar">
                    <button id="refreshProfileBtn" class="fav-refresh-btn">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg> Обновить список
                    </button>
                    
                    <div class="fav-cols-wrapper">
                        <span class="fav-cols-label">Колонки:</span>
                        <div class="columns-selector fav-columns-selector" id="favColumnsGroup">
                            <button class="col-btn fav-col-btn" data-cols="1">1</button>
                            <button class="col-btn fav-col-btn" data-cols="2">2</button>
                            <button class="col-btn fav-col-btn" data-cols="3">3</button>
                            <button class="col-btn fav-col-btn" data-cols="4">4</button>
                            <button class="col-btn fav-col-btn" data-cols="5">5</button>
                        </div>
                    </div>
                </div>
            </div>
            <div id="profileFavoritesGridContainer" style="width: 100%;"></div>
        `;

        const refreshBtn = document.getElementById('refreshProfileBtn');
        const container = document.getElementById('profileFavoritesGridContainer');
        const favColsGroup = document.getElementById('favColumnsGroup');

        const activeFavCols = parseInt(localStorage.getItem('r34_favorites_cols'), 10) || 2;

        const updateFavColsUI = (cols) => {
            if (!favColsGroup) return;
            const maxAllowed = getMaxAllowedColumns();
            const buttons = favColsGroup.querySelectorAll('.fav-col-btn');
            buttons.forEach(btn => {
                const dataCols = btn.getAttribute('data-cols');
                if (dataCols === cols.toString()) {
                    btn.classList.add('active');
                } else {
                    btn.classList.remove('active');
                }
                const exceedsScreen = parseInt(dataCols, 10) > maxAllowed;
                btn.classList.toggle('col-btn-unavailable', exceedsScreen);
                btn.title = exceedsScreen ? `При такой ширине экрана отображается не больше ${maxAllowed} колонок` : '';
            });
        };

        updateFavColsUI(activeFavCols);

        // Ширина экрана могла измениться (поворот телефона, ресайз окна) —
        // обновляем класс недоступности (не disabled), чтобы клик всё ещё показывал тост.
        if (!gallery._favColsResizeBound) {
            gallery._favColsResizeBound = true;
            window.addEventListener('resize', () => {
                const liveGroup = document.getElementById('favColumnsGroup');
                if (!liveGroup) return;
                const maxAllowed = getMaxAllowedColumns();
                liveGroup.querySelectorAll('.fav-col-btn').forEach(btn => {
                    const dataCols = btn.getAttribute('data-cols');
                    const exceedsScreen = parseInt(dataCols, 10) > maxAllowed;
                    btn.classList.toggle('col-btn-unavailable', exceedsScreen);
                    btn.title = exceedsScreen ? `При такой ширине экрана отображается не больше ${maxAllowed} колонок` : '';
                });
            });
        }

        if (favColsGroup) {
            favColsGroup.addEventListener('click', (e) => {
                const btn = e.target.closest('.fav-col-btn');
                if (!btn) return;
                const colsVal = btn.getAttribute('data-cols');
                const num = parseInt(colsVal, 10);
                if (num) {
                    // Недоступная кнопка не выбирается — только тост.
                    if (btn.classList.contains('col-btn-unavailable')) {
                        const maxAllowed = getMaxAllowedColumns();
                        showToast(`Ваш экран слишком мал для ${num} колонок — сейчас доступно максимум ${maxAllowed}`, 'warning');
                        return;
                    }
                    StorageManager.setItem('r34_favorites_cols', num.toString());
                    updateFavColsUI(num);
                    if (typeof gallery._closeGridInspector === 'function') gallery._closeGridInspector(true);
                    const subGrid = container.querySelector('.favorites-subgrid');
                    if (subGrid) {
                        const favCols = FavoritesManager.getDisplayedFavoritesColumns(gallery);
                        subGrid.style.gridTemplateColumns = `repeat(${favCols}, minmax(0, 1fr))`;
                        subGrid.classList.toggle('multi-cols-mode', favCols >= 2);
                        subGrid.querySelectorAll('.media-container').forEach(card => {
                            if (favCols >= 2) {
                                card.classList.add('custom-cols');
                            } else {
                                card.classList.remove('custom-cols');
                            }
                        });
                    }
                }
            });
        }

        async function loadFavs() {
            try {
                const countText = document.getElementById('profileCountText');
                if (typeof gallery._destroyVideoPlayersIn === 'function') {
                    gallery._destroyVideoPlayersIn(container);
                }
                container.innerHTML = `<div class="gallery-loading-msg">Загрузка избранного...</div>`;
                if (countText) {
                    countText.textContent = 'Загрузка...';
                }
                const resp = await fetch('/api/my-favorites', { credentials: 'same-origin' });
                const data = await resp.json().catch(() => null);
                if (resp.ok && data && data.ok && Array.isArray(data.favorites)) {
                    gallery.favoritesPosts = data.favorites;
                    gallery.favoritesPosts.forEach(post => {
                        if (post && post.id) {
                            StorageManager.setItem(`liked_${post.id}`, 'true');
                        }
                    });
                    renderGrid.call(gallery);
                } else {
                    const errMsg = (data && data.error) || `HTTP ${resp.status}`;
                    if (countText) {
                        countText.textContent = 'Ошибка загрузки';
                    }
                    container.innerHTML = `<div class="gallery-error-msg">Ошибка загрузки избранного: ${errMsg}</div>`;
                }
            } catch (e) {
                console.error('Failed to load profile favorites:', e);
                const countText = document.getElementById('profileCountText');
                if (countText) {
                    countText.textContent = 'Ошибка загрузки';
                }
                container.innerHTML = `<div class="gallery-error-msg">Ошибка загрузки избранного</div>`;
            }
        }

        function renderGrid() {
            const countText = document.getElementById('profileCountText');
            if (typeof gallery._closeGridInspector === 'function') gallery._closeGridInspector(true);
            gallery.openedInfoIndex = null;
            if (typeof gallery._destroyVideoPlayersIn === 'function') {
                gallery._destroyVideoPlayersIn(container);
            }
            // Update count text
            if (countText) {
                countText.textContent = `Всего постов в избранном: ${gallery.favoritesPosts.length}`;
            }
            if (gallery.favoritesPosts.length === 0) {
                container.innerHTML = `
                    <div class="gallery-empty-msg">
                        У вас пока нет сохраненных медиа в избранном. Нажмите <svg width="22" height="22" viewBox="0 0 24 24" fill="var(--accent, #a78bfa)" stroke="none"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg> на любом посте в галерее, чтобы добавить его сюда!
                    </div>
                `;
                if (countText) {
                    countText.textContent = 'Всего постов в избранном: 0';
                }
                if (gallery.r34ResultsCount) gallery.updateCountDisplay();
            } else {
                if (gallery.r34ResultsCount) gallery.updateCountDisplay();
                container.innerHTML = '';
                const subGrid = document.createElement('div');
                subGrid.className = 'favorites-subgrid';
                subGrid.style.display = 'grid';
                const favCols = FavoritesManager.getDisplayedFavoritesColumns(gallery);
                subGrid.style.gridTemplateColumns = `repeat(${favCols}, minmax(0, 1fr))`;
                subGrid.classList.toggle('multi-cols-mode', favCols >= 2);
                subGrid.style.columnGap = 'var(--media-gap, 16px)';
                subGrid.style.rowGap = '0';
                subGrid.style.setProperty('--grid-row-gap', 'var(--media-gap, 16px)');
                subGrid.style.width = '100%';

                if (!gallery.observer) {
                    const isMobile = window.innerWidth < 900 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
                    const rootMargin = typeof gallery.getObserverRootMargin === 'function'
                        ? gallery.getObserverRootMargin()
                        : (isMobile ? '120px' : '300px');
                    gallery.observer = new window.IntersectionObserver(gallery.handleIntersection.bind(gallery), {
                        root: null,
                        rootMargin,
                        threshold: 0.01
                    });
                    
                    gallery._playbackObserver = new window.IntersectionObserver(gallery.handlePlaybackIntersection.bind(gallery), {
                        root: null,
                        threshold: 0.7
                    });
                }
                if (!gallery._virtualObserver && scrollMode !== 'pagination') {
                    gallery._virtualObserver = new window.IntersectionObserver(gallery.handleVirtualIntersection.bind(gallery), {
                        root: null,
                        rootMargin: gallery.isLowPowerMode() ? '1200px 0px 1200px 0px' : '2000px 0px 2000px 0px',
                        threshold: 0
                    });
                }

                const paginationContainer = document.getElementById('pagination-container');
                if (paginationContainer) {
                    if (scrollMode === 'pagination' && gallery.favoritesPosts.length > limit) {
                        paginationContainer.style.display = 'flex';
                        FavoritesManager.renderFavoritesPagination(gallery, gallery.favoritesPosts.length, limit);
                    } else {
                        paginationContainer.style.display = 'none';
                    }
                }

                const start = scrollMode === 'pagination' ? (gallery.favoritesPage * limit) : 0;
                const end = scrollMode === 'pagination' ? (start + limit) : gallery.favoritesPosts.length;
                const pagePosts = gallery.favoritesPosts.slice(start, end);

                const fragment = document.createDocumentFragment();
                pagePosts.forEach((post, pIdx) => {
                    const index = start + pIdx;
                    const placeholder = document.createElement('div');
                    placeholder.id = `fav-card-${post.id}`;
                    placeholder.className = 'media-container animate-pulse';
                    placeholder.dataset.idx = index;
                    placeholder.style.minHeight = '250px';
                    placeholder.style.background = 'rgba(255,255,255,0.04)';
                    placeholder.style.border = '1px solid rgba(255,255,255,0.08)';
                    placeholder.style.borderRadius = 'var(--radius-sm)';
                    placeholder.style.display = 'flex';
                    placeholder.style.flexDirection = 'column';
                    placeholder.style.alignItems = 'center';
                    placeholder.style.justifyContent = 'center';
                    if (favCols >= 2) {
                        placeholder.classList.add('custom-cols');
                    }
                    
                    const label = document.createElement('div');
                    label.textContent = `Загрузка #${post.id}...`;
                    label.style.color = 'rgba(255,255,255,0.3)';
                    label.style.fontSize = '0.9rem';
                    label.style.fontWeight = '500';
                    placeholder.appendChild(label);
                    
                    fragment.appendChild(placeholder);
                });
                subGrid.appendChild(fragment);
                container.appendChild(subGrid);

                // Queue up IDs of favorites that need details
                const idsToFetch = pagePosts.map(p => p.id);

                // Раньше ID резались на пачки по 5 с паузой 2 секунды между
                // ними, потому что сервер ходил в API rule34 отдельным запросом
                // на каждый пост. Теперь /api/enrich-favorites добирает всё
                // одним пакетным запросом `tags=fav:<user_id>` (плюс параллельно
                // то, чего в нём не было), так что весь список запрашивается
                // разом — данные ровно такие же свежие, просто без ожидания.
                const fetchAllDetails = async (batchIds) => {
                    try {
                        const response = await fetch('/api/enrich-favorites', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ ids: batchIds })
                        });
                        // Пока шёл запрос, вид мог смениться (уход в галерею,
                        // «Обновить список», другая страница пагинации) — тогда
                        // применять ответ уже некуда и не нужно: плейсхолдеры
                        // с теми же id принадлежат уже другой сетке.
                        if (!document.body.contains(subGrid)) return;
                        if (response.ok) {
                            const data = await response.json();
                            if (data.ok && Array.isArray(data.posts)) {
                                data.posts.forEach(fullPost => {
                                    if (!fullPost || !fullPost.id) return;
                                    
                                    const placeholder = document.getElementById(`fav-card-${fullPost.id}`);
                                    if (placeholder) {
                                        const idx = parseInt(placeholder.dataset.idx, 10);
                                        
                                        // Update the post in favoritesPosts array with full data
                                        if (gallery.favoritesPosts[idx] && gallery.favoritesPosts[idx].id == fullPost.id) {
                                            gallery.favoritesPosts[idx] = { ...gallery.favoritesPosts[idx], ...fullPost };
                                        } else {
                                            // Fallback find if index is somehow mismatched
                                            const findIdx = gallery.favoritesPosts.findIndex(p => p.id == fullPost.id);
                                            if (findIdx !== -1) {
                                                gallery.favoritesPosts[findIdx] = { ...gallery.favoritesPosts[findIdx], ...fullPost };
                                            }
                                        }
                                        
                                        // Create real card (details .media-extra-info / .media-source-block
                                        // are created lazily on click in toggleExtraInfo).
                                        const realCard = gallery.createCard(fullPost, idx);
                                        realCard._post = fullPost;
                                        realCard._isFavoriteCard = true;
                                        realCard.dataset.fav = '1';
                                        if (favCols >= 2) {
                                            realCard.classList.add('custom-cols');
                                        } else {
                                            realCard.classList.remove('custom-cols');
                                        }

                                        // Replace placeholder in DOM
                                        const parent = placeholder.parentNode;
                                        if (parent) {
                                            parent.replaceChild(realCard, placeholder);

                                            // Observe new realCard
                                            gallery.observer.observe(realCard);
                                            if (gallery._playbackObserver) {
                                                gallery._playbackObserver.observe(realCard);
                                            }
                                            if (scrollMode !== 'pagination' && gallery._virtualObserver) {
                                                gallery._virtualObserver.observe(realCard);
                                            }
                                        }
                                    }
                                });
                            }
                        }
                    } catch (e) {
                        console.error('Failed to fetch favorites details:', e);
                    }
                };

                if (idsToFetch.length) {
                    fetchAllDetails(idsToFetch);
                }
            }
        }

        // Обновление идёт быстро, и без явного состояния кнопка выглядит так,
        // будто нажатие не сработало: список успевает перерисоваться до того,
        // как глаз заметит смену. Поэтому блокируем кнопку и показываем
        // спиннер на всё время запроса, с небольшим минимальным временем.
        if (refreshBtn) {
            const refreshLabel = refreshBtn.innerHTML;
            refreshBtn.onclick = async () => {
                if (refreshBtn.disabled) return;
                refreshBtn.disabled = true;
                refreshBtn.classList.add('is-loading');
                refreshBtn.innerHTML = '<span class="fav-refresh-spinner"></span><span>Обновляем…</span>';
                const startedAt = Date.now();
                try {
                    await loadFavs.call(gallery);
                } finally {
                    const elapsed = Date.now() - startedAt;
                    setTimeout(() => {
                        refreshBtn.disabled = false;
                        refreshBtn.classList.remove('is-loading');
                        refreshBtn.innerHTML = refreshLabel;
                    }, Math.max(0, 450 - elapsed));
                }
            };
        }
        loadFavs.call(gallery);
    }

    static renderFavoritesPagination(gallery, totalCount, limit) {
        const paginationContainer = document.getElementById('pagination-container');
        if (!paginationContainer || !totalCount || totalCount <= limit) {
            if (paginationContainer) paginationContainer.innerHTML = '';
            return;
        }

        const totalPages = Math.ceil(totalCount / limit);
        const currentPage = gallery.favoritesPage;
        paginationContainer.innerHTML = '';

        const createPageBtn = (pageNum, label, isActive = false, ariaLabel = null) => {
            const btn = document.createElement('button');
            btn.className = isActive ? 'r34-pagination-btn active' : 'r34-pagination-btn';
            btn.textContent = label;
            btn.type = 'button';
            btn.setAttribute('aria-label', ariaLabel || `Страница ${pageNum + 1}`);
            if (isActive) {
                btn.setAttribute('aria-current', 'page');
            }
            btn.onclick = () => {
                if (gallery.favoritesPage === pageNum) return;
                gallery.favoritesPage = pageNum;
                window.scrollTo({ top: 0, behavior: 'auto' });
                FavoritesManager.renderProfileFavorites(gallery);
            };
            return btn;
        };

        if (currentPage > 0) {
            paginationContainer.appendChild(createPageBtn(currentPage - 1, '«', false, 'Предыдущая страница'));
        }

        let startPage = Math.max(0, currentPage - 2);
        let endPage = Math.min(totalPages - 1, currentPage + 2);

        if (startPage > 0) {
            paginationContainer.appendChild(createPageBtn(0, '1'));
            if (startPage > 1) {
                const dot = document.createElement('span');
                dot.textContent = '...';
                dot.className = 'r34-pagination-dots';
                paginationContainer.appendChild(dot);
            }
        }

        for (let i = startPage; i <= endPage; i++) {
            paginationContainer.appendChild(createPageBtn(i, i + 1, i === currentPage));
        }

        if (endPage < totalPages - 1) {
            if (endPage < totalPages - 2) {
                const dot = document.createElement('span');
                dot.textContent = '...';
                dot.className = 'r34-pagination-dots';
                paginationContainer.appendChild(dot);
            }
            paginationContainer.appendChild(createPageBtn(totalPages - 1, totalPages));
        }

        if (currentPage < totalPages - 1) {
            paginationContainer.appendChild(createPageBtn(currentPage + 1, '»', false, 'Следующая страница'));
        }
    }
}
