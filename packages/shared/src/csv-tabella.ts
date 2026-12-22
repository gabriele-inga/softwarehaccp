/**
 * Import CSV delle anagrafiche (F-279, corsia A): analisi generica delle tabelle «una riga = una
 * voce», con le stesse colonne dell'export della tabella. Riusa il lettore, i limiti tecnici e gli
 * schemi di richiesta/esito di F-312 (`csv-ricette.ts`): separatore `;`, `,` o tabulazione, BOM,
 * virgolette, apostrofo di difesa dalle formule. Ogni riga è validata con lo schema Zod della
 * creazione singola; nessun valore normativo.
 */
import type { z } from 'zod';
import {
  ERRORE_CODIFICA_CSV,
  LIMITI_IMPORT_CSV,
  leggiCsv,
  scriviCsv,
  type RigaImportCsv,
} from './csv-ricette.js';

/** Una colonna del CSV di una tabella. */
export interface ColonnaCsv {
  /** Titolo nel file, uguale a quello dell'export. */
  intestazione: string;
  /** Campo dello schema; `null` per le colonne calcolate, che l'import ignora. */
  campo: string | null;
}

export interface DefinizioneCsv<S extends z.ZodType> {
  colonne: readonly ColonnaCsv[];
  /** Campi la cui colonna deve esserci nel file. */
  obbligatori: readonly string[];
  /** Lo schema della creazione singola. */
  schema: S;
  /** Campo mostrato nell'anteprima come nome della riga. */
  campoNome: string;
  /** Celle di testo → valori per lo schema (numeri, elenchi); di norma il testo così com'è. */
  prepara?: (celle: Record<string, string>, errori: string[]) => Record<string, unknown>;
  /** Chiavi che identificano la voce: due righe del file con una chiave uguale sono doppioni. */
  chiavi: (dati: z.output<S>) => readonly string[];
  /** La voce c'è già nell'anagrafica (sarà aggiornata o saltata). */
  esistente: (dati: z.output<S>) => boolean;
}

export interface RigaAnalizzata<T> extends RigaImportCsv {
  /** Dati validati; `null` se la riga ha errori. */
  dati: T | null;
  /** Campi presenti nel file: gli altri non cambiano una voce già esistente. */
  presenti: readonly string[];
}

const norm = (t: string) => t.trim().replace(/\s+/g, ' ').toLocaleLowerCase('it');

/** Il file vuoto con le sole colonne importabili, da scaricare come modello. */
export function modelloCsv(colonne: readonly ColonnaCsv[]): string {
  return scriviCsv(
    colonne.filter((c) => c.campo !== null).map((c) => c.intestazione),
    [],
  );
}

function messaggio(issue: z.core.$ZodIssue): string {
  if (issue.code === 'too_big') return `testo troppo lungo (massimo ${String(issue.maximum)})`;
  if (issue.code === 'invalid_value') return 'valore non ammesso';
  if (issue.code === 'invalid_type') return 'valore mancante o non valido';
  return issue.message;
}

/**
 * Analizza il CSV di una tabella: errori del file (codifica, vuoto, troppe righe, colonna
 * obbligatoria mancante) oppure, per ogni riga, nome, stato (`nuova`/`esistente`), errori e dati.
 */
export function analizzaCsvTabella<S extends z.ZodType>(
  testo: string,
  d: DefinizioneCsv<S>,
): { errori: string[]; righe: RigaAnalizzata<z.output<S>>[] } {
  if (testo.includes('\uFFFD')) return { errori: [ERRORE_CODIFICA_CSV], righe: [] };
  const [intestazione, ...corpo] = leggiCsv(testo);
  if (!intestazione) return { errori: ['File vuoto'], righe: [] };
  if (corpo.length > LIMITI_IMPORT_CSV.righe)
    return { errori: [`Troppe righe (massimo ${String(LIMITI_IMPORT_CSV.righe)})`], righe: [] };
  const titoli = intestazione.map(norm);
  const importabili = d.colonne.filter(
    (c): c is ColonnaCsv & { campo: string } => c.campo !== null,
  );
  const posizioni = importabili
    .map((c) => ({ ...c, i: titoli.indexOf(norm(c.intestazione)) }))
    .filter((c) => c.i >= 0);
  const presenti = posizioni.map((c) => c.campo);
  const mancanti = importabili.filter(
    (c) => d.obbligatori.includes(c.campo) && !presenti.includes(c.campo),
  );
  if (mancanti.length > 0)
    return {
      errori: mancanti.map((c) => `Manca la colonna «${c.intestazione}»`),
      righe: [],
    };
  const titoloDi = new Map(importabili.map((c) => [c.campo, c.intestazione]));
  const viste = new Set<string>();
  const righe = corpo.map((r, k): RigaAnalizzata<z.output<S>> => {
    const celle: Record<string, string> = {};
    for (const c of posizioni) celle[c.campo] = r[c.i] ?? '';
    // F-405 (GASTRO-07): un a capo dentro la cella del nome (virgolette in Excel) diventa uno
    // spazio, come in anteprima: il modulo a mano non permette nomi su più righe.
    const nomeCella = celle[d.campoNome];
    if (nomeCella !== undefined) celle[d.campoNome] = nomeCella.replace(/\s+/g, ' ').trim();
    const errori: string[] = [];
    const valori = d.prepara ? d.prepara(celle, errori) : celle;
    const esito = d.schema.safeParse(valori);
    const nome = celle[d.campoNome] ?? '';
    if (!esito.success) {
      for (const issue of esito.error.issues) {
        // Il campo può stare dentro un oggetto (es. contatti.email): vale il nome più interno.
        const percorso = issue.path.map(String);
        const campo = percorso.findLast((c) => titoloDi.has(c)) ?? percorso[0] ?? '';
        errori.push(`${titoloDi.get(campo) ?? campo}: ${messaggio(issue)}`);
      }
      return { riga: k + 2, nome, stato: 'nuova', errori, dati: null, presenti };
    }
    const chiavi = d.chiavi(esito.data);
    if (chiavi.some((c) => viste.has(c))) errori.push('riga ripetuta nel file');
    for (const c of chiavi) viste.add(c);
    return {
      riga: k + 2,
      nome,
      stato: d.esistente(esito.data) ? 'esistente' : 'nuova',
      errori,
      dati: errori.length > 0 ? null : esito.data,
      presenti,
    };
  });
  return { errori: [], righe };
}

