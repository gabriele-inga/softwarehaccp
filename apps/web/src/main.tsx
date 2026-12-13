import './stili.css';
import './i18n/index.js';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { vaiAllAccesso } from './accesso.js';
import { creaQueryClient } from './api/query.js';
import { App } from './App.js';
import { creaRouter } from './router.js';
import { applicaTema, seguiTema } from './tema.js';

// F-247: il tema è già su <html> (public/tema-iniziale.js); qui si seguono sistema e altre schede.
applicaTema();
seguiTema();

const radice = document.getElementById('root');
if (!radice) throw new Error('Elemento #root mancante in index.html');

// In sviluppo e nella demo nessun service worker: uno rimasto da una build precedente
// servirebbe una versione vecchia dell'app al posto di quella del codice attuale.
if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.getRegistrations().then(async (registrazioni) => {
    if (registrazioni.length === 0) return;
    await Promise.all(registrazioni.map((r) => r.unregister()));
    if ('caches' in window) {
      await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
    }
    window.location.reload();
  });
}

const router = creaRouter();
const queryClient = creaQueryClient({ suNonAutenticato: () => vaiAllAccesso(router) });

createRoot(radice).render(
  <StrictMode>
    <App router={router} queryClient={queryClient} />
  </StrictMode>,
);
