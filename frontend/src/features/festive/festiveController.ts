/**
 * Основной (ленивый) модуль праздника: флаги на <html>, снег, человечки,
 * единый тик, паузы и очистка. Всё декоративное — pointer-events: none.
 */
import '../../styles/features/festive/festive.css';
import { isSafeScreenActive } from '../../shared/state/safeScreenState';
import { t } from '../../shared/i18n/i18n';
import { showToast } from '../../shared/utils/toast';
import { isNewYearMoment, newYearShownKey } from './festiveDates';
import { FestiveFpsGuard, QUALITY_LIMITS, resolveFestiveQuality } from './festiveQuality';
import {
    FESTIVE_CHANGED_EVENT,
    FESTIVE_DOWNGRADE_KEY,
    FESTIVE_PARTS,
    readFestiveSettings,
    writeFestiveKey,
    type FestiveQuality,
    type FestiveSettings,
} from './festiveSettings';
import { FestiveTicker } from './festiveTicker';
import { SnowLayer } from './snowLayer';
import { WalkerLayer } from './walkers/walkerLayer';

const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
const MOBILE_WIDTH = 900;

interface FestiveRuntime {
    abort: AbortController;
    ticker: FestiveTicker;
    guard: FestiveFpsGuard;
    snow: SnowLayer;
    walkers: WalkerLayer | null;
    observer: MutationObserver;
    tinsel: HTMLElement | null;
    quality: FestiveQuality;
    settings: FestiveSettings;
    timers: number[];
    konamiIndex: number;
    gamesCssLoaded: boolean;
    paused: boolean | null;
}

let runtime: FestiveRuntime | null = null;

function storageFlag(key: string): boolean {
    try {
        return localStorage.getItem(key) === 'true';
    } catch {
        return false;
    }
}

function detectQuality(settings: FestiveSettings): FestiveQuality {
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    let columns = 1;
    try {
        columns = parseInt(localStorage.getItem('r34_gallery_cols') || '1', 10) || 1;
    } catch {
        columns = 1;
    }
    return resolveFestiveQuality({
        choice: settings.quality,
        downgrade: settings.downgrade,
        prefersReducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        reducedMotionSetting: storageFlag('r34_reduced_motion'),
        lowPowerMode: storageFlag('r34_low_power_mode') || document.body.classList.contains('r34-low-power-mode'),
        isAndroid: document.documentElement.dataset.platform === 'android' || /Android/i.test(navigator.userAgent),
        deviceMemory: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
        hardwareConcurrency: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null,
        mobileColumns: columns,
        isMobileViewport: window.innerWidth < MOBILE_WIDTH,
        saveData: Boolean(nav.connection?.saveData) || storageFlag('r34_save_data'),
    });
}

function shouldPause(): boolean {
    return (
        document.visibilityState === 'hidden' ||
        document.body.classList.contains('modal-open') ||
        Boolean(document.querySelector('.media-fullscreen-container, .safe-screen-overlay, .game-overlay.open, .puzzle-overlay')) ||
        isSafeScreenActive()
    );
}

function checkMidnight(rt: FestiveRuntime): void {
    const now = new Date();
    if (!rt.settings.parts.eggs || rt.quality === 'static' || !isNewYearMoment(now)) return;
    const key = newYearShownKey(now);
    if (storageFlag(key)) return;
    writeFestiveKey(key, 'true');
    showToast(t('С Новым годом!'), 'success');
    const volleys = rt.quality === 'full' ? 7 : 1;
    for (let i = 0; i < volleys; i += 1) {
        rt.timers.push(
            window.setTimeout(() => {
                rt.snow.burst(window.innerWidth * (0.2 + Math.random() * 0.6), 60 + Math.random() * 120);
            }, i * 900),
        );
    }
}

/** Мишура и подвески у верхнего края страницы: один узел под контентом (z-index: -1). */
function syncTinsel(rt: FestiveRuntime): void {
    if (!rt.settings.parts.lights) {
        rt.tinsel?.remove();
        rt.tinsel = null;
        return;
    }
    if (rt.tinsel) return;
    rt.tinsel = document.createElement('div');
    rt.tinsel.className = 'festive-tinsel';
    rt.tinsel.setAttribute('aria-hidden', 'true');
    document.body.prepend(rt.tinsel);
}

function syncPause(rt: FestiveRuntime): void {
    const paused = shouldPause();
    document.documentElement.toggleAttribute('data-festive-paused', paused);
    if (paused && !rt.gamesCssLoaded && rt.settings.parts.games) {
        rt.gamesCssLoaded = true;
        void import('./festiveGamesStyles').catch(() => {
            rt.gamesCssLoaded = false;
        });
    }
    if (paused === rt.paused) return;
    rt.paused = paused;
    if (paused) {
        rt.snow.clear();
        rt.walkers?.clear();
    }
    rt.ticker.setPaused(paused || rt.quality === 'static');
    if (!paused) {
        rt.guard.reset(rt.quality);
        if (rt.quality === 'static') {
            rt.snow.redrawStatic();
            rt.walkers?.refreshStatic();
        }
    }
}

