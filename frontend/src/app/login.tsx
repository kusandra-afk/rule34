import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/base.css';
import '../styles/primitives.css';
import '../styles/features/login/login.css';
import { syncPlatformDataset } from '../shared/services/androidBridge';
import { isFestiveEnabled } from '../features/festive/festiveSettings';
import { applyFestiveIcon } from '../features/festive/festiveIcon';
import { LoginPage } from '../pages/LoginPage';

const festiveEnabled = isFestiveEnabled();
applyFestiveIcon(festiveEnabled);
if (festiveEnabled) document.documentElement.dataset.festive = 'on';
else document.documentElement.removeAttribute('data-festive');

syncPlatformDataset();

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <LoginPage />
    </StrictMode>
  );
}
