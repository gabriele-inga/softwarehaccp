import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * Pagine del CRM (F-345). In produzione le serve il servizio del CRM dalla cartella costruita
 * (`dist/web`); in sviluppo Vite le serve da sé e inoltra `/api` al servizio.
 *
 * Porte: finché `demo/porte.ts` non ha quelle del CRM (docs/12-crm.md §7.5) arrivano da due
 * variabili, con gli stessi valori predefiniti del documento (offset 0).
 * - `CRM_PORTA_WEB`: porta di Vite (predefinita 5176);
 * - `CRM_PROXY_API`: indirizzo del servizio (predefinito http://127.0.0.1:3200).
 */
const portaWeb = Number(process.env.CRM_PORTA_WEB ?? 5176);
const servizio = process.env.CRM_PROXY_API ?? 'http://127.0.0.1:3200';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Ciò che va servito così com'è (lo script del tema, l'icona) sta accanto alle pagine.
  publicDir: 'src/web/pubblico',
  build: {
    outDir: 'dist/web',
    emptyOutDir: true,
    // Niente moduli precaricati con script in linea e niente risorse incorporate come `data:`:
    // la CSP del servizio ammette solo file della stessa origine.
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0,
  },
  server: {
    port: portaWeb,
    strictPort: true,
    // Il CRM si apre con un nome dedicato (`crm.localhost`), non con `localhost` (§6.7).
    allowedHosts: ['crm.localhost'],
    proxy: { '/api': { target: servizio, changeOrigin: false } },
  },
});
