import { setRangeGradient } from '../../shared/utils/utils';
import { icon } from '../../shared/utils/icons';
import { StorageManager } from '../../shared/services/storage';
import type { Post } from '../../shared/types/index';
import { classifyVideoFailure } from './videoFailure';
import { showToast } from '../../shared/utils/toast';
import { t } from '../../shared/i18n/i18n';

export interface VideoPlayerOptions {
    showFullscreenBtn?: boolean;
    fullscreenMode?: boolean;
    post?: Post;
    onToggleInfo?: () => void;
    onPause?: () => void;
}

export interface ManagedVideoElement extends HTMLVideoElement {
    _videoPlayerInstance?: VideoPlayer | null;
}

const activeVideoPlayers: VideoPlayer[] = [];
let videoScrollHandlerBound = false;

export class VideoPlayer {
    video: ManagedVideoElement;
    container: HTMLElement;
    options: VideoPlayerOptions;
    showFullscreenBtn: boolean;
    fullscreenMode: boolean;
    progressBar: HTMLInputElement | null = null;
    timeLabel: HTMLSpanElement | null = null;
    fullscreenBtn: HTMLButtonElement | null = null;
    centerPlayBtn: HTMLButtonElement | null = null;
    loadingSpinner: HTMLDivElement | null = null;
    errorOverlay: HTMLDivElement | null = null;
    errorPoster: HTMLImageElement | null = null;
    bottomPlayBtn: HTMLButtonElement | null = null;
    soundBtn: HTMLButtonElement | null = null;
    volumeSlider: HTMLInputElement | null = null;
    controlsBar: HTMLDivElement | null = null;
    ambientProgress: HTMLDivElement | null = null;
    ambientBuffered: HTMLDivElement | null = null;
    ambientFill: HTMLDivElement | null = null;
    durationPill: HTMLDivElement | null = null;
    hideTimeout: ReturnType<typeof setTimeout> | null = null;
    _lastAmbientPbKey: number | null = null;
    _lastAmbientBufKey: number | null = null;
    _lastDurationPillStr = '';
    _lastRenderedBarVal: number | null = null;
    _lastPlaybackPctKey: number | null = null;
    _lastBufferedPctKey: number | null = null;
    _lastRenderedTimeStr = '';
    _lastBufferedPercent = 0;
    _lastNoDurState = false;
    _controlsVisible = false;
    _lastShownTime = 0;
    wasPlayingOnSeek = false;
    _clickTimeout: ReturnType<typeof setTimeout> | null = null;
    _duration = 0;
    _durationCacheRead = false;
    _pausedSrc: string | null = null;
    _pausedTime = 0;
    _isRestoring = false;
    _shouldPlayOnRestore = false;
    _pendingSeekPercent: number | null = null;
    _unloadTimeout: ReturnType<typeof setTimeout> | null = null;
    _freezeCanvas: HTMLCanvasElement | null = null;
    _isDragging = false;
    _animationFrameId: number | null = null;
    _userMuted: boolean;
    _mediaFailed = false;
    _mediaFailureKind: 'offline' | 'retry' | 'broken' | null = null;
    _mediaRetryAttempts = 0;
    _mediaRetryTimer: ReturnType<typeof setTimeout> | null = null;
    _resumeAfterMediaError = false;
    private _watchControlLocked = false;
    private _watchHostTime = 0;
    private _watchHostPlaying = false;
    private _onWatchUserSeek: (() => void) | null = null;
    errorRetryButton: HTMLButtonElement | null = null;
    private readonly onlineHandler: () => void;
    _userExplicitlyHidden = false;
    _fullscreenMouseMove: (() => void) | null = null;

    constructor(videoElement: HTMLVideoElement, container: HTMLElement, options: VideoPlayerOptions = {}) {
        this.video = videoElement as ManagedVideoElement;
        this.video._videoPlayerInstance = this;
        this.container = container;
        this.options = options;
        this.showFullscreenBtn = options.showFullscreenBtn !== false;
        this.fullscreenMode = options.fullscreenMode === true;
        this._userMuted = this.video.muted;
        this.onlineHandler = () => {
            if (this._mediaFailureKind === 'offline' && navigator.onLine) {
                this._retryMedia();
            }
        };
        window.addEventListener('online', this.onlineHandler);

        const originalPlay = this.video.play;
        this.video.play = (...args: Parameters<HTMLVideoElement['play']>) => {
            if (this._pausedSrc) {
                this._shouldPlayOnRestore = true;
                this._restoreVideoSourceIfNeeded();
                return Promise.resolve();
            }
            this.video.muted = this._userMuted;
            return originalPlay.apply(this.video, args);
        };

        const originalPause = this.video.pause;
        this.video.pause = (...args: Parameters<HTMLVideoElement['pause']>) => {
            this._shouldPlayOnRestore = false;
            return originalPause.apply(this.video, args);
        };

        this._initControls();

        activeVideoPlayers.push(this);
    }

