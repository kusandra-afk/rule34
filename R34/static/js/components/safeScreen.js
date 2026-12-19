import { getActivePuzzleGame, setActivePuzzleGame, setPuzzleGameActive } from '../state/puzzleState.js';
/**
 * SafeScreen Component
 * Triggers full-screen Safe Screen display on hotkey (Shift+Esc / Ctrl+Shift+S / Alt+S)
 * Pauses and mutes all gallery videos/audio when activated.
 */

import { icon } from '../icons.js';

export class SafeScreen {
    constructor() {
        this.overlay = null;
        this.toast = null;
        this.isActive = false;
        this.preloadedFiles = [];
        this._filesPromise = null;
        this._filesLoadedAt = 0;
        this.gallery = null;

        this.init();
        this.preloadFiles();
    }

    bindGallery(gallery) {
        this.gallery = gallery || null;
    }

    async preloadFiles(force = false) {
        try {
            const files = await this.getFiles(2, force);
            this.preloadedFiles = files;
        } catch (e) {
            console.warn('Error preloading safe screen files:', e);
        }
    }

    init() {
        this.bindHotkeys();
    }

    getHotkeyConfig() {
        const saved = localStorage.getItem('r34_safe_screen_hotkey');
        if (saved) {
            try {
                return JSON.parse(saved);
            } catch (e) {}
        }
        // Default hotkey: Alt + S
        return { altKey: true, ctrlKey: false, shiftKey: false, key: 's' };
    }

    saveHotkeyConfig(config) {
        localStorage.setItem('r34_safe_screen_hotkey', JSON.stringify(config));
    }

    formatHotkey(config) {
        if (!config) config = this.getHotkeyConfig();
        const parts = [];
        if (config.ctrlKey) parts.push('Ctrl');
        if (config.altKey) parts.push('Alt');
        if (config.shiftKey) parts.push('Shift');
        if (config.metaKey) parts.push('Meta');
        
        let keyName = config.key ? config.key.toUpperCase() : 'S';
        if (keyName === ' ') keyName = 'Space';
        parts.push(keyName);
        
        return parts.join(' + ');
    }

    isCurrentHotkey(e) {
        const config = this.getHotkeyConfig();
        const ctrlMatch = !!config.ctrlKey === (e.ctrlKey || e.metaKey);
        const altMatch = !!config.altKey === e.altKey;
        const shiftMatch = !!config.shiftKey === e.shiftKey;

        const keyLower = (config.key || 's').toLowerCase();
        const eventKeyLower = e.key ? e.key.toLowerCase() : '';

        let keyMatch = (eventKeyLower === keyLower);
        if (!keyMatch && keyLower === 's' && eventKeyLower === 'ы') keyMatch = true;
        if (!keyMatch && keyLower === 'ы' && eventKeyLower === 's') keyMatch = true;
        if (!keyMatch && e.code && e.code.toLowerCase() === 'key' + keyLower) keyMatch = true;

        return ctrlMatch && altMatch && shiftMatch && keyMatch;
    }

