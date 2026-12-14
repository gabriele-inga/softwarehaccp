import { readdirSync, readFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import './i18n/index.js';
import { SceltaTema } from './componenti/SceltaTema.js';
import {
  applicaTema,
  CHIAVE_TEMA,
  COLORE_BARRA_BROWSER,
  leggiPreferenzaTema,
  salvaPreferenzaTema,
  seguiTema,
  temaEffettivo,
} from './tema.js';

const SCRIPT = readFileSync(join(import.meta.dirname, '../public/tema-iniziale.js'), 'utf8');
const HTML = readFileSync(join(import.meta.dirname, '../index.html'), 'utf8');

/** matchMedia finto con il sistema chiaro o scuro, che si può cambiare durante il test. */
function sistema(scuro: boolean) {
  const ascoltatori = new Set<() => void>();
  const media = {
    get matches() {
      return scuro;
    },
    addEventListener: (_: string, f: () => void) => ascoltatori.add(f),
    removeEventListener: (_: string, f: () => void) => ascoltatori.delete(f),
  };
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => media),
  );
  return {
    cambia(nuovo: boolean) {
      scuro = nuovo;
      for (const f of ascoltatori) f();
    },
  };
}

function eseguiScriptIniziale() {
  // Lo script è un file statico classico (niente moduli): lo si esegue come farebbe il browser.
  new Function(SCRIPT)();
}

const tema = () => document.documentElement.getAttribute('data-tema');
const coloreBarra = () =>
  document.querySelector('meta[name="theme-color"]')?.getAttribute('content');

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-tema');
  document.head.innerHTML = '<meta name="theme-color" content="#275186" />';
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('script prima del primo disegno (F-247)', () => {
  it('è caricato nell’head, sincrono (non modulo né defer), dopo il meta theme-color', () => {
    const head = HTML.slice(0, HTML.indexOf('</head>'));
    const tag = /<script[^>]*src="\/tema-iniziale\.js"[^>]*>/.exec(head)?.[0];
    expect(tag).toBeDefined();
    expect(tag).not.toMatch(/type="module"|defer|async/);
    expect(head.indexOf('name="theme-color"')).toBeLessThan(head.indexOf('tema-iniziale.js'));
  });

  it.each([
    [null, false, 'chiaro'],
    [null, true, 'scuro'],
    ['sistema', true, 'scuro'],
    ['chiaro', true, 'chiaro'],
    ['scuro', false, 'scuro'],
    ['valore-strano', true, 'scuro'],
  ] as const)(
    'preferenza %s, sistema scuro %s ⇒ tema %s, come src/tema.ts',
    (salvata, scuroDiSistema, atteso) => {
      sistema(scuroDiSistema);
      if (salvata) localStorage.setItem(CHIAVE_TEMA, salvata);
      eseguiScriptIniziale();
      expect(tema()).toBe(atteso);
      expect(coloreBarra()).toBe(COLORE_BARRA_BROWSER[atteso]);
      expect(temaEffettivo(leggiPreferenzaTema(), scuroDiSistema)).toBe(atteso);
    },
  );

  it('usa la stessa chiave e gli stessi colori di src/tema.ts', () => {
    expect(SCRIPT).toContain(`'${CHIAVE_TEMA}'`);
    expect(SCRIPT).toContain(`'${COLORE_BARRA_BROWSER.scuro}'`);
    expect(SCRIPT).toContain(`'${COLORE_BARRA_BROWSER.chiaro}'`);
  });

  it('senza matchMedia vale il tema chiaro', () => {
    vi.stubGlobal('matchMedia', undefined);
    eseguiScriptIniziale();
    expect(tema()).toBe('chiaro');
  });
});

