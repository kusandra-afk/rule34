import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/base.css';
import '../styles/primitives.css';
import '../styles/login.css';
import { LoginPage } from '../pages/LoginPage';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <LoginPage />
    </StrictMode>
  );
}
