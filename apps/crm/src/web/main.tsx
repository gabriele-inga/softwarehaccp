import './stili.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App, creaApp } from './App.js';
import { applicaTema, seguiTema } from './tema.js';

// Il tema è già su <html> (pubblico/tema-iniziale.js); qui si seguono i cambi del sistema.
applicaTema();
seguiTema();

const radice = document.getElementById('root');
if (!radice) throw new Error('Elemento #root mancante in index.html');

const app = creaApp();

createRoot(radice).render(
  <StrictMode>
    <App {...app} />
  </StrictMode>,
);
