export interface R34AppUpdateBridge {
  getVersion(): string;
  checkWhatsNew?(): void;
  markWhatsNewShown?(version: string): void;
  checkForUpdate(): void;
  downloadUpdate(url: string): void;
}

export interface R34AppShellBridge {
  enterFullscreen(): void;
  exitFullscreen(): void;
  keepAwake(on: boolean): void;
  setLauncherIcon?(variant: 'default' | 'winter'): void;
}

export interface R34ClipboardBridge {
  copyText(text: string): boolean;
}

export interface R34DownloadBridge {
  start(url: string, name: string): number;
  status(id: number): string;
  cancel(id: number): boolean;
}

export interface R34BackupBridge {
  openFile(id: string): boolean;
  saveFile(id: string, filename: string, mime: string, content: string): boolean;
}

export interface R34WhatsNewPayload {
  ok: boolean;
  notes?: string;
  version?: string;
}

export interface R34UpdateResultPayload {
  ok: boolean;
  error?: string;
  update?: boolean;
  latest?: string;
  size?: number;
  notes?: string;
  url?: string;
}

export interface R34UpdateStatusPayload {
  state: 'downloading' | 'need-permission' | 'installing' | 'error' | string;
  percent?: number;
  message?: string;
}

export interface R34BackupResultPayload {
  ok: boolean;
  cancelled?: boolean;
  content?: string;
  filename?: string;
  error?: string;
}

declare global {
  interface Window {
    R34AppUpdate?: R34AppUpdateBridge;
    R34AppShell?: R34AppShellBridge;
    R34Clipboard?: R34ClipboardBridge;
    R34Download?: R34DownloadBridge;
    R34Backup?: R34BackupBridge;
    r34WhatsNew?: (data: R34WhatsNewPayload) => void;
    r34UpdateResult?: (data: R34UpdateResultPayload) => void;
    r34UpdateStatus?: (data: R34UpdateStatusPayload) => void;
    r34BackupResult?: (id: string, result: R34BackupResultPayload) => void;
  }
}

export {};
