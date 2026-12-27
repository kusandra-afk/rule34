/**
 * Interface language switch and cross-cutting UI fixes.
 *
 * The English dictionary is extended here for strings emitted by settings and
 * controls; the main i18n observer continues to translate dynamically added UI.
 */

import { getLanguage, setLanguage, applyLanguage } from '../../shared/i18n/i18n';
import { saveSettingsToServer } from '../../shared/services/serverSync';
import type { Language } from '../../shared/types/index';

interface VideoPlayerLike {
    _userMuted?: boolean;
    _updateSoundState?: () => void;
}

type EnhancedVideo = HTMLVideoElement & {
    _videoPlayerInstance?: VideoPlayerLike;
};

function rememberVideoMutePreference(video: EnhancedVideo): void {
    if (!(video instanceof HTMLVideoElement)) return;

    const muted = Boolean(video.muted);
    // Keep an independent preference: VideoPlayer's volumechange listener and
    // mobile media reloads may alter `muted`, but must not overwrite this value.
    video.dataset.r34MutePreference = String(muted);
    video.dataset.r34UserMuted = String(muted);
    video.defaultMuted = muted;
    if (muted) video.setAttribute('muted', '');
    else video.removeAttribute('muted');

    const player = video._videoPlayerInstance;
    if (player) player._userMuted = muted;

    if (!video.dataset.r34MutePreferenceWrapped) {
        video.dataset.r34MutePreferenceWrapped = 'true';
        const playerPlay = video.play;
        video.play = function (this: EnhancedVideo, ...args: []) {
            const preference = this.dataset.r34MutePreference;
            if (preference !== undefined) {
                const shouldMute = preference === 'true';
                // VideoPlayer's wrapper sets its internal state before calling
                // native play, so update that state before delegating to it.
                if (this._videoPlayerInstance) this._videoPlayerInstance._userMuted = shouldMute;
                this.defaultMuted = shouldMute;
                if (shouldMute) this.setAttribute('muted', '');
                else this.removeAttribute('muted');
                this.muted = shouldMute;
            }
            return playerPlay.apply(this, args);
        };
    }

    if (!video.dataset.r34MutePreferenceEventsInstalled) {
        video.dataset.r34MutePreferenceEventsInstalled = 'true';
        const enforcePreference = (): void => {
            const preference = video.dataset.r34MutePreference;
            if (preference === undefined) return;
            const shouldMute = preference === 'true';
            if (video._videoPlayerInstance) video._videoPlayerInstance._userMuted = shouldMute;
            video.defaultMuted = shouldMute;
            if (shouldMute) video.setAttribute('muted', '');
            else video.removeAttribute('muted');
            if (video.muted !== shouldMute) video.muted = shouldMute;
            video._videoPlayerInstance?._updateSoundState?.();
        };
        video.addEventListener('play', enforcePreference, true);
        video.addEventListener('playing', enforcePreference, true);
    }
}

let languageSettingsAbort: AbortController | null = null;

function installMobileSettingsFixes(signal: AbortSignal): void {
    if (!document.getElementById('r34-mobile-advanced-settings-fix')) {
        const style = document.createElement('style');
        style.id = 'r34-mobile-advanced-settings-fix';
        style.textContent = `
            @media (max-width: 900px) {
                #results,
                #results.multi-cols-mode {
                    column-gap: var(--media-gap, 16px) !important;
                    row-gap: 0 !important;
                    --grid-row-gap: var(--media-gap, 16px);
                }
                .media-container {
                    border-radius: var(--media-radius, 16px) !important;
                    border-width: var(--card-border-width, 1px) !important;
                    border-color: var(--card-border-color, var(--glass-border)) !important;
                    transition-duration: var(--card-transition-speed, 300ms) !important;
                }
                .media-container > img,
                .media-container video.media-content,
                .media-container .media-content { border-radius: inherit !important; }
                .media-extra-info { border-radius: var(--media-radius, 16px) !important; }
                .media-tag { font-size: var(--tag-font-size, 0.88rem) !important; }
                .media-extra-info .media-tags-list { display: var(--card-tags-display, flex) !important; }
            }
            .r34-search-mini-tags { display: none !important; }
        `;
        document.head.appendChild(style);
    }

    const miniTags = document.getElementById('searchMiniTags');
    if (miniTags) {
        miniTags.replaceChildren();
        miniTags.hidden = true;
        miniTags.setAttribute('aria-hidden', 'true');
    }

    if (!document.documentElement.dataset.r34MuteFixInstalled) {
        document.documentElement.dataset.r34MuteFixInstalled = 'true';
        // Both mute controls are supported. Defer until their click handlers
        // have toggled the element; capturing the event reads the old value.
        document.addEventListener(
            'click',
            (event: MouseEvent) => {
                if (!(event.target instanceof Element)) return;
                const button = event.target.closest('.video-bottom-sound-btn, .sound-toggle-btn');
                if (!button) return;
                const video =
                    button.closest('.custom-video-controls')?.parentElement?.querySelector('video') ||
                    button.closest('.sound-control-wrapper')?.parentElement?.querySelector('video');
                if (video) queueMicrotask(() => rememberVideoMutePreference(video as EnhancedVideo));
            },
            true
        );
    }

    const settingsModal = document.getElementById('settings-modal');
    const settingsBody = settingsModal?.querySelector<HTMLElement>('.settings-modal-body');
    const resetSettingsScroll = (): void => {
        if (settingsBody) settingsBody.scrollTop = 0;
        settingsModal?.querySelectorAll<HTMLElement>('.settings-tab-pane').forEach((pane) => {
            pane.scrollTop = 0;
        });
        const preview = document.getElementById('settingsPreviewArea');
        if (preview) preview.scrollTop = 0;
    };
    document.getElementById('settingsBtn')?.addEventListener('click', () => {
        resetSettingsScroll();
        requestAnimationFrame(() => requestAnimationFrame(resetSettingsScroll));
    }, { signal });
    settingsModal?.querySelectorAll('.settings-tab-btn').forEach((button) => {
        button.addEventListener('click', () => {
            resetSettingsScroll();
            requestAnimationFrame(resetSettingsScroll);
        }, { signal });
    });

    if (getLanguage() === 'en') applyLanguage(document.body);
}

export function initLanguageSettings(): void {
    languageSettingsAbort?.abort();
    languageSettingsAbort = new AbortController();
    const { signal } = languageSettingsAbort;

    const container = document.getElementById('settingsLanguageSwitch');
    installMobileSettingsFixes(signal);
    if (!container) return;

    const buttons = Array.from(container.querySelectorAll<HTMLElement>('.settings-lang-btn'));
    const paint = (lang: string): void => {
        buttons.forEach((btn) => {
            const isActive = btn.dataset.lang === lang;
            btn.classList.toggle('active', isActive);
            btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
        });
    };

    paint(getLanguage());
    buttons.forEach((btn) => {
        const lang = btn.dataset.lang;
        if (lang !== 'ru' && lang !== 'en') return;
        const typedLang: Language = lang;
        btn.addEventListener('click', async () => {
            if (btn.classList.contains('active')) return;
            paint(typedLang);
            await setLanguage(typedLang);
            saveSettingsToServer();
        }, { signal });
    });
    document.addEventListener('r34:language-changed', (event: Event) => {
        const detail = (event as CustomEvent<{ lang?: string }>).detail;
        if (detail?.lang) paint(detail.lang);
    }, { signal });
}
