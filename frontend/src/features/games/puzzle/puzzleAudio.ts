import { isSafeScreenActive } from '../../../app/state/safeScreenState';

// ============================================================
// Web Audio API Retro Sound Effects
// ============================================================
let audioCtx: AudioContext | null = null;
let _cachedPerfMode: boolean | null = null;
const activeOscillators = new Set<OscillatorNode>();

function trackOscillator(osc: OscillatorNode): void {
    activeOscillators.add(osc);
    osc.addEventListener('ended', () => activeOscillators.delete(osc), { once: true });
}

export function stopPuzzleSounds(): void {
    activeOscillators.forEach(osc => {
        try {
            osc.stop();
        } catch (e: any) {
            if (e?.name !== 'InvalidStateError') throw e;
        }
    });
    activeOscillators.clear();
}

export function playSound(type: string): void {
    if (isSafeScreenActive()) return;
    if (_cachedPerfMode === null) {
        _cachedPerfMode = localStorage.getItem('r34_low_power_mode') === 'true' || localStorage.getItem('r34_reduced_motion') === 'true' || localStorage.getItem('r34_puzzle_perf_mode') === 'true';
    }
    if (_cachedPerfMode) return;
    try {
        if (!audioCtx) {
            const Ctx = window.AudioContext || (window as any).webkitAudioContext;
            audioCtx = new Ctx();
        }
        if (audioCtx.state === 'suspended') {
            audioCtx.resume();
        }
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        trackOscillator(osc);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        const now = audioCtx.currentTime;

        if (type === 'click') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(480, now);
            osc.frequency.exponentialRampToValueAtTime(750, now + 0.05);
            gain.gain.setValueAtTime(0.06, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
            osc.start(now);
            osc.stop(now + 0.05);
        } else if (type === 'swap') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(520, now);
            osc.frequency.exponentialRampToValueAtTime(320, now + 0.12);
            gain.gain.setValueAtTime(0.08, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
            osc.start(now);
            osc.stop(now + 0.12);
        } else if (type === 'wrong') {
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(220, now);
            osc.frequency.exponentialRampToValueAtTime(120, now + 0.22);
            gain.gain.setValueAtTime(0.12, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
            osc.start(now);
            osc.stop(now + 0.22);
        } else if (type === 'correct') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(660, now);
            osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
            gain.gain.setValueAtTime(0.05, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
            osc.start(now);
            osc.stop(now + 0.08);
        } else if (type === 'tray' || type === 'fold') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(320, now);
            osc.frequency.exponentialRampToValueAtTime(580, now + 0.10);
            gain.gain.setValueAtTime(0.08, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
            osc.start(now);
            osc.stop(now + 0.10);
        } else if (type === 'success') {
            const notes = [261.63, 329.63, 392.00, 523.25, 659.25, 783.99, 1046.50];
            notes.forEach((freq, index) => {
                if (!audioCtx) return;
                const t = now + index * 0.08;
                const o = audioCtx.createOscillator();
                const g = audioCtx.createGain();
                trackOscillator(o);
                o.connect(g);
                g.connect(audioCtx.destination);
                o.type = 'sine';
                o.frequency.setValueAtTime(freq, t);
                g.gain.setValueAtTime(0.09, t);
                g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
                o.start(t);
                o.stop(t + 0.4);
            });
        }
    } catch (e) {
        console.warn('Web Audio API warning:', e);
    }
}
