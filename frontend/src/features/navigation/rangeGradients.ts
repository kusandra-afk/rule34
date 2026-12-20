import { setRangeGradient } from '../../shared/utils/utils';

interface GradientRangeElement extends HTMLInputElement {
    _gradientInit?: boolean;
}

export function initRangeGradients(): void {
    document
        .querySelectorAll<GradientRangeElement>(
            'input[type="range"].r34-range-gradient, input[type="range"].photo-progress',
        )
        .forEach((range) => {
            if (range._gradientInit) return;
            setRangeGradient(range);
            range.addEventListener('input', () => setRangeGradient(range));
            range._gradientInit = true;
        });
}
