/**
 * Уровень качества новогодних эффектов и FPS-сторож (авто-понижение).
 * Чистые функции без доступа к DOM — покрыты tests/festive.test.ts.
 */
import type { FestiveQuality, FestiveQualityChoice } from './festiveSettings';

export interface FestiveQualityEnv {
    choice: FestiveQualityChoice;
    downgrade: FestiveQuality | null;
    prefersReducedMotion: boolean;
    reducedMotionSetting: boolean;
    lowPowerMode: boolean;
    isAndroid: boolean;
    deviceMemory: number | null;
    hardwareConcurrency: number | null;
    mobileColumns: number;
    isMobileViewport: boolean;
    saveData: boolean;
}

const QUALITY_RANK: Record<FestiveQuality, number> = { full: 2, lite: 1, static: 0 };

function lowerQuality(a: FestiveQuality, b: FestiveQuality): FestiveQuality {
    return QUALITY_RANK[a] <= QUALITY_RANK[b] ? a : b;
}

/** Первое совпадение сверху вниз решает; авто-понижение может только ухудшить «Авто». */
export function resolveFestiveQuality(env: FestiveQualityEnv): FestiveQuality {
    if (env.choice !== 'auto') return env.choice;
    if (env.prefersReducedMotion || env.reducedMotionSetting || env.lowPowerMode) return 'static';

    let quality: FestiveQuality = 'full';
    const weakAndroid =
        env.isAndroid &&
        ((env.deviceMemory !== null && env.deviceMemory <= 4) ||
            (env.hardwareConcurrency !== null && env.hardwareConcurrency <= 4));
    if (weakAndroid || env.saveData || (env.isMobileViewport && env.mobileColumns >= 2)) {
        quality = 'lite';
    }
    return env.downgrade ? lowerQuality(quality, env.downgrade) : quality;
}

export interface FestiveQualityLimits {
    snowDesktop: number;
    snowMobile: number;
    fps: number;
    maxDpr: number;
    walkersDesktop: number;
    walkersMobile: number;
    activities: boolean;
}

export const QUALITY_LIMITS: Record<FestiveQuality, FestiveQualityLimits> = {
    full: { snowDesktop: 90, snowMobile: 45, fps: 60, maxDpr: 1.5, walkersDesktop: 3, walkersMobile: 2, activities: true },
    lite: { snowDesktop: 25, snowMobile: 25, fps: 30, maxDpr: 1, walkersDesktop: 1, walkersMobile: 1, activities: false },
    static: { snowDesktop: 0, snowMobile: 0, fps: 0, maxDpr: 1, walkersDesktop: 2, walkersMobile: 1, activities: false },
};

const GUARD_WINDOW_MS = 1300;
const GUARD_WINDOWS = 3;
const GUARD_LIMIT_MS: Record<FestiveQuality, number> = { full: 22, lite: 30, static: Infinity };

/**
 * Меряет среднее время кадра окнами по ~1.3 с. Три плохих окна подряд —
 * сигнал понизить качество. После трёх окон сторож засыпает до reset().
 */
export class FestiveFpsGuard {
    private elapsed = 0;
    private frames = 0;
    private badWindows = 0;
    private windows = 0;

    constructor(private quality: FestiveQuality) {}

    reset(quality: FestiveQuality = this.quality): void {
        this.quality = quality;
        this.elapsed = 0;
        this.frames = 0;
        this.badWindows = 0;
        this.windows = 0;
    }

    /** Возвращает новый уровень, если пора понижать, иначе null. */
    sample(frameMs: number): FestiveQuality | null {
        if (this.quality === 'static' || this.windows >= GUARD_WINDOWS) return null;
        // Одиночные провалы (переключение вкладки, GC) не считаем кадрами.
        if (frameMs <= 0 || frameMs > 250) return null;
        this.elapsed += frameMs;
        this.frames += 1;
        if (this.elapsed < GUARD_WINDOW_MS) return null;

        const average = this.elapsed / this.frames;
        this.elapsed = 0;
        this.frames = 0;
        this.windows += 1;
        if (average > GUARD_LIMIT_MS[this.quality]) this.badWindows += 1;
        if (this.windows < GUARD_WINDOWS || this.badWindows < GUARD_WINDOWS) return null;
        return this.quality === 'full' ? 'lite' : 'static';
    }
}