    _initControls(): void {
        if (!this.container.style.position && window.getComputedStyle(this.container).position === 'static') {
            this.container.style.position = 'relative';
        }
        this.controlsBar = document.createElement('div');
        this.controlsBar.className = this.fullscreenMode
            ? 'custom-video-controls gallery-video-controls-wrapper'
            : 'custom-video-controls in-card-controls';

        if (this.fullscreenMode) {
            this.bottomPlayBtn = document.createElement('button');
            this.bottomPlayBtn.className = 'video-bottom-play-btn';
            this.bottomPlayBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>`;
            this.bottomPlayBtn.onclick = (e) => {
                e.stopPropagation();
                this._togglePlay();
            };
            this.controlsBar.appendChild(this.bottomPlayBtn);
        }

        const progressBar = document.createElement('input');
        progressBar.type = 'range';
        progressBar.className = 'video-progress';
        progressBar.min = '0';
        progressBar.step = '1';
        progressBar.value = '0';
        progressBar.max = '10000';
        progressBar.onmousedown = () => {
            this._isDragging = true;
            this.wasPlayingOnSeek = !this.video.paused;
            if (this._unloadTimeout) {
                clearTimeout(this._unloadTimeout);
                this._unloadTimeout = null;
            }
            this._restoreVideoSourceIfNeeded();
        };
        progressBar.onmouseup = () => {
            this._isDragging = false;
            if (this._watchControlLocked) {
                if (this._watchHostPlaying) this.video.play().catch(() => {});
                else this.video.pause();
                return;
            }
            if (this.wasPlayingOnSeek) {
                this.video.play().catch(e => console.log(e));
            } else {
                this.video.pause();
            }
        };
        progressBar.oninput = () => {
            const duration = this._duration || this.video.duration;
            const progressValue = parseFloat(progressBar.value) / 10000;
            const requestedTime = progressValue * duration;
            const seekTime = this._watchControlLocked
                ? this._clampWatchSeekTime(requestedTime, duration)
                : requestedTime;
            if (this._watchControlLocked && duration > 0) {
                progressBar.value = String((seekTime / duration) * 10000);
                this._onWatchUserSeek?.();
            }
            if (this._pausedSrc) {
                this._pendingSeekPercent = duration > 0 ? seekTime / duration : progressValue;
                this._restoreVideoSourceIfNeeded();
            } else if (duration) {
                this.video.currentTime = seekTime;
            }
            this._updateProgress(true);
        };
        this.progressBar = progressBar;
        this.controlsBar.appendChild(this.progressBar);

        this.timeLabel = document.createElement('span');
        this.timeLabel.className = 'video-time';
        this.timeLabel.textContent = '0:00 / 0:00';
        this.controlsBar.appendChild(this.timeLabel);

        const centerPlayBtn = document.createElement('button');
        centerPlayBtn.className = 'center-play-btn';
        centerPlayBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="#fff"/></svg>`;
        this.centerPlayBtn = centerPlayBtn;

        this.loadingSpinner = document.createElement('div');
        this.loadingSpinner.className = 'video-loading-spinner';
        this.container.appendChild(this.loadingSpinner);

        this._mediaFailed = false;
        this.errorOverlay = document.createElement('div');
        this.errorOverlay.className = 'video-error-overlay';
        this.errorOverlay.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg><div class="video-error-title">Воспроизведение невозможно</div><div class="video-error-hint">Файл повреждён на стороне rule34.xxx</div>';
        const retryButton = document.createElement('button');
        retryButton.type = 'button';
        retryButton.className = 'video-error-retry';
        retryButton.textContent = 'Повторить';
        retryButton.hidden = true;
        retryButton.addEventListener('click', (event) => {
            event.stopPropagation();
            event.preventDefault();
            this._retryMedia();
        });
        this.errorOverlay.appendChild(retryButton);
        this.errorRetryButton = retryButton;

        this.ambientProgress = document.createElement('div');
        this.ambientProgress.className = 'card-ambient-progress';
        this.ambientProgress.setAttribute('aria-hidden', 'true');

        this.ambientBuffered = document.createElement('div');
        this.ambientBuffered.className = 'card-ambient-progress-buffered';
        this.ambientFill = document.createElement('div');
        this.ambientFill.className = 'card-ambient-progress-fill';

        this.ambientProgress.appendChild(this.ambientBuffered);
        this.ambientProgress.appendChild(this.ambientFill);

        if (!this.fullscreenMode) {
            this.durationPill = document.createElement('div');
            this.durationPill.className = 'card-video-duration-pill';
            this.durationPill.setAttribute('aria-hidden', 'true');
            this.durationPill.hidden = true;
        }

        if (this.fullscreenMode) {
            const defaultVol = localStorage.getItem('r34_default_volume');
            if (defaultVol !== null) {
                this.video.volume = (parseFloat(defaultVol) || 50) / 100;
            }

            this.soundBtn = document.createElement('button');
            this.soundBtn.className = 'video-bottom-sound-btn';
            this.soundBtn.onclick = (e) => {
                e.stopPropagation();
                this._setMuted(!this._userMuted);
                if (!this._userMuted) {
                    const savedVol = localStorage.getItem('r34_default_volume');
                    this.video.volume = savedVol !== null ? (parseFloat(savedVol) || 50) / 100 : 0.50;
                }
                this._updateSoundState();
            };
            this.controlsBar.appendChild(this.soundBtn);

            const isTouchDevice = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)
                || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)
                || ('ontouchstart' in window && window.innerWidth <= 900);

            if (!isTouchDevice) {
                const volumeSlider = document.createElement('input');
                volumeSlider.type = 'range';
                volumeSlider.className = 'video-bottom-volume';
                volumeSlider.min = '0';
                volumeSlider.max = '1';
                volumeSlider.step = '0.01';
                volumeSlider.value = String(this.video.muted ? 0 : this.video.volume);
                volumeSlider.oninput = () => {
                    const volNum = Number(volumeSlider.value);
                    this.video.volume = volNum;
                    if (volNum > 0) this._setMuted(false);
                    const volPct = Math.round(volNum * 100);
                    StorageManager.setItem('r34_default_volume', volPct.toString());
                    const settingsInput = document.getElementById('settingsDefaultVolumeInput') as HTMLInputElement | null;
                    const settingsManual = document.getElementById('settingsDefaultVolumeManual') as HTMLInputElement | null;
                    const settingsVal = document.getElementById('settingsDefaultVolumeValue');
                    if (settingsInput) {
                        settingsInput.value = String(volPct);
                        setRangeGradient(settingsInput);
                    }
                    if (settingsManual) settingsManual.value = String(volPct);
                    if (settingsVal) settingsVal.textContent = volPct + '%';
                    this._updateSoundState();
                };
                this.volumeSlider = volumeSlider;
                this.controlsBar.appendChild(this.volumeSlider);
            }
            this._updateSoundState();
        }

