/** F-276: contenuti della guida: nomi presi dall'interfaccia, tutte le pagine coperte, niente promesse. */
import { describe, expect, it as caso } from 'vitest';
import { GRUPPI_IMPOSTAZIONI, SEZIONI_MENU } from '../../../menu.js';
import { it } from '../../it.js';
import type { AreaGuida } from './tipi.js';

const moduli = import.meta.glob<Record<string, AreaGuida>>(
  ['./*.ts', '!./*.test.ts', '!./tipi.ts', '!./indice.ts'],
  { eager: true },
);
const AREE = Object.values(moduli).flatMap((m) => Object.values(m));
const ARTICOLI = AREE.flatMap((a) => a.articoli.map((articolo) => ({ area: a.id, articolo })));

const testiDi = (area: AreaGuida): string[] => [
  area.titolo,
  area.intro,
  ...area.articoli.flatMap((a) => [
    a.titolo,
    a.intro,
    ...a.procedure.flatMap((p) => [p.titolo, ...p.passi]),
    ...a.daSapere,
  ]),
];
const TESTI = AREE.flatMap((a) => testiDi(a).map((testo) => ({ area: a.id, testo })));

/** Testo dell'interfaccia di `ns:chiave|param=valore`, con i segnaposto sostituiti. */
function testoInterfaccia(riferimento: string): unknown {
  const [chiave = '', ...parametri] = riferimento.split('|');
  const [sezione, percorso] = chiave.split(':');
  const valore = [sezione, ...(percorso ?? '').split('.')].reduce<unknown>(
    (o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k ?? ''] : undefined),
    it,
  );
  if (typeof valore !== 'string') return undefined;
  return parametri.reduce((testo, p) => {
    const uguale = p.indexOf('=');
    return testo.replaceAll(`{{${p.slice(0, uguale)}}}`, p.slice(uguale + 1));
  }, valore);
}

describe('contenuti della guida', () => {
  caso('ogni nome tra doppie quadre esiste nei testi dell’interfaccia e non ha segnaposto', () => {
    const sbagliati = TESTI.flatMap(({ area, testo }) =>
      [...testo.matchAll(/\[\[([^\]]*)\]\]/g)]
        .map((m) => m[1] ?? '')
        .filter((chiave) => {
          const valore = testoInterfaccia(chiave);
          return typeof valore !== 'string' || valore.includes('{{');
        })
        .map((chiave) => `${area}: ${chiave}`),
    );
    expect(sbagliati).toEqual([]);
  });

  caso('ogni pagina del menu e delle impostazioni è spiegata', () => {
    const spiegate = new Set<string>(ARTICOLI.flatMap(({ articolo }) => articolo.pagine));
    const pagine = [
      ...SEZIONI_MENU.flatMap((s) => s.voci.flatMap((v) => v.pagine.map((p) => p.to))),
      ...GRUPPI_IMPOSTAZIONI.flatMap((g) => g.pagine.map((p) => p.to)),
    ];
    expect(pagine.filter((p) => !spiegate.has(p))).toEqual([]);
  });

  caso('gli identificativi sono unici e nessun testo è vuoto', () => {
    const id = ARTICOLI.map(({ articolo }) => articolo.id);
    expect(id.filter((x, i) => id.indexOf(x) !== i)).toEqual([]);
    expect(id.every((x) => /^[a-z0-9-]+$/.test(x))).toBe(true);
    for (const { area, testo } of TESTI) expect(testo.trim(), area).not.toBe('');
  });

  caso('mai certificazioni, garanzie o conformità promesse', () => {
    for (const { area, testo } of TESTI) {
      expect(testo, area).not.toMatch(
        /certificat[oa] haccp|garantit|garantisc|\ba norma\b|\bconform[ei]\b|firma (digitale|qualificata)/i,
      );
    }
  });
});
