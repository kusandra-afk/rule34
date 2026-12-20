/**
 * Safe typed adapters for Android WebView bridges (window.R34*).
 * Keeps exact global names and signatures required by android/app/src/main/java/ru/rule34/gallery/*.java
 */

function isAndroidApk(): boolean {
  return Boolean(
    window.R34AppUpdate && typeof window.R34AppUpdate.checkForUpdate === 'function'
  );
}

function getAppUpdateBridge() {
  const bridge = window.R34AppUpdate;
  return bridge && typeof bridge.checkForUpdate === 'function' ? bridge : null;
}

function getAppShellBridge() {
  const bridge = window.R34AppShell;
  return bridge && typeof bridge.enterFullscreen === 'function' ? bridge : null;
}

export function getClipboardBridge() {
  const bridge = window.R34Clipboard;
  return bridge && typeof bridge.copyText === 'function' ? bridge : null;
}

function getDownloadBridge() {
  const bridge = window.R34Download;
  return bridge && typeof bridge.start === 'function' ? bridge : null;
}

function getBackupBridge() {
  const bridge = window.R34Backup;
  return bridge &&
    typeof bridge.openFile === 'function' &&
    typeof bridge.saveFile === 'function'
    ? bridge
    : null;
}
