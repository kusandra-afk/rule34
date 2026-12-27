/**
 * Слой человечков: один <canvas> с pointer-events: none. Рисует персонажей в сценах из walkerStage.
 */
import { QUALITY_LIMITS } from '../festiveQuality';
import type { FestiveQuality } from '../festiveSettings';
import { createWalker, startActivity, stepWalker, WALKER_SIZE, type Walker, type WalkerLane } from './walkerBrain';
import { buildWalkerAtlas, SPRITE_H, SPRITE_W, WALKER_KINDS, type WalkerAtlas } from './walkerSprites';
import { collectProtectedRects, computeLanes, intersectsProtectedRect, type WalkerRect } from './walkerStage';

const SCALE = WALKER_SIZE / SPRITE_W;
const SPRITE_PX_H = SPRITE_H * SCALE;
const LANE_REFRESH_MS = 500;
const SCROLL_IDLE_MS = 1500;
const USER_IDLE_MS = 30_000;
const MOBILE_WIDTH = 900;

export class WalkerLayer {
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D | null;
    private readonly atlas: WalkerAtlas;
    private walkers: Walker[] = [];
    private lanes: WalkerLane[] = [];
    private protectedRects: WalkerRect[] = [];
    private quality: FestiveQuality = 'full';
    private eggs = true;
    private lanesDirty = true;
    private laneTimer = 0;
    private spawnInMs = 1500;
    private lastScroll = 0;
    private lastInput = 0;
    private clock = 0;
    private painted = false;

    constructor() {
        this.canvas = document.createElement('canvas');
        this.canvas.className = 'festive-walkers';
        this.canvas.setAttribute('aria-hidden', 'true');
        this.ctx = this.canvas.getContext('2d');
        this.atlas = buildWalkerAtlas();
        document.body.appendChild(this.canvas);
    }

    configure(quality: FestiveQuality, eggs: boolean): void {
        const modeChanged = (quality === 'static') !== (this.quality === 'static');
        this.quality = quality;
        this.eggs = eggs;
        if (modeChanged || quality === 'static') {
            this.walkers = [];
            this.spawnInMs = 1500;
        } else {
            const max = this.limit();
            if (this.walkers.length > max) {
                this.walkers.length = max;
            }
        }
        this.resize();
    }

    resize(): void {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
        if (this.ctx) this.ctx.imageSmoothingEnabled = false;
        this.lanesDirty = true;
        if (this.quality === 'static') this.drawStatic();
        else if (this.painted) {
            this.refreshLanes();
            this.draw();
        }
    }

    notifyScroll(): void {
        this.lastScroll = this.clock;
        this.lanesDirty = true;
    }

    notifyInput(): void {
        this.lastInput = this.clock;
    }

    /** Пасхалка: клик по снеговику в боковом поле. Возвращает true, если попали. */
    poke(x: number, y: number): boolean {
        if (!this.eggs) return false;
        for (const walker of this.walkers) {
            const lane = this.laneOf(walker);
            if (!lane || walker.kind !== 'snowman' || (lane.id !== 'left' && lane.id !== 'right')) continue;
            const top = lane.y - SPRITE_PX_H;
            if (x < walker.x || x > walker.x + WALKER_SIZE || y < top || y > lane.y) continue;
            walker.noseDropped = true;
            startActivity(walker, 'jump', 1400);
            return true;
        }
        return false;
    }

    private laneOf(walker: Walker): WalkerLane | null {
        return this.lanes.find((lane) => lane.id === walker.laneId) ?? null;
    }

    private limit(): number {
        const limits = QUALITY_LIMITS[this.quality];
        return window.innerWidth < MOBILE_WIDTH ? limits.walkersMobile : limits.walkersDesktop;
    }

    private refreshLanes(): void {
        this.lanes = computeLanes(this.clock - this.lastScroll >= SCROLL_IDLE_MS);
        this.protectedRects = collectProtectedRects();
        this.lanesDirty = false;
        this.laneTimer = 0;
    }

