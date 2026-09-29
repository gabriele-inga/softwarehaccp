import './stili.css';
import './i18n/index.js';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { creaRouter } from './router.js';

const radice = document.getElementById('root');
if (!radice) throw new Error('Elemento #root mancante in index.html');

const router = creaRouter();

createRoot(radice).render(
  <StrictMode>
    <App router={router} />
  </StrictMode>,
);