// ── Celle di testo → valori (per `prepara`) ──

/** «sì»/«no» (anche si, s, n, vero, falso, 1, 0); vuoto ⇒ `null`; altro ⇒ `undefined`. */
export function siNoCsv(testo: string): boolean | null | undefined {
  const t = norm(testo);
  if (t === '') return null;
  if (['sì', 'si', 's', 'vero', 'true', '1', 'x'].includes(t)) return true;
  if (['no', 'n', 'falso', 'false', '0'].includes(t)) return false;
  return undefined;
}
export const siNoTesto = (v: boolean | null | undefined) =>
  v === null || v === undefined ? '' : v ? 'sì' : 'no';

/** Data «gg/mm/aaaa» o «aaaa-mm-gg» in ISO; vuoto ⇒ `null`; non riconosciuta ⇒ `undefined`. */
export function dataCsv(testo: string): string | null | undefined {
  const t = testo.trim();
  if (t === '') return null;
  const it = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
  const iso = it
    ? `${it[3] ?? ''}-${(it[2] ?? '').padStart(2, '0')}-${(it[1] ?? '').padStart(2, '0')}`
    : t;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : undefined;
}
export const dataTesto = (iso: string | null | undefined) =>
  iso ? iso.slice(0, 10).split('-').reverse().join('/') : '';

/** Elenco in una cella («Latticini, Surgelati»; anche `|` o `;`), senza vuoti. */
export const elencoCsv = (testo: string) =>
  testo
    .split(/[,|;]/)
    .map((x) => x.trim())
    .filter((x) => x !== '');

// ── Riconoscere una voce già presente: un codice (se c'è), altrimenti il nome ──

interface CodiceNome {
  codice?: string | null | undefined;
  nome: string;
}
const chiaveCodice = (c: string) => c.replace(/[\s.-]/g, '').toUpperCase();

/** Chiave di una riga del file: il codice se c'è, altrimenti il nome. */
export const chiaviCodiceNomeCsv = (c: CodiceNome): string[] => [
  c.codice ? `codice:${chiaveCodice(c.codice)}` : `nome:${norm(c.nome)}`,
];

/**
 * Trova la voce già presente: per codice; se la riga non ce l'ha, per nome; se ce l'ha ma
 * nessuno lo usa, per nome tra le voci senza codice (così il file lo completa). Stesso nome con
 * codici diversi = voci diverse.
 */
export function indiceCodiceNomeCsv<T>(
  esistenti: readonly T[],
  di: (voce: T) => CodiceNome,
): (c: CodiceNome) => T | undefined {
  const perCodice = new Map<string, T>();
  const perNome = new Map<string, T>();
  const senzaCodice = new Map<string, T>();
  for (const e of esistenti) {
    const { codice, nome } = di(e);
    const n = norm(nome);
    if (codice) {
      if (!perCodice.has(chiaveCodice(codice))) perCodice.set(chiaveCodice(codice), e);
    } else if (!senzaCodice.has(n)) senzaCodice.set(n, e);
    if (!perNome.has(n)) perNome.set(n, e);
  }
  return (c) => {
    const n = norm(c.nome);
    if (!c.codice) return perNome.get(n);
    return perCodice.get(chiaveCodice(c.codice)) ?? senzaCodice.get(n);
  };
}
