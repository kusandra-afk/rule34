/**
 * Safe Screen state holder.
 * 1:1 port of R34/static/js/state/safeScreenState.js
 */

export interface SafeScreenHandle {
  isActive: boolean;
  trigger?: () => Promise<void> | void;
  close?: () => void;
}

let safeScreenInstance: SafeScreenHandle | null = null;

export function setSafeScreen(instance: SafeScreenHandle | null): void {
  safeScreenInstance = instance || null;
}

export function getSafeScreen<T extends SafeScreenHandle = SafeScreenHandle>(): T | null {
  return safeScreenInstance as T | null;
}

export function isSafeScreenActive(): boolean {
  return Boolean(safeScreenInstance && safeScreenInstance.isActive);
}
