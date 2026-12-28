/**
 * SafeScreen Component
 * Triggers full-screen Safe Screen display on hotkey (Shift+Esc / Ctrl+Shift+S / Alt+S)
 * Pauses and mutes all gallery videos/audio when activated.
 */

import { getActivePuzzleGame, setActivePuzzleGame, setPuzzleGameActive } from '../../shared/state/puzzleState';
import { icon } from '../../shared/utils/icons';
import { apiFetch } from '../../shared/services/backend';

export interface SafeScreenHotkeyConfig {
    ctrlKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
    metaKey?: boolean;
    key: string;
}

export interface SafeScreenFileItem {
    filename: string;
    url: string;
    type: 'video' | 'image' | string;
}

interface SafeScreenGalleryRef {
    fullscreenContainer?: HTMLElement | null;
    observer?: IntersectionObserver | null;
    _photoViewer?: {
        paused?: boolean;
        pause(): void;
        resume(): void;
    } | null;
    _autoSlidePausedByUser?: boolean;
}

interface SafeScreenPuzzleGameRef {
    overlay?: HTMLElement | null;
    pauseForSafeScreen?(): void;
    resumeFromSafeScreen?(): void;
    updateBoardSize?(): void;
}

export class SafeScreen {
    overlay: HTMLDivElement | null = null;
    toast: HTMLDivElement | null = null;
    isActive = false;
    isRecording = false;
    preloadedFiles: SafeScreenFileItem[] = [];
    currentItem: SafeScreenFileItem | null = null;
    _filesPromise: Promise<SafeScreenFileItem[]> | null = null;
    _filesLoadedAt = 0;
    gallery: SafeScreenGalleryRef | null = null;
    galleryWasFullscreen = false;
    galleryWasAutoplay = false;
    galleryWasVideoPlaying = false;
    private _keydownHandler: ((e: KeyboardEvent) => void) | null = null;

    constructor() {
        this.init();
        void this.preloadFiles();
    }

    bindGallery(gallery: SafeScreenGalleryRef | null): void {
        this.gallery = gallery || null;
    }

    async preloadFiles(force = false): Promise<void> {
        try {
            const files = await this.getFiles(2, force);
            this.preloadedFiles = files;
        } catch (e) {
            console.warn('Error preloading safe screen files:', e);
        }
    }

    init(): void {
        this.bindHotkeys();
    }

    destroy(): void {
        if (this._keydownHandler) {
            window.removeEventListener('keydown', this._keydownHandler, true);
            this._keydownHandler = null;
        }
    }

    getHotkeyConfig(): SafeScreenHotkeyConfig {
        const saved = localStorage.getItem('r34_safe_screen_hotkey');
        if (saved) {
            try {
                return JSON.parse(saved) as SafeScreenHotkeyConfig;
            } catch {
                // fallback to default
            }
        }
        return { altKey: true, ctrlKey: false, shiftKey: false, key: 's' };
    }

    saveHotkeyConfig(config: SafeScreenHotkeyConfig): void {
        localStorage.setItem('r34_safe_screen_hotkey', JSON.stringify(config));
    }

    formatHotkey(config?: SafeScreenHotkeyConfig): string {
        const cfg = config || this.getHotkeyConfig();
        const parts: string[] = [];
        if (cfg.ctrlKey) parts.push('Ctrl');
        if (cfg.altKey) parts.push('Alt');
        if (cfg.shiftKey) parts.push('Shift');
        if (cfg.metaKey) parts.push('Meta');

        let keyName = cfg.key ? cfg.key.toUpperCase() : 'S';
        if (keyName === ' ') keyName = 'Space';
        parts.push(keyName);

        return parts.join(' + ');
    }

    isCurrentHotkey(e: KeyboardEvent): boolean {
        const config = this.getHotkeyConfig();
        const ctrlMatch = Boolean(config.ctrlKey) === (e.ctrlKey || e.metaKey);
        const altMatch = Boolean(config.altKey) === e.altKey;
        const shiftMatch = Boolean(config.shiftKey) === e.shiftKey;

        const keyLower = (config.key || 's').toLowerCase();
        const eventKeyLower = e.key ? e.key.toLowerCase() : '';

        let keyMatch = eventKeyLower === keyLower;
        if (!keyMatch && keyLower === 's' && eventKeyLower === 'ы') keyMatch = true;
        if (!keyMatch && keyLower === 'ы' && eventKeyLower === 's') keyMatch = true;
        if (!keyMatch && e.code && e.code.toLowerCase() === 'key' + keyLower) keyMatch = true;

        return ctrlMatch && altMatch && shiftMatch && keyMatch;
    }

