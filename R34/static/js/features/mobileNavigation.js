export function initMobileNavigation({ openGameChoiceModal, startPuzzleGame }) {
    const mobileNavGallery = document.getElementById('mobileNavGallery');
    const mobileNavFavorites = document.getElementById('mobileNavFavorites');
    const mobileNavGames = document.getElementById('mobileNavGames');
    const mobileNavSettings = document.getElementById('mobileNavSettings');
    const modeGalleryBtn = document.getElementById('modeGalleryBtn');
    const modeProfileBtn = document.getElementById('modeProfileBtn');
    const openGamesBtn = document.getElementById('openGamesBtn');
    const settingsBtn = document.getElementById('settingsBtn');

    const mobileNavItems = [
        mobileNavGallery,
        mobileNavFavorites,
        mobileNavSettings
    ].filter(Boolean);

    const setActive = activeBtn => {
        mobileNavItems.forEach(btn => {
            btn.classList.toggle('active', btn === activeBtn);
        });
    };

    const syncFromTabs = () => {
        const profileActive = modeProfileBtn?.classList.contains('active');
        setActive(profileActive ? mobileNavFavorites : mobileNavGallery);
    };

    const dispatchToTab = source => {
        if (!source) return;
        source.dispatchEvent(new MouseEvent('click', {
            bubbles: false,
            cancelable: true
        }));
    };

    mobileNavGallery?.addEventListener('click', () => dispatchToTab(modeGalleryBtn));
    mobileNavFavorites?.addEventListener('click', () => dispatchToTab(modeProfileBtn));
    mobileNavSettings?.addEventListener('click', () => dispatchToTab(settingsBtn));

    const openGames = event => {
        event.stopPropagation();
        openGameChoiceModal(startPuzzleGame);
    };
    [openGamesBtn, mobileNavGames].filter(Boolean).forEach(btn => {
        btn.addEventListener('click', openGames);
    });

    const observer = new MutationObserver(syncFromTabs);
    [modeGalleryBtn, modeProfileBtn].forEach(element => {
        if (element) {
            observer.observe(element, {
                attributes: true,
                attributeFilter: ['class']
            });
        }
    });
    syncFromTabs();

    return { observer, syncFromTabs };
}
