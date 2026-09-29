import './stili.css';
import './i18n/index.js';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { vaiAllAccesso } from './accesso.js';
import { creaQueryClient } from './api/query.js';
import { App } from './App.js';
import { creaRouter } from './router.js';

const radice = document.getElementById('root');
if (!radice) throw new Error('Elemento #root mancante in index.html');

const router = creaRouter();
const queryClient = creaQueryClient({ suNonAutenticato: () => vaiAllAccesso(router) });

createRoot(radice).render(
  <StrictMode>
    <App router={router} queryClient={queryClient} />
  </StrictMode>,
);