    bindHotkeys(): void {
        if (this._keydownHandler) {
            window.removeEventListener('keydown', this._keydownHandler, true);
        }
        this._keydownHandler = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            if (
                !this.isActive &&
                target &&
                (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
            ) {
                return;
            }

            if (this.isRecording) {
                return;
            }

            if (this.isCurrentHotkey(e)) {
                e.preventDefault();
                e.stopPropagation();
                if (typeof e.stopImmediatePropagation === 'function') {
                    e.stopImmediatePropagation();
                }

                if (this.isActive) {
                    this.close();
                } else {
                    void this.trigger();
                }
                return;
            }

            if (this.isActive && e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                if (typeof e.stopImmediatePropagation === 'function') {
                    e.stopImmediatePropagation();
                }
                this.close();
            }
        };
        window.addEventListener('keydown', this._keydownHandler, true);
    }

    startHotkeyRecording(btnEl: HTMLButtonElement | null, displayEl: HTMLElement | null): void {
        if (this.isRecording) return;
        this.isRecording = true;

        const originalBtnText = btnEl ? btnEl.textContent : 'Изменить клавишу';
        if (btnEl) {
            btnEl.textContent = 'Нажмите клавиши... (Esc для отмены)';
            btnEl.style.background = '#ff8a00';
            btnEl.style.borderColor = '#ff8a00';
            btnEl.style.color = '#fff';
        }

        const cleanup = () => {
            this.isRecording = false;
            window.removeEventListener('keydown', handleRecordKeyDown, true);
            if (btnEl) {
                btnEl.textContent = originalBtnText;
                btnEl.style.background = '';
                btnEl.style.borderColor = '';
                btnEl.style.color = '';
            }
        };

        const handleRecordKeyDown = (e: KeyboardEvent) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof e.stopImmediatePropagation === 'function') {
                e.stopImmediatePropagation();
            }

