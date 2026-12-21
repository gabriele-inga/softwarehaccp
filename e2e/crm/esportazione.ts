/**
 * L'esportazione vista da chi la usa: la finestra «Esporta CSV» e il file scaricato. Il file si
 * legge con regole scritte qui (docs/12-crm.md §4), non con il lettore del programma: se chi
 * scrive e chi legge sbagliassero allo stesso modo, la prova non se ne accorgerebbe.
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, type Locator, type Page } from '@playwright/test';
import type { RigaElenco } from './elenco.js';

/** Colonne approvate, riscritte a mano: una colonna in più è un dato in più che esce dal CRM. */
export const COLONNE = [
  'ragione_sociale',
  'partita_iva',
  'comuni',
  'sedi_attive',
  'stato',
  'piano',
  'iscritta_il',
  'ultimo_accesso',
  'utenti_attivi_7',
  'utenti_attivi_30',
  'operazioni_7',
  'indicatore',
  'fine_prova',
  'stato_commerciale',
  'etichette',
];

export interface FileCsv {
  nome: string;
  testo: string;
  sha256: string;
  /** Celle come stanno nel file, tolte solo le virgolette; la prima riga sono le colonne. */
  righe: string[][];
  /** Millisecondi dal clic su «Scarica il file» al file completo. */
  durata: number;
}

/** Righe e celle: `;` tra le celle, a capo CRLF, virgolette raddoppiate. Altro è un errore. */
export function leggiRighe(testo: string): string[][] {
  expect(testo.startsWith('\uFEFF'), 'UTF-8 con BOM, come lo vuole Excel').toBe(true);
  const righe: string[][] = [];
  let riga: string[] = [];
  const cella = /(?:"((?:[^"]|"")*)"|([^";\r\n]*))(;|\r\n)/y;
  cella.lastIndex = 1;
  while (cella.lastIndex < testo.length) {
    const da = cella.lastIndex;
    const m = cella.exec(testo);
    if (!m) throw new Error(`CSV non valido vicino a ${JSON.stringify(testo.slice(da, da + 60))}`);
    riga.push(m[1]?.replaceAll('""', '"') ?? m[2] ?? '');
    if (m[3] === ';') continue;
    righe.push(riga);
    riga = [];
  }
  expect(riga, 'l’ultima riga finisce con un a capo').toEqual([]);
  return righe;
}

/** La riga del file che corrisponde a quella dell'elenco. */
export function rigaCsv(r: RigaElenco): string[] {
  return [
    r.ragioneSociale,
    r.piva,
    r.comuni.join(', '),
    r.sediAttive,
    r.stato,
    r.piano,
    r.iscrittaIl,
    r.ultimoAccesso,
    r.utentiAttivi7,
    r.utentiAttivi30,
    r.operazioni7,
    r.indicatore ?? 'non_valutato',
    r.fineProva,
    r.statoCommerciale,
    r.etichette.map((e) => e.nome).join(', '),
  ].map((v) => {
    const t = v === null ? '' : String(v);
    // Un foglio di calcolo eseguirebbe la cella: l'apostrofo davanti la rende testo.
    return /^[=+\-@]/.test(t) ? `'${t}` : t;
  });
}

export class FinestraCsv {
  readonly finestra: Locator;
  readonly codice: Locator;

  constructor(readonly page: Page) {
    this.finestra = page.getByRole('dialog', { name: 'Esporta l’elenco in CSV' });
    this.codice = this.finestra.getByLabel('Codice a 6 cifre dell’app');
  }

  async apri(): Promise<void> {
    await this.page.getByRole('button', { name: 'Esporta CSV' }).click();
    await expect(this.finestra).toBeVisible();
  }

  async conferma(codice: string): Promise<void> {
    await this.codice.fill(codice);
    await this.finestra.getByRole('button', { name: 'Scarica il file' }).click();
  }

  /** Conferma con il codice giusto e legge il file scaricato. */
  async scarica(codice: string): Promise<FileCsv> {
    await this.codice.fill(codice);
    const arrivo = this.page.waitForEvent('download');
    const inizio = performance.now();
    await this.finestra.getByRole('button', { name: 'Scarica il file' }).click();
    const file = await arrivo;
    const percorso = await file.path();
    const durata = Math.round(performance.now() - inizio);
    await expect(this.finestra.getByText(/^File scaricato\./)).toBeVisible();
    const byte = await readFile(percorso);
    const testo = byte.toString('utf8');
    return {
      nome: file.suggestedFilename(),
      testo,
      sha256: createHash('sha256').update(byte).digest('hex'),
      righe: leggiRighe(testo),
      durata,
    };
  }

  async chiudi(): Promise<void> {
    await this.finestra
      .getByRole('button', { name: /^(Chiudi|Annulla)$/ })
      .last()
      .click();
    await expect(this.finestra).toHaveCount(0);
  }
}