    private spawn(): void {
        const lanes = this.lanes.filter((lane) => lane.x1 - lane.x0 >= WALKER_SIZE * 3);
        if (!lanes.length) return;
        const lane = lanes[Math.floor(Math.random() * lanes.length)];
        const used = new Set(this.walkers.map((walker) => walker.kind));
        const free = WALKER_KINDS.filter((kind) => !used.has(kind));
        const kind = free[Math.floor(Math.random() * free.length)];
        if (kind) this.walkers.push(createWalker(kind, lane));
    }

    tick(dtMs: number): void {
        if (this.quality === 'static') return;
        this.clock += dtMs;
        this.laneTimer += dtMs;
        if (this.lanesDirty || this.laneTimer >= LANE_REFRESH_MS) this.refreshLanes();

        this.spawnInMs -= dtMs;
        if (this.spawnInMs <= 0) {
            if (this.walkers.length < this.limit()) this.spawn();
            this.spawnInMs = 3000 + Math.random() * 5000;
        }

        const options = {
            activities: QUALITY_LIMITS[this.quality].activities,
            userIdle: this.clock - this.lastInput >= USER_IDLE_MS,
        };
        for (const walker of this.walkers) {
            const lane = this.laneOf(walker);
            if (lane) {
                const maxX = Math.max(lane.x0, lane.x1 - WALKER_SIZE);
                if (walker.x > maxX) walker.x = maxX;
                if (walker.x < lane.x0) walker.x = lane.x0;
                if (walker.targetX > maxX) walker.targetX = maxX;
                if (walker.targetX < lane.x0) walker.targetX = lane.x0;
            }
            stepWalker(walker, lane, dtMs, options);
        }
        this.walkers = this.walkers.filter((walker) => walker.state !== 'gone');
        this.draw();
    }

    private canDrawRect(left: number, top: number, width: number, height: number): boolean {
        return !intersectsProtectedRect(
            { left, top, right: left + width, bottom: top + height },
            this.protectedRects,
        );
    }

    private fillRect(x: number, y: number, width: number, height: number, color: string): void {
        if (!this.ctx || !this.canDrawRect(x, y, width, height)) return;
        this.ctx.fillStyle = color;
        this.ctx.fillRect(x, y, width, height);
    }

    private drawSprite(sprite: HTMLCanvasElement, x: number, bottom: number, flip: boolean, rows = sprite.height): boolean {
        const ctx = this.ctx;
        if (!ctx) return false;
        const h = rows * SCALE;
        const srcY = sprite.height - rows;
        const left = Math.round(x);
        const top = Math.round(bottom - h);
        if (!this.canDrawRect(left, top, WALKER_SIZE, h)) return false;
        if (!flip) {
            ctx.drawImage(sprite, 0, srcY, SPRITE_W, rows, left, top, WALKER_SIZE, h);
            return true;
        }
        ctx.save();
        ctx.translate(left + WALKER_SIZE, top);
        ctx.scale(-1, 1);
        ctx.drawImage(sprite, 0, srcY, SPRITE_W, rows, 0, 0, WALKER_SIZE, h);
        ctx.restore();
        return true;
    }

