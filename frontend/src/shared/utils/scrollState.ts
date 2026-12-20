/**
 * ScrollState — сохранение позиции прокрутки страницы между экранами.
 */

const positions = new Map<string, number>();

let timers: Array<ReturnType<typeof setTimeout>> = [];
let cancelHandler: (() => void) | null = null;

const USER_SCROLL_EVENTS = ['wheel', 'touchmove', 'keydown'] as const;

function release(): void {
    timers.forEach(clearTimeout);
    timers = [];
    if (cancelHandler) {
        USER_SCROLL_EVENTS.forEach((name) => window.removeEventListener(name, cancelHandler!));
        cancelHandler = null;
    }
}

function applyScroll(top: number): void {
    window.scrollTo({ top: Math.max(0, top), behavior: 'instant' as ScrollBehavior });
}

export function rememberScroll(key: string): number {
    if (!key) return 0;
    return rememberScrollAt(key, window.scrollY || window.pageYOffset || 0);
}

export function rememberScrollAt(key: string, top: number): number {
    if (!key) return 0;
    release();
    const position = Number.isFinite(top) ? Math.max(0, top) : 0;
    positions.set(key, position);
    return position;
}

export function restoreScroll(key: string, options: { attempts?: number[] } = {}): void {
    if (!key || !positions.has(key)) return;

    const target = positions.get(key)!;
    const attempts = Array.isArray(options.attempts)
        ? options.attempts
        : [0, 60, 200, 500, 900, 1500];

    release();

    cancelHandler = () => release();
    USER_SCROLL_EVENTS.forEach((name) => {
        window.addEventListener(name, cancelHandler!, { passive: true });
    });

    attempts.forEach((delay, index) => {
        const isLast = index === attempts.length - 1;
        const run = () => {
            applyScroll(target);
            if (isLast) release();
        };
        if (delay <= 0) run();
        else timers.push(setTimeout(run, delay));
    });
}
