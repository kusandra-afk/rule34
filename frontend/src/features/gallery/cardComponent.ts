import { escapeHtml } from '../../shared/utils/utils';
import { localeTag } from '../../shared/i18n/i18n';
import { downloadMedia } from '../../shared/utils/mediaDownload';
import type { Post } from '../../shared/types/index';
import type { ExtraInfoElement, MediaCardElement } from './galleryTypes';

interface TagSearchLike {
    activeTags: Array<{ value: string; active: boolean }>;
    updateActiveTagsDisplay(): void;
}

export interface CardGalleryHost {
    isCustomColumns?: boolean;
    isFavoritesActive?: boolean;
    favoritesPosts?: Post[] | null;
    currentPosts?: Post[];
    tagSearch?: TagSearchLike | null;
    isLowPowerMode?(): boolean;
    isLongPostExpanded?(postId: string | number): boolean;
    markLongPostExpanded?(postId: string | number): void;
    openFullscreen?(index: number, postsList?: Post[] | null): void;
    toggleExtraInfo?(index: number, container: MediaCardElement): Promise<void> | void;
    parseRule34Date?(raw: unknown): Date | null;
    estimateDateFromId?(id: string | number): Date | null;
    toggleLike?(postId: string | number, btn: HTMLButtonElement): void;
    addExcludedTag?: ((tag: string) => void | Promise<void>) | null;
}

interface CardWithSoundRefs extends MediaCardElement {
    _soundWrapper?: HTMLDivElement;
}

