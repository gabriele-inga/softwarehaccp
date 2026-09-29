import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const tema = readFileSync(join(import.meta.dirname, 'tema.css'), 'utf8');

function colore(nome: string): string {
  const trovato = new RegExp(`--color-${nome}:\\s*(#[0-9a-f]{6})`, 'i').exec(tema);
  if (!trovato?.[1]) throw new Error(`Token --color-${nome} mancante`);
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

const BIANCO = '#ffffff';

describe('token del tema', () => {
  it.each([
    ['stato-ok', 'stato-ok-sfondo'],
    ['stato-attenzione', 'stato-attenzione-sfondo'],
    ['stato-critico', 'stato-critico-sfondo'],
    ['primario-testo', 'primario'],
    ['primario-testo', 'primario-scuro'],
    ['primario-scuro', 'primario-tenue'],
    ['neutro-600', 'neutro-50'],
    ['neutro-700', 'neutro-100'],
    ['neutro-900', 'neutro-50'],
  ])('%s su %s ha contrasto AA (≥ 4,5:1)', (testo, sfondo) => {
    expect(contrasto(colore(testo), colore(sfondo))).toBeGreaterThanOrEqual(4.5);
  });

  it('il colore primario è leggibile su bianco (logo e titoli)', () => {
    expect(contrasto(colore('primario'), BIANCO)).toBeGreaterThanOrEqual(4.5);
  });

  it('i tre stati hanno colori distinti', () => {
    const stati = ['stato-ok', 'stato-attenzione', 'stato-critico'].map(colore);
    expect(new Set(stati).size).toBe(3);
  });
});
