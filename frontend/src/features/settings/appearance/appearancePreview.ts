export interface PreviewFullscreenDeps {
    mountLivePreview: () => void;
}

export interface PreviewFullscreenApi {
    collapsePreviewFullscreen: () => void;
}

export function initPreviewFullscreen({ mountLivePreview }: PreviewFullscreenDeps): PreviewFullscreenApi {
    let collapsePreviewFullscreen = (): void => {};

    // Разворачивание живого предпросмотра на весь экран. .preview-wrapper
    // внутри модалки ограничен её backdrop-filter (создаёт containing block
    // для position:fixed) и overflow:hidden — обычный position:fixed внутри
    // просто обрезался бы по рамке модалки. Поэтому на разворот сам узел
    // переносится в document.body (тот же портал-приём, что и у
    // customDropdown.ts), а при сворачивании возвращается ровно на своё
    // место — это тот же DOM-узел, а не копия, так что живой предпросмотр
    // продолжает реагировать на слайдеры без каких-либо дополнительных швов.
    const previewExpandBtn = document.getElementById('settingsPreviewExpandBtn');
    const previewCloseBtn = document.getElementById('settingsPreviewCloseBtn');
    const previewWrapperEl = document.querySelector<HTMLElement>('.preview-wrapper');

    if (previewExpandBtn && previewCloseBtn && previewWrapperEl) {
        let previewAnchor: Comment | null = null;
        let previewBackdrop: HTMLDivElement | null = null;

        const closePreviewFullscreen = (): void => {
            if (!previewWrapperEl.classList.contains('preview-fullscreen-active')) return;
            previewWrapperEl.classList.remove('preview-fullscreen-active');
            if (previewAnchor && previewAnchor.parentNode) {
                previewAnchor.parentNode.insertBefore(previewWrapperEl, previewAnchor);
            }
            if (previewBackdrop) {
                previewBackdrop.remove();
                previewBackdrop = null;
            }
            document.dispatchEvent(new CustomEvent('r34:modals-changed'));
        };

        previewExpandBtn.addEventListener('click', () => {
            mountLivePreview();
            if (!previewWrapperEl.parentNode) return;
            previewAnchor = document.createComment('preview-wrapper-anchor');
            previewWrapperEl.parentNode.insertBefore(previewAnchor, previewWrapperEl);

            previewBackdrop = document.createElement('div');
            previewBackdrop.className = 'preview-fullscreen-backdrop';
            previewBackdrop.addEventListener('click', closePreviewFullscreen);
            document.body.appendChild(previewBackdrop);

            document.body.appendChild(previewWrapperEl);
            previewWrapperEl.classList.add('preview-fullscreen-active');
            document.dispatchEvent(new CustomEvent('r34:modals-changed'));
        });

        previewCloseBtn.addEventListener('click', closePreviewFullscreen);
        collapsePreviewFullscreen = closePreviewFullscreen;

        // Esc сначала сворачивает превью, а не закрывает модалку под ним —
        // тот же приём (capture + stopPropagation), что и в customDropdown.ts.
        document.addEventListener(
            'keydown',
            (e: KeyboardEvent) => {
                if (e.key === 'Escape' && previewWrapperEl.classList.contains('preview-fullscreen-active')) {
                    e.stopPropagation();
                    closePreviewFullscreen();
                }
            },
            true
        );
    }

    return {
        collapsePreviewFullscreen
    };
}
