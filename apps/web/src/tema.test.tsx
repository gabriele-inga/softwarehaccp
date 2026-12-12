/** F-247: tema chiaro/scuro: preferenza del dispositivo, impostazione di sistema, script iniziale. */
import './i18n/index.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SceltaTema } from './componenti/SceltaTema.js';
import { avviaTema, CHIAVE_TEMA, leggiPreferenza, scegliTema, temaDi } from './tema.js';

/** `matchMedia` finto: l'impostazione di sistema si può cambiare durante il test. */
function sistema(scuro: boolean) {
  const ascoltatori = new Set<() => void>();
  const media = {
    get matches() {
      return scuro;
    },
    addEventListener: (_: string, f: () => void) => ascoltatori.add(f),
    removeEventListener: (_: string, f: () => void) => ascoltatori.delete(f),
  };
  vi.stubGlobal('matchMedia', () => media);
  return {
    cambia(valore: boolean) {
      scuro = valore;
      for (const f of ascoltatori) f();
    },
  };
}

const temaRadice = () => document.documentElement.getAttribute('data-tema');

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-tema');
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('preferenza del tema', () => {
  it('senza scelta segue il sistema, anche quando cambia', () => {
    const s = sistema(true);
    const ferma = avviaTema();
    expect(leggiPreferenza()).toBe('sistema');
    expect(temaRadice()).toBe('scuro');
    s.cambia(false);
    expect(temaRadice()).toBe('chiaro');
    ferma();
    s.cambia(true);
    expect(temaRadice()).toBe('chiaro');
  });

  it('una scelta esplicita vince sul sistema ed è ricordata; "sistema" la toglie', () => {
    sistema(true);
    scegliTema('chiaro');
    expect(localStorage.getItem(CHIAVE_TEMA)).toBe('chiaro');
    expect(temaRadice()).toBe('chiaro');
    expect(temaDi(leggiPreferenza())).toBe('chiaro');
    scegliTema('sistema');
    expect(localStorage.getItem(CHIAVE_TEMA)).toBeNull();
    expect(temaRadice()).toBe('scuro');
  });

  it('un valore non valido vale come "sistema"', () => {
    sistema(false);
    localStorage.setItem(CHIAVE_TEMA, 'viola');
    expect(leggiPreferenza()).toBe('sistema');
  });

  it.each([
    [null, true, 'scuro'],
    [null, false, 'chiaro'],
    ['chiaro', true, 'chiaro'],
    ['scuro', false, 'scuro'],
  ] as const)(
    'public/tema.js (scelta %s, sistema scuro %s) dà lo stesso tema di tema.ts: %s',
    (scelta, scuro, atteso) => {
      sistema(scuro);
      if (scelta) localStorage.setItem(CHIAVE_TEMA, scelta);
      const script = readFileSync(join(import.meta.dirname, '../public/tema.js'), 'utf8');
      expect(script).toContain(`'${CHIAVE_TEMA}'`);
      new Function(script)();
      expect(temaRadice()).toBe(atteso);
      expect(temaDi(leggiPreferenza())).toBe(atteso);
    },
  );

  it('index.html carica lo script del tema prima dell’app', () => {
    const html = readFileSync(join(import.meta.dirname, '../index.html'), 'utf8');
    expect(html.indexOf('src="/tema.js"')).toBeGreaterThan(0);
    expect(html.indexOf('src="/tema.js"')).toBeLessThan(html.indexOf('src="/src/main.tsx"'));
  });
});

describe('scelta del tema nel profilo', () => {
  it('tre opzioni da tastiera o tocco; la scelta cambia subito il tema', async () => {
    sistema(false);
    render(<SceltaTema />);
    expect(screen.getByRole('heading', { name: 'Aspetto' })).toBeTruthy();
    const gruppo = screen.getByRole('group', { name: 'Tema' });
    expect(gruppo.getAttribute('aria-describedby')).toBeTruthy();
    const automatico = screen.getByRole('radio', { name: /Automatico/ });
    expect((automatico as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Scuro' }));
    expect(temaRadice()).toBe('scuro');
    expect((screen.getByRole('radio', { name: 'Scuro' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Chiaro' }));
    expect(temaRadice()).toBe('chiaro');
    expect(localStorage.getItem(CHIAVE_TEMA)).toBe('chiaro');

    const esito = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false } } });
    expect(esito.violations.map((v) => v.id)).toEqual([]);
  });
});