        this.video.addEventListener('play', () => {
            this._startProgressLoop();
            if (this._unloadTimeout) {
                clearTimeout(this._unloadTimeout);
                this._unloadTimeout = null;
            }
            this._updatePlayState();
            this._updateSoundState();
            this._showControls(true, 3000);
        });
        this.video.addEventListener('playing', () => {
            this._hideLoading();
            this._startProgressLoop();
            this._hideFreezeFrame();
            this._isRestoring = false;
            this._clearMediaFailure();
            this._updateSoundState();
        });
        this.video.addEventListener('waiting', () => this._showLoading());
        this.video.addEventListener('stalled', () => {
            if (!this.video.paused && this.video.readyState < 3) this._showLoading();
        });
        this.video.addEventListener('error', () => this._showMediaError());
        this.video.addEventListener('canplay', () => {
            this._hideLoading();
            if (this._mediaFailureKind === 'offline' || this._mediaFailureKind === 'retry') {
                this._clearMediaFailure();
            }
            this._updateProgress();
        });
        this.video.addEventListener('volumechange', () => {
            this._userMuted = this.video.muted;
            this.video.dataset.r34UserMuted = String(this._userMuted);
            this._updateSoundState();
        });
        this.video.addEventListener('pause', () => {
            this._hideLoading();
            this._stopProgressLoop();
            this._updatePlayState();
            this._showControls();

            if (this._isRestoring) return;

            const currentSrc = this.video.src || this.video.currentSrc;
            if (currentSrc && !currentSrc.startsWith('data:') && currentSrc !== window.location.href) {
                if (this._unloadTimeout) clearTimeout(this._unloadTimeout);
                this._unloadTimeout = setTimeout(() => {
                    if (this.video.paused && !this._isRestoring) {
                        if (this._showFreezeFrame()) {
                            this._pausedSrc = currentSrc;
                            this._pausedTime = this.video.currentTime;
                            this.video.removeAttribute('src');
                            this.video.load();
                        }
                    }
                }, 1500);
            }
        });
        this.video.addEventListener('ended', () => {
            this._stopProgressLoop();
            this._updatePlayState();
        });
        this.video.addEventListener('timeupdate', () => {
            if (!this._animationFrameId) this._updateProgress();
        });
        this.video.addEventListener('progress', () => this._updateProgress());
        this.video.addEventListener('loadedmetadata', () => {
            const duration = this.video.duration;
            if (this.options.post && !isNaN(duration) && duration > 0) {
                StorageManager.setItem(`r34_duration_${this.options.post.id}`, duration.toString());
            }
            this._updateProgress();
        });
        this.video.addEventListener('durationchange', () => {
            const duration = this.video.duration;
            if (this.options.post && !isNaN(duration) && duration > 0) {
                StorageManager.setItem(`r34_duration_${this.options.post.id}`, duration.toString());
            }
            this._updateProgress();
        });
        this.video.addEventListener('loadeddata', () => this._updateProgress());

