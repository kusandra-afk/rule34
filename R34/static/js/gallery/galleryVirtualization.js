import { appRefs } from '../state/refs.js';
import { FavoritesManager } from '../components/favoritesManager.js';

export function virtualizeCard(gallery, container, precomputedHeight) {
        const idx = parseInt(container.dataset.idx, 10);
        // Не трогаем карточку, у которой сейчас открыта панель тегов/источника —
        // это единственная карточка, чьи соседние блоки реально на виду.
        if (idx === gallery.openedInfoIndex) return;

        const isFav = Boolean(container._isFavoriteCard || container.dataset.fav === '1');
        const transitionKey = `${isFav ? 'fav' : 'gal'}:${idx}`;

        // Гистерезис против дребезга: подмена карточка<->заглушка чуть меняет
        // итоговую высоту — не даём одной карточке переключаться чаще раза в 400мс.
        const nowTs = performance.now();
        const lastTs = gallery._virtualTransitionAt.get(transitionKey) || 0;
        if (nowTs - lastTs < 400) return;
        gallery._virtualTransitionAt.set(transitionKey, nowTs);

        const height = precomputedHeight != null ? precomputedHeight : container.getBoundingClientRect().height;

        if (container.dataset.loaded === '1') {
            gallery.unloadMedia(container);
        }
        if (gallery.observer) gallery.observer.unobserve(container);
        if (gallery._playbackObserver) gallery._playbackObserver.unobserve(container);
        if (gallery._virtualObserver) gallery._virtualObserver.unobserve(container);

        // Скрытые source/info-блоки карточки не занимают места в раскладке
        // (media-source-block и media-extra-info по умолчанию hidden) — их
        // можно просто выбросить, toggleExtraInfo пересоздаст их по клику.
        if (container._detailsDrawer) container._detailsDrawer.remove();
        if (container._sourceBlock) container._sourceBlock.remove();
        if (container.extraInfo) container.extraInfo.remove();

        const placeholder = document.createElement('div');
        placeholder.className = 'media-placeholder-slot';
        placeholder.dataset.idx = String(idx);
        if (isFav) placeholder.dataset.fav = '1';
        if (container.classList.contains('custom-cols')) placeholder.classList.add('custom-cols');
        placeholder.style.height = height + 'px';

        container.replaceWith(placeholder);
        if (gallery._virtualObserver) gallery._virtualObserver.observe(placeholder);
    }

export function hydrateCard(gallery, placeholder) {
        if (!placeholder.isConnected) return;
        if (placeholder._hydrateTimer) {
            clearTimeout(placeholder._hydrateTimer);
            placeholder._hydrateTimer = null;
        }
        const idx = parseInt(placeholder.dataset.idx, 10);
        const isFav = placeholder.dataset.fav === '1';
        const transitionKey = `${isFav ? 'fav' : 'gal'}:${idx}`;

        // Тот же гистерезис, что и в _virtualizeCard.
        const nowTs = performance.now();
        const lastTs = gallery._virtualTransitionAt.get(transitionKey) || 0;
        const elapsed = nowTs - lastTs;
        if (elapsed < 400) {
            const rect = placeholder.getBoundingClientRect();
            const onScreen = rect.bottom > 0 && rect.top < window.innerHeight;
            if (!onScreen) {
                placeholder._hydrateTimer = setTimeout(
                    () => gallery._hydrateCard(placeholder),
                    420 - elapsed
                );
                return;
            }
        }
        gallery._virtualTransitionAt.set(transitionKey, nowTs);

        const post = isFav ? gallery.favoritesPosts?.[idx] : gallery.currentPosts[idx];
        if (!post) return;

        const container = gallery.createCard(post, idx);
        if (isFav) {
            container._post = post;
            container._isFavoriteCard = true;
            container.dataset.fav = '1';
            const favCols = FavoritesManager.getDisplayedFavoritesColumns(gallery);
            if (favCols >= 2) container.classList.add('custom-cols');
            else container.classList.remove('custom-cols');
        }
        const lowPowerMode = gallery.isLowPowerMode();
        if (gallery._revealObserver && !lowPowerMode) container.classList.add('card-reveal');
        placeholder.replaceWith(container);

        if (gallery._virtualObserver) {
            gallery._virtualObserver.unobserve(placeholder);
            gallery._virtualObserver.observe(container);
        }
        if (gallery.observer) gallery.observer.observe(container);
        if (gallery._playbackObserver) gallery._playbackObserver.observe(container);
        if (gallery._revealObserver) gallery._revealObserver.observe(container);
    }

    // Высота заглушек считалась при текущей раскладке (ширине окна,
    // количестве колонок). При ресайзе возвращаем заглушки в карточки.
