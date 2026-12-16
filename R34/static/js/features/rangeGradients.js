import { setRangeGradient } from '../utils.js';

export function initRangeGradients() {
    document.querySelectorAll(
        'input[type="range"].r34-range-gradient, input[type="range"].photo-progress'
    ).forEach(range => {
        if (range._gradientInit) return;
        setRangeGradient(range);
        range.addEventListener('input', () => setRangeGradient(range));
        range._gradientInit = true;
    });
}
