import './stili.css';
import './i18n/index.js';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { vaiAllAccesso } from './accesso.js';
import { creaQueryClient } from './api/query.js';
import { App } from './App.js';
import { avviaPrecaricamentoAree } from './aree/precarica.js';
import { creaRouter } from './router.js';
import { preparaSchermataAvvio } from './schermata-avvio.js';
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
// F-267: dopo l'accesso, a browser inattivo, si scaricano le aree che il ruolo può aprire. Solo
// nella build: sul server di sviluppo un'area sono centinaia di moduli sciolti, e precaricarle
// tutte a ogni caricamento di pagina vorrebbe dire riscaricare l'intera app (anche negli E2E).
if (import.meta.env.PROD) avviaPrecaricamentoAree(router, queryClient);

preparaSchermataAvvio(router, queryClient); // F-270

createRoot(radice).render(
  <StrictMode>
    <App router={router} queryClient={queryClient} />
  </StrictMode>,
);