            if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
                cleanup();
                return;
            }

            if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph', 'CapsLock', 'Tab'].includes(e.key)) {
                return;
            }

            const newConfig: SafeScreenHotkeyConfig = {
                ctrlKey: e.ctrlKey || e.metaKey,
                altKey: e.altKey,
                shiftKey: e.shiftKey,
                key: e.key.length === 1 ? e.key.toLowerCase() : e.key,
            };

            this.saveHotkeyConfig(newConfig);

            if (displayEl) {
                displayEl.textContent = this.formatHotkey(newConfig);
            }

            cleanup();
        };

        window.addEventListener('keydown', handleRecordKeyDown, true);
    }

    async trigger(): Promise<void> {
        try {
            this.pauseAllMedia();

            let files = this.preloadedFiles;
            if (!files || files.length === 0) {
                files = await this.getFiles();
                this.preloadedFiles = files;
            }

            if (!files || files.length === 0) {
                this.showEmptyToast();
                return;
            }

            const randomIndex = Math.floor(Math.random() * files.length);
            const item = files[randomIndex];

            this.open(item);
        } catch (err) {
            console.error('SafeScreen error:', err);
            this.showEmptyToast('Ошибка при загрузке Safe Screen');
        }
    }

    pauseAllMedia(): void {
        try {
            if (this.gallery) {
                this.galleryWasFullscreen = Boolean(this.gallery.fullscreenContainer);
                this.galleryWasAutoplay = false;
                this.galleryWasVideoPlaying = false;

                if (this.gallery._photoViewer) {
                    if (!this.gallery._photoViewer.paused) {
                        this.galleryWasAutoplay = true;
                        this.gallery._photoViewer.pause();
                    }
                }

                if (this.gallery.fullscreenContainer) {
                    const video = this.gallery.fullscreenContainer.querySelector('video');
                    if (video && !video.paused) {
                        this.galleryWasVideoPlaying = true;
                        video.pause();
                        video.muted = true;
                    }
                }
                this.gallery._autoSlidePausedByUser = true;
            }

            if (
                document.fullscreenElement &&
                (!this.gallery || document.fullscreenElement !== this.gallery.fullscreenContainer)
            ) {
                document.exitFullscreen().catch(() => {});
            }

            const activeGame = getActivePuzzleGame<SafeScreenPuzzleGameRef>();
            if (activeGame) {
                if (activeGame.overlay && document.body.contains(activeGame.overlay)) {
                    if (typeof activeGame.pauseForSafeScreen === 'function') {
                        activeGame.pauseForSafeScreen();
                    }
                } else {
                    setActivePuzzleGame(null);
                }
            }

            const allMedia = document.querySelectorAll<HTMLMediaElement>('video, audio');
            allMedia.forEach((el) => {
                if (el.closest('.safe-screen-overlay') || el.closest('#safe-screen-overlay')) {
                    return;
                }
                try {
                    el.pause();
                    el.muted = true;
                } catch {
                    // ignore
                }
            });
        } catch (e) {
            console.warn('Error pausing media for SafeScreen:', e);
        }
    }

    open(item: SafeScreenFileItem, options?: { onLoadError?: () => void }): void {
        this.isActive = true;
        this.currentItem = item;
        this.pauseAllMedia();

        if (this.overlay) {
            this.overlay.remove();
        }

        const overlay = document.createElement('div');
        overlay.id = 'safe-screen-overlay';
        overlay.className = 'safe-screen-overlay';
        overlay.style.zIndex = '2147483647';

        const closeBtn = document.createElement('button');
        closeBtn.className = 'safe-screen-close-btn';
        closeBtn.innerHTML = icon('x', { size: 18 });
        closeBtn.title = 'Закрыть (Esc)';
        closeBtn.onclick = (e) => {
            e.stopPropagation();
            this.close();
        };

        let loadFailed = false;
        const handleLoadError = () => {
            if (loadFailed) return;
            loadFailed = true;
            options?.onLoadError?.();
        };

        const contentWrapper = document.createElement('div');
        contentWrapper.className = 'safe-screen-content-wrapper';

        if (item.type === 'video') {
            const video = document.createElement('video');
            video.onerror = handleLoadError;
            video.src = item.url;
            video.autoplay = true;
            video.loop = true;
            video.playsInline = true;
            video.controls = false;
            video.muted = false;
            video.className = 'safe-screen-media';

            video.onended = () => {
                video.currentTime = 0;
                video.play().catch(() => {});
            };

            contentWrapper.appendChild(video);
            video.play().catch(() => {
                video.muted = true;
                video
                    .play()
                    .then(() => {
                        video.muted = false;
                    })
                    .catch(() => {});
            });
        } else {
            const img = document.createElement('img');
            img.onerror = handleLoadError;
            img.src = item.url;
            img.alt = 'Safe Screen';
            img.className = 'safe-screen-media';
            contentWrapper.appendChild(img);
        }

        const hint = document.createElement('div');
        hint.className = 'safe-screen-hint';
        hint.textContent = `Safe Screen • Нажмите ${this.formatHotkey()}, Esc или крестик, чтобы выйти`;

        overlay.appendChild(closeBtn);
        overlay.appendChild(contentWrapper);
        overlay.appendChild(hint);

        const stopLeak = (event: Event) => event.stopPropagation();
        overlay.addEventListener('touchstart', stopLeak, { passive: true });
        overlay.addEventListener('touchmove', stopLeak, { passive: true });
        overlay.addEventListener('touchend', stopLeak, { passive: true });
        overlay.addEventListener('wheel', stopLeak, { passive: true });
        overlay.addEventListener('pointerdown', stopLeak);
        overlay.addEventListener('click', stopLeak);

        if (this.gallery && this.gallery.fullscreenContainer) {
            this.gallery.fullscreenContainer.appendChild(overlay);
        } else {
            document.body.appendChild(overlay);
        }

        this.overlay = overlay;

        setTimeout(() => {
            if (hint) hint.style.opacity = '0.3';
        }, 3000);
    }

    close(): void {
        this.isActive = false;
        this.currentItem = null;
        if (this.overlay) {
            const videos = this.overlay.querySelectorAll('video');
            videos.forEach((v) => {
                try {
                    v.pause();
                    v.src = '';
                } catch {
                    // ignore
                }
            });
            this.overlay.remove();
            this.overlay = null;
        }

        const activeGame = getActivePuzzleGame<SafeScreenPuzzleGameRef>();
        if (activeGame) {
            if (activeGame.overlay && document.body.contains(activeGame.overlay)) {
                if (typeof activeGame.resumeFromSafeScreen === 'function') {
                    activeGame.resumeFromSafeScreen();
                }
                if (typeof activeGame.updateBoardSize === 'function') {
                    activeGame.updateBoardSize();
                }
            } else {
                setActivePuzzleGame(null);
                setPuzzleGameActive(false);
            }
        }

        const activePuzzle = document.querySelector('.puzzle-overlay');
        if (!activePuzzle) {
            setPuzzleGameActive(false);
        }

        if (this.gallery && this.gallery.observer) {
            document.querySelectorAll('.media-container').forEach((container) => {
                try {
                    this.gallery!.observer!.observe(container);
                } catch {
                    // ignore
                }
            });
        }

        if (this.gallery) {
            if (this.galleryWasAutoplay && this.gallery._photoViewer) {
                this.gallery._photoViewer.resume();
                this.gallery._autoSlidePausedByUser = false;
            }
            if (this.galleryWasVideoPlaying && this.gallery.fullscreenContainer) {
                const video = this.gallery.fullscreenContainer.querySelector('video');
                if (video) {
                    video.muted = false;
                    video.play().catch(() => {});
                }
            }
        }
    }

    showEmptyToast(msg?: string): void {
        if (this.toast) {
            this.toast.remove();
        }

        const toast = document.createElement('div');
        toast.className = 'safe-screen-toast';

        const iconDiv = document.createElement('div');
        iconDiv.className = 'safe-screen-toast-icon';
        iconDiv.textContent = '📁';

        const bodyDiv = document.createElement('div');
        bodyDiv.className = 'safe-screen-toast-body';

        const titleDiv = document.createElement('div');
        titleDiv.className = 'safe-screen-toast-title';
        titleDiv.textContent = 'Папка safe_screen пуста';

        const textDiv = document.createElement('div');
        textDiv.className = 'safe-screen-toast-text';
        if (msg) {
            textDiv.textContent = msg;
        } else {
            textDiv.appendChild(document.createTextNode('Добавьте фото или видео в папку '));
            const code = document.createElement('code');
            code.textContent = '/safe_screen';
            textDiv.appendChild(code);
            textDiv.appendChild(
                document.createTextNode(' проекта или загрузите их через Базовые настройки!'),
            );
        }

        bodyDiv.appendChild(titleDiv);
        bodyDiv.appendChild(textDiv);

        const closeBtn = document.createElement('button');
        closeBtn.className = 'safe-screen-toast-close';
        closeBtn.innerHTML = icon('x', { size: 16 });
        closeBtn.onclick = () => toast.remove();

        toast.appendChild(iconDiv);
        toast.appendChild(bodyDiv);
        toast.appendChild(closeBtn);
        toast.onclick = () => toast.remove();

        document.body.appendChild(toast);
        this.toast = toast;

        setTimeout(() => {
            if (toast && toast.parentNode) {
                toast.classList.add('fade-out');
                setTimeout(() => toast.remove(), 400);
            }
        }, 5000);
    }

    async uploadFiles(filesInput: HTMLInputElement | null): Promise<number> {
        if (!filesInput || !filesInput.files || filesInput.files.length === 0) return 0;

        let uploaded = 0;
        for (const file of Array.from(filesInput.files)) {
            const formData = new FormData();
            formData.append('file', file);
            try {
                const resp = await apiFetch('/api/safe-screen/upload', {
                    method: 'POST',
                    body: formData,
                });
                const res = (await resp.json()) as { ok?: boolean };
                if (res.ok) uploaded++;
            } catch (e) {
                console.error('Upload error:', e);
            }
        }
        await this.preloadFiles(true);
        return uploaded;
    }

    async getFiles(retries = 2, force = false): Promise<SafeScreenFileItem[]> {
        if (!force && this._filesLoadedAt && Date.now() - this._filesLoadedAt < 10000) {
            return this.preloadedFiles;
        }
        if (!force && this._filesPromise) {
            return this._filesPromise;
        }
        this._filesPromise = (async () => {
            for (let attempt = 0; attempt <= retries; attempt++) {
                try {
                    const resp = await apiFetch('/api/safe-screen/files');
                    if (!resp.ok) {
                        if (attempt < retries) {
                            await new Promise((r) => setTimeout(r, 1000));
                            continue;
                        }
                        return [];
                    }
                    const data = (await resp.json()) as {
                        ok?: boolean;
                        files?: SafeScreenFileItem[];
                    };
                    const files = data && data.ok && Array.isArray(data.files) ? data.files : [];
                    this.preloadedFiles = files;
                    this._filesLoadedAt = Date.now();
                    return files;
                } catch (e) {
                    if (attempt < retries) {
                        await new Promise((r) => setTimeout(r, 1000));
                        continue;
                    }
                    console.warn('Unable to fetch safe_screen files:', e);
                    return [];
                }
            }
            return [];
        })();
        try {
            return await this._filesPromise;
        } finally {
            this._filesPromise = null;
        }
    }

    async deleteFile(filename: string): Promise<boolean> {
        try {
            const resp = await apiFetch('/api/safe-screen/delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ filename }),
            });
            const data = (await resp.json()) as { ok?: boolean };
            if (data && data.ok) {
                await this.preloadFiles(true);
                return true;
            }
            return false;
        } catch (e) {
            console.error('Error deleting safe_screen file:', e);
            return false;
        }
    }

    async renderFileListContainer(containerEl: HTMLElement | null): Promise<void> {
        if (!containerEl) return;
        containerEl.innerHTML = '<div class="safe-screen-empty">Загрузка списка файлов...</div>';

        const files = await this.getFiles();
        if (files.length === 0) {
            containerEl.innerHTML = '<div class="safe-screen-empty">Папка safe_screen пуста</div>';
            return;
        }

        containerEl.innerHTML = '';
        files.forEach((file) => {
            const itemEl = document.createElement('div');
            itemEl.className = 'safe-screen-file-item';

            const infoEl = document.createElement('div');
            infoEl.className = 'safe-screen-file-info';

            const badge = document.createElement('span');
            badge.className = 'safe-screen-badge';
            badge.textContent = file.type === 'video' ? 'видео' : 'фото';

            const nameEl = document.createElement('span');
            nameEl.className = 'safe-screen-filename';
            nameEl.textContent = file.filename;
            nameEl.title = file.filename;

            infoEl.appendChild(badge);
            infoEl.appendChild(nameEl);

            const delBtn = document.createElement('button');
            delBtn.className = 'safe-screen-del-btn';
            const trashMarkup =
                '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg> Удалить';
            delBtn.innerHTML = trashMarkup;

            let confirmMode = false;
            let confirmTimeout: ReturnType<typeof setTimeout> | null = null;

            const resetBtn = () => {
                confirmMode = false;
                if (confirmTimeout) clearTimeout(confirmTimeout);
                delBtn.className = 'safe-screen-del-btn';
                delBtn.innerHTML = trashMarkup;
            };

            delBtn.onclick = async (e) => {
                e.stopPropagation();
                if (!confirmMode) {
                    confirmMode = true;
                    delBtn.classList.add('confirming');
                    delBtn.textContent = 'Точно удалить?';
                    confirmTimeout = setTimeout(resetBtn, 3500);
                    return;
                }

                if (confirmTimeout) clearTimeout(confirmTimeout);
                delBtn.disabled = true;
                delBtn.textContent = 'Удаление...';

                const ok = await this.deleteFile(file.filename);
                if (ok) {
                    itemEl.classList.add('removing');
                    setTimeout(() => {
                        itemEl.remove();
                        if (containerEl.children.length === 0) {
                            containerEl.innerHTML =
                                '<div class="safe-screen-empty">Папка safe_screen пуста</div>';
                        }
                    }, 250);
                } else {
                    delBtn.disabled = false;
                    delBtn.classList.remove('confirming');
                    delBtn.classList.add('error');
                    delBtn.textContent = 'Ошибка!';
                    setTimeout(() => {
                        delBtn.classList.remove('error');
                        resetBtn();
                    }, 2000);
                }
            };

            itemEl.appendChild(infoEl);
            itemEl.appendChild(delBtn);
            containerEl.appendChild(itemEl);
        });
    }
}