function applySettings(rt: FestiveRuntime): void {
    rt.settings = readFestiveSettings();
    rt.quality = detectQuality(rt.settings);
    const root = document.documentElement;
    root.dataset.festive = 'on';
    root.dataset.festiveQuality = rt.quality;
    for (const part of FESTIVE_PARTS) {
        const name = `data-festive-${part}`;
        if (rt.settings.parts[part]) root.removeAttribute(name);
        else root.setAttribute(name, 'off');
    }

    rt.ticker.setFps(QUALITY_LIMITS[rt.quality].fps);
    rt.guard.reset(rt.quality);
    rt.snow.configure(rt.quality, rt.settings.parts.snow);
    if (rt.settings.parts.walkers) {
        rt.walkers ??= new WalkerLayer();
        rt.walkers.configure(rt.quality, rt.settings.parts.eggs);
    } else {
        rt.walkers?.destroy();
        rt.walkers = null;
    }
    syncTinsel(rt);
    rt.paused = null;
    syncPause(rt);
}

function downgrade(rt: FestiveRuntime, next: FestiveQuality): void {
    writeFestiveKey(FESTIVE_DOWNGRADE_KEY, next);
    showToast(t('Новогодние эффекты упрощены для плавности'), 'info');
    applySettings(rt);
}

function handleKey(rt: FestiveRuntime, event: KeyboardEvent): void {
    rt.walkers?.notifyInput();
    if (!rt.settings.parts.eggs) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    rt.konamiIndex = key === KONAMI[rt.konamiIndex] ? rt.konamiIndex + 1 : key === KONAMI[0] ? 1 : 0;
    if (rt.konamiIndex === KONAMI.length) {
        rt.konamiIndex = 0;
        if (rt.snow.startBlizzard(12_000)) {
            showToast(t('Метель накрыла галерею!'), 'info');
        }
    }
}

export function startFestive(): void {
    if (runtime) {
        applySettings(runtime);
        return;
    }
    const abort = new AbortController();
    const { signal } = abort;
    const settings = readFestiveSettings();
    const rt: FestiveRuntime = {
        abort,
        ticker: new FestiveTicker((frameMs) => {
            const next = rt.guard.sample(frameMs);
            if (next && rt.settings.quality === 'auto') downgrade(rt, next);
        }),
        guard: new FestiveFpsGuard('full'),
        snow: new SnowLayer(),
        walkers: null,
        observer: new MutationObserver(() => syncPause(rt)),
        tinsel: null,
        quality: 'full',
        settings,
        timers: [],
        konamiIndex: 0,
        gamesCssLoaded: false,
        paused: null,
    };
    runtime = rt;

    rt.ticker.add((dt) => {
        rt.snow.tick(dt);
        rt.walkers?.tick(dt);
    });
    // Только прямые дети body и его class: открытие модалок, игр и полноэкранного просмотра.
    rt.observer.observe(document.body, { attributes: true, attributeFilter: ['class'], childList: true });

    let resizeTimer = 0;
    window.addEventListener(
        'resize',
        () => {
            window.clearTimeout(resizeTimer);
            resizeTimer = window.setTimeout(() => {
                if (detectQuality(readFestiveSettings()) !== rt.quality) {
                    applySettings(rt);
                } else {
                    rt.snow.resize();
                    rt.walkers?.resize();
                }
            }, 150);
        },
        { signal },
    );
    let scrollFrame = 0;
    window.addEventListener(
        'scroll',
        () => {
            rt.walkers?.notifyScroll();
            if (rt.quality !== 'static' || scrollFrame) return;
            scrollFrame = window.requestAnimationFrame(() => {
                scrollFrame = 0;
                if (!rt.paused) rt.snow.redrawStatic();
            });
        },
        { signal, passive: true },
    );
    document.addEventListener('visibilitychange', () => syncPause(rt), { signal });
    document.addEventListener('keydown', (event) => handleKey(rt, event), { signal });
    document.addEventListener(
        'click',
        (event) => {
            rt.walkers?.notifyInput();
            const target = event.target;
            if (rt.walkers?.poke(event.clientX, event.clientY)) {
                rt.snow.burst(event.clientX, event.clientY, 18, '#f4f8ff');
                showToast(t('Ой, нос-морковка упал!'), 'info');
                return;
            }
            if (rt.settings.parts.eggs && target instanceof Element && target.closest('h1')) {
                if (rt.snow.shakeOff()) showToast(t('Снег стряхнут!'), 'info');
                return;
            }
            if (
                rt.settings.parts.eggs &&
                rt.quality !== 'static' &&
                event.clientY < 165 &&
                (target === document.body || target === document.documentElement)
            ) {
                rt.snow.burst(event.clientX, event.clientY, 26);
            }
        },
        { signal },
    );
    document.addEventListener(FESTIVE_CHANGED_EVENT, () => runtime && applySettings(runtime), { signal });
    signal.addEventListener('abort', () => {
        window.clearTimeout(resizeTimer);
        window.cancelAnimationFrame(scrollFrame);
    });

    rt.timers.push(
        window.setInterval(() => {
            checkMidnight(rt);
            // «Низкая мощность» и число колонок могли измениться в настройках.
            if (detectQuality(readFestiveSettings()) !== rt.quality) applySettings(rt);
        }, 20_000),
    );

    applySettings(rt);
    checkMidnight(rt);
}

export function stopFestive(): void {
    const rt = runtime;
    if (!rt) return;
    runtime = null;
    rt.abort.abort();
    rt.observer.disconnect();
    rt.timers.forEach((id) => {
        window.clearTimeout(id);
        window.clearInterval(id);
    });
    rt.ticker.destroy();
    rt.snow.destroy();
    rt.walkers?.destroy();
    rt.tinsel?.remove();
    const root = document.documentElement;
    ['data-festive', 'data-festive-quality', 'data-festive-paused', 'data-festive-blizzard'].forEach((name) =>
        root.removeAttribute(name),
    );
    FESTIVE_PARTS.forEach((part) => root.removeAttribute(`data-festive-${part}`));
}
