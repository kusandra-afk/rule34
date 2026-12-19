import { VideoPlayer } from '../videoPlayer.js?v=2.6.42';

export function buildFullscreenVideoSlide(viewer, post, direction) {
    const g = viewer.gallery;
    const newSlide = document.createElement('div');
    newSlide.className = 'media-slide';

        viewer._stopPhotoTimer();
        
        const video = document.createElement('video');
        video.className = 'media-content';
        
        const fsVideoQuality = localStorage.getItem('r34_video_quality') || 'hd';
        let fsVideoSrc = post.file_url;
        if (fsVideoQuality === 'sd' && post.sample_url && (post.sample_url.endsWith('.mp4') || post.sample_url.endsWith('.webm') || post.sample_url.includes('.mp4?') || post.sample_url.includes('.webm?'))) {
            fsVideoSrc = post.sample_url;
        } else if (fsVideoQuality === 'sd') {
            video.preload = 'metadata';
        }
        video.src = fsVideoSrc;
        video.poster = post.preview_url || post.sample_url || '';
        video.controls = false;
        video.autoplay = true;
        
        const savedPosition = g._getSavedVideoPosition(post);
        if (savedPosition > 0) {
            video.addEventListener('loadedmetadata', () => {
                if (!isNaN(video.duration) && video.duration > 0 && savedPosition < video.duration - 0.25) {
                    video.currentTime = Math.min(savedPosition, video.duration - 0.1);
                }
            }, { once: true });
        }

        const defaultVolume = localStorage.getItem('r34_default_volume');
        const volumeVal = defaultVolume !== null ? parseFloat(defaultVolume) / 100 : 0.50;
        video.volume = volumeVal;
        
        video.muted = false;
        const autoVideoSlide = localStorage.getItem('r34_auto_video_slide') !== 'false';
        const loopEnabled = localStorage.getItem('r34_video_loop') !== 'false';
        video.loop = autoVideoSlide ? false : loopEnabled;
        video.playsInline = true;
        video.preload = 'metadata';

        newSlide.appendChild(video);

        const isDurationEnabled = localStorage.getItem('r34_min_duration_enabled') === 'true';
        const minDuration = isDurationEnabled ? (parseInt(localStorage.getItem('r34_min_duration'), 10) || 30) : 0;
        
        if (minDuration > 0) {
            viewer._showFullscreenLoader();
            video.style.opacity = '0';
            video.pause();
        }

        const isCustomControlsDisabled = localStorage.getItem('r34_custom_video_controls') === 'false';
        if (isCustomControlsDisabled) {
            video.controls = true;
        }

        video.addEventListener('error', () => viewer._hideFullscreenLoader());

        video.onloadeddata = () => {
            if (minDuration > 0 && !isNaN(video.duration) && video.duration < minDuration) {
                viewer._fullscreenNext(direction);
                return;
            }
            viewer._hideFullscreenLoader();
            video.style.opacity = '1';
            if (!video.dataset.manuallyPaused) {
                video.play().catch(() => {});
            }
        };

        video.onended = () => {
            if (autoVideoSlide && !g._autoSlidePausedByUser) {
                viewer._fullscreenNext("down");
            }
        };

        // Раньше здесь вызывался window.initCustomVideoControls — такой
        // функции нигде в проекте не существует (нет ни одного места,
        // где она хоть раз присваивается), поэтому пульт управления для
        // видео в полноэкранном режиме не создавался вообще никогда.
        // Правильный способ — тот же класс VideoPlayer, что создаёт
        // пульт для видео в сетке галереи, просто с fullscreenMode: true.
        if (!isCustomControlsDisabled) {
            // Без onToggleInfo: в VideoPlayer любой клик мимо маленькой
            // центральной play/pause-зоны вызывает onToggleInfo (для
            // карточки в сетке это открывает теги под ней — уместно).
            // В полноэкранном режиме для тегов уже есть отдельная кнопка
            // и жест свайпа, так что тот же колбэк здесь просто открывал
            // панель тегов при обычном тапе/клике почти в любом месте
            // видео — баг, который поймал пользователь.
            new VideoPlayer(video, newSlide, {
                showFullscreenBtn: false,
                fullscreenMode: true,
                post: post
            });
        }

    return newSlide;
}
