/**
 * Снег и салют на одном <canvas> под лентой (z-index: -1, pointer-events: none).
 * Карточки рисуются выше, поэтому снег виден только в промежутках и по полям.
 */
import { QUALITY_LIMITS } from './festiveQuality';
import type { FestiveQuality } from './festiveSettings';
import { advancePackDepth, collectPackRects, drawSnowPack, type PackRect } from './snowPack';

interface Flake {
    x: number;
    y: number;
    size: number;
    speed: number;
    drift: number;
    phase: number;
    alpha: number;
}

interface Spark {
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    ttl: number;
    size: number;
    color: string;
}

const FLAKE_SIZES = [1.8, 2.5, 3.3, 4.6];
const FLAKE_ALPHA_BY_TIER = [0.42, 0.58, 0.72, 0.84];
const FLAKE_SPEED_BY_TIER = [14, 20, 28, 36];
const SPARK_COLORS = ['#e5484d', '#30a46c', '#f5c451', '#b8e3ff', '#ffffff'];
const STATIC_FLAKES = 10;
const MOBILE_WIDTH = 900;
const PACK_REFRESH_MS = 250;
const INITIAL_PACK_DEPTH = 0.28;
const SNOW_WHITE = '#f4f8ff';
const BLIZZARD_ATTR = 'data-festive-blizzard';

function makeSoftFlakeSprite(radius: number): HTMLCanvasElement {
    const dim = Math.ceil(radius * 2 + 2);
    const sprite = document.createElement('canvas');
    sprite.width = dim;
    sprite.height = dim;
    const ctx = sprite.getContext('2d');
    if (ctx) {
        const c = dim / 2;
        const grad = ctx.createRadialGradient(c, c, 0, c, c, radius);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
        grad.addColorStop(0.42, 'rgba(232, 244, 255, 0.78)');
        grad.addColorStop(1, 'rgba(184, 227, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(c, c, radius, 0, Math.PI * 2);
        ctx.fill();
    }
    return sprite;
}

/** Кристалл 6-лучевой снежинки для самого крупного плана — рисуется один раз. */
function makeCrystalFlakeSprite(radius: number): HTMLCanvasElement {
    const dim = Math.ceil(radius * 2 + 4);
    const sprite = document.createElement('canvas');
    sprite.width = dim;
    sprite.height = dim;
    const ctx = sprite.getContext('2d');
    if (ctx) {
        const c = dim / 2;
        const grad = ctx.createRadialGradient(c, c, 0, c, c, radius);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.8)');
        grad.addColorStop(0.55, 'rgba(184, 227, 255, 0.22)');
        grad.addColorStop(1, 'rgba(184, 227, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(c, c, radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(244, 249, 255, 0.92)';
        ctx.lineWidth = 1.1;
        ctx.lineCap = 'round';
        const arm = radius * 0.86;
        for (let i = 0; i < 6; i += 1) {
            const angle = (Math.PI * i) / 3;
            const dx = Math.cos(angle);
            const dy = Math.sin(angle);
            ctx.beginPath();
            ctx.moveTo(c - dx * 0.5, c - dy * 0.5);
            ctx.lineTo(c + dx * arm, c + dy * arm);
            // Короткие боковые ответвления на луче.
            const bx = c + dx * (arm * 0.55);
            const by = c + dy * (arm * 0.55);
            const side = arm * 0.28;
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + Math.cos(angle + 0.72) * side, by + Math.sin(angle + 0.72) * side);
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + Math.cos(angle - 0.72) * side, by + Math.sin(angle - 0.72) * side);
            ctx.stroke();
        }
    }
    return sprite;
}

function makeFlakeSprite(radius: number, index: number): HTMLCanvasElement {
    return index === FLAKE_SIZES.length - 1 ? makeCrystalFlakeSprite(radius) : makeSoftFlakeSprite(radius);
}

export class SnowLayer {
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D | null;
    private readonly sprites: HTMLCanvasElement[];
    private flakes: Flake[] = [];
    private sparks: Spark[] = [];
    private width = 0;
    private height = 0;
    private dpr = 1;
    private quality: FestiveQuality = 'full';
    private snowEnabled = true;
    private blizzardUntil = 0;
    private time = 0;
    private packDepth = INITIAL_PACK_DEPTH;
    private packRects: PackRect[] = [];
    private packRefreshIn = 0;
    private lastScrollY = 0;
    private scrollWind = 0;

    constructor() {
        this.canvas = document.createElement('canvas');
        this.canvas.className = 'festive-snow';
        this.canvas.setAttribute('aria-hidden', 'true');
        this.ctx = this.canvas.getContext('2d');
        this.sprites = FLAKE_SIZES.map(makeFlakeSprite);
        this.lastScrollY = window.scrollY;
        document.body.prepend(this.canvas);
    }

