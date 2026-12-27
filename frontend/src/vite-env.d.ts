/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_RUNTIME?: 'local' | 'web';
  readonly VITE_API_BASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
