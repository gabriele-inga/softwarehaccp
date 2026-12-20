import { defineConfig } from 'astro/config';
import { satteri } from '@astrojs/markdown-satteri';
import node from '@astrojs/node';
import sitemap from '@astrojs/sitemap';
import { loadEnv } from 'vite';

// Il dominio non è ancora deciso: arriva da SITE_URL (variabile d'ambiente o file .env).
// Finché manca, sitemap, canonical e immagine di condivisione non vengono scritti nelle pagine.
const { SITE_URL } = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '');

export default defineConfig({
  site: SITE_URL || undefined,
  output: 'static',
  integrations: SITE_URL ? [sitemap({ filter: (p) => !p.includes('/richiesta-ricevuta') })] : [],
  adapter: node({ mode: 'standalone' }),
  // Il controllo dell'origine di Astro respinge con un 403 nudo anche i moduli inviati senza JavaScript
  // dal sito stesso. L'origine la controlla src/server/protezioni.ts, che vale solo per /api/demo, oggi
  // l'unica rotta non statica: se se ne aggiungono altre, questa scelta va rivista.
  security: {
    checkOrigin: false,
    // Astro la applica solo nella build: gli attributi style="" vengono bloccati.
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "form-action 'self'",
        "base-uri 'self'",
        "object-src 'none'",
      ],
    },
  },
  // Nei testi non c'è codice da colorare, e la colorazione userebbe stili in linea.
  // Apostrofi e virgolette restano come sono scritti, uguali al resto del sito.
  markdown: { syntaxHighlight: false, processor: satteri({ features: { smartPunctuation: false } }) },
  devToolbar: { enabled: false },
  vite: {
    // Sotto /mnt/c le modifiche ai file non vengono notificate: serve il polling.
    server: { watch: {
        usePolling: true,
        interval: 500,
        ignored: ['**/dist/**', '**/lavoro/**', '**/materiali-veloccp/**', '**/.claude/**'],
      } },
  },
});
