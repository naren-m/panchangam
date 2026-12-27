import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Root } from './Root.tsx';
import './index.css';
import { registerServiceWorker } from './utils/registerServiceWorker';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>
);

registerServiceWorker(import.meta.env.PROD);
