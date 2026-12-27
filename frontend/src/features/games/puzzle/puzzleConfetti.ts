// ============================================================
// Confetti Animation Engine (DPR-synced, reduced-motion aware)
// ============================================================

interface ConfettiPiece {
    x: number;
    y: number;
    r: number;
    color: string;
    tiltAngleIncremental: number;
    tiltAngle: number;
    speed: number;
    shape: 'rect' | 'circle' | 'star';
    width: number;
    height: number;
    rotation: number;
    rotationSpeed: number;
}

export function shouldSkipConfetti(): boolean {
    try {
        if (typeof localStorage !== 'undefined') {
            if (
                localStorage.getItem('r34_low_power_mode') === 'true' ||
                localStorage.getItem('r34_reduced_motion') === 'true' ||
                localStorage.getItem('r34_puzzle_perf_mode') === 'true'
            ) {
                return true;
            }
        }
    } catch {
        // ignore storage access errors
    }
    if (
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
        return true;
    }
    return false;
}

export function clearConfetti(container: HTMLElement | null | undefined): void {
    if (!container) return;
    container.querySelectorAll('.puzzle-confetti-canvas').forEach((node) => node.remove());
}

export function spawnConfetti(container: HTMLElement | null | undefined): void {
    if (!container) return;
    clearConfetti(container);
    if (shouldSkipConfetti()) return;

    const canvas = document.createElement('canvas');
    canvas.className = 'puzzle-confetti-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    container.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
        canvas.remove();
        return;
    }

    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    let width = window.innerWidth;
    let height = window.innerHeight;
    const syncCanvasSize = (): void => {
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    syncCanvasSize();

    const rootStyle = getComputedStyle(document.documentElement);
    const accentColor = rootStyle.getPropertyValue('--accent').trim() || '#ff3b6b';
    const accentAltColor = rootStyle.getPropertyValue('--accent-alt').trim() || '#ff5e8c';

    const festiveRoot = document.documentElement;
    const festive = festiveRoot.dataset.festive === 'on' && festiveRoot.dataset.festiveGames !== 'off';
    const colors = festive ? ['#e5484d', '#30a46c', '#f5c451', '#b8e3ff', '#f4f8ff'] : [
        accentColor,
        accentAltColor,
        '#f59e0b',
        '#10b981',
        '#3b82f6',
        '#f472b6',
        '#a78bfa',
        '#22d3ee',
    ];
    const pieces: ConfettiPiece[] = [];

    for (let i = 0; i < 80; i++) {
        const shapeRoll = Math.random();
        let shape: ConfettiPiece['shape'] = 'rect';
        if (shapeRoll > 0.7) shape = 'circle';
        else if (shapeRoll > 0.5) shape = 'star';

        pieces.push({
            x: Math.random() * width,
            y: Math.random() * -height - 20,
            r: Math.random() * 6 + 4,
            color: colors[Math.floor(Math.random() * colors.length)],
            tiltAngleIncremental: Math.random() * 0.08 + 0.03,
            tiltAngle: Math.random() * Math.PI,
            speed: Math.random() * 3 + 2,
            shape,
            width: Math.random() * 8 + 6,
            height: Math.random() * 14 + 6,
            rotation: Math.random() * Math.PI * 2,
            rotationSpeed: Math.random() * 0.04 - 0.02,
        });
    }

    let animationFrameId = 0;
    const abortController = typeof AbortController !== 'undefined' ? new AbortController() : null;
    if (abortController) {
        window.addEventListener('resize', syncCanvasSize, { passive: true, signal: abortController.signal });
    }

    const startTime = Date.now();
    const duration = 4000;

    const cleanup = (): void => {
        if (animationFrameId) {
            cancelAnimationFrame(animationFrameId);
            animationFrameId = 0;
        }
        abortController?.abort();
        canvas.remove();
    };

    function drawStar(c: CanvasRenderingContext2D, cx: number, cy: number, spikes: number, outerRadius: number, innerRadius: number): void {
        let rot = (Math.PI / 2) * 3;
        const step = Math.PI / spikes;
        c.beginPath();
        c.moveTo(cx, cy - outerRadius);
        for (let i = 0; i < spikes; i++) {
            c.lineTo(cx + Math.cos(rot) * outerRadius, cy + Math.sin(rot) * outerRadius);
            rot += step;
            c.lineTo(cx + Math.cos(rot) * innerRadius, cy + Math.sin(rot) * innerRadius);
            rot += step;
        }
        c.lineTo(cx, cy - outerRadius);
        c.closePath();
        c.fill();
    }

    function update(): void {
        if (!canvas.isConnected) {
            cleanup();
            return;
        }
        const elapsed = Date.now() - startTime;
        if (elapsed > duration) {
            cleanup();
            return;
        }

        ctx!.clearRect(0, 0, width, height);
        let active = false;

        for (let i = 0; i < pieces.length; i++) {
            const p = pieces[i];
            p.tiltAngle += p.tiltAngleIncremental;
            p.y += p.speed;
            p.x += Math.sin(p.tiltAngle) * 0.6 + Math.sin(elapsed / 500 + p.tiltAngle) * 0.4;
            p.rotation += p.rotationSpeed;

            if (p.y < height + 20) {
                active = true;
            }

            ctx!.save();
            ctx!.translate(p.x, p.y);
            ctx!.rotate(p.rotation);
            ctx!.fillStyle = p.color;

            if (elapsed > duration - 1000) {
                ctx!.globalAlpha = 1 - (elapsed - (duration - 1000)) / 1000;
            } else {
                ctx!.globalAlpha = 0.95;
            }

            if (p.shape === 'circle') {
                ctx!.beginPath();
                ctx!.arc(0, 0, p.r, 0, Math.PI * 2, true);
                ctx!.fill();
            } else if (p.shape === 'star') {
                drawStar(ctx!, 0, 0, 5, p.r + 2, p.r * 0.4);
            } else {
                ctx!.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
            }
            ctx!.restore();
        }

        if (active) {
            animationFrameId = requestAnimationFrame(update);
        } else {
            cleanup();
        }
    }
    update();
}
