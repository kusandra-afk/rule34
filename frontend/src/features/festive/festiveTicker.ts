/**
 * Единый цикл анимации праздника: снег, человечки и салют живут в одном rAF.
 */

export type FestiveTickHandler = (dtMs: number, nowMs: number) => void;

export class FestiveTicker {
    private handlers = new Set<FestiveTickHandler>();
    private rafId = 0;
    private last = 0;
    private paused = true;
    private minInterval = 0;

    constructor(private readonly onFrame?: (frameMs: number) => void) {}

    setFps(fps: number): void {
        // Небольшой запас, чтобы 30 fps не превращались в 20 из-за дрожания rAF.
        this.minInterval = fps > 0 && fps < 60 ? 1000 / fps - 4 : 0;
    }

    add(handler: FestiveTickHandler): () => void {
        this.handlers.add(handler);
        return () => this.handlers.delete(handler);
    }

    get isPaused(): boolean {
        return this.paused;
    }

    setPaused(paused: boolean): void {
        if (paused === this.paused) return;
        this.paused = paused;
        if (paused) {
            if (this.rafId) cancelAnimationFrame(this.rafId);
            this.rafId = 0;
            return;
        }
        this.last = 0;
        this.rafId = requestAnimationFrame(this.frame);
    }

    destroy(): void {
        this.setPaused(true);
        this.handlers.clear();
    }

    private frame = (now: number): void => {
        if (this.paused) return;
        this.rafId = requestAnimationFrame(this.frame);
        if (!this.last) {
            this.last = now;
            return;
        }
        const elapsed = now - this.last;
        if (elapsed < this.minInterval) return;
        this.last = now;
        this.onFrame?.(elapsed);
        // После долгой паузы не даём частицам «прыгнуть».
        const dt = Math.min(elapsed, 64);
        this.handlers.forEach((handler) => handler(dt, now));
    };
}