    configure(quality: FestiveQuality, snowEnabled: boolean): void {
        this.quality = quality;
        this.snowEnabled = snowEnabled;
        if (!snowEnabled) {
            this.packDepth = 0;
            this.setBlizzardFlag(false);
        } else if (this.packDepth < 0.02) {
            this.packDepth = INITIAL_PACK_DEPTH;
        }
        if (quality === 'static') {
            this.sparks = [];
            this.blizzardUntil = 0;
            this.setBlizzardFlag(false);
        }
        this.resize();
    }

    private setBlizzardFlag(active: boolean): void {
        document.documentElement.toggleAttribute(BLIZZARD_ATTR, active);
    }

    resize(): void {
        const limits = QUALITY_LIMITS[this.quality];
        this.dpr = Math.max(1, Math.min(limits.maxDpr, window.devicePixelRatio || 1));
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.canvas.width = Math.round(this.width * this.dpr);
        this.canvas.height = Math.round(this.height * this.dpr);
        this.ctx?.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this.fillFlakes(this.targetCount());
        if (this.quality === 'static') this.redrawStatic();
    }

    /** Без анимации снег уже лежит: перерисовка нужна только при прокрутке и resize. */
    redrawStatic(): void {
        if (this.quality !== 'static') return;
        this.packDepth = this.snowEnabled ? 1 : 0;
        this.packRects = this.snowEnabled ? collectPackRects() : [];
        this.draw();
    }

    /** Пасхалка: стряхнуть накопившийся снег с карточек и заголовка. */
    shakeOff(): boolean {
        if (this.quality === 'static' || !this.snowEnabled || this.packDepth < 0.12) return false;
        const scrollY = window.scrollY;
        let puffed = false;
        const h1 = document.querySelector('h1');
        if (h1) {
            const rect = h1.getBoundingClientRect();
            if (rect.width > 0 && rect.bottom > 0 && rect.top < this.height) {
                this.burst(rect.left + rect.width * 0.5, Math.max(16, rect.top + 4), 16, SNOW_WHITE);
                puffed = true;
            }
        }
        for (const rect of this.packRects.slice(0, 6)) {
            const y = rect.top - scrollY;
            if (y < 0 || y > this.height) continue;
            this.burst(rect.x + rect.width / 2, y, 12, SNOW_WHITE);
            puffed = true;
        }
        if (!puffed) return false;
        this.packDepth = 0;
        return true;
    }

    private targetCount(): number {
        if (!this.snowEnabled) return 0;
        if (this.quality === 'static') return STATIC_FLAKES;
        const limits = QUALITY_LIMITS[this.quality];
        const base = this.width < MOBILE_WIDTH ? limits.snowMobile : limits.snowDesktop;
        return this.blizzardUntil > this.time ? base * 3 : base;
    }

    private pickTier(): number {
        const roll = Math.random();
        // Больше мелкого дальнего снега, меньше крупных кристаллов — естественная глубина.
        if (roll < 0.36) return 0;
        if (roll < 0.68) return 1;
        if (roll < 0.88) return 2;
        return 3;
    }

    private fillFlakes(count: number): void {
        while (this.flakes.length > count) this.flakes.pop();
        while (this.flakes.length < count) {
            const tier = this.pickTier();
            const baseSpeed = FLAKE_SPEED_BY_TIER[tier];
            this.flakes.push({
                x: Math.random() * this.width,
                y: Math.random() * this.height,
                size: tier,
                speed: baseSpeed * (0.78 + Math.random() * 0.44),
                drift: 6 + tier * 5 + Math.random() * 8,
                phase: Math.random() * Math.PI * 2,
                alpha: FLAKE_ALPHA_BY_TIER[tier] * (0.78 + Math.random() * 0.22),
            });
        }
    }

    /** Метель (пасхалка): втрое больше снега и сильный порывистый ветер. */
    startBlizzard(durationMs: number): boolean {
        if (this.quality !== 'full' || !this.snowEnabled) return false;
        this.blizzardUntil = this.time + durationMs;
        this.setBlizzardFlag(true);
        this.fillFlakes(this.targetCount());
        this.burst(this.width * 0.15, 70, 20, '#b8e3ff');
        this.burst(this.width * 0.85, 90, 20, SNOW_WHITE);
        return true;
    }