        const handleInteraction = (e: MouseEvent) => {
            const target = e.target as HTMLElement | null;
            if (target?.closest('.custom-video-controls') && !target.closest('.video-bottom-play-btn')) return;
            e.stopPropagation();
            e.preventDefault();
            if (this._mediaFailed) return;

            const rect = this.video.getBoundingClientRect();
            const clickX = e.clientX - rect.left;
            const clickY = e.clientY - rect.top;
            const centerX = rect.width / 2;
            const centerY = rect.height / 2;
            const centerRadius = Math.min(60, Math.min(rect.width, rect.height) * 0.18);
            const isCenterArea = Math.hypot(clickX - centerX, clickY - centerY) <= centerRadius;

            let isPlayClick = Boolean(target?.closest('.center-play-btn') || target?.closest('.video-bottom-play-btn'));
            if (!isPlayClick && this.centerPlayBtn && !this.centerPlayBtn.classList.contains('hide-controls')) {
                const btnRect = this.centerPlayBtn.getBoundingClientRect();
                isPlayClick = e.clientX >= btnRect.left && e.clientX <= btnRect.right
                    && e.clientY >= btnRect.top && e.clientY <= btnRect.bottom;
            }
            const isTogglePlayClick = isPlayClick || isCenterArea;

            const performSingleClick = () => {
                if (isTogglePlayClick) {
                    this._togglePlay();
                    this._userExplicitlyHidden = false;
                    this._showControls(true, 3000);
                } else {
                    if (this._controlsVisible) {
                        this._userExplicitlyHidden = true;
                        this._hideControls();
                    } else {
                        this._userExplicitlyHidden = false;
                        this._showControls(false);
                    }
                    if (this.options.onToggleInfo) this.options.onToggleInfo();
                }
            };

            if (this._clickTimeout) {
                clearTimeout(this._clickTimeout);
                this._clickTimeout = null;
                const isRightSide = clickX > rect.width / 2;
                const seekAmount = 10;
                if (this._unloadTimeout) {
                    clearTimeout(this._unloadTimeout);
                    this._unloadTimeout = null;
                }
                if (this._pausedSrc) {
                    const savedTime = this._pausedTime || 0;
                    const requestedTime = isRightSide ? savedTime + seekAmount : Math.max(0, savedTime - seekAmount);
                    this._pausedTime = this._watchControlLocked
                        ? this._clampWatchSeekTime(requestedTime, this._duration || this.video.duration)
                        : requestedTime;
                    this._onWatchUserSeek?.();
                    this._showSeekIndicator(isRightSide ? 'forward' : 'backward');
                    this._restoreVideoSourceIfNeeded();
                } else {
                    const duration = this._duration || this.video.duration || 0;
                    const requestedTime = isRightSide
                        ? Math.min(duration, this.video.currentTime + seekAmount)
                        : Math.max(0, this.video.currentTime - seekAmount);
                    this.video.currentTime = this._watchControlLocked
                        ? this._clampWatchSeekTime(requestedTime, duration)
                        : requestedTime;
                    this._onWatchUserSeek?.();
                    this._showSeekIndicator(isRightSide ? 'forward' : 'backward');
                }
                this._userExplicitlyHidden = false;
                this._showControls(true, 3000);
            } else {
                this._clickTimeout = setTimeout(() => {
                    this._clickTimeout = null;
                    performSingleClick();
                }, 250);
            }
        };

        this.video.addEventListener('click', handleInteraction);
        centerPlayBtn.addEventListener('click', handleInteraction);

        this.controlsBar.addEventListener('mouseenter', () => {
            if (this.hideTimeout) {
                clearTimeout(this.hideTimeout);
                this.hideTimeout = null;
            }
        });
        this.controlsBar.addEventListener('mouseleave', () => {
            if (this._controlsVisible) {
                if (this.hideTimeout) clearTimeout(this.hideTimeout);
                if (!this.video.paused && !this.video.ended) {
                    this.hideTimeout = setTimeout(() => this._hideControls(), 3000);
                }
            }
        });

        this._userExplicitlyHidden = false;

        if (this.fullscreenMode) {
            const handleMouseMove = () => {
                if (this._userExplicitlyHidden) return;
                this._showControls(true, 3000);
            };
            this._fullscreenMouseMove = handleMouseMove;
            this.container.addEventListener('mousemove', handleMouseMove);
            this.video.addEventListener('mousemove', handleMouseMove);
        } else {
            const handleCardHover = () => {
                if (!document.body.classList.contains('can-hover')) return;
                this._userExplicitlyHidden = false;
                this._showControls(true, 3000);
            };
            this.container.onmouseenter = handleCardHover;
            this.container.onmousemove = handleCardHover;
            this.container.onmouseleave = () => {
                if (!document.body.classList.contains('can-hover')) return;
                if (this.hideTimeout) {
                    clearTimeout(this.hideTimeout);
                    this.hideTimeout = null;
                }
                if (!this.video.paused && !this.video.ended) this._hideControls();
            };
        }

        if (typeof window !== 'undefined' && !videoScrollHandlerBound) {
            videoScrollHandlerBound = true;
            let scrollRafPending = false;
            document.addEventListener('scroll', () => {
                if (scrollRafPending) return;
                scrollRafPending = true;
                requestAnimationFrame(() => {
                    scrollRafPending = false;
                    for (let i = activeVideoPlayers.length - 1; i >= 0; i--) {
                        if (!document.body.contains(activeVideoPlayers[i].video)) {
                            activeVideoPlayers.splice(i, 1);
                        }
                    }
                    activeVideoPlayers.forEach(p => {
                        if (!p.fullscreenMode) p._hideControls();
                    });
                });
            }, { passive: true, capture: true });
        }

        if (this.video.parentNode !== this.container) this.container.appendChild(this.video);
        if (this.ambientProgress) this.container.appendChild(this.ambientProgress);
        if (this.durationPill) this.container.appendChild(this.durationPill);
        this.container.appendChild(this.controlsBar);
        this.container.appendChild(centerPlayBtn);
        this.container.appendChild(this.errorOverlay);

        this._updatePlayState();
        this._updateProgress();
        this._updateSoundState();

