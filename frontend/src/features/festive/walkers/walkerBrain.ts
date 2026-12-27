/**
 * Поведение человечка: появился у края → идёт → занятие → идёт к краю → растворился.
 * Человечек никогда не выходит за границы своей сцены.
 * Чистая логика без DOM — покрыта tests/festive.test.ts.
 */
import type { WalkerKind } from './walkerSprites';

export type WalkerState = 'walk' | 'act' | 'exit' | 'gone';
export type WalkerActivity = 'wave' | 'jump' | 'cocoa' | 'sleep' | 'build' | 'throw';

export interface WalkerLane {
    id: string;
    x0: number;
    x1: number;
    y: number;
}

export interface Walker {
    kind: WalkerKind;
    laneId: string;
    /** Позиция левого края спрайта в координатах окна. */
    x: number;
    dir: 1 | -1;
    speed: number;
    state: WalkerState;
    targetX: number;
    activity: WalkerActivity | null;
    actMs: number;
    actTotalMs: number;
    stepMs: number;
    frame: 0 | 1;
    /** 0..1 — плавное появление и скрытие. */
    alpha: number;
    /** Плавное скрытие при выходе со сцены. */
    hidden: boolean;
    acted: boolean;
    noseDropped: boolean;
}

export const WALKER_SIZE = 24;
const STEP_MS = 190;
const FADE_PER_MS = 1 / 200;

const ACTIVITIES: Record<WalkerKind, readonly WalkerActivity[]> = {
    santa: ['wave', 'cocoa'],
    maiden: ['wave', 'cocoa'],
    snowman: ['jump', 'wave'],
    elf: ['jump', 'wave'],
    penguin: ['jump'],
    kid: ['build', 'throw', 'wave'],
    cat: ['sleep', 'jump'],
};

function laneWidth(lane: WalkerLane): number {
    return lane.x1 - lane.x0;
}

export function createWalker(kind: WalkerKind, lane: WalkerLane, rng: () => number = Math.random): Walker {
    const fromLeft = rng() < 0.5;
    const span = Math.max(0, laneWidth(lane) - WALKER_SIZE);
    return {
        kind,
        laneId: lane.id,
        x: fromLeft ? lane.x0 : lane.x0 + span,
        dir: fromLeft ? 1 : -1,
        speed: kind === 'penguin' ? 34 : 18 + rng() * 12,
        state: 'walk',
        targetX: lane.x0 + span * (0.2 + rng() * 0.6),
        activity: null,
        actMs: 0,
        actTotalMs: 0,
        stepMs: 0,
        frame: 0,
        alpha: 0,
        hidden: false,
        acted: false,
        noseDropped: false,
    };
}

function pickActivity(kind: WalkerKind, userIdle: boolean, rng: () => number = Math.random): WalkerActivity {
    const options = ACTIVITIES[kind].filter((name) => name !== 'sleep' || userIdle);
    return options[Math.floor(rng() * options.length)] ?? 'wave';
}

export function startActivity(walker: Walker, activity: WalkerActivity, durationMs: number): void {
    walker.state = 'act';
    walker.activity = activity;
    walker.actMs = 0;
    walker.actTotalMs = durationMs;
}

export interface WalkerStepOptions {
    activities: boolean;
    userIdle: boolean;
    rng?: () => number;
}

/** Один шаг автомата. Меняет walker на месте. */
export function stepWalker(walker: Walker, lane: WalkerLane | null, dtMs: number, options: WalkerStepOptions): void {
    if (walker.state === 'gone') return;
    const rng = options.rng ?? Math.random;

    const visible = Boolean(lane) && !walker.hidden;
    walker.alpha = Math.max(0, Math.min(1, walker.alpha + (visible ? 1 : -1) * dtMs * FADE_PER_MS));
    if (!lane) {
        if (walker.alpha === 0) walker.state = 'gone';
        return;
    }

    if (walker.state === 'act') {
        walker.actMs += dtMs;
        if (walker.actMs >= walker.actTotalMs) {
            walker.activity = null;
            walker.acted = true;
            walker.state = 'exit';
            walker.dir = rng() < 0.5 ? 1 : -1;
            walker.targetX = walker.dir === 1 ? lane.x1 - WALKER_SIZE : lane.x0;
        }
        return;
    }

    walker.stepMs += dtMs;
    if (walker.stepMs >= STEP_MS) {
        walker.stepMs = 0;
        walker.frame = walker.frame === 0 ? 1 : 0;
    }
    walker.dir = walker.targetX >= walker.x ? 1 : -1;
    const move = (walker.speed * dtMs) / 1000;
    const left = Math.abs(walker.targetX - walker.x);
    walker.x += walker.dir * Math.min(move, left);
    if (left > move) return;

    if (walker.state === 'exit') {
        walker.hidden = true;
        if (walker.alpha === 0) walker.state = 'gone';
        return;
    }
    if (options.activities && !walker.acted) {
        const activity = pickActivity(walker.kind, options.userIdle, rng);
        startActivity(walker, activity, activity === 'sleep' ? 6000 : 2400 + rng() * 2200);
        return;
    }
    walker.acted = true;
    walker.state = 'exit';
    walker.targetX = rng() < 0.5 ? lane.x1 - WALKER_SIZE : lane.x0;
}