    /** Один залп салюта. Координаты — в пикселях окна. */
    burst(x: number, y: number, count = 36, tint?: string): void {
        if (this.quality === 'static') return;
        const multi = tint === undefined;
        const fallback = tint ?? SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)];
        for (let i = 0; i < count; i += 1) {
            const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.26;
            const power = 55 + Math.random() * 125;
            const color = multi && i % 4 === 0 ? '#f5c451' : fallback;
            this.sparks.push({
                x,
                y,
                vx: Math.cos(angle) * power,
                vy: Math.sin(angle) * power,
                life: 0,
                ttl: 820 + Math.random() * 580,
                size: 2 + Math.random() * 2,
                color,
            });
        }
    }

    get hasSparks(): boolean {
        return this.sparks.length > 0;
    }

    tick(dtMs: number): void {
        if (this.quality === 'static') return;
        const dt = dtMs / 1000;
        this.time += dtMs;
        const blizzard = this.blizzardUntil > this.time;
        if (!blizzard && this.blizzardUntil) {
            this.blizzardUntil = 0;
            this.setBlizzardFlag(false);
            this.fillFlakes(this.targetCount());
        }
        if (this.snowEnabled) {
            this.packDepth = advancePackDepth(this.packDepth, dtMs, blizzard);
            this.packRefreshIn -= dtMs;
            if (this.packRefreshIn <= 0) {
                this.packRefreshIn = PACK_REFRESH_MS;
                this.packRects = collectPackRects();
            }
        } else {
            this.packDepth = 0;
        }

        // Лёгкий наклон ветра от скролла: читаем scrollY один раз за кадр.
        const scrollY = window.scrollY;
        const scrollDelta = scrollY - this.lastScrollY;
        this.lastScrollY = scrollY;
        if (this.snowEnabled && scrollDelta !== 0) {
            this.packRefreshIn = 0;
            this.packRects = collectPackRects();
        }
        this.scrollWind += (Math.max(-10, Math.min(10, scrollDelta * 0.18)) - this.scrollWind) * Math.min(1, dt * 5);

        const breeze = Math.sin(this.time / 4800) * 8 + Math.sin(this.time / 2200) * 3;
        const gust = blizzard ? 110 + Math.sin(this.time / 650) * 38 : 0;
        const wind = breeze + gust + this.scrollWind * 0.25;
        const boost = blizzard ? 2.2 : 1;

        for (const flake of this.flakes) {
            const depthFactor = 0.72 + flake.size * 0.16;
            flake.phase += dt * (1.05 + flake.size * 0.18);
            flake.y += flake.speed * boost * dt;
            flake.x += (Math.sin(flake.phase) * flake.drift + wind * depthFactor) * dt;
            if (flake.y > this.height + 10) {
                flake.y = -10;
                flake.x = Math.random() * this.width;
            }
            if (flake.x > this.width + 10) flake.x = -10;
            else if (flake.x < -10) flake.x = this.width + 10;
        }

        for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
            const spark = this.sparks[i];
            spark.life += dtMs;
            if (spark.life >= spark.ttl) {
                this.sparks.splice(i, 1);
                continue;
            }
            spark.vx *= Math.max(0.92, 1 - dt * 1.4);
            spark.vy += 105 * dt;
            spark.x += spark.vx * dt;
            spark.y += spark.vy * dt;
        }
        this.draw();
    }

    private draw(): void {
        const ctx = this.ctx;
        if (!ctx) return;
        ctx.clearRect(0, 0, this.width, this.height);
        drawSnowPack(ctx, this.packRects, this.packDepth, this.width, this.height, this.width >= MOBILE_WIDTH);
        for (const flake of this.flakes) {
            const sprite = this.sprites[flake.size];
            const w = sprite.width;
            const h = sprite.height;
            // Тонкое мерцание только у дальнего/среднего плана через opacity.
            const shimmer = 0.88 + 0.12 * Math.sin(flake.phase * 1.6);
            ctx.globalAlpha = flake.alpha * shimmer;
            ctx.drawImage(sprite, flake.x - w / 2, flake.y - h / 2, w, h);
        }
        for (const spark of this.sparks) {
            const remain = 1 - spark.life / spark.ttl;
            ctx.globalAlpha = remain;
            ctx.fillStyle = spark.color;
            const r = spark.size * (0.45 + remain * 0.55);
            ctx.fillRect(spark.x - r / 2, spark.y - r / 2, r, r);
        }
        ctx.globalAlpha = 1;
    }

    clear(): void {
        this.ctx?.clearRect(0, 0, this.width, this.height);
        this.setBlizzardFlag(false);
    }

    destroy(): void {
        this.setBlizzardFlag(false);
        this.canvas.remove();
        this.flakes = [];
        this.sparks = [];
    }
}
