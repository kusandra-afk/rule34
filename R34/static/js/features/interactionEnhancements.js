export function initInteractionEnhancements() {
    const scrollToTopBtn = document.getElementById('scrollToTopBtn');
    if (scrollToTopBtn) {
        let isVisible = false;
        let ticking = false;

        const updateVisibility = () => {
            ticking = false;
            const shouldShow = (window.scrollY || window.pageYOffset) > 400;
            if (shouldShow !== isVisible) {
                isVisible = shouldShow;
                scrollToTopBtn.classList.toggle('visible', shouldShow);
            }
        };

        window.addEventListener('scroll', () => {
            if (!ticking) {
                ticking = true;
                requestAnimationFrame(updateVisibility);
            }
        }, { passive: true });

        updateVisibility();
        scrollToTopBtn.addEventListener('click', () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }

    const setHoverCapability = enabled => {
        document.body.classList.toggle('can-hover', Boolean(enabled));
    };
    const fineHoverMq = window.matchMedia?.('(hover: hover) and (pointer: fine)');
    const anyFineHoverMq = window.matchMedia?.('(any-hover: hover) and (any-pointer: fine)');
    const isCoarseOnlyTouch = () => {
        const hoverNone = window.matchMedia?.('(hover: none)')?.matches;
        const anyFine = anyFineHoverMq?.matches;
        return Boolean(hoverNone && !anyFine);
    };

    setHoverCapability(Boolean(fineHoverMq?.matches));

    document.addEventListener('pointerdown', event => {
        setHoverCapability(
            event.pointerType !== 'touch' && !isCoarseOnlyTouch()
        );
    }, { passive: true, capture: true });

    document.addEventListener('pointermove', event => {
        if (event.pointerType === 'touch' || isCoarseOnlyTouch()) {
            setHoverCapability(false);
        } else if (event.pointerType === 'mouse' || event.pointerType === 'pen') {
            setHoverCapability(true);
        }
    }, { passive: true, capture: true });

    document.addEventListener('touchstart', () => {
        setHoverCapability(false);
    }, { passive: true, capture: true });
}