    private drawActivity(walker: Walker, lane: WalkerLane, lift: number): void {
        const ctx = this.ctx;
        if (!ctx || !walker.activity) return;
        const progress = walker.actTotalMs ? walker.actMs / walker.actTotalMs : 0;
        const blink = Math.floor(walker.actMs / 260) % 2;
        const front = walker.dir === 1 ? walker.x + WALKER_SIZE : walker.x - 4;
        const head = lane.y - SPRITE_PX_H - lift;
        if (walker.activity === 'wave') {
            this.fillRect(Math.round(front - (walker.dir === 1 ? 4 : 0)), Math.round(head + 12 - blink * 4), 4, 4, '#f2c9a0');
        } else if (walker.activity === 'cocoa') {
            this.fillRect(Math.round(front), lane.y - 16, 4, 4, '#7a4a2a');
            this.fillRect(Math.round(front) + blink * 2, lane.y - 22 - blink * 2, 2, 2, '#f4f8ff');
        } else if (walker.activity === 'sleep') {
            this.fillRect(Math.round(walker.x + WALKER_SIZE - 2), Math.round(head + 6 - blink * 2), 4, 2, '#f4f8ff');
            this.fillRect(Math.round(walker.x + WALKER_SIZE + 4), Math.round(head - blink * 2), 6, 2, '#f4f8ff');
        } else if (walker.activity === 'throw') {
            const t = (progress * 2) % 1;
            const ballX = walker.x + WALKER_SIZE / 2 + walker.dir * (10 + t * 56);
            if (ballX > lane.x0 && ballX < lane.x1) {
                this.fillRect(Math.round(ballX), Math.round(lane.y - 14 - Math.sin(t * Math.PI) * 10), 4, 4, '#f4f8ff');
            }
        } else if (walker.activity === 'build') {
            const rows = progress < 0.34 ? 5 : progress < 0.67 ? 10 : SPRITE_H;
            const x = walker.dir === 1 ? walker.x + WALKER_SIZE + 2 : walker.x - WALKER_SIZE - 2;
            if (x >= lane.x0 && x + WALKER_SIZE <= lane.x1) {
                this.drawSprite(this.atlas.frames.snowman[0], x, lane.y, false, rows);
            }
        }
    }

    private drawSideTree(): boolean {
        const side = this.lanes.find((lane) => lane.id === 'left') ?? this.lanes.find((lane) => lane.id === 'right');
        if (!side) return false;
        const x = side.id === 'right' ? side.x1 - WALKER_SIZE - 8 : side.x0 + 8;
        return this.drawSprite(this.atlas.tree, x, side.y, false);
    }

    private draw(): void {
        const ctx = this.ctx;
        if (!ctx) return;
        const end = this.lanes.find((lane) => lane.id === 'end');
        const hasSide = this.lanes.some((lane) => lane.id === 'right' || lane.id === 'left');
        if (!this.walkers.length && !this.painted && !end && !hasSide) return;
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.painted = false;

        if (end) {
            this.painted = this.drawSprite(this.atlas.tree, (end.x0 + end.x1) / 2 - WALKER_SIZE / 2, end.y, false);
        }
        if (this.drawSideTree()) {
            this.painted = true;
        }
        for (const walker of this.walkers) {
            const lane = this.laneOf(walker);
            if (!lane || walker.alpha <= 0) continue;
            const jumping = walker.activity === 'jump';
            const lift = jumping ? Math.abs(Math.sin((walker.actMs / 420) * Math.PI)) * 8 : 0;
            const frame = walker.state === 'act' ? 0 : walker.frame;
            const sprite =
                walker.kind === 'snowman' && walker.noseDropped
                    ? this.atlas.noselessSnowman
                    : this.atlas.frames[walker.kind][frame];
            ctx.globalAlpha = walker.alpha;
            if (!this.drawSprite(sprite, walker.x, lane.y - lift, walker.dir === -1)) continue;
            if (walker.noseDropped) {
                this.fillRect(Math.round(walker.x + WALKER_SIZE + 2), lane.y - 4, 6, 2, '#ff8a3d');
            }
            this.drawActivity(walker, lane, lift);
            this.painted = true;
        }
        ctx.globalAlpha = 1;
    }

    /** Режим «без анимации»: две неподвижные фигурки у блока поиска и ёлка сбоку на ПК. */
    private drawStatic(): void {
        const ctx = this.ctx;
        if (!ctx) return;
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.protectedRects = collectProtectedRects();
        this.lanes = computeLanes(true);
        this.drawSideTree();
        const lane = this.lanes.find((item) => item.id === 'header');
        if (!lane) return;
        const kinds = (['snowman', 'santa'] as const).slice(0, this.limit());
        kinds.forEach((kind, index) => {
            const x = index === 0 ? lane.x0 + 6 : lane.x1 - WALKER_SIZE - 6;
            this.drawSprite(this.atlas.frames[kind][0], x, lane.y, index === 1);
        });
    }

    refreshStatic(): void {
        if (this.quality === 'static') this.drawStatic();
    }

    clear(): void {
        this.ctx?.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.painted = false;
    }

    destroy(): void {
        this.canvas.remove();
        this.walkers = [];
    }
}
