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
        // F-094: gestione dei messaggi Web Push e del tocco sulla notifica (public/push-sw.js).
        importScripts: ['push-sw.js'],
      },
    }),
  ],
  // F-267: nessun blocco oltre 500 kB. Le aree (`src/aree/*.ts`) sono già blocchi a parte perché
  // `router.tsx` le chiede con `import()`. Qui si divide il blocco iniziale (`$initial`: ciò che
  // serve all'avvio) in file che cambiano con ritmi diversi, così a ogni versione il dispositivo
  // riscarica solo quelli cambiati: le librerie quasi mai, i testi e il codice dell'app sì.
  // L'ordine conta: vince il gruppo con la priorità più alta.
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'libreria-react',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              tags: ['$initial'],
              priority: 50,
            },
            { name: 'librerie', test: /node_modules[\\/]/, tags: ['$initial'], priority: 40 },
            // Testi dell'interfaccia (i18n) e regole condivise con l'api (schemi, calcoli).
            {
              name: 'testi',
              test: /apps[\\/]web[\\/]src[\\/]i18n[\\/]/,
              tags: ['$initial'],
              priority: 30,
            },
            {
              name: 'dominio',
              test: /packages[\\/]shared[\\/]/,
              tags: ['$initial'],
              priority: 30,
            },
            // Il resto dell'avvio: shell, pagine del blocco iniziale, client dell'api (finisce nel
            // file d'ingresso `index`). Senza questo gruppo i suoi moduli, usati anche dalle aree,
            // andrebbero in `aree-comune`, che si scaricherebbe all'avvio.
            { name: 'app', tags: ['$initial'], priority: 20 },
            // Lettore di QR (@zxing): si scarica solo aprendo «Scansiona».
            { name: 'lettore-qr', test: /node_modules[\\/]@zxing[\\/]/, priority: 15 },
            // Moduli usati da più aree ma non all'avvio: un solo file invece di tanti piccoli.
            {
              name: 'aree-comune',
              test: /apps[\\/]web[\\/]src[\\/]|packages[\\/]|node_modules[\\/]lucide-react[\\/]/,
              minShareCount: 2,
              priority: 10,
            },
          ],
        },
      },
    },
  },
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
    // F-267: le aree arrivano a richiesta. Il server di sviluppo (quello di `pnpm demo` e degli
    // E2E) ne prepara i moduli all'avvio, così il primo cambio di area non aspetta che vengano
    // trasformati. Non serve a Vitest, che non serve pagine.
    ...(process.env.VITEST
      ? {}
      : { warmup: { clientFiles: ['./src/main.tsx', './src/aree/*.ts'] } }),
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
