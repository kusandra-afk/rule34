import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/index';
import { syncPlatformDataset } from '../shared/services/androidBridge';
import { getWebCredentials } from '../shared/services/webCreds';
import { IS_WEB } from '../shared/runtime';
import { App } from './App';
import { AppErrorBoundary } from './AppErrorBoundary';

if (IS_WEB && !getWebCredentials()) {
  window.location.replace('login.html');
} else {
  syncPlatformDataset();

  const rootEl = document.getElementById('root');
  if (rootEl) {
    createRoot(rootEl).render(
      <StrictMode>
        <AppErrorBoundary>
          <App />
        </AppErrorBoundary>
      </StrictMode>
    );
  }
}
