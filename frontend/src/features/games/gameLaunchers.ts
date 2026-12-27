import { showToast } from '../../shared/utils/toast';

export interface GameServices {
    gallery?: any;
    tagSearch?: any;
    galleryController?: any;
}

let gameChoicePromise: Promise<typeof import('./gameChoiceModal')> | undefined;
let puzzleLauncherPromise: Promise<typeof import('./puzzle/puzzleLauncher')> | undefined;
let guessUIPromise: Promise<typeof import('./guess/guessUI')> | undefined;

let gameServices: GameServices = { gallery: null, tagSearch: null, galleryController: null };

export function setGameServices(services: GameServices = {}): void {
    gameServices = { ...gameServices, ...services };
}

function reportLoadError(error: unknown, message: string): void {
    console.error('[Games] Failed to open game module:', error);
    showToast(message, 'danger');
}

export function openGameChoiceModal(
    onStartPuzzle: () => void = startPuzzleGame,
    onStartGuess: () => void = startGuessGame,
    options?: { openTurnSettings?: boolean }
): Promise<void> {
    if (!gameChoicePromise) {
        gameChoicePromise = import('./gameChoiceModal').catch((error) => {
            gameChoicePromise = undefined;
            throw error;
        });
    }
    return gameChoicePromise
        .then(({ openGameChoiceModal: open }) => open(onStartPuzzle, onStartGuess, options))
        .catch((error) => {
            gameChoicePromise = undefined;
            reportLoadError(error, 'Не удалось открыть меню игр. Обновите страницу.');
        });
}

export function startPuzzleGame(options: GameServices = {}): Promise<void> {
    if (!puzzleLauncherPromise) {
        puzzleLauncherPromise = import('./puzzle/puzzleLauncher').catch((error) => {
            puzzleLauncherPromise = undefined;
            throw error;
        });
    }
    return puzzleLauncherPromise
        .then(({ startPuzzleGame: start }) => start({ ...gameServices, ...options }))
        .catch((error) => {
            puzzleLauncherPromise = undefined;
            reportLoadError(error, 'Не удалось запустить пазл. Обновите страницу.');
        });
}

export function startGuessGame(): Promise<void> {
    if (!guessUIPromise) {
        guessUIPromise = import('./guess/guessUI').catch((error) => {
            guessUIPromise = undefined;
            throw error;
        });
    }
    return guessUIPromise
        .then(({ GuessUI }) =>
            GuessUI.open({
                getGallery: () => gameServices.gallery,
            })
        )
        .catch((error) => {
            guessUIPromise = undefined;
            reportLoadError(error, 'Не удалось запустить игру. Обновите страницу.');
        });
}
