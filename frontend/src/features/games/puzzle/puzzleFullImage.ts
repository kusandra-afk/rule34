import { icon } from '../../../shared/utils/icons';
import { PuzzleStorage } from './puzzleStorage';
import { escapeHtml, releaseModalOpen } from './puzzleModalUtils';

export function showFullImage(src: string, postId: string | number = '', puzzle: any = null): void {
    if (document.querySelector('.puzzle-lightbox-overlay')) return;

    const overlay = document.createElement('div') as HTMLDivElement & { _cleanupEsc?: () => void };
    overlay.className = 'puzzle-lightbox-overlay';
    overlay.innerHTML = `
        <div class="puzzle-lightbox-dialog" role="dialog" aria-modal="true" aria-label="Полный просмотр">
            <div class="puzzle-lightbox-topbar">
                <div class="puzzle-lightbox-meta">
                    ${postId ? `<span class="puzzle-lightbox-id-badge">ID: ${escapeHtml(postId)}</span>` : ''}
                    <span class="puzzle-lightbox-zoom-label" id="puzzle-lb-zoom">100%</span>
                </div>
                <div class="puzzle-lightbox-controls">
                    <button type="button" class="puzzle-lightbox-btn" id="puzzle-lb-out" title="Отдалить" aria-label="Отдалить">${icon('zoomOut', { size: 18 })}</button>
                    <button type="button" class="puzzle-lightbox-btn" id="puzzle-lb-reset" title="Сбросить масштаб" aria-label="Сбросить масштаб">${icon('rotateCcw', { size: 18 })}</button>
                    <button type="button" class="puzzle-lightbox-btn" id="puzzle-lb-in" title="Приблизить" aria-label="Приблизить">${icon('zoomIn', { size: 18 })}</button>
                    <button type="button" class="puzzle-lightbox-btn is-close" id="puzzle-lb-close" title="Закрыть" aria-label="Закрыть">${icon('x', { size: 20 })}</button>
                </div>
            </div>
            <div class="puzzle-lightbox-stage" id="puzzle-lb-stage">
                <img class="puzzle-lightbox-img" id="puzzle-lb-img" alt="Превью пазла" draggable="false">
            </div>
        </div>`;

    const stage = overlay.querySelector('#puzzle-lb-stage') as HTMLDivElement;
    const img = overlay.querySelector('#puzzle-lb-img') as HTMLImageElement;
    const zoomLabel = overlay.querySelector('#puzzle-lb-zoom') as HTMLSpanElement;
    const btnOut = overlay.querySelector('#puzzle-lb-out') as HTMLButtonElement;
    const btnReset = overlay.querySelector('#puzzle-lb-reset') as HTMLButtonElement;
    const btnIn = overlay.querySelector('#puzzle-lb-in') as HTMLButtonElement;

    img.onerror = () => {
        if (!img.dataset.fallback && puzzle?.imageUrl && img.src !== puzzle.imageUrl) {
            img.dataset.fallback = '1';
            img.src = puzzle.imageUrl;
        } else if (!img.dataset.resolved && puzzle) {
            img.dataset.resolved = '1';
            PuzzleStorage.resolvePuzzleImageUrl(puzzle)
                .then((r) => {
                    if (r && img.isConnected) img.src = r;
                })
                .catch(() => {});
        }
    };

    if (src) {
        img.src = src;
    } else if (puzzle) {
        PuzzleStorage.resolvePuzzleImageUrl(puzzle)
            .then((r) => {
                if (r && img.isConnected) img.src = r;
            })
            .catch(() => {});
    }

    const MIN_SCALE = 1;
    const MAX_SCALE = 5;
    let scale = 1;
    let tx = 0;
    let ty = 0;
    let dragging = false;
    let movedDuringDrag = false;
    let startX = 0;
    let startY = 0;
    let startTx = 0;
    let startTy = 0;
    let pinchStartDist = 0;
    let pinchStartScale = 1;
    let lastTapTime = 0;

    // offsetWidth / offsetHeight не зависят от CSS transform: scale(...),
    // поэтому корректно задают базовый 1x-размер до анимации/отрисовки.
    const clampTranslate = (nextX: number, nextY: number, nextScale: number) => {
        if (nextScale <= 1) return { x: 0, y: 0 };
        const rect = stage.getBoundingClientRect();
        const baseW = img.offsetWidth || rect.width;
        const baseH = img.offsetHeight || rect.height;
        const maxX = Math.max(0, (baseW * nextScale - rect.width) / 2 + 40);
        const maxY = Math.max(0, (baseH * nextScale - rect.height) / 2 + 40);
        return {
            x: Math.min(maxX, Math.max(-maxX, nextX)),
            y: Math.min(maxY, Math.max(-maxY, nextY)),
        };
    };

    const renderTransform = () => {
        const clamped = clampTranslate(tx, ty, scale);
        tx = clamped.x;
        ty = clamped.y;
        img.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
        stage.classList.toggle('is-zoomed', scale > 1.01);
        zoomLabel.textContent = `${Math.round(scale * 100)}%`;
        btnOut.disabled = scale <= 1.01;
        btnReset.disabled = scale <= 1.01 && tx === 0 && ty === 0;
        btnIn.disabled = scale >= MAX_SCALE - 0.01;
    };

    const setScale = (nextScale: number) => {
        scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, nextScale));
        if (scale <= 1.01) {
            scale = 1;
            tx = 0;
            ty = 0;
        }
        renderTransform();
    };

    img.addEventListener('load', renderTransform);

    const onMouseMove = (e: MouseEvent) => {
        if (!dragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) movedDuringDrag = true;
        tx = startTx + dx;
        ty = startTy + dy;
        renderTransform();
    };
    const onMouseUp = () => {
        if (!dragging) return;
        dragging = false;
        stage.classList.remove('is-dragging');
        if (movedDuringDrag) {
            setTimeout(() => {
                movedDuringDrag = false;
            }, 0);
        }
    };

    const escHandler = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            close();
        }
    };

    function close() {
        document.removeEventListener('keydown', escHandler, true);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        overlay.classList.add('closing');
        setTimeout(() => {
            overlay.remove();
            releaseModalOpen();
        }, 160);
    }

    document.addEventListener('keydown', escHandler, true);
    overlay._cleanupEsc = () => document.removeEventListener('keydown', escHandler, true);

    btnIn.addEventListener('click', () => setScale(scale * 1.35));
    btnOut.addEventListener('click', () => setScale(scale / 1.35));
    btnReset.addEventListener('click', () => setScale(1));

    stage.addEventListener(
        'wheel',
        (e: WheelEvent) => {
            e.preventDefault();
            const factor = e.deltaY < 0 ? 1.18 : 0.85;
            setScale(scale * factor);
        },
        { passive: false }
    );

    stage.addEventListener('dblclick', (e: MouseEvent) => {
        if (e.target !== img && e.target !== stage) return;
        setScale(scale > 1.2 ? 1 : 2.5);
    });

    stage.addEventListener('mousedown', (e: MouseEvent) => {
        if (e.button !== 0 || scale <= 1) return;
        dragging = true;
        movedDuringDrag = false;
        startX = e.clientX;
        startY = e.clientY;
        startTx = tx;
        startTy = ty;
        stage.classList.add('is-dragging');
    });

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    const touchDistance = (t1: Touch, t2: Touch) => Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

    stage.addEventListener(
        'touchstart',
        (e: TouchEvent) => {
            if (e.touches.length === 2) {
                dragging = false;
                pinchStartDist = touchDistance(e.touches[0], e.touches[1]);
                pinchStartScale = scale;
            } else if (e.touches.length === 1) {
                const now = Date.now();
                if (now - lastTapTime < 280 && e.target === img) {
                    lastTapTime = 0;
                    setScale(scale > 1.2 ? 1 : 2.5);
                    return;
                }
                lastTapTime = now;
                if (scale > 1) {
                    dragging = true;
                    movedDuringDrag = false;
                    startX = e.touches[0].clientX;
                    startY = e.touches[0].clientY;
                    startTx = tx;
                    startTy = ty;
                }
            }
        },
        { passive: true }
    );

    stage.addEventListener(
        'touchmove',
        (e: TouchEvent) => {
            if (e.touches.length === 2 && pinchStartDist > 0) {
                e.preventDefault();
                const dist = touchDistance(e.touches[0], e.touches[1]);
                setScale(pinchStartScale * (dist / pinchStartDist));
            } else if (e.touches.length === 1 && dragging) {
                e.preventDefault();
                const dx = e.touches[0].clientX - startX;
                const dy = e.touches[0].clientY - startY;
                if (Math.abs(dx) > 4 || Math.abs(dy) > 4) movedDuringDrag = true;
                tx = startTx + dx;
                ty = startTy + dy;
                renderTransform();
            }
        },
        { passive: false }
    );

    stage.addEventListener('touchend', () => {
        dragging = false;
        pinchStartDist = 0;
    });

    stage.addEventListener('click', (e: MouseEvent) => {
        if (movedDuringDrag) {
            movedDuringDrag = false;
            return;
        }
        if (e.target === stage) close();
    });

    (overlay.querySelector('#puzzle-lb-close') as HTMLButtonElement).addEventListener('click', close);

    renderTransform();
    document.body.classList.add('modal-open');
    document.documentElement.classList.add('modal-open');
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('open'));
}
