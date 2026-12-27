import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { applyAppearance, loadStoredAppearance } from './core/theme';
import './styles/tokens.css';
import './styles/global.css';
import App from './App';

// 挂载前先应用一次外观，避免首帧先闪一下深色再变浅色
applyAppearance(loadStoredAppearance());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