export class CardComponent {
    static createCard(post: Post, index: number, gallery?: CardGalleryHost | null): MediaCardElement {
        if (post.api_failed) {
            const container = document.createElement('div') as MediaCardElement;
            container.className = 'media-container media-card-api-error';

            const warningIcon = document.createElement('div');
            warningIcon.className = 'media-card-api-error-icon';
            warningIcon.setAttribute('aria-hidden', 'true');
            warningIcon.innerHTML = '<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>';

            const warningText = document.createElement('div');
            warningText.className = 'media-card-api-error-title';
            warningText.textContent = 'API устал';

            const subText = document.createElement('div');
            subText.className = 'media-card-api-error-sub';
            subText.textContent = `ID: ${post.id}`;

            container.appendChild(warningIcon);
            container.appendChild(warningText);
            container.appendChild(subText);

            return container;
        }

        const isVideo = ['mp4', 'webm', 'mov'].includes((post.file_url?.split('.').pop() || '').toLowerCase());
        let aspectRatio = (post.width && post.height) ? (post.width / post.height) : (4 / 3);
        if (aspectRatio < 0.5) aspectRatio = 0.5;
        if (aspectRatio > 2.2) aspectRatio = 2.2;

        const container = document.createElement('div') as CardWithSoundRefs;
        container.className = 'media-container';
        if (gallery && typeof gallery.isLowPowerMode === 'function' && gallery.isLowPowerMode()) {
            container.classList.add('low-power-card');
        }
        container.style.setProperty('--card-aspect', String(aspectRatio));
        container.style.zIndex = '2';
        if (gallery && gallery.isCustomColumns) {
            container.classList.add('custom-cols');
        }
        container.dataset.idx = String(index);
        container._post = post;

        if (isVideo) {
            const cachedDuration = parseFloat(localStorage.getItem(`r34_duration_${post.id}`) || '');
            if (!isNaN(cachedDuration) && cachedDuration > 0) {
                const enabled = localStorage.getItem('r34_min_duration_enabled') === 'true';
                const minDuration = enabled ? (parseInt(localStorage.getItem('r34_min_duration') || '', 10) || 30) : 0;
                if (minDuration > 0 && cachedDuration < minDuration) {
                    container.style.display = 'none';
                }
            }
        }

        const isLong = Boolean(post.width && post.height && (post.height / post.width > 2.8));
        const isProtected = localStorage.getItem('r34_long_image_protection') !== 'false';
        if (isLong && isProtected && !isVideo) {
            const expandedAspect = (post.width && post.height) ? (post.width / post.height) : aspectRatio;
            const wasExpanded = Boolean(gallery && typeof gallery.isLongPostExpanded === 'function' && gallery.isLongPostExpanded(post.id));
            if (wasExpanded) {
                container.classList.add('long-expanded');
                container.style.setProperty('--card-aspect', String(expandedAspect));
            } else {
                container.classList.add('long-truncated');
                const expandBtn = document.createElement('button');
                expandBtn.type = 'button';
                expandBtn.textContent = 'Развернуть';
                expandBtn.className = 'expand-btn';
                expandBtn.onclick = (e) => {
                    e.stopPropagation();
                    if (gallery && typeof gallery.markLongPostExpanded === 'function') {
                        gallery.markLongPostExpanded(post.id);
                    }
                    container.classList.remove('long-truncated');
                    container.classList.add('long-expanded');
                    container.style.setProperty('--card-aspect', String(expandedAspect));
                    expandBtn.remove();
                };
                container.appendChild(expandBtn);
            }
        }

        const isWide = Boolean(post.width && post.height && (post.width / post.height > 2.8));
        if (isWide && !isVideo) {
            container.classList.add('wide-media');
        }

        const placeholder = document.createElement('div');
        placeholder.className = 'media-placeholder';
        placeholder.innerHTML = isVideo
            ? '<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>'
            : '';
        container.appendChild(placeholder);

        const fullscreenBtn = document.createElement('button');
        fullscreenBtn.type = 'button';
        fullscreenBtn.className = 'fullscreen-btn';
        fullscreenBtn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>';
        fullscreenBtn.title = 'Открыть на весь экран';
        fullscreenBtn.setAttribute('aria-label', 'Открыть на весь экран');
        fullscreenBtn.onclick = (e) => {
            e.stopPropagation();
            const postsList = container._isFavoriteCard || (gallery && gallery.isFavoritesActive)
                ? gallery?.favoritesPosts
                : gallery?.currentPosts;
            if (gallery && typeof gallery.openFullscreen === 'function') {
                gallery.openFullscreen(index, postsList);
            }
        };
        container.appendChild(fullscreenBtn);

        if (isVideo) {
            const soundWrapper = document.createElement('div');
            soundWrapper.className = 'sound-control-wrapper';

            const sliderContainer = document.createElement('div');
            sliderContainer.className = 'sound-volume-slider-container';

            const slider = document.createElement('input');
            slider.type = 'range';
            slider.className = 'sound-volume-slider';
            slider.setAttribute('aria-label', 'Громкость видео');
            slider.min = '0';
            slider.max = '1';
            slider.step = '0.01';
            const defaultVol = localStorage.getItem('r34_default_volume');
            const initialVol = defaultVol !== null ? (parseFloat(defaultVol) || 50) / 100 : 0.50;
            slider.value = String(initialVol);

            sliderContainer.appendChild(slider);

            const soundBtn = document.createElement('button');
            soundBtn.type = 'button';
            soundBtn.className = 'sound-toggle-btn';
            soundBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>`;
            soundBtn.title = 'Выключить звук';
            soundBtn.setAttribute('aria-label', 'Переключить звук');

            soundWrapper.appendChild(sliderContainer);
            soundWrapper.appendChild(soundBtn);
            container.appendChild(soundWrapper);

            container._soundToggleBtn = soundBtn;
            container._soundWrapper = soundWrapper;
            container._soundVolumeSlider = slider;

            soundBtn.onclick = (e) => {
                e.stopPropagation();
                if (container._videoEl) {
                    const video = container._videoEl;
                    const muted = !video.muted;
                    const player = video._videoPlayerInstance as { _setMuted?: (m: boolean) => void } | null | undefined;
                    if (player && typeof player._setMuted === 'function') {
                        player._setMuted(muted);
                    } else {
                        video.muted = muted;
                    }
                    if (!container._videoEl.muted && container._videoEl.volume === 0) {
                        container._videoEl.volume = 0.5;
                        slider.value = '0.5';
                    }
                }
            };

            slider.oninput = (e) => {
                e.stopPropagation();
                if (container._videoEl) {
                    const video = container._videoEl;
                    const volNum = parseFloat(slider.value);
                    video.volume = volNum;
                    const muted = volNum === 0;
                    const player = video._videoPlayerInstance as { _setMuted?: (m: boolean) => void } | null | undefined;
                    if (player && typeof player._setMuted === 'function') {
                        player._setMuted(muted);
                    } else {
                        video.muted = muted;
                    }
                    const volPct = Math.round(volNum * 100);
                    localStorage.setItem('r34_default_volume', volPct.toString());
                }
            };

            soundWrapper.onclick = (e) => e.stopPropagation();
            soundWrapper.onmousedown = (e) => e.stopPropagation();
        }

        const centerOverlay = document.createElement('div');
        centerOverlay.className = 'center-overlay';
        container.appendChild(centerOverlay);

        container.addEventListener('click', (e) => {
            const target = e.target as HTMLElement | null;
            if (
                !target ||
                target.classList.contains('fullscreen-btn') ||
                target.classList.contains('sound-toggle-btn') ||
                target.closest('.sound-toggle-btn') ||
                target.classList.contains('expand-btn') ||
                target.classList.contains('custom-video-controls') ||
                target.closest('.custom-video-controls') ||
                target.classList.contains('center-play-btn') ||
                target.closest('.center-play-btn')
            ) {
                return;
            }
            if (gallery && typeof gallery.toggleExtraInfo === 'function') {
                gallery.toggleExtraInfo(parseInt(container.dataset.idx || '', 10), container);
            }
        });

        return container;
    }

    static createSourceBlock(post: Post): HTMLDivElement {
        const sourceBlock = document.createElement('div');
        sourceBlock.className = 'media-source-block';
        sourceBlock.hidden = true;

        const rawSource = post.source ?? post.source_url ?? '';
        const sourceText = typeof rawSource === 'string' ? rawSource.trim() : String(rawSource ?? '').trim();

        const emptySourceValues = new Set(['', 'null', 'none', 'undefined', 'no source', 'нету', 'нет']);
        const isEmptySource = !sourceText || emptySourceValues.has(sourceText.toLowerCase());

        let hrefUrl = '';
        let domain = '';
        let isLink = false;

        const formatFullUrl = (url: string): string => {
            if (!url) return '';
            const trimmed = url.trim();
            if (trimmed.startsWith('//')) return 'https:' + trimmed;
            if (!/^https?:\/\//i.test(trimmed)) return 'https://' + trimmed;
            return trimmed;
        };

        if (!isEmptySource) {
            const isMediaFile = /\.(jpg|jpeg|png|gif|webp|webm|mp4|mov)$/i.test(sourceText);

            if (/^(https?:)?\/\//i.test(sourceText)) {
                isLink = true;
                hrefUrl = formatFullUrl(sourceText);
            } else if (/^www\./i.test(sourceText)) {
                isLink = true;
                hrefUrl = formatFullUrl(sourceText);
            } else if (/^[a-z0-9.-]+\.[a-z]{2,}\//i.test(sourceText)) {
                isLink = true;
                hrefUrl = formatFullUrl(sourceText);
            } else if (isMediaFile && (post.file_url || post.sample_url)) {
                isLink = true;
                hrefUrl = formatFullUrl(post.file_url || post.sample_url || '');
            } else if (!isMediaFile && /^[a-z0-9.-]+\.(com|net|org|io|jp|ru|co|ai|art|fan|space|app|dev|site|page|tv|me|cc)$/i.test(sourceText)) {
                isLink = true;
                hrefUrl = formatFullUrl(sourceText);
            }
        }

        if (isLink && hrefUrl) {
            try {
                const urlObj = new URL(hrefUrl);
                domain = urlObj.hostname.replace('www.', '');
            } catch {
                domain = 'источник';
            }
        }

        const postPageUrl = post && post.id
            ? `https://rule34.xxx/index.php?page=post&s=view&id=${encodeURIComponent(String(post.id))}`
            : '';
        const mediaFileUrl = post ? formatFullUrl(post.file_url || post.sample_url || '') : '';

        sourceBlock.innerHTML = `
            <div class="r34-source-header">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>
                Источник медиафайла
            </div>
            <div class="r34-source-row">
            ${isEmptySource ? `
                <div class="r34-source-empty-state">
                    <span class="r34-source-empty-label">Источник не указан</span>
                </div>
            ` : isLink ? `
                <div class="r34-source-link-container">
                    <a href="${escapeHtml(hrefUrl)}" target="_blank" class="r34-source-link-btn" id="src-btn-${post.id}">
                        <svg class="link-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                            <polyline points="15 3 21 3 21 9"></polyline>
                            <line x1="10" y1="14" x2="21" y2="3"></line>
                        </svg>
                        <span class="r34-source-action-label">Перейти к источнику</span>
                        <span class="r34-domain-badge">${escapeHtml(domain)}</span>
                        <span class="r34-link-arrow">↗</span>
                    </a>
                </div>
            ` : `
                <div class="r34-source-plain-text-wrapper">
                    <span class="r34-source-plain-text">${escapeHtml(sourceText)}</span>
                </div>
            `}

            ${postPageUrl ? `
                <a class="r34-source-icon-btn r34-source-post-btn" id="post-btn-${post.id}" href="${escapeHtml(postPageUrl)}" target="_blank" rel="noopener noreferrer" title="Открыть пост на rule34.xxx" aria-label="Открыть пост на rule34.xxx">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path>
                        <polyline points="14 3 14 9 20 9"></polyline>
                        <line x1="8" y1="13" x2="16" y2="13"></line>
                        <line x1="8" y1="17" x2="13" y2="17"></line>
                    </svg>
                </a>
            ` : ''}
            ${mediaFileUrl ? `
                <a class="r34-source-icon-btn r34-source-media-btn" id="file-btn-${post.id}" href="${escapeHtml(mediaFileUrl)}" target="_blank" rel="noopener noreferrer" title="Открыть файл в новой вкладке" aria-label="Открыть файл в новой вкладке">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                        <circle cx="8.5" cy="8.5" r="1.5"></circle>
                        <polyline points="21 15 16 10 5 21"></polyline>
                    </svg>
                </a>
            ` : ''}

                <button type="button" class="r34-source-icon-btn r34-source-download-btn" id="dl-btn-${post.id}" title="Скачать" aria-label="Скачать">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                        <polyline points="7 10 12 15 17 10"></polyline>
                        <line x1="12" y1="15" x2="12" y2="3"></line>
                    </svg>
                </button>
            </div>
        `;

        sourceBlock.querySelectorAll('.r34-source-post-btn, .r34-source-media-btn')
            .forEach((link) => link.addEventListener('click', (e) => e.stopPropagation()));

        const downloadBtn = sourceBlock.querySelector<HTMLButtonElement>('.r34-source-download-btn');
        if (downloadBtn) {
            downloadBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                e.preventDefault();
                if (post.file_url) {
                    downloadMedia({ id: post.id, file_url: post.file_url }, downloadBtn);
                }
            });
        }

