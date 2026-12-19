import { buildFullscreenVideoSlide } from './fullscreenVideoSlide.js';
import { buildFullscreenImageSlide } from './fullscreenImageSlide.js';

export function renderFullscreenMedia(viewer, direction = 'down') {
    const g = viewer.gallery;
    if (!g.fullscreenContainer) return;
    const mediaWrapper = g.fullscreenContainer.querySelector('.fullscreen-media-wrapper');
    if (!mediaWrapper) return;

    // Слайд, который сейчас показан (обычный пост либо экран загрузки/
    // конца ленты) — раньше он никогда не убирался при появлении нового,
    // из-за чего слайды копились друг на друге (визуально — "накладываются"),
    // а входная анимация не проигрывалась вовсе. Ловим ссылку сейчас,
    // до того как в DOM появится новый слайд.
    const oldSlide = mediaWrapper.querySelector('.fullscreen-slide, .media-slide');

    if (g._fullscreenLoadingSlide) {
        g._fullscreenLoadingSlide = null;
    }
    if (g._fullscreenEndSlide) {
        g._fullscreenEndSlide = null;
    }

    const idx = g.fullscreenIdx;
    const postsList = g._activeFullscreenPosts || (g.isFavoritesActive ? g.favoritesPosts : g.currentPosts);
    const post = postsList ? postsList[idx] : null;
    if (!post) return;

    g._preloadAdjacent(idx);
    const isVideoPost = ['mp4','webm','mov'].includes((post.file_url?.split('.').pop() || '').toLowerCase());
    const newSlide = isVideoPost
        ? buildFullscreenVideoSlide(viewer, post, direction)
        : buildFullscreenImageSlide(viewer, post);

    // Направление входа — та же логика, что уже используется в
    // _showFullscreenLoadingSlide/_showFullscreenEndSlide: новый слайд
    // въезжает с той стороны, откуда пролистали, старый уезжает в
    // противоположную. Если старого слайда нет (первое открытие) —
    // мягкое масштабирование+фейд вместо "въезда".
    if (oldSlide) {
        // Останавливаем видео старого слайда СРАЗУ, а не только когда он
        // физически удалится через 500мс — иначе на быстром листании
        // звук старого видео продолжает идти поверх нового, пока картинка
        // ещё не догрузилась (та самая "звук играет, картинка стоит").
        const oldVideos = oldSlide.querySelectorAll('video');
        oldVideos.forEach(v => {
            try {
                v.pause();
                v.src = '';
                v.load();
            } catch (e) {
                console.log('Error stopping old fullscreen video before transition:', e);
            }
        });

        let startTransform = 'translateY(100%)';
        let endOldTransform = 'translateY(-100%)';
        if (direction === 'up' || direction === 'prev') {
            startTransform = 'translateY(-100%)';
            endOldTransform = 'translateY(100%)';
        }
        newSlide.style.opacity = '0';
        newSlide.style.transform = startTransform;

        mediaWrapper.appendChild(newSlide);

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                newSlide.style.opacity = '1';
                newSlide.style.transform = 'translateY(0)';
                oldSlide.style.opacity = '0';
                oldSlide.style.transform = endOldTransform;
            });
        });

        setTimeout(() => {
            if (oldSlide.parentNode) oldSlide.parentNode.removeChild(oldSlide);
            g._fullscreenTransitioning = false;
        }, 500);
    } else {
        newSlide.style.opacity = '0';
        newSlide.style.transform = 'scale(0.95)';

        mediaWrapper.appendChild(newSlide);

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                newSlide.style.opacity = '1';
                newSlide.style.transform = 'scale(1)';
            });
        });

        setTimeout(() => { g._fullscreenTransitioning = false; }, 500);
    }

    viewer._updateFullscreenInfoDrawer(post);
    viewer._syncFullscreenNavState();
}
