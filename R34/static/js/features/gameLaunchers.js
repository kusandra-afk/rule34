let gameChoicePromise;
let puzzleLauncherPromise;
let guessUIPromise;

let gameServices = { gallery: null, tagSearch: null, galleryController: null };

export function setGameServices(services = {}) {
    gameServices = { ...gameServices, ...services };
}

export function openGameChoiceModal(onStartPuzzle) {
    if (!gameChoicePromise) {
        gameChoicePromise = import('../modals/gameChoiceModal.js');
    }
    return gameChoicePromise.then(({ openGameChoiceModal: open }) => open(onStartPuzzle));
}

export function startPuzzleGame(options = {}) {
    if (!puzzleLauncherPromise) {
        puzzleLauncherPromise = import('../components/puzzleLauncher.js?v=2.6.5');
    }
    return puzzleLauncherPromise.then(({ startPuzzleGame: start }) =>
        start({ ...gameServices, ...options })
    );
}

export function startGuessGame() {
    if (!guessUIPromise) {
        guessUIPromise = import('../components/guessUI.js');
    }
    return guessUIPromise.then(({ GuessUI }) => GuessUI.open({
        getGallery: () => gameServices.gallery
    }));
}
