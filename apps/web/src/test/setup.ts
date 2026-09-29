import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// jsdom non carica index.html: si applicano lingua e titolo del file reale, così axe li verifica.
const indice = new DOMParser().parseFromString(
  readFileSync(join(import.meta.dirname, '../../index.html'), 'utf8'),
  'text/html',
);
document.documentElement.lang = indice.documentElement.lang;
document.title = indice.title;

// jsdom non implementa lo scroll (il router lo ripristina a ogni navigazione).
window.scrollTo = () => undefined;