    bindHotkeys() {
        window.addEventListener('keydown', (e) => {
            // Ignore hotkeys during typing in input or textarea (unless overlay active)
            if (!this.isActive && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
                return;
            }

            if (this.isRecording) {
                return; // Managed by startHotkeyRecording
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
                    this.trigger();
                }
                return false;
            }

            // Close on Escape if active
            if (this.isActive && e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                if (typeof e.stopImmediatePropagation === 'function') {
                    e.stopImmediatePropagation();
                }
                this.close();
                return false;
            }
        }, true);
    }

    startHotkeyRecording(btnEl, displayEl) {
        if (this.isRecording) return;
        this.isRecording = true;

        const originalBtnText = btnEl ? btnEl.textContent : 'Изменить клавишу';
        if (btnEl) {
            btnEl.textContent = 'Нажмите клавиши... (Esc для отмены)';
            btnEl.style.background = '#ff8a00';
            btnEl.style.borderColor = '#ff8a00';
            btnEl.style.color = '#fff';
        }

        const handleRecordKeyDown = (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof e.stopImmediatePropagation === 'function') {
                e.stopImmediatePropagation();
            }

            // If Escape alone is pressed without modifiers, cancel recording
            if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
                cleanup();
                return;
            }

            // Ignore pure modifier keys
            if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph', 'CapsLock', 'Tab'].includes(e.key)) {
                return;
            }

            const newConfig = {
                ctrlKey: e.ctrlKey || e.metaKey,
                altKey: e.altKey,
                shiftKey: e.shiftKey,
                key: e.key.length === 1 ? e.key.toLowerCase() : e.key
            };

            this.saveHotkeyConfig(newConfig);

            if (displayEl) {
                displayEl.textContent = this.formatHotkey(newConfig);
            }

            cleanup();
        };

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

        window.addEventListener('keydown', handleRecordKeyDown, true);
    }

    async trigger() {
        try {
            // First pause everything instantly
            this.pauseAllMedia();

            // Try to use preloaded files for 0ms latency
            let files = this.preloadedFiles;
            if (!files || files.length === 0) {
                files = await this.getFiles();
                this.preloadedFiles = files;
            }

            if (!files || files.length === 0) {
                this.showEmptyToast();
                return;
            }

            // Select random item
            const randomIndex = Math.floor(Math.random() * files.length);
            const item = files[randomIndex];

            this.open(item);
        } catch (err) {
            console.error('SafeScreen error:', err);
            this.showEmptyToast('Ошибка при загрузке Safe Screen');
        }
    }

    pauseAllMedia() {
        try {
            // 1. Pause gallery playback but KEEP the fullscreen container
            if (this.gallery) {
                this.galleryWasFullscreen = !!this.gallery.fullscreenContainer;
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

            // Exit general browser fullscreen ONLY if it is not the gallery's fullscreen container.
            // Keeping gallery fullscreen active allows the Safe Screen overlay to render seamlessly inside it.
            if (document.fullscreenElement && (!this.gallery || document.fullscreenElement !== this.gallery.fullscreenContainer)) {
                document.exitFullscreen().catch(() => {});
            }

            // 2. Pause active puzzle game timer and audio/video without hiding elements (SafeScreen overlay covers full screen)
            const activeGame = getActivePuzzleGame();
            if (activeGame) {
                if (activeGame.overlay && document.body.contains(activeGame.overlay)) {
                    if (typeof activeGame.pauseForSafeScreen === 'function') {
                        activeGame.pauseForSafeScreen();
                    }
                } else {
                    setActivePuzzleGame(null);
                }
            }

            // 3. Pause and mute all video and audio elements on page (except safe-screen itself)
            const allMedia = document.querySelectorAll('video, audio');
            allMedia.forEach(el => {
                if (el.closest('.safe-screen-overlay') || el.closest('#safe-screen-overlay')) return;
                try {
                    el.pause();
                    el.muted = true;
                } catch (e) {}
            });
        } catch (e) {
            console.warn('Error pausing media for SafeScreen:', e);
        }
    }

    open(item) {
        this.isActive = true;
        this.pauseAllMedia();

        if (this.overlay) {
            this.overlay.remove();
        }

        const overlay = document.createElement('div');
        overlay.id = 'safe-screen-overlay';
        overlay.className = 'safe-screen-overlay';
        overlay.style.zIndex = '2147483647'; // Use highest possible z-index to overlay everything

        const closeBtn = document.createElement('button');
        closeBtn.className = 'safe-screen-close-btn';
        closeBtn.innerHTML = icon('x', { size: 18 });
        closeBtn.title = 'Закрыть (Esc)';
        closeBtn.onclick = (e) => {
            e.stopPropagation();
            this.close();
        };

        const contentWrapper = document.createElement('div');
        contentWrapper.className = 'safe-screen-content-wrapper';

        if (item.type === 'video') {
            const video = document.createElement('video');
            video.src = item.url;
            video.autoplay = true;
            video.loop = true; // Видео повторяется при окончании
            video.playsInline = true;
            video.controls = false;
            video.muted = false; // Звук безопасного видео включен
            video.className = 'safe-screen-media';

            // Safeguard for looping
            video.onended = () => {
                video.currentTime = 0;
                video.play().catch(() => {});
            };

            contentWrapper.appendChild(video);
            video.play().catch(() => {
                // If autoplay blocked, try muted play then unmute
                video.muted = true;
                video.play().then(() => { video.muted = false; }).catch(() => {});
            });
        } else {
            const img = document.createElement('img');
            img.src = item.url;
            img.alt = 'Safe Screen';
            img.className = 'safe-screen-media';
            contentWrapper.appendChild(img);
        }

        const hint = document.createElement('div');
        hint.className = 'safe-screen-hint';
        hint.textContent = `Safe Screen • Нажмите ${this.formatHotkey()} или Esc, чтобы выйти`;

        overlay.appendChild(closeBtn);
        overlay.appendChild(contentWrapper);
        overlay.appendChild(hint);

        overlay.onclick = () => {
            this.close();
        };

        // If gallery is in fullscreen mode, we append the overlay to the fullscreen container
        // to render on top of native fullscreen without exiting it or breaking layout/playback!
        if (this.gallery && this.gallery.fullscreenContainer) {
            this.gallery.fullscreenContainer.appendChild(overlay);
        } else {
            document.body.appendChild(overlay);
        }
        
        this.overlay = overlay;

        // Auto hide hint after 3s
        setTimeout(() => {
            if (hint) hint.style.opacity = '0.3';
        }, 3000);
    }

    close() {
        this.isActive = false;
        if (this.overlay) {
            // Stop video playing inside overlay
            const videos = this.overlay.querySelectorAll('video');
            videos.forEach(v => {
                try {
                    v.pause();
                    v.src = '';
                } catch (e) {}
            });
            this.overlay.remove();
            this.overlay = null;
        }

        // Restore active puzzle game timer and update board size
        const activeGame = getActivePuzzleGame();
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
            document.querySelectorAll('.media-container').forEach(container => {
                try {
                    this.gallery.observer.observe(container);
                } catch (e) {}
            });
        }

        // Restore gallery slideshow and video playback state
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

    showEmptyToast(msg) {
        if (this.toast) {
            this.toast.remove();
        }

        const toast = document.createElement('div');
        toast.className = 'safe-screen-toast';
        
        toast.innerHTML = `
            <div class="safe-screen-toast-icon">📁</div>
            <div class="safe-screen-toast-body">
                <div class="safe-screen-toast-title">Папка safe_screen пуста</div>
                <div class="safe-screen-toast-text">${msg || 'Добавьте фото или видео в папку <code>/safe_screen</code> проекта или загрузите их через Базовые настройки!'}</div>
            </div>
            <button class="safe-screen-toast-close">${icon('x', { size: 16 })}</button>
        `;

        toast.querySelector('.safe-screen-toast-close').onclick = () => {
            toast.remove();
        };

        toast.onclick = () => {
            toast.remove();
        };

        document.body.appendChild(toast);
        this.toast = toast;

        setTimeout(() => {
            if (toast && toast.parentNode) {
                toast.classList.add('fade-out');
                setTimeout(() => toast.remove(), 400);
            }
        }, 5000);
    }

    async uploadFiles(filesInput) {
        if (!filesInput || !filesInput.files || filesInput.files.length === 0) return;
        
        let uploaded = 0;
        for (const file of filesInput.files) {
            const formData = new FormData();
            formData.append('file', file);
            try {
                const resp = await fetch('/api/safe-screen/upload', {
                    method: 'POST',
                    body: formData
                });
                const res = await resp.json();
                if (res.ok) uploaded++;
            } catch (e) {
                console.error('Upload error:', e);
            }
        }
        await this.preloadFiles(true);
        return uploaded;
    }

    async getFiles(retries = 2, force = false) {
        if (!force && this._filesLoadedAt && (Date.now() - this._filesLoadedAt) < 10000) {
            return this.preloadedFiles;
        }
        if (!force && this._filesPromise) {
            return this._filesPromise;
        }
        this._filesPromise = (async () => {
            for (let attempt = 0; attempt <= retries; attempt++) {
                try {
                    const resp = await fetch('/api/safe-screen/files');
                    if (!resp.ok) {
                        if (attempt < retries) {
                            await new Promise(r => setTimeout(r, 1000));
                            continue;
                        }
                        return [];
                    }
                    const data = await resp.json();
                    const files = (data && data.ok && Array.isArray(data.files)) ? data.files : [];
                    this.preloadedFiles = files;
                    this._filesLoadedAt = Date.now();
                    return files;
                } catch (e) {
                    if (attempt < retries) {
                        await new Promise(r => setTimeout(r, 1000));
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

    async deleteFile(filename) {
        try {
            const resp = await fetch('/api/safe-screen/delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ filename })
            });
            const data = await resp.json();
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

    async renderFileListContainer(containerEl) {
        if (!containerEl) return;
        containerEl.innerHTML = '<div class="safe-screen-empty">Загрузка списка файлов...</div>';

        const files = await this.getFiles();
        if (files.length === 0) {
            containerEl.innerHTML = '<div class="safe-screen-empty">Папка safe_screen пуста</div>';
            return;
        }

        containerEl.innerHTML = '';
        files.forEach(file => {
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
            delBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg> Удалить`;

            let confirmMode = false;
            let confirmTimeout = null;

            const resetBtn = () => {
                confirmMode = false;
                if (confirmTimeout) clearTimeout(confirmTimeout);
                delBtn.className = 'safe-screen-del-btn';
                delBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2 2v2"/></svg> Удалить`;
            };



            delBtn.onclick = async (e) => {
                e.stopPropagation();
                if (!confirmMode) {
                    confirmMode = true;
                    delBtn.classList.add('confirming');
                    delBtn.innerHTML = `Точно удалить?`;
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
                            containerEl.innerHTML = '<div class="safe-screen-empty">Папка safe_screen пуста</div>';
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
