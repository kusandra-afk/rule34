export interface InitGameTriggerOptions {
    openGameChoiceModal: (startPuzzleGame?: () => void, startGuessGame?: () => void) => void;
    startPuzzleGame?: () => void;
    startGuessGame?: () => void;
}

export function initGameTrigger({
    openGameChoiceModal,
    startPuzzleGame,
    startGuessGame,
}: InitGameTriggerOptions): () => void {
    let clicks = 0;
    let timeout: ReturnType<typeof setTimeout> | null = null;
    const header = document.querySelector('h1');
    if (!header) return () => {};

    header.style.cursor = 'pointer';
    header.title = '(Нажми 5 раз)';
    const onClick = () => {
        clicks++;
        if (timeout) clearTimeout(timeout);
        if (clicks >= 5) {
            clicks = 0;
            openGameChoiceModal(startPuzzleGame, startGuessGame);
            return;
        }
        timeout = setTimeout(() => {
            clicks = 0;
        }, 1500);
    };
    header.addEventListener('click', onClick);

    return () => {
        if (timeout) clearTimeout(timeout);
        header.removeEventListener('click', onClick);
    };
}
