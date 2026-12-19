/**
 * Общее состояние активного пазла.
 * Явный API состояния пазла: активная игра, флаг активности, force-load и
 * загрузчик постов для пазла.
 */

let activeGame = null;
let active = false;
let forceLoadPosts = false;
let loadMorePosts = null;

export function getActivePuzzleGame() {
    return activeGame;
}

export function setActivePuzzleGame(game) {
    activeGame = game || null;
}

export function isPuzzleGameActive() {
    return active;
}

export function setPuzzleGameActive(value) {
    active = !!value;
}

export function isForceLoadPosts() {
    return forceLoadPosts;
}

export function setForceLoadPosts(value) {
    forceLoadPosts = !!value;
}

export function getLoadMorePostsForPuzzle() {
    return loadMorePosts;
}

export function setLoadMorePostsForPuzzle(loader) {
    loadMorePosts = typeof loader === 'function' ? loader : null;
}