        if (this.video.error) this._showMediaError();
        else if (this.fullscreenMode) this._showControls();
    }

    _setMuted(muted: boolean): void {
        this._userMuted = Boolean(muted);
        const value = String(this._userMuted);
        this.video.dataset.r34UserMuted = value;
        this.video.dataset.r34ExplicitMuted = value;
        this.video.dataset.r34MutePreference = value;
        this.video.defaultMuted = this._userMuted;
        if (this._userMuted) this.video.setAttribute('muted', '');
        else this.video.removeAttribute('muted');
        this.video.muted = this._userMuted;
    }

    _showMediaError(errorCode: number | null = this.video.error?.code ?? null): void {
        if (this._mediaFailed) return;
        const source = this.video.currentSrc || this.video.getAttribute('src');
        if (!source) return;
        const failure = classifyVideoFailure({
            online: navigator.onLine,
            errorCode,
            attempts: this._mediaRetryAttempts,
        });
        if (failure === 'retry') {
            this._mediaRetryAttempts += 1;
            this._mediaFailureKind = 'retry';
            this._resumeAfterMediaError = !this.video.paused;
            if (this._mediaRetryTimer) clearTimeout(this._mediaRetryTimer);
            this._mediaRetryTimer = setTimeout(() => {
                this._mediaRetryTimer = null;
                this._retryMedia();
            }, 1500);
            return;
        }
        this._mediaFailureKind = failure;
        this._mediaFailed = true;
        this._hideLoading();
        this._stopProgressLoop();
        if (this.hideTimeout) {
            clearTimeout(this.hideTimeout);
            this.hideTimeout = null;
        }
        if (this.controlsBar) this.controlsBar.classList.add('hide-controls');
        if (this.centerPlayBtn) this.centerPlayBtn.classList.add('hide-controls');
        const title = this.errorOverlay?.querySelector<HTMLElement>('.video-error-title');
        const hint = this.errorOverlay?.querySelector<HTMLElement>('.video-error-hint');
        if (failure === 'offline') {
            if (title) title.textContent = 'Нет соединения';
            if (hint) hint.textContent = 'Видео загрузится, когда интернет вернётся';
            if (this.errorRetryButton) this.errorRetryButton.hidden = false;
        } else {
            if (title) title.textContent = 'Воспроизведение невозможно';
            if (hint) hint.textContent = 'Файл повреждён на стороне rule34.xxx';
            if (this.errorRetryButton) this.errorRetryButton.hidden = true;
        }
        if (this.container) {
            const post = this.options && this.options.post;
            const poster = this.video.poster || (post && (post.preview_url || post.sample_url)) || '';
            if (poster && !this.errorPoster) {
                this.errorPoster = document.createElement('img');
                this.errorPoster.className = 'video-error-poster';
                this.errorPoster.src = poster;
                this.errorPoster.alt = '';
                this.errorPoster.setAttribute('aria-hidden', 'true');
                this.container.insertBefore(this.errorPoster, this.video);
            }
            this.container.classList.add('video-unplayable');
        }
    }

    private _retryMedia(restoreTime?: number): void {
        if (!navigator.onLine) {
            this._mediaFailureKind = 'offline';
            this._showMediaError(2);
            return;
        }
        const source = this.video.currentSrc || this.video.getAttribute('src');
        if (!source) return;
        const time = Number.isFinite(restoreTime)
            ? Math.max(0, restoreTime as number)
            : (Number.isFinite(this.video.currentTime) ? Math.max(0, this.video.currentTime) : 0);
        this._resumeAfterMediaError = this._resumeAfterMediaError || !this.video.paused;
        this._clearMediaFailureVisuals();
        this._mediaFailed = false;
        this._mediaFailureKind = null;
        this._isRestoring = true;
        const restorePlayback = () => {
            if (time > 0 && Number.isFinite(time)) {
                try {
                    this.video.currentTime = time;
                } catch {
                    // Metadata may not yet expose a seekable range.
                }
            }
            this._isRestoring = false;
            if (this._resumeAfterMediaError) {
                this._resumeAfterMediaError = false;
                void this.video.play().catch(() => this._showLoading());
            }
        };
        this.video.addEventListener('loadedmetadata', restorePlayback, { once: true });
        this.video.src = source;
        this.video.load();
    }

    private _clearMediaFailureVisuals(): void {
        if (this.container) this.container.classList.remove('video-unplayable');
        if (this.errorPoster) {
            this.errorPoster.remove();
            this.errorPoster = null;
        }
        if (this.errorRetryButton) this.errorRetryButton.hidden = true;
    }

    private _clearMediaFailure(): void {
        if (this._mediaRetryTimer) {
            clearTimeout(this._mediaRetryTimer);
            this._mediaRetryTimer = null;
        }
        this._mediaFailed = false;
        this._mediaFailureKind = null;
        this._mediaRetryAttempts = 0;
        this._clearMediaFailureVisuals();
    }

    _togglePlay(): void {
        const viewerActive = document.body.classList.contains('watch-viewer-active');
        if (viewerActive && !this._watchControlLocked) {
            showToast(t('Запуском гиф и видео управляет организатор'), 'info');
            return;
        }
        if (this._watchControlLocked) {
            if (!this._watchHostPlaying) {
                showToast(t('Запуском гиф и видео управляет организатор'), 'info');
                return;
            }
            if (this.video.paused) {
                this.video.dataset.manuallyPaused = 'false';
                this.video.play().catch(() => {});
            } else {
                this.video.dataset.manuallyPaused = 'true';
                this.video.pause();
            }
            return;
        }
        if (this._mediaFailed) return;
        if (this.video.paused) {
            this.video.dataset.manuallyPaused = 'false';
            const playPromise = this.video.play();
            if (playPromise !== undefined) {
                playPromise.catch((err: Error & { name?: string }) => {
                    if (err && err.name === 'NotSupportedError') {
                        this._showMediaError();
                    } else {
                        console.log('Playback starting was interrupted or prevented:', err);
                    }
                });
            }
        } else {
            this.video.dataset.manuallyPaused = 'true';
            this.video.pause();
        }
    }

    _setWatchHostState(hostTime: number, playing: boolean, onUserSeek?: () => void): void {
        this._watchControlLocked = true;
        this._watchHostTime = Number.isFinite(hostTime) ? Math.max(0, hostTime) : 0;
        this._watchHostPlaying = playing;
        this._onWatchUserSeek = onUserSeek || null;
        const duration = this._duration || this.video.duration || 0;
        if (this.progressBar && duration > 0) {
            this.progressBar.max = String(Math.min(10000, ((this._watchHostTime + 1) / duration) * 10000));
        }
    }

    _setWatchControlLock(locked: boolean): void {
        this._watchControlLocked = locked;
        this._onWatchUserSeek = null;
        if (!locked) {
            this._watchHostTime = 0;
            this._watchHostPlaying = false;
            if (this.progressBar) this.progressBar.max = '10000';
        }
    }

    private _clampWatchSeekTime(requestedTime: number, duration: number): number {
        const safeRequested = Number.isFinite(requestedTime) ? Math.max(0, requestedTime) : 0;
        const maxTime = Math.min(
            Number.isFinite(duration) && duration > 0 ? duration : Number.POSITIVE_INFINITY,
            this._watchHostTime + 1,
        );
        return Math.min(safeRequested, maxTime);
    }

    _updatePlayState(): void {
        if (!this.centerPlayBtn) return;
        if (this.video.paused || this.video.ended || this._controlsVisible) {
            this.centerPlayBtn.classList.remove('hide-controls');
        } else {
            this.centerPlayBtn.classList.add('hide-controls');
        }
        if (this.video.paused || this.video.ended) {
            this.centerPlayBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="#fff"/></svg>`;
            if (this.bottomPlayBtn) this.bottomPlayBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>`;
        } else {
            this.centerPlayBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" fill="#fff"/></svg>`;
            if (this.bottomPlayBtn) this.bottomPlayBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" fill="currentColor"/></svg>`;
        }
    }

    _updateProgress(force = false): void {
        if ((this._isDragging && !force) || !this.progressBar) return;

        let duration = this.video.duration;
        if (!isNaN(duration) && duration > 0) {
            this._duration = duration;
        } else {
            duration = this._duration;
        }

        if ((isNaN(duration) || !duration || duration <= 0) && !this._durationCacheRead) {
            this._durationCacheRead = true;
            if (this.options && this.options.post) {
                const cached = parseFloat(localStorage.getItem(`r34_duration_${this.options.post.id}`) || '');
                if (!isNaN(cached) && cached > 0) {
                    duration = cached;
                    this._duration = cached;
                }
            }
        }

        if (!isNaN(duration) && duration > 0) {
            this._lastNoDurState = false;
            const rawCurrent = this._pausedSrc ? (this._pausedTime || 0) : (this.video.currentTime || 0);
            const current = Math.min(duration, Math.max(0, rawCurrent));
            const barVal = Math.round((current / duration) * 10000);
            if (force || this._lastRenderedBarVal !== barVal) {
                if (this.progressBar.max !== '10000') this.progressBar.max = '10000';
                this.progressBar.value = String(barVal);
                this._lastRenderedBarVal = barVal;
            }
            const playbackPercent = (current / duration) * 100;
            let bufferedPercent = playbackPercent;

            if (this.video.buffered && this.video.buffered.length > 0) {
                let maxEnd = current;
                for (let i = 0; i < this.video.buffered.length; i++) {
                    const start = this.video.buffered.start(i);
                    const end = this.video.buffered.end(i);
                    if (current >= start - 0.5 && current <= end + 0.1 && end > maxEnd) maxEnd = end;
                }
                let changed = true;
                while (changed) {
                    changed = false;
                    for (let i = 0; i < this.video.buffered.length; i++) {
                        const start = this.video.buffered.start(i);
                        const end = this.video.buffered.end(i);
                        if (start <= maxEnd + 2.0 && end > maxEnd) {
                            maxEnd = end;
                            changed = true;
                        }
                    }
                }
                bufferedPercent = (maxEnd / duration) * 100;
                if (duration - maxEnd < 1.0) bufferedPercent = 100;
            } else if (this.video.readyState >= 3) {
                bufferedPercent = Math.max(playbackPercent, playbackPercent + 1.5);
            } else if (this._pausedSrc) {
                bufferedPercent = Math.max(playbackPercent, this._lastBufferedPercent || playbackPercent);
            }

            bufferedPercent = Math.min(100, Math.max(playbackPercent, bufferedPercent));
            this._lastBufferedPercent = bufferedPercent;
            const pbKey = Math.round(playbackPercent * 10);
            const bufKey = Math.round(bufferedPercent * 10);
            if (force || this._lastPlaybackPctKey !== pbKey || this._lastBufferedPctKey !== bufKey) {
                this._lastPlaybackPctKey = pbKey;
                this._lastBufferedPctKey = bufKey;
                this.progressBar.style.background = `linear-gradient(90deg,
                var(--accent, #ff3b6b) 0%,
                var(--accent, #ff3b6b) ${playbackPercent}%,
                rgba(255, 255, 255, 0.45) ${playbackPercent}%,
                rgba(255, 255, 255, 0.45) ${bufferedPercent}%,
                rgba(255, 255, 255, 0.1) ${bufferedPercent}%,
                rgba(255, 255, 255, 0.1) 100%)`;
            }

            if (this.timeLabel) {
                const timeStr = `${this._formatTime(current)} / ${this._formatTime(duration)}`;
                if (force || this._lastRenderedTimeStr !== timeStr) {
                    this._lastRenderedTimeStr = timeStr;
                    this.timeLabel.textContent = timeStr;
                }
            }

            if (this.ambientFill && (force || this._lastAmbientPbKey !== pbKey)) {
                this._lastAmbientPbKey = pbKey;
                const playbackRatio = Math.min(1, Math.max(0, playbackPercent / 100));
                this.ambientFill.style.transform = `scaleX(${playbackRatio.toFixed(4)})`;
            }
            if (this.ambientBuffered && (force || this._lastAmbientBufKey !== bufKey)) {
                this._lastAmbientBufKey = bufKey;
                const bufferedRatio = Math.min(1, Math.max(0, bufferedPercent / 100));
                this.ambientBuffered.style.transform = `scaleX(${bufferedRatio.toFixed(4)})`;
            }
            if (this.durationPill) {
                const isStarted = current >= 0.5 || (!this.video.paused && !this.video.ended);
                const pillStr = isStarted
                    ? `${this._formatTime(current)} / ${this._formatTime(duration)}`
                    : this._formatTime(duration);
                if (this.durationPill.hidden) this.durationPill.hidden = false;
                if (force || this._lastDurationPillStr !== pillStr) {
                    this._lastDurationPillStr = pillStr;
                    this.durationPill.textContent = pillStr;
                }
            }
        } else if (force || !this._lastNoDurState) {
            this._lastNoDurState = true;
            this._lastRenderedBarVal = 0;
            this._lastPlaybackPctKey = null;
            this._lastBufferedPctKey = null;
            this._lastAmbientPbKey = null;
            this._lastAmbientBufKey = null;
            this._lastRenderedTimeStr = '0:00 / 0:00';
            this._lastDurationPillStr = '';
            this.progressBar.value = '0';
            this.progressBar.style.background = 'rgba(255, 255, 255, 0.15)';
            if (this.timeLabel) this.timeLabel.textContent = '0:00 / 0:00';
            if (this.ambientFill) this.ambientFill.style.transform = 'scaleX(0)';
            if (this.ambientBuffered) this.ambientBuffered.style.transform = 'scaleX(0)';
            if (this.durationPill) {
                this.durationPill.textContent = '';
                this.durationPill.hidden = true;
            }
        }
    }

    _startProgressLoop(): void {
        if (this._animationFrameId) return;
        const loop = () => {
            this._updateProgress();
            this._animationFrameId = requestAnimationFrame(loop);
        };
        this._animationFrameId = requestAnimationFrame(loop);
    }

    _stopProgressLoop(): void {
        if (this._animationFrameId) {
            cancelAnimationFrame(this._animationFrameId);
            this._animationFrameId = null;
        }
    }

    _showLoading(): void {
        if (this.loadingSpinner) this.loadingSpinner.classList.add('visible');
    }

    _hideLoading(): void {
        if (this.loadingSpinner) this.loadingSpinner.classList.remove('visible');
    }

    _formatTime(seconds: number): string {
        const sTotal = Math.floor(seconds || 0);
        const h = Math.floor(sTotal / 3600);
        const m = Math.floor((sTotal % 3600) / 60);
        const s = sTotal % 60;
        if (h > 0) return `${h}:${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    }

    _updateSoundState(): void {
        if (!this.soundBtn) return;
        if (this.video.muted) {
            this.soundBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
            if (this.volumeSlider) this.volumeSlider.value = '0';
        } else {
            this.soundBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/></svg>`;
            if (this.volumeSlider) this.volumeSlider.value = String(this.video.volume);
        }
    }

    _showControls(autoHide = false, delay = 3000): void {
        if (!this.controlsBar || !this.centerPlayBtn) return;
        this.controlsBar.classList.remove('hide-controls');
        this.centerPlayBtn.classList.remove('hide-controls');
        this._controlsVisible = true;
        this._lastShownTime = Date.now();
        if (this.hideTimeout) clearTimeout(this.hideTimeout);
        if (autoHide && !this.video.paused && !this.video.ended) {
            this.hideTimeout = setTimeout(() => this._hideControls(), delay);
        }
    }

    _hideControls(): void {
        if (!this.controlsBar || !this.centerPlayBtn) return;
        if (this.video.paused || this.video.ended) {
            this.controlsBar.classList.remove('hide-controls');
            this.centerPlayBtn.classList.remove('hide-controls');
            this._controlsVisible = true;
            return;
        }
        this.controlsBar.classList.add('hide-controls');
        this.centerPlayBtn.classList.add('hide-controls');
        this._controlsVisible = false;
    }

    _showSeekIndicator(direction: 'forward' | 'backward'): void {
        const indicator = document.createElement('div');
        indicator.className = `seek-indicator ${direction === 'forward' ? 'forward' : 'backward'}`;
        indicator.innerHTML = `<div class="seek-indicator-icon">${icon(direction === 'forward' ? 'fastForward' : 'rewind', { size: 48 })}</div><div class="seek-indicator-text">${direction === 'forward' ? '+10' : '-10'} sec</div>`;
        this.container.appendChild(indicator);
        void indicator.offsetHeight;
        indicator.classList.add('visible');
        setTimeout(() => {
            indicator.classList.remove('visible');
            setTimeout(() => indicator.remove(), 250);
        }, 500);
    }

    _showFreezeFrame(): boolean {
        if (!this.video.videoWidth || !this.video.videoHeight) return false;
        if (this._freezeCanvas) this._freezeCanvas.remove();
        const canvas = document.createElement('canvas');
        canvas.className = 'video-freeze-frame';
        canvas.width = this.video.videoWidth;
        canvas.height = this.video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) return false;
        try {
            ctx.drawImage(this.video, 0, 0, canvas.width, canvas.height);
        } catch (e) {
            console.warn('Failed to draw freeze frame:', e);
            canvas.remove();
            return false;
        }
        Object.assign(canvas.style, {
            position: 'absolute', top: '0', left: '0', width: '100%', height: '100%',
            objectFit: this.video.style.objectFit || 'contain', pointerEvents: 'none', zIndex: '1',
        });
        this.container.insertBefore(canvas, this.controlsBar);
        this._freezeCanvas = canvas;
        this.video.style.visibility = 'hidden';
        return true;
    }

    _hideFreezeFrame(): void {
        if (this._freezeCanvas) {
            this._freezeCanvas.remove();
            this._freezeCanvas = null;
        }
        this.container.querySelectorAll('.video-freeze-frame').forEach(canvas => canvas.remove());
        this.video.style.visibility = 'visible';
    }

    _restoreVideoSourceIfNeeded(): void {
        if (this._pausedSrc && !this._isRestoring) {
            this._isRestoring = true;
            const savedTime = this._pausedTime || 0;
            const savedSrc = this._pausedSrc;
            this._pausedSrc = null;
            this.video.src = savedSrc;
            this.video.load();

            const seekPercent = this._pendingSeekPercent;
            this._pendingSeekPercent = null;
            const restoreHandler = () => {
                const duration = this._duration || this.video.duration;
                if (seekPercent !== null && seekPercent !== undefined && duration) {
                    const requestedTime = seekPercent * duration;
                    this.video.currentTime = this._watchControlLocked
                        ? this._clampWatchSeekTime(requestedTime, duration)
                        : requestedTime;
                } else {
                    this.video.currentTime = this._watchControlLocked
                        ? this._clampWatchSeekTime(savedTime, duration || 0)
                        : savedTime;
                }

                let restored = false;
                const onReady = () => {
                    if (restored) return;
                    restored = true;
                    this._isRestoring = false;
                    this._updateProgress();
                    if (this._shouldPlayOnRestore) {
                        this._shouldPlayOnRestore = false;
                        this.video.play().catch(e => {
                            console.log('Play failed on restore:', e);
                            this._hideFreezeFrame();
                        });
                    } else {
                        this._hideFreezeFrame();
                    }
                };
                this.video.addEventListener('seeked', onReady, { once: true });
                this.video.addEventListener('canplay', onReady, { once: true });
                this.video.addEventListener('playing', onReady, { once: true });
                setTimeout(onReady, 150);
            };

            this.video.addEventListener('loadeddata', restoreHandler, { once: true });
            setTimeout(() => {
                if (this._isRestoring) restoreHandler();
            }, 300);
        }
    }

    _destroy(): void {
        this._stopProgressLoop();
        window.removeEventListener('online', this.onlineHandler);
        if (this._mediaRetryTimer) {
            clearTimeout(this._mediaRetryTimer);
            this._mediaRetryTimer = null;
        }
        if (this._unloadTimeout) {
            clearTimeout(this._unloadTimeout);
            this._unloadTimeout = null;
        }
        if (this._clickTimeout) {
            clearTimeout(this._clickTimeout);
            this._clickTimeout = null;
        }
        if (this.hideTimeout) {
            clearTimeout(this.hideTimeout);
            this.hideTimeout = null;
        }
        if (this._freezeCanvas) {
            this._freezeCanvas.remove();
            this._freezeCanvas = null;
        }
        if (this.loadingSpinner) {
            this.loadingSpinner.remove();
            this.loadingSpinner = null;
        }
        if (this.errorOverlay) {
            this.errorOverlay.remove();
            this.errorOverlay = null;
            this.errorRetryButton = null;
        }
        if (this.errorPoster) {
            this.errorPoster.remove();
            this.errorPoster = null;
        }
        if (this.ambientProgress) {
            this.ambientProgress.remove();
            this.ambientProgress = null;
            this.ambientBuffered = null;
            this.ambientFill = null;
        }
        if (this.durationPill) {
            this.durationPill.remove();
            this.durationPill = null;
        }
        if (this.container) {
            if (!this.fullscreenMode) {
                this.container.onmouseenter = null;
                this.container.onmousemove = null;
                this.container.onmouseleave = null;
            } else if (this._fullscreenMouseMove) {
                this.container.removeEventListener('mousemove', this._fullscreenMouseMove);
            }
        }
        if (this.video) {
            try {
                this.video.muted = true;
                this.video.volume = 0;
                this.video.pause();
                this.video.srcObject = null;
                this.video.removeAttribute('src');
                this.video.load();
            } catch {
                // Видео уже удалено из документа.
            }
            if (this._fullscreenMouseMove) {
                this.video.removeEventListener('mousemove', this._fullscreenMouseMove);
            }
            if (this.video._videoPlayerInstance === this) {
                this.video._videoPlayerInstance = null;
            }
        }
        const activeIndex = activeVideoPlayers.indexOf(this);
        if (activeIndex !== -1) activeVideoPlayers.splice(activeIndex, 1);
    }
}
