import { t as i18n, getLanguage } from '../../shared/i18n/i18n';
import { IS_WEB } from '../../shared/runtime';
import type { DevGalleryLike, DevGalleryPost, NetState, SelfTestVerdict } from './devPanelTypes';

/** Видео ли пост: нужно и самопроверке, и глубокому тесту. */
export const isVideoPost = (post?: DevGalleryPost | null): boolean => {
    const ext = (String((post && post.file_url) || '').split('.').pop() || '').toLowerCase();
    return ext === 'mp4' || ext === 'webm' || ext === 'mov';
};

export interface SelfTestContext {
    getGallery: () => DevGalleryLike | null;
    readonly net: NetState;
    readonly errors: string[];
    readonly errorCount: number;
    probe: (
        url: string,
        validate: (response: Response, data: unknown, text: string) => SelfTestVerdict,
        options?: { credentials?: RequestCredentials }
    ) => Promise<{ ok: boolean; detail: string }>;
    readonly el: HTMLElement | null;
}

export function _selfTestChecks(
    context: SelfTestContext,
    netBefore: number
): Array<[string, () => SelfTestVerdict | Promise<SelfTestVerdict>]> {
        const cards = (): HTMLElement[] => {
            const gallery = context.getGallery();
            return gallery && gallery.resultsDiv
                ? Array.from(gallery.resultsDiv.querySelectorAll<HTMLElement>('.media-container'))
                : [];
        };

        return [
            [
                'Галерея инициализирована',
                () => {
                    const gallery = context.getGallery();
                    if (!gallery) return { ok: false, detail: 'gallery = undefined' };
                    const ok =
                        typeof gallery.renderGallery === 'function' && typeof gallery.createCard === 'function';
                    return { ok, detail: ok ? gallery.constructor.name : 'renderGallery() = undefined' };
                }
            ],
            [
                'Лента в DOM',
                () => {
                    const gallery = context.getGallery();
                    const box = gallery && gallery.resultsDiv;
                    if (!box) return { ok: false, detail: '#results = null' };
                    const rect = box.getBoundingClientRect();
                    return {
                        ok: rect.width > 0 && rect.height > 0,
                        detail: `${Math.round(rect.width)}×${Math.round(rect.height)}`
                    };
                }
            ],
            [
                'Карточки отрисованы',
                () => {
                    const count = cards().length;
                    return { ok: count > 0, detail: String(count) };
                }
            ],
            [
                'Картинки загрузились',
                () => {
                    const images = cards()
                        .flatMap((card) => Array.from(card.querySelectorAll('img')))
                        .filter((img) => Boolean(img.currentSrc || img.getAttribute('src')));
                    if (images.length === 0) return { skipped: true, detail: '0 hydrated' };
                    const broken = images.filter((img) => img.complete && img.naturalWidth === 0).length;
                    const loading = images.filter((img) => !img.complete).length;
                    return {
                        ok: broken === 0,
                        detail: `${broken}/${images.length}${loading ? ` · ${loading}…` : ''}`
                    };
                }
            ],
            [
                'Видео без ошибок',
                () => {
                    const videos = cards().flatMap((card) => Array.from(card.querySelectorAll('video')));
                    if (videos.length === 0) {
                        const posts = (context.getGallery() && context.getGallery()!.currentPosts) || [];
                        const videoPosts = posts.filter((post) => isVideoPost(post)).length;
                        if (videoPosts === 0) return { ok: true, detail: '0/0' };
                        return { skipped: true, detail: `${videoPosts} posts · 0 hydrated` };
                    }
                    const failed = videos.filter((video) => Boolean(video.error)).length;
                    return { ok: failed === 0, detail: `${failed}/${videos.length}` };
                }
            ],
            [
                'API /api/app-language',
                () =>
                    context.probe('/api/app-language', (response, data) => {
                        const obj = data as { lang?: string; error?: string } | null;
                        return {
                            ok: response.ok && Boolean(obj && typeof obj.lang === 'string'),
                            detail: obj && obj.lang ? obj.lang : (obj && obj.error) || null
                        };
                    })
            ],
            [
                'API /api/settings',
                () =>
                    context.probe('/api/settings', (response, data) => {
                        const obj = data as { ok?: boolean; settings?: unknown; error?: string } | null;
                        return {
                            ok: response.ok && Boolean(obj && obj.ok === true && obj.settings),
                            detail: obj && obj.ok === true ? null : (obj && obj.error) || null
                        };
                    })
            ],
            [
                'Сессия',
                () => {
                    if (IS_WEB) return { ok: true, detail: 'ключи хранятся в браузере' };
                    return context.probe('/api/settings', (response, data) => {
                        const obj = data as { ok?: boolean; error?: string } | null;
                        return {
                            ok: response.ok && Boolean(obj && obj.ok === true),
                            detail: response.ok ? 'cookie принята' : (obj && obj.error) || null
                        };
                    });
                }
            ],
            [
                'API закрыт без сессии',
                async () => {
                    if (IS_WEB) return { ok: true, detail: 'проверка cookie не применяется в веб-режиме' };
                    return context.probe(
                        '/api/settings',
                        (response, data) => {
                            const obj = data as { error?: string } | null;
                            return {
                                ok: response.status === 401,
                                detail:
                                    response.status === 401
                                        ? (obj && obj.error) || null
                                        : 'защита не сработала'
                            };
                        },
                        { credentials: 'omit' }
                    );
                }
            ],
            [
                'Прокси и allowlist',
                async () => {
                    if (IS_WEB) return { ok: true, detail: 'прямые HTTPS-запросы к Rule34 API' };
                    const missing = await context.probe('/proxy', (response) => ({
                        ok: response.status === 400,
                        detail: 'no url'
                    }));
                    const foreign = await context.probe('/proxy?url=https%3A%2F%2Fexample.com%2Fx.png', (response) => ({
                        ok: response.status === 400,
                        detail: 'foreign host'
                    }));
                    return {
                        ok: missing.ok && foreign.ok,
                        detail: `${missing.detail} · ${foreign.detail}`
                    };
                }
            ],
            [
                'localStorage: запись',
                () => {
                    const key = 'r34_dev_probe';
                    localStorage.setItem(key, '1');
                    const value = localStorage.getItem(key);
                    localStorage.removeItem(key);
                    return { ok: value === '1', detail: value === '1' ? '' : `getItem → ${value}` };
                }
            ],
            [
                'Переводы i18n',
                () => {
                    if (typeof i18n !== 'function') {
                        return { ok: false, detail: 'i18n.t = undefined' };
                    }
                    const lang = typeof getLanguage === 'function' ? getLanguage() : null;
                    return { ok: true, detail: String(lang || '—') };
                }
            ],
            [
                'Стили применены',
                () => {
                    const el = context.el;
                    if (!el) return { ok: false, detail: 'el = null' };
                    const style = getComputedStyle(el);
                    const ok = style.position === 'fixed' && style.zIndex === '900000';
                    return { ok, detail: `${style.position} · z${style.zIndex}` };
                }
            ],
            [
                'Наблюдатель предзагрузки',
                () => {
                    const gallery = context.getGallery();
                    if (!gallery) return { ok: false, detail: 'gallery = undefined' };
                    const mode = gallery.preloadMode || '—';
                    const margin =
                        typeof gallery.getObserverRootMargin === 'function' ? gallery.getObserverRootMargin() : '';
                    const count = cards().length;
                    const ok = count === 0 || Boolean(gallery.observer);
                    return { ok, detail: `${mode} · ${margin || '—'} · ${count}` };
                }
            ],
            [
                'Счётчик сети',
                () => {
                    const delta = context.net.count + context.net.probes - netBefore;
                    return { ok: delta > 0, detail: `+${delta}` };
                }
            ],
            [
                'Ошибки JS',
                () => {
                    const last = context.errors[context.errors.length - 1] || '';
                    return {
                        ok: context.errorCount === 0,
                        detail: context.errorCount ? `${context.errorCount} · ${last}` : '0'
                    };
                }
            ]
        ];
}

export function _waitForMedia(container: HTMLElement, timeout: number): Promise<void> {
        const started = performance.now();
        const pending = () =>
            Array.from(container.querySelectorAll<HTMLImageElement | HTMLVideoElement>('img, video')).filter((media) => {
                if (media.tagName === 'VIDEO') {
                    const video = media as HTMLVideoElement;
                    return !video.error && video.readyState < 1;
                }
                const img = media as HTMLImageElement;
                return Boolean(img.currentSrc || img.getAttribute('src')) && !img.complete;
            });
        return new Promise((resolve) => {
            const tick = (): void => {
                if (!pending().length || performance.now() - started >= timeout) {
                    resolve();
                    return;
                }
                setTimeout(tick, 150);
            };
            tick();
        });
}
