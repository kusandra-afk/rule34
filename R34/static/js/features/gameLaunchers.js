let gameChoicePromise;
let puzzleLauncherPromise;
let guessUIPromise;

export function openGameChoiceModal(onStartPuzzle) {
    if (!gameChoicePromise) {
        gameChoicePromise = import('../modals/gameChoiceModal.js');
    }
    return gameChoicePromise.then(({ openGameChoiceModal: open }) => open(onStartPuzzle));
}

export function startPuzzleGame(...args) {
    if (!puzzleLauncherPromise) {
        puzzleLauncherPromise = import('../components/puzzleLauncher.js?v=2.5.23');
    }
    return puzzleLauncherPromise.then(({ startPuzzleGame: start }) => start(...args));
}

export function startGuessGame() {
    if (!guessUIPromise) {
        guessUIPromise = import('../components/guessUI.js');
    }
    return guessUIPromise.then(({ GuessUI }) => GuessUI.open());
}
