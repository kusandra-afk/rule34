/**
 * Safe Screen state holder.
 * 1:1 port of R34/static/js/state/safeScreenState.js
 */

interface SafeScreenItem {
  filename: string;
  url: string;
  type: string;
}

export interface SafeScreenHandle {
  isActive: boolean;
  currentItem?: SafeScreenItem | null;
  trigger?: () => Promise<void> | void;
  open?: (item: SafeScreenItem, options?: { onLoadError?: () => void }) => void;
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

