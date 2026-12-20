export function initInteractionEnhancements(): () => void {
    const cleanups: Array<() => void> = [];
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

        const onScroll = () => {
            if (!ticking) {
                ticking = true;
                requestAnimationFrame(updateVisibility);
            }
        };
        const onClick = () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        };

        window.addEventListener('scroll', onScroll, { passive: true });
        scrollToTopBtn.addEventListener('click', onClick);
        updateVisibility();

        cleanups.push(() => {
            window.removeEventListener('scroll', onScroll);
            scrollToTopBtn.removeEventListener('click', onClick);
        });
    }

    const setHoverCapability = (enabled: boolean) => {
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

    const onPointerDown = (event: PointerEvent) => {
        setHoverCapability(event.pointerType !== 'touch' && !isCoarseOnlyTouch());
    };
    const onPointerMove = (event: PointerEvent) => {
        if (event.pointerType === 'touch' || isCoarseOnlyTouch()) {
            setHoverCapability(false);
        } else if (event.pointerType === 'mouse' || event.pointerType === 'pen') {
            setHoverCapability(true);
        }
    };
    const onTouchStart = () => {
        setHoverCapability(false);
    };

    document.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
    document.addEventListener('pointermove', onPointerMove, { passive: true, capture: true });
    document.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });

    cleanups.push(() => {
        document.removeEventListener('pointerdown', onPointerDown, true);
        document.removeEventListener('pointermove', onPointerMove, true);
        document.removeEventListener('touchstart', onTouchStart, true);
    });

    return () => cleanups.forEach((fn) => fn());
}
