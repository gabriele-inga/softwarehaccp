import { configure } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach } from 'vitest';

// jsdom non carica index.html: si applicano lingua e titolo del file reale, così axe li verifica.
const indice = new DOMParser().parseFromString(
  readFileSync(join(import.meta.dirname, '../../index.html'), 'utf8'),
  'text/html',
);
document.documentElement.lang = indice.documentElement.lang;
document.title = indice.title;

// jsdom non implementa lo scroll (il router lo ripristina a ogni navigazione).
window.scrollTo = () => undefined;

// Sotto carico (tutti i pacchetti in parallelo con `pnpm test`) il primo render può superare
// il secondo predefinito di findBy/waitFor: margine più ampio, i test veloci non cambiano.
configure({ asyncUtilTimeout: 5000 });

// F-401: sede della scheda e bozze dei moduli stanno in sessionStorage: ogni test parte pulito,
// come fanno i test che puliscono localStorage.
beforeEach(() => {
  sessionStorage.clear();
});
