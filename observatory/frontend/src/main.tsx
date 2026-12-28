import '@fontsource-variable/inter'; // font files come from npm and are served by us (CSP: self only)
import './styles/globals.css';
import './styles/night-vision.css';
import './styles/animations.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/App';

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);