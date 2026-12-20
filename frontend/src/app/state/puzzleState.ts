/**
 * Active puzzle state holder.
 * 1:1 port of R34/static/js/state/puzzleState.js
 */

export type PuzzlePostsLoader = (forceLoad?: boolean) => Promise<unknown> | unknown;

let activeGame: unknown = null;
let active = false;
let forceLoadPosts = false;
let loadMorePosts: PuzzlePostsLoader | null = null;

export function getActivePuzzleGame<T = unknown>(): T | null {
  return activeGame as T | null;
}

export function setActivePuzzleGame(game: unknown): void {
  activeGame = game || null;
}

export function isPuzzleGameActive(): boolean {
  return active;
}

export function setPuzzleGameActive(value: boolean): void {
  active = Boolean(value);
}

export function isForceLoadPosts(): boolean {
  return forceLoadPosts;
}

export function setForceLoadPosts(value: boolean): void {
  forceLoadPosts = Boolean(value);
}

export function getLoadMorePostsForPuzzle(): PuzzlePostsLoader | null {
  return loadMorePosts;
}

export function setLoadMorePostsForPuzzle(loader: PuzzlePostsLoader | null): void {
  loadMorePosts = typeof loader === 'function' ? loader : null;
}