export function hydrateAllPlaceholders(gallery) {
        [gallery.resultsDiv, gallery.profileResultsDiv].forEach(root => {
            if (!root) return;
            const placeholders = root.querySelectorAll('.media-placeholder-slot');
            placeholders.forEach(el => gallery._hydrateCard(el));
        });
    }

export function unloadMedia(gallery, container) {
        // Unobserve from playback observer
        if (gallery._playbackObserver) {
            gallery._playbackObserver.unobserve(container);
        }
        
        if (container._videoEl) {
            const video = container._videoEl;
            const post = container._post;
            if (post && post.id) {
                gallery._saveVideoPosition(post.id, video.currentTime);
            }
            // Удаляем слушатели проверки длительности видео
            if (video._checkVideoDurationFn) {
                video.removeEventListener('loadedmetadata', video._checkVideoDurationFn);
                video.removeEventListener('durationchange', video._checkVideoDurationFn);
                video.removeEventListener('loadeddata', video._checkVideoDurationFn);
                video.removeEventListener('canplay', video._checkVideoDurationFn);
                video._checkVideoDurationFn = null;
            }
            // Удаляем слушатели сохранения позиции
            if (video._throttledSavePositionFn) {
                video.removeEventListener('timeupdate', video._throttledSavePositionFn);
                video._throttledSavePositionFn = null;
            }
            // Удаляем слушатели паузы/воспроизведения
            if (video._handlePauseFn) {
                video.removeEventListener('pause', video._handlePauseFn);
                video._handlePauseFn = null;
            }
            if (video._handlePlayFn) {
                video.removeEventListener('play', video._handlePlayFn);
                video._handlePlayFn = null;
            }
            // Explicitly tear down the VideoPlayer instance (timers, listeners,
            // its entry in appRefs.activeVideoPlayers) instead of leaving it to be
            // cleaned up "by accident" on some later scroll event. Without this,
            // every video card that has ever scrolled off-screen leaves its
            // VideoPlayer instance (and everything it closed over) alive in
            // appRefs.activeVideoPlayers for the rest of the session.
            if (video._videoPlayerInstance && typeof video._videoPlayerInstance._destroy === 'function') {
                try {
                    video._videoPlayerInstance._destroy();
                } catch (e) {
                    console.log('Error destroying VideoPlayer instance:', e);
                }
            }
            try {
                video.pause();
                video.src = '';
                video.load();
            } catch (e) {
                console.log('Error unloading video:', e);
            }
            video.remove();
            container._videoEl = null;
        }

        const mediaContent = container.querySelectorAll('.media-content');
        mediaContent.forEach(el => {
            el.src = '';
            el.remove();
        });

        const controls = container.querySelectorAll('.custom-video-controls');
        controls.forEach(el => el.remove());

        const centerBtn = container.querySelectorAll('.center-play-btn');
        centerBtn.forEach(el => el.remove());

        const gifLabel = container.querySelectorAll('.gif-label');
        gifLabel.forEach(el => el.remove());

        const ambientEls = container.querySelectorAll('.card-ambient-progress, .card-video-duration-pill');
        ambientEls.forEach(el => el.remove());

        if (!container.querySelector('.media-placeholder')) {
            const idx = parseInt(container.dataset.idx, 10);
            const isFav = Boolean(container._isFavoriteCard || container.dataset.fav === '1' || gallery.isFavoritesActive);
            const post = container._post || (isFav ? gallery.favoritesPosts?.[idx] : gallery.currentPosts[idx]);
            const isVideo = post ? ['mp4', 'webm', 'mov'].includes((post.file_url?.split('.').pop() || '').toLowerCase()) : false;
            const placeholder = document.createElement('div');
            placeholder.className = 'media-placeholder';
            placeholder.innerHTML = isVideo ? '<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>' : '';
            container.insertBefore(placeholder, container.firstChild);
        }

        // Drop this card's backdrop-filter (blur) compositing layers while its
        // media is unloaded — see .media-unloaded in gallery.css. With the media
        // gone there's nothing left to blur, so keeping full-strength GPU blur
        // layers alive for every card that's ever scrolled past adds up to a
        // real, permanent memory/GPU cost over a long infinite-scroll session.
        container.classList.add('media-unloaded');
    }
