import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import { intestazioniSicurezzaWeb } from './src/sicurezza-web.js';

// = --color-barra (tema chiaro) in packages/ui/src/tema.css; il tema scuro (F-247) aggiorna il
// meta theme-color da public/tema-iniziale.js e src/tema.ts (il manifest ha un solo colore).
const COLORE_TEMA = '#275186';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.ico', 'icona.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Registri HACCP',
        short_name: 'Registri HACCP',
        description: 'Registri di autocontrollo per le attività alimentari',
        lang: 'it',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#dcedf8',
        theme_color: COLORE_TEMA,
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Solo la shell statica: le API non vanno mai servite dalla cache (offline in F-037).
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        // F-237: i motori dell'anteprima (pdf.js, conversione Word) si scaricano solo quando
        // si apre un file: fuori dalla precache (~1,9 MB in meno a ogni installazione).
        globIgnores: ['**/pdf.worker*.js', '**/motore-pdf-*.js', '**/motore-word-*.js'],
        // Provvisorio fino a F-267 (pagine caricate per area, collaudo A-01): il blocco unico
        // dell'app ha superato i 2 MiB che workbox accetta in precache per impostazione
        // predefinita, e senza questo limite la build si ferma. Con F-267 si torna al predefinito.
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        // F-094: gestione dei messaggi Web Push e del tocco sulla notifica (public/push-sw.js).
        importScripts: ['push-sw.js'],
      },
    }),
  ],
  // F-082: header di sicurezza sulla build servita in locale (`vite preview`); in produzione li
  // applica il reverse proxy con gli stessi valori.
  preview: {
    headers: intestazioniSicurezzaWeb({
      origineStorage: process.env.S3_ENDPOINT_PUBBLICO ?? process.env.S3_ENDPOINT,
    }),
  },
  // F-237: i motori dell'anteprima, importati solo a richiesta, pre-ottimizzati all'avvio del
  // server di sviluppo (altrimenti la prima apertura di un file ricaricherebbe la pagina).
  optimizeDeps: { include: ['pdfjs-dist/legacy/build/pdf.mjs', 'mammoth'] },
  server: {
    port: 5173,
    proxy: {
      // `API_PROXY_TARGET`: api su un'altra porta (test E2E, F-014).
      '/api': process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:3000',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // Margine per l'esecuzione completa in parallelo con gli altri pacchetti.
    testTimeout: 20_000,
  },
});