describe('preferenza del tema (F-247)', () => {
  it('salva la scelta su questo dispositivo e la applica subito', () => {
    sistema(false);
    salvaPreferenzaTema('scuro');
    expect(localStorage.getItem(CHIAVE_TEMA)).toBe('scuro');
    expect(tema()).toBe('scuro');
    expect(coloreBarra()).toBe(COLORE_BARRA_BROWSER.scuro);
    salvaPreferenzaTema('sistema');
    expect(localStorage.getItem(CHIAVE_TEMA)).toBeNull();
    expect(tema()).toBe('chiaro');
  });

  it('con "Come il sistema" segue i cambi del sistema; con una scelta esplicita no', () => {
    const s = sistema(false);
    applicaTema();
    const smetti = seguiTema();
    s.cambia(true);
    expect(tema()).toBe('scuro');
    salvaPreferenzaTema('chiaro');
    s.cambia(false);
    s.cambia(true);
    expect(tema()).toBe('chiaro');
    smetti();
  });

  it('segue la scelta fatta in un’altra scheda', () => {
    sistema(false);
    applicaTema();
    const smetti = seguiTema();
    localStorage.setItem(CHIAVE_TEMA, 'scuro');
    window.dispatchEvent(new StorageEvent('storage', { key: CHIAVE_TEMA }));
    expect(tema()).toBe('scuro');
    smetti();
  });

  it('nel profilo si sceglie Chiaro, Scuro o Come il sistema', () => {
    sistema(true);
    render(<SceltaTema />);
    expect(screen.getByRole('radio', { name: /Come il sistema/ })).toHaveProperty('checked', true);
    expect(screen.getByText(/ora: scuro/)).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Chiaro' }));
    expect(tema()).toBe('chiaro');
    expect(screen.getByRole('radio', { name: 'Chiaro' })).toHaveProperty('checked', true);
    fireEvent.click(screen.getByRole('radio', { name: 'Scuro' }));
    expect(tema()).toBe('scuro');
    expect(localStorage.getItem(CHIAVE_TEMA)).toBe('scuro');
    act(() => {
      salvaPreferenzaTema('sistema');
    });
    expect(screen.getByRole('radio', { name: /Come il sistema/ })).toHaveProperty('checked', true);
  });
});

// F-247: i colori arrivano solo dai token del design system, che hanno i valori del tema scuro.
// Le classi della tavolozza di Tailwind (bg-white, text-gray-600…) e i colori esadecimali nei
// componenti resterebbero uguali nel tema scuro.
describe('niente colori fuori dai token', () => {
  const RADICI = [import.meta.dirname, join(import.meta.dirname, '../../../packages/ui/src')];
  const ECCEZIONI = new Set(['tema.ts']); // colori della barra del browser (meta theme-color)
  const TAVOLOZZA =
    /\b(?:bg|text|border|ring|outline|fill|stroke|divide|from|via|to|placeholder|accent|decoration|shadow|caret)-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3})\b/;
  const ESADECIMALE = /['"`]#[0-9a-f]{3,8}['"`]/i;

  function sorgenti(cartella: string): string[] {
    return readdirSync(cartella, { withFileTypes: true }).flatMap((voce) => {
      const percorso = join(cartella, voce.name);
      if (voce.isDirectory()) return voce.name === 'i18n' ? [] : sorgenti(percorso);
      return /\.tsx?$/.test(voce.name) && !/\.test\.tsx?$/.test(voce.name) ? [percorso] : [];
    });
  }

  it('nessuna classe della tavolozza Tailwind né colore esadecimale nei componenti', () => {
    const trovati = RADICI.flatMap(sorgenti)
      // basename: il separatore dei percorsi cambia con il sistema operativo.
      .filter((f) => !ECCEZIONI.has(basename(f)))
      .flatMap((f) =>
        readFileSync(f, 'utf8')
          .split('\n')
          .map((riga, i) => ({ riga, i }))
          .filter(({ riga }) => TAVOLOZZA.test(riga) || ESADECIMALE.test(riga))
          .map(
            ({ riga, i }) => `${relative(import.meta.dirname, f)}:${String(i + 1)}: ${riga.trim()}`,
          ),
      );
    expect(trovati).toEqual([]);
  });
});