        const btn = sourceBlock.querySelector<HTMLElement>('.r34-source-link-btn');
        if (btn && window.matchMedia?.('(hover: hover)').matches) {
            let cachedRect: DOMRect | null = null;
            let rafId = 0;
            let lastX = 0;
            let lastY = 0;

            btn.addEventListener('mouseenter', () => {
                cachedRect = btn.getBoundingClientRect();
            });
            btn.addEventListener('mouseleave', () => {
                cachedRect = null;
                if (rafId) {
                    cancelAnimationFrame(rafId);
                    rafId = 0;
                }
            });
            btn.addEventListener('mousemove', (e) => {
                if (!cachedRect) cachedRect = btn.getBoundingClientRect();
                lastX = e.clientX - cachedRect.left;
                lastY = e.clientY - cachedRect.top;
                if (!rafId) {
                    rafId = requestAnimationFrame(() => {
                        rafId = 0;
                        btn.style.setProperty('--mouse-x', `${lastX}px`);
                        btn.style.setProperty('--mouse-y', `${lastY}px`);
                    });
                }
            }, { passive: true });
        }

        return sourceBlock;
    }

    static parseRule34Date(raw: unknown): Date | null {
        if (raw == null || raw === '') return null;

        let d: Date | null = null;

        if (typeof raw === 'number') {
            if (isNaN(raw) || raw <= 0) return null;
            d = new Date(raw > 1e11 ? raw : raw * 1000);
        } else if (typeof raw === 'string') {
            const str = raw.trim();
            if (!str) return null;

            if (/^\d+$/.test(str)) {
                const num = parseInt(str, 10);
                if (isNaN(num) || num <= 0) return null;
                d = new Date(num > 1e11 ? num : num * 1000);
            } else {
                const gelbooruMatch = str.match(/^[A-Za-z]{3}\s+([A-Za-z]{3})\s+(\d{1,2})\s+(\d{2}):(\d{2}):(\d{2})\s+([+-]\d{4}|[A-Za-z]+)?\s*(\d{4})$/);
                if (gelbooruMatch) {
                    const monthMap: Record<string, number> = {
                        jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
                        jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
                    };
                    const monthStr = gelbooruMatch[1].toLowerCase();
                    const month = monthMap[monthStr];
                    const day = parseInt(gelbooruMatch[2], 10);
                    const hour = parseInt(gelbooruMatch[3], 10);
                    const min = parseInt(gelbooruMatch[4], 10);
                    const sec = parseInt(gelbooruMatch[5], 10);
                    const tzStr = gelbooruMatch[6];
                    const year = parseInt(gelbooruMatch[7], 10);

                    if (month !== undefined && !isNaN(day) && !isNaN(year)) {
                        let utcMs = Date.UTC(year, month, day, hour, min, sec);
                        if (tzStr && /^[+-]\d{4}$/.test(tzStr)) {
                            const sign = tzStr[0] === '-' ? -1 : 1;
                            const tzHours = parseInt(tzStr.slice(1, 3), 10) || 0;
                            const tzMins = parseInt(tzStr.slice(3, 5), 10) || 0;
                            const offsetMs = (tzHours * 60 + tzMins) * 60 * 1000 * sign;
                            utcMs -= offsetMs;
                        }
                        d = new Date(utcMs);
                    }
                }

                if (!d || isNaN(d.getTime())) {
                    let isoStr = str;
                    if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}/.test(str)) {
                        isoStr = str.replace(' ', 'T') + 'Z';
                    }
                    d = new Date(isoStr);
                }
            }
        }

        if (!d || isNaN(d.getTime())) return null;

        const year = d.getFullYear();
        const currentYear = new Date().getFullYear();
        if (year < 2006 || year > currentYear + 1) return null;

        return d;
    }

    static estimateDateFromId(id: string | number): Date | null {
        const idNum = parseInt(String(id), 10);
        if (!idNum || isNaN(idNum) || idNum <= 0) return null;

        const idMilestones = [
            { id: 100000, time: new Date('2009-01-01').getTime() },
            { id: 500000, time: new Date('2010-11-14').getTime() },
            { id: 750000, time: new Date('2011-06-11').getTime() },
            { id: 1000000, time: new Date('2012-05-05').getTime() },
            { id: 1500000, time: new Date('2014-02-15').getTime() },
            { id: 2000000, time: new Date('2016-03-22').getTime() },
            { id: 2500000, time: new Date('2017-09-10').getTime() },
            { id: 3000000, time: new Date('2018-12-03').getTime() },
            { id: 4000000, time: new Date('2020-08-12').getTime() },
            { id: 5000000, time: new Date('2021-08-17').getTime() },
            { id: 6000000, time: new Date('2022-04-26').getTime() },
            { id: 7000000, time: new Date('2022-11-18').getTime() },
            { id: 8000000, time: new Date('2023-05-30').getTime() },
            { id: 9000000, time: new Date('2023-11-17').getTime() },
            { id: 10000000, time: new Date('2024-04-21').getTime() },
            { id: 14000000, time: new Date('2025-07-03').getTime() },
            { id: 16000000, time: new Date('2025-12-30').getTime() },
            { id: 18000000, time: new Date('2026-07-04').getTime() },
        ];

        if (idNum <= idMilestones[0].id) return new Date(idMilestones[0].time);
        if (idNum >= idMilestones[idMilestones.length - 1].id) {
            const last = idMilestones[idMilestones.length - 1];
            const prev = idMilestones[idMilestones.length - 2];
            const rate = (last.time - prev.time) / (last.id - prev.id);
            const estTime = last.time + (idNum - last.id) * rate;
            return new Date(Math.min(estTime, Date.now()));
        }
        for (let i = 0; i < idMilestones.length - 1; i++) {
            const m1 = idMilestones[i];
            const m2 = idMilestones[i + 1];
            if (idNum >= m1.id && idNum <= m2.id) {
                const ratio = (idNum - m1.id) / (m2.id - m1.id);
                const estTime = m1.time + ratio * (m2.time - m1.time);
                return new Date(estTime);
            }
        }
        return null;
    }

    static createExtraInfo(post: Post, index: number, gallery?: CardGalleryHost | null): ExtraInfoElement {
        const tagsArr = Array.from(new Set((post.tags || '').split(' ').filter(Boolean)));
        const tagSearch = gallery && gallery.tagSearch ? gallery.tagSearch : null;
        const activeTags = tagSearch ? tagSearch.activeTags.filter(t => t.active).map(t => t.value) : [];
        const excludedTags = tagSearch ? tagSearch.activeTags.filter(t => !t.active).map(t => t.value) : [];
        const safeTags = tagsArr.filter(tag => typeof tag === 'string' && tag.trim());
        const tagsHtml = safeTags.map(tag => {
            const escapedTag = escapeHtml(tag);
            const stateClass = activeTags.includes(tag)
                ? ' active-tag'
                : (excludedTags.includes(tag) ? ' excluded-tag' : '');
            return `<span class="media-tag${stateClass}" data-tag="${escapedTag}">${escapedTag}</span>`;
        }).join('');

        const score = Number(post.score) || 0;
        const likedKey = `liked_${String(post.id)}`;
        const isLiked = localStorage.getItem(likedKey) === 'true';

        const parseDate = (v: unknown) =>
            gallery && typeof gallery.parseRule34Date === 'function'
                ? gallery.parseRule34Date(v)
                : CardComponent.parseRule34Date(v);
        const estDate = (id: string | number) =>
            gallery && typeof gallery.estimateDateFromId === 'function'
                ? gallery.estimateDateFromId(id)
                : CardComponent.estimateDateFromId(id);

        const dateObj = parseDate(post.created_at)
            || parseDate(post.created_at_date)
            || parseDate(post.date)
            || parseDate(post.created)
            || parseDate(post.timestamp)
            || estDate(post.id);

        const dateInfo = dateObj ? (() => {
            try {
                return {
                    short: dateObj.toLocaleDateString(localeTag(), { day: 'numeric', month: 'short', year: 'numeric' }),
                    full: dateObj.toLocaleString(localeTag(), { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
                };
            } catch {
                return null;
            }
        })() : null;

        const extraInfo = document.createElement('div') as ExtraInfoElement;
        extraInfo.className = 'media-extra-info';
        extraInfo.dataset.idx = String(index);
        const width = post.width != null ? String(post.width) : '?';
        const height = post.height != null ? String(post.height) : '?';
        const postId = post.id != null ? String(post.id) : '?';
        extraInfo.innerHTML = `
            <div class="media-meta">
                <div class="media-dimensions">
                    <span>${escapeHtml(width)}×${escapeHtml(height)}</span>
                    <span class="media-id-badge" data-id="${escapeHtml(postId)}" title="Нажмите, чтобы скопировать ID">ID: ${escapeHtml(postId)}</span>
                    ${dateInfo ? `<span class="media-date-badge" title="Опубликовано: ${escapeHtml(dateInfo.full)}">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
                        ${escapeHtml(dateInfo.short)}
                    </span>` : ''}
                </div>
                <div class="media-likes" data-post-id="${escapeHtml(postId)}">
                    <button class="like-btn ${isLiked ? 'liked' : ''}" 
                            data-post-id="${escapeHtml(postId)}" 
                            title="${escapeHtml(isLiked ? 'Удалить лайк' : 'Поставить лайк')}">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
                    </button>
                    <span class="like-count">${escapeHtml(String(score))}</span>
                </div>
            </div>
            
            <div class="media-authors-group">
                <div class="media-group-title media-group-title--authors">
                    <span class="media-group-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg></span> Автор:
                </div>
                <div class="media-authors-list"></div>
            </div>

            <div class="media-characters-group">
                <div class="media-group-title media-group-title--characters">
                    <span class="media-group-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg></span> Персонаж:
                </div>
                <div class="media-characters-list"></div>
            </div>

            <div class="media-tags-group">
                <div class="media-tags-title">Теги:</div>
                <div class="media-tags-list">${tagsHtml}</div>
            </div>
        `;
        extraInfo.hidden = true;
        CardComponent.applyTagCollapse(extraInfo);

        const likeBtn = extraInfo.querySelector<HTMLButtonElement>('.like-btn');
        if (likeBtn) {
            likeBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (gallery && typeof gallery.toggleLike === 'function') {
                    gallery.toggleLike(post.id, likeBtn);
                }
            });
        }

        const idBadge = extraInfo.querySelector<HTMLElement>('.media-id-badge');
        if (idBadge) {
            idBadge.addEventListener('click', (e) => {
                e.stopPropagation();
                const id = idBadge.dataset.id;
                if (id && id !== '?') {
                    const copyToClipboard = (text: string): Promise<void> => {
                        try {
                            const bridge = window.R34Clipboard;
                            if (bridge && typeof bridge.copyText === 'function' && bridge.copyText(String(text))) {
                                return Promise.resolve();
                            }
                        } catch {
                            // Ignore bridge errors
                        }
                        if (navigator.clipboard && navigator.clipboard.writeText) {
                            return navigator.clipboard.writeText(text);
                        }
                        const textarea = document.createElement('textarea');
                        textarea.value = text;
                        textarea.style.position = 'fixed';
                        textarea.style.opacity = '0';
                        document.body.appendChild(textarea);
                        textarea.select();
                        try {
                            document.execCommand('copy');
                            return Promise.resolve();
                        } catch (err) {
                            return Promise.reject(err);
                        } finally {
                            document.body.removeChild(textarea);
                        }
                    };

                    copyToClipboard(id).then(() => {
                        const originalText = idBadge.textContent;
                        idBadge.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg> Скопировано!';
                        idBadge.style.background = 'rgba(52, 227, 154, 0.15)';
                        idBadge.style.color = '#34e39a';
                        idBadge.style.borderColor = 'rgba(52, 227, 154, 0.25)';
                        setTimeout(() => {
                            idBadge.textContent = originalText;
                            idBadge.style.background = 'rgba(var(--accent-rgb, 167, 139, 250), 0.12)';
                            idBadge.style.color = 'var(--accent, #a78bfa)';
                            idBadge.style.borderColor = 'rgba(var(--accent-rgb, 167, 139, 250), 0.2)';
                        }, 1500);
                    }).catch(err => {
                        console.error('Failed to copy ID:', err);
                    });
                }
            });
        }

        extraInfo.querySelectorAll<HTMLElement>('.media-tag').forEach(el => {
            const tag = el.dataset.tag || '';

            const handleExclude = () => {
                if (tagSearch) {
                    const existing = tagSearch.activeTags.find(t => t.value === tag);
                    if (!existing || existing.active) {
                        tagSearch.activeTags = tagSearch.activeTags.filter(t => t.value !== tag);
                        tagSearch.activeTags.push({ value: tag, active: false });
                    }
                    if (gallery && gallery.addExcludedTag) gallery.addExcludedTag(tag);
                    tagSearch.updateActiveTagsDisplay();

                    document.querySelectorAll<HTMLElement>(`.media-tag[data-tag="${CSS.escape(tag)}"]`).forEach(tagEl => {
                        tagEl.style.textDecoration = '';
                        tagEl.style.opacity = '';
                        tagEl.classList.remove('active-tag');
                        tagEl.classList.add('excluded-tag');
                    });
                }
            };

            el.oncontextmenu = (e) => {
                e.preventDefault();
                e.stopPropagation();
                handleExclude();
            };

            el.onclick = (e) => {
                e.stopPropagation();
                if (e.altKey) {
                    e.preventDefault();
                    handleExclude();
                    return;
                }
                if (tagSearch) {
                    const existing = tagSearch.activeTags.find(t => t.value === tag);
                    let becameActive = false;
                    if (existing && existing.active) {
                        tagSearch.activeTags = tagSearch.activeTags.filter(t => t.value !== tag);
                    } else {
                        tagSearch.activeTags = tagSearch.activeTags.filter(t => t.value !== tag);
                        tagSearch.activeTags.push({ value: tag, active: true });
                        becameActive = true;
                    }

                    document.querySelectorAll<HTMLElement>(`.media-tag[data-tag="${CSS.escape(tag)}"]`).forEach(tagEl => {
                        tagEl.style.textDecoration = '';
                        tagEl.style.opacity = '';
                        tagEl.classList.remove('excluded-tag');
                        if (becameActive) {
                            tagEl.classList.add('active-tag');
                        } else {
                            tagEl.classList.remove('active-tag');
                        }
                    });

                    tagSearch.updateActiveTagsDisplay();
                }
            };
        });
        return extraInfo;
    }

    static recategorizeTags(infoEl: HTMLElement, typesMap: Record<string, string | number>): void {
        const authorsListEl = infoEl.querySelector<HTMLElement>('.media-authors-list');
        const charactersListEl = infoEl.querySelector<HTMLElement>('.media-characters-list');
        const authorsGroup = infoEl.querySelector<HTMLElement>('.media-authors-group');
        const charactersGroup = infoEl.querySelector<HTMLElement>('.media-characters-group');
        const tagsTitleEl = infoEl.querySelector<HTMLElement>('.media-tags-title');
        const tagsListEl = infoEl.querySelector<HTMLElement>('.media-tags-list');

        if (!tagsListEl) return;

        if (authorsListEl) authorsListEl.innerHTML = '';
        if (charactersListEl) charactersListEl.innerHTML = '';

        const tagElements = Array.from(tagsListEl.querySelectorAll<HTMLElement>('.media-tag'));

        let hasAuthors = false;
        let hasCharacters = false;
        let hasOthers = false;

        const isAuthorType = (type: string | number) => {
            const normalized = String(type || '0').toLowerCase();
            return normalized === '1' || normalized === 'artist' || normalized === 'creator' || normalized === 'author' || normalized === '5';
        };

        const isCharacterType = (type: string | number) => {
            const normalized = String(type || '0').toLowerCase();
            return normalized === '4' || normalized === 'character' || normalized === 'char';
        };

        tagElements.forEach(el => {
            const tag = el.dataset.tag || '';
            const type = typesMap[tag] ?? '0';

            if (isAuthorType(type)) {
                if (authorsListEl) {
                    authorsListEl.appendChild(el);
                    hasAuthors = true;
                }
            } else if (isCharacterType(type)) {
                if (charactersListEl) {
                    charactersListEl.appendChild(el);
                    hasCharacters = true;
                }
            } else {
                hasOthers = true;
            }
        });

        if (authorsGroup) {
            authorsGroup.style.display = 'block';
            authorsGroup.classList.toggle('media-group-empty', !hasAuthors);
            if (!hasAuthors && authorsListEl) {
                const span = document.createElement('span');
                span.style.color = 'rgba(255,255,255,0.4)';
                span.style.fontSize = '0.85rem';
                span.style.fontStyle = 'italic';
                span.textContent = '(нету)';
                authorsListEl.appendChild(span);
            }
        }
        if (charactersGroup) {
            charactersGroup.style.display = 'block';
            charactersGroup.classList.toggle('media-group-empty', !hasCharacters);
            if (!hasCharacters && charactersListEl) {
                const span = document.createElement('span');
                span.style.color = 'rgba(255,255,255,0.4)';
                span.style.fontSize = '0.85rem';
                span.style.fontStyle = 'italic';
                span.textContent = '(нету)';
                charactersListEl.appendChild(span);
            }
        }
        if (hasOthers && tagsTitleEl) {
            tagsTitleEl.style.display = 'block';
            const othersCount = tagsListEl.querySelectorAll('.media-tag').length;
            tagsTitleEl.textContent = othersCount ? `Теги: ${othersCount}` : 'Теги:';
        }
        CardComponent.applyTagCollapse(infoEl);
    }

    static applyTagCollapse(infoEl: HTMLElement | null, visibleLimit = 14, minTotalToCollapse = 18): void {
        if (!infoEl) return;
        const tagsListEl = infoEl.querySelector<HTMLElement>('.media-tags-list');
        if (!tagsListEl) return;

        const existingBtn = tagsListEl.parentElement?.querySelector('.media-tags-toggle-btn');
        if (existingBtn) existingBtn.remove();

        const tagEls = Array.from(tagsListEl.querySelectorAll<HTMLElement>('.media-tag'));
        tagEls.forEach(el => el.classList.remove('media-tag--collapsed'));

        if (tagEls.length <= minTotalToCollapse) {
            tagsListEl.classList.remove('is-tags-collapsed');
            return;
        }

        let kept = 0;
        const hiddenTags: HTMLElement[] = [];
        for (const el of tagEls) {
            if (el.classList.contains('active-tag')) {
                continue;
            }
            if (kept < visibleLimit) {
                kept += 1;
            } else {
                hiddenTags.push(el);
            }
        }

        if (hiddenTags.length < 4) {
            tagsListEl.classList.remove('is-tags-collapsed');
            return;
        }

        hiddenTags.forEach(el => el.classList.add('media-tag--collapsed'));
        const isExpanded = tagsListEl.dataset.tagsExpanded === 'true';
        tagsListEl.classList.toggle('is-tags-collapsed', !isExpanded);

        const hiddenCount = hiddenTags.length;
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = `media-tags-toggle-btn${isExpanded ? ' is-expanded' : ''}`;
        toggleBtn.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');

        const updateLabel = (expanded: boolean) => {
            const label = expanded ? 'Свернуть' : `Показать все теги (+${hiddenCount})`;
            toggleBtn.innerHTML = `
                <span class="media-tags-toggle-label">${label}</span>
                <svg class="media-tags-toggle-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
            `;
        };
        updateLabel(isExpanded);

        toggleBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const nextExpanded = tagsListEl.classList.contains('is-tags-collapsed');
            tagsListEl.dataset.tagsExpanded = nextExpanded ? 'true' : 'false';
            tagsListEl.classList.toggle('is-tags-collapsed', !nextExpanded);
            toggleBtn.classList.toggle('is-expanded', nextExpanded);
            toggleBtn.setAttribute('aria-expanded', nextExpanded ? 'true' : 'false');
            updateLabel(nextExpanded);
        });

        tagsListEl.after(toggleBtn);
    }
}
