import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const tema = readFileSync(join(import.meta.dirname, 'tema.css'), 'utf8');

// F-247: il blocco del tema scuro ridefinisce gli stessi token.
const inizioScuro = tema.indexOf(":root[data-tema='scuro']");
const BIANCO = '#ffffff';
const TEMI = {
  chiaro: tema.slice(0, inizioScuro),
  scuro: tema.slice(inizioScuro),
} as const;
type Tema = keyof typeof TEMI;

function colore(nome: string, t: Tema = 'chiaro'): string {
  // Nel tema chiaro `white` resta il bianco di Tailwind.
  if (nome === 'white' && t === 'chiaro') return BIANCO;
  const trovato = new RegExp(`--color-${nome}:\\s*(#[0-9a-f]{6})`, 'i').exec(TEMI[t]);
  if (!trovato?.[1]) throw new Error(`Token --color-${nome} mancante nel tema ${t}`);
  return trovato[1];
}

// Luminanza relativa e rapporto di contrasto secondo WCAG 2.x.
function luminanza(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrasto(a: string, b: string): number {
  const [chiaro, scuro] = [luminanza(a), luminanza(b)].sort((x, y) => y - x) as [number, number];
  return (chiaro + 0.05) / (scuro + 0.05);
}

/** Coppie testo/sfondo usate nell'interfaccia: AA (≥ 4,5:1) in entrambi i temi. */
const COPPIE_TESTO = [
  ['stato-ok', 'stato-ok-sfondo'],
  ['stato-attenzione', 'stato-attenzione-sfondo'],
  ['stato-critico', 'stato-critico-sfondo'],
  ['primario-testo', 'primario'],
  ['primario-testo', 'primario-scuro'],
  ['primario-scuro', 'primario-tenue'],
  ['neutro-600', 'neutro-50'],
  ['neutro-700', 'neutro-100'],
  ['neutro-900', 'neutro-50'],
  // F-200: superfici, barra scura, accento e toni dei badge
  ['neutro-900', 'sfondo'],
  ['neutro-700', 'sfondo'],
  ['neutro-600', 'superficie'],
  ['neutro-500', 'superficie'],
  ['neutro-700', 'laterale'],
  ['neutro-900', 'laterale'],
  ['neutro-900', 'neutro-200'],
  ['barra-testo', 'barra'],
  ['barra-testo-tenue', 'barra'],
  ['barra-testo', 'barra-tenue'],
  ['barra-testo-tenue', 'barra-tenue'],
  ['accento', 'superficie'],
  ['accento', 'sfondo'],
  ['accento-scuro', 'accento-tenue'],
  ['neutro-900', 'accento-tenue'],
  ['primario-scuro', 'primario-tenue'],
  ['tono-successo', 'tono-successo-sfondo'],
  ['tono-attenzione', 'tono-attenzione-sfondo'],
  ['tono-critico', 'tono-critico-sfondo'],
  ['tono-info', 'tono-info-sfondo'],
  ['tono-neutro', 'tono-neutro-sfondo'],
  ['tono-critico-forte-testo', 'tono-critico-forte'],
  ['tono-critico-forte-testo', 'tono-critico'],
  // F-247: `bg-white` segue la superficie
  ['neutro-900', 'white'],
  ['neutro-600', 'white'],
] as const;

// WCAG 1.4.11: bordi dei controlli e anello di focus ≥ 3:1 con ciò che li circonda.
const COPPIE_GRAFICHE = [
  ['bordo-controllo', 'superficie'],
  ['accento', 'superficie'],
  ['accento', 'sfondo'],
  ['barra-bordo', 'barra'],
  ['tono-critico-forte', 'superficie'],
] as const;

describe.each(['chiaro', 'scuro'] as const)('token del tema %s', (t) => {
  it.each(COPPIE_TESTO)('%s su %s ha contrasto AA (≥ 4,5:1)', (testo, sfondo) => {
    expect(contrasto(colore(testo, t), colore(sfondo, t))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(COPPIE_GRAFICHE)('%s su %s è distinguibile come elemento grafico (≥ 3:1)', (a, b) => {
    expect(contrasto(colore(a, t), colore(b, t))).toBeGreaterThanOrEqual(3);
  });

  it('i tre stati hanno colori distinti', () => {
    const stati = ['stato-ok', 'stato-attenzione', 'stato-critico'].map((n) => colore(n, t));
    expect(new Set(stati).size).toBe(3);
  });

  it('i cinque toni dei badge hanno sfondi distinti', () => {
    const toni = ['successo', 'attenzione', 'critico', 'info', 'neutro'].map((n) =>
      colore(`tono-${n}-sfondo`, t),
    );
    expect(new Set(toni).size).toBe(5);
  });
});

describe('tema chiaro', () => {
  it('il colore primario è leggibile su bianco (logo e titoli)', () => {
    expect(contrasto(colore('primario'), BIANCO)).toBeGreaterThanOrEqual(4.5);
  });

  it('il bianco del tema chiaro è quello di Tailwind (non ridefinito)', () => {
    expect(TEMI.chiaro).not.toMatch(/--color-white:/);
  });
});

describe('tema scuro (F-247)', () => {
  it('ridefinisce tutti i colori del tema chiaro', () => {
    const nomi = [...TEMI.chiaro.matchAll(/--color-([a-z0-9-]+):/g)].map((m) => m[1] ?? '');
    for (const nome of nomi) expect(() => colore(nome, 'scuro'), nome).not.toThrow();
  });

  it('vale solo a schermo (la stampa resta chiara) e chiede i controlli nativi scuri', () => {
    expect(tema).toMatch(/@media screen \{\s*:root\[data-tema='scuro'\] \{\s*color-scheme: dark;/);
  });
});
