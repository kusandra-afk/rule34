export function initGameTrigger({ openGameChoiceModal, startPuzzleGame }) {
    let clicks = 0;
    let timeout = null;
    const header = document.querySelector('h1');
    if (!header) return;

    header.style.cursor = 'pointer';
    header.title = '(Нажми 5 раз)';
    header.addEventListener('click', () => {
        clicks++;
        if (timeout) clearTimeout(timeout);
        if (clicks >= 5) {
            clicks = 0;
            openGameChoiceModal(startPuzzleGame);
            return;
        }
        timeout = setTimeout(() => {
            clicks = 0;
        }, 1500);
    });
}
