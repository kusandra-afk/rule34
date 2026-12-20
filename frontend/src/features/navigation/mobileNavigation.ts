export interface InitMobileNavigationOptions {
    openGameChoiceModal: (startPuzzleGame?: () => void, startGuessGame?: () => void) => void;
    startPuzzleGame?: () => void;
    startGuessGame?: () => void;
}

export function initMobileNavigation({
    openGameChoiceModal,
    startPuzzleGame,
    startGuessGame,
}: InitMobileNavigationOptions) {
    const mobileNavGallery = document.getElementById('mobileNavGallery');
    const mobileNavFavorites = document.getElementById('mobileNavFavorites');
    const mobileNavGames = document.getElementById('mobileNavGames');
    const mobileNavSettings = document.getElementById('mobileNavSettings');
    const modeGalleryBtn = document.getElementById('modeGalleryBtn');
    const modeProfileBtn = document.getElementById('modeProfileBtn');
    const openGamesBtn = document.getElementById('openGamesBtn');
    const settingsBtn = document.getElementById('settingsBtn');

    const mobileNavItems = [mobileNavGallery, mobileNavFavorites, mobileNavSettings].filter(
        (el): el is HTMLElement => Boolean(el),
    );

    const setActive = (activeBtn: HTMLElement | null) => {
        mobileNavItems.forEach((btn) => {
            btn.classList.toggle('active', btn === activeBtn);
        });
    };

    const syncFromTabs = () => {
        const profileActive = modeProfileBtn?.classList.contains('active');
        setActive(profileActive ? mobileNavFavorites : mobileNavGallery);
    };

    const dispatchToTab = (source: HTMLElement | null) => {
        if (!source) return;
        source.dispatchEvent(
            new MouseEvent('click', {
                bubbles: false,
                cancelable: true,
            }),
        );
    };

    const onGallery = () => dispatchToTab(modeGalleryBtn);
    const onFavorites = () => dispatchToTab(modeProfileBtn);
    const onSettings = () => dispatchToTab(settingsBtn);
    const openGames = (event: Event) => {
        event.stopPropagation();
        openGameChoiceModal(startPuzzleGame, startGuessGame);
    };

    mobileNavGallery?.addEventListener('click', onGallery);
    mobileNavFavorites?.addEventListener('click', onFavorites);
    mobileNavSettings?.addEventListener('click', onSettings);
    [openGamesBtn, mobileNavGames].filter(Boolean).forEach((btn) => {
        btn!.addEventListener('click', openGames);
    });

    const observer = new MutationObserver(syncFromTabs);
    [modeGalleryBtn, modeProfileBtn].forEach((element) => {
        if (element) {
            observer.observe(element, {
                attributes: true,
                attributeFilter: ['class'],
            });
        }
    });
    syncFromTabs();

    return {
        observer,
        syncFromTabs,
        destroy() {
            mobileNavGallery?.removeEventListener('click', onGallery);
            mobileNavFavorites?.removeEventListener('click', onFavorites);
            mobileNavSettings?.removeEventListener('click', onSettings);
            [openGamesBtn, mobileNavGames].filter(Boolean).forEach((btn) => {
                btn!.removeEventListener('click', openGames);
            });
            observer.disconnect();
        },
    };
}
