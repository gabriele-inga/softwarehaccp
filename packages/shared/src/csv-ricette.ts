/**
 * Import/export CSV delle schede delle materie prime e delle ricette (F-312, corsia B).
 * Formato dei fogli di calcolo italiani: separatore `;` (in lettura anche `,` o tabulazione),
 * virgolette doppie, BOM UTF-8, decimali con la virgola o il punto. Nessun valore normativo:
 * le colonne sono quelle delle schede (F-301) e della composizione (F-300).
 * Le celle esportate che iniziano con `=`, `+`, `-`, `@`, tabulazione, ritorno a capo o a capo hanno un
 * apostrofo davanti (difesa dalla «formula injection» nei fogli di calcolo); in lettura
 * l'apostrofo iniziale si toglie.
 */
import { z } from 'zod';
import { CODICI_ALLERGENI, type CodiceAllergene } from './dati-normativi/allergeni-ue.js';
import { CODICI_NUTRIENTI } from './dati-normativi/nutrienti-ue.js';
import {
  RIFERIMENTI_NUTRIENTI,
  UNITA_COSTO,
  schemaDatiSchedaMateria,
  type DatiSchedaMateria,
} from './materie-prime.js';
import { RIGHE_MAX_COMPOSIZIONE, TIPI_RICETTA, UNITA_INGREDIENTE } from './ricette.js';

/**
 * F-314: un file salvato in una codifica diversa da UTF-8 (es. Windows-1252 da Excel) arriva
 * con il carattere di sostituzione al posto delle lettere accentate: si rifiuta invece di
 * importare nomi storpiati.
 */
export const ERRORE_CODIFICA_CSV =
  'Il file non è in UTF-8: salvalo come «CSV UTF-8» e riprova (le lettere accentate risultano illeggibili)';
const codificaErrata = (testo: string) => testo.includes('\uFFFD');

/** Limiti tecnici dell'import (non normativi): dimensione del testo e righe. */
export const LIMITI_IMPORT_CSV = { caratteri: 1_000_000, righe: 5000 } as const;

const BOM = '﻿';

/** Testo della cella reso innocuo per i fogli di calcolo. */
export function cellaSicura(v: string | number | null | undefined): string {
  const t = v === null || v === undefined ? '' : String(v);
  // Anche «'=…» riceve l'apostrofo: in lettura se ne toglie sempre uno solo.
  const sicura = /^'*[=+\-@\t\r\n]/.test(t) ? `'${t}` : t;
  return /[;"\n\r]/.test(sicura) ? `"${sicura.replaceAll('"', '""')}"` : sicura;
}

export function scriviCsv(
  intestazione: readonly string[],
  righe: readonly (readonly (string | number | null)[])[],
): string {
  return `${BOM}${[intestazione, ...righe].map((r) => r.map(cellaSicura).join(';')).join('\r\n')}\r\n`;
}

/** Legge il CSV in righe di celle (separatore dedotto dalla prima riga). */
export function leggiCsv(testo: string): string[][] {
  const s = testo.startsWith(BOM) ? testo.slice(1) : testo;
  const primaRiga = s.split(/\r?\n/, 1)[0] ?? '';
  const sep = [';', '\t', ','].find((c) => primaRiga.includes(c)) ?? ';';
  const righe: string[][] = [];
  let riga: string[] = [];
  let cella = '';
  let virgolette = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (virgolette) {
      if (c === '"' && s[i + 1] === '"') {
        cella += '"';
        i++;
      } else if (c === '"') virgolette = false;
      else cella += c;
    } else if (c === '"' && cella === '') virgolette = true;
    else if (c === sep) {
      riga.push(cella);
      cella = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      riga.push(cella);
      righe.push(riga);
      riga = [];
      cella = '';
    } else cella += c;
  }
  if (cella !== '' || riga.length > 0) {
    riga.push(cella);
    righe.push(riga);
  }
  // Apostrofo di difesa tolto; righe del tutto vuote ignorate.
  return righe
    .map((r) => r.map((x) => (/^'+[=+\-@\t\r\n]/.test(x) ? x.slice(1) : x).trim()))
    .filter((r) => r.some((x) => x !== ''));
}

/** Numero italiano o inglese («1.234,5», «1234.5»); `null` se vuoto, `NaN` se errato. */
export function numeroCsv(t: string): number | null {
  const s = t.trim();
  if (s === '') return null;
  const n = s.includes(',') ? s.replaceAll('.', '').replace(',', '.') : s;
  return /^\d+(\.\d+)?$/.test(n) ? Number(n) : Number.NaN;
}
const numeroTesto = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));

// ── Schede delle materie prime ──

/** Colonne dell'export/import delle schede, nell'ordine. */
export const COLONNE_CSV_MATERIE = [
  'nome',
  'allergeni',
  'tracce',
  'riferimento_nutrienti',
  ...CODICI_NUTRIENTI,
  'costo_acquisto',
  'costo_unita',
  'peso_unitario_g',
  'densita_g_ml',
] as const;

/** Parola per «dichiarata senza allergeni» (vuoto = non indicato). */
export const NESSUN_ALLERGENE_CSV = 'nessuno';

const elencoCsv = (a: readonly string[] | null) =>
  a === null ? '' : a.length === 0 ? NESSUN_ALLERGENE_CSV : a.join(',');

export interface SchedaCsv {
  nome: string;
  allergeni: readonly string[] | null;
  tracce: readonly string[] | null;
  riferimentoNutrienti: string;
  nutrienti: Partial<Record<string, number>>;
  costoAcquisto: number | null;
  costoUnita: string | null;
  pesoUnitarioG: number | null;
  densitaGMl: number | null;
}

export function csvSchede(schede: readonly SchedaCsv[]): string {
  return scriviCsv(
    COLONNE_CSV_MATERIE,
    schede.map((s) => [
      s.nome,
      elencoCsv(s.allergeni),
      elencoCsv(s.tracce),
      s.riferimentoNutrienti,
      ...CODICI_NUTRIENTI.map((c) => numeroTesto(s.nutrienti[c] ?? null)),
      numeroTesto(s.costoAcquisto),
      s.costoUnita ?? '',
      numeroTesto(s.pesoUnitarioG),
      numeroTesto(s.densitaGMl),
    ]),
  );
}

/** Esito di una riga dell'import: `nuova` (si crea), `esistente` (stessa materia per nome). */
export const schemaRigaImportCsv = z.object({
  riga: z.number().int(),
  nome: z.string(),
  stato: z.enum(['nuova', 'esistente']),
  errori: z.array(z.string()),
});
export type RigaImportCsv = z.infer<typeof schemaRigaImportCsv>;

/** Richiesta di import: senza `conferma` solo anteprima; `sovrascrivi` aggiorna le esistenti. */
export const schemaRichiestaImportCsv = z.object({
  csv: z.string().max(LIMITI_IMPORT_CSV.caratteri),
  conferma: z.boolean().default(false),
  sovrascrivi: z.boolean().default(false),
});
export type RichiestaImportCsv = z.input<typeof schemaRichiestaImportCsv>;

export const schemaEsitoImportCsv = z
  .object({
    righe: z.array(schemaRigaImportCsv),
    /** Errori del file (intestazione, dimensione), non di una riga. */
    errori: z.array(z.string()),
    applicato: z.boolean(),
    create: z.number().int(),
    aggiornate: z.number().int(),
    saltate: z.number().int(),
  })
  .meta({ id: 'EsitoImportCsv' });
export type EsitoImportCsv = z.infer<typeof schemaEsitoImportCsv>;

/** Normalizza il nome per il confronto (spazi e maiuscole). */
export const chiaveNome = (n: string) => n.trim().replace(/\s+/g, ' ').toLocaleLowerCase('it');

function elencoLetto(
  t: string,
  campo: string,
  errori: string[],
): CodiceAllergene[] | null | undefined {
  const s = t.trim().toLowerCase();
  if (s === '') return null;
  if (s === NESSUN_ALLERGENE_CSV) return [];
  const voci = s.split(/[,|]/).map((x) => x.trim().replaceAll(' ', '_'));
  const ignoti = voci.filter((v) => !(CODICI_ALLERGENI as readonly string[]).includes(v));
  if (ignoti.length > 0) {
    errori.push(`${campo}: codici non riconosciuti (${ignoti.join(', ')})`);
    return undefined;
  }
  return [...new Set(voci)] as CodiceAllergene[];
}

/** Intestazione → indice delle colonne note; errori per quelle obbligatorie mancanti. */
function indici<T extends string>(
  intestazione: readonly string[],
  colonne: readonly T[],
  obbligatorie: readonly T[],
) {
  const norm = intestazione.map((h) => h.trim().toLowerCase());
  const pos = new Map(colonne.map((c) => [c, norm.indexOf(c)] as const));
  const mancanti = obbligatorie.filter((c) => (pos.get(c) ?? -1) < 0);
  return { pos, mancanti };
}

export interface AnalisiSchede {
  errori: string[];
  righe: (RigaImportCsv & { dati: DatiSchedaMateria })[];
}

/**
 * Analizza il CSV delle schede: per riga, nome, stato rispetto ai nomi già presenti e dati
 * validati come nel modulo della scheda (le colonne assenti non cambiano i dati esistenti).
 */
export function analizzaCsvSchede(
  testo: string,
  nomiEsistenti: ReadonlySet<string>,
): AnalisiSchede {
  if (codificaErrata(testo)) return { errori: [ERRORE_CODIFICA_CSV], righe: [] };
  const tabella = leggiCsv(testo);
  const [intestazione, ...corpo] = tabella;
  if (!intestazione) return { errori: ['File vuoto'], righe: [] };
  if (corpo.length > LIMITI_IMPORT_CSV.righe)
    return { errori: [`Troppe righe (massimo ${String(LIMITI_IMPORT_CSV.righe)})`], righe: [] };
  const { pos, mancanti } = indici(intestazione, COLONNE_CSV_MATERIE, ['nome']);
  if (mancanti.length > 0) return { errori: ['Manca la colonna «nome»'], righe: [] };
  const viste = new Set<string>();
  const righe = corpo.map((r, k) => {
    const cella = (c: (typeof COLONNE_CSV_MATERIE)[number]) => {
      const i = pos.get(c) ?? -1;
      return i < 0 ? undefined : (r[i] ?? '');
    };
    const errori: string[] = [];
    const nome = (cella('nome') ?? '').replace(/\s+/g, ' ');
    if (!nome) errori.push('nome mancante');
    if (nome.length > 120) errori.push('nome troppo lungo');
    const chiave = chiaveNome(nome);
    if (nome && viste.has(chiave)) errori.push('nome ripetuto nel file');
    viste.add(chiave);
    const dati: Record<string, unknown> = {};
    const numero = (c: (typeof COLONNE_CSV_MATERIE)[number], campo: string) => {
      const t = cella(c);
      if (t === undefined) return;
      const n = numeroCsv(t);
      if (Number.isNaN(n)) errori.push(`${c}: numero non valido`);
      else dati[campo] = n;
    };
    const nutrienti: Record<string, number> = {};
    let conNutrienti = false;
    for (const c of CODICI_NUTRIENTI) {
      const t = cella(c);
      if (t === undefined) continue;
      conNutrienti = true;
      const n = numeroCsv(t);
      if (Number.isNaN(n)) errori.push(`${c}: numero non valido`);
      else if (n !== null) nutrienti[c] = n;
    }
    if (conNutrienti) dati['nutrienti'] = nutrienti;
    for (const [c, campo] of [
      ['allergeni', 'allergeni'],
      ['tracce', 'tracce'],
    ] as const) {
      const t = cella(c);
      if (t === undefined) continue;
      const v = elencoLetto(t, c, errori);
      if (v !== undefined) dati[campo] = v;
    }
    const rif = cella('riferimento_nutrienti');
    if (rif) {
      if ((RIFERIMENTI_NUTRIENTI as readonly string[]).includes(rif))
        dati['riferimentoNutrienti'] = rif;
      else errori.push(`riferimento_nutrienti: usare ${RIFERIMENTI_NUTRIENTI.join(' o ')}`);
    }
    numero('costo_acquisto', 'costoAcquisto');
    const unita = cella('costo_unita');
    if (unita !== undefined) {
      if (unita === '') dati['costoUnita'] = null;
      else if ((UNITA_COSTO as readonly string[]).includes(unita)) dati['costoUnita'] = unita;
      else errori.push(`costo_unita: usare ${UNITA_COSTO.join(', ')}`);
    }
    numero('peso_unitario_g', 'pesoUnitarioG');
    numero('densita_g_ml', 'densitaGMl');
    const allergeni = dati['allergeni'] as string[] | null | undefined;
    const tracce = dati['tracce'] as string[] | null | undefined;
    const doppie = (tracce ?? []).filter((x) => (allergeni ?? []).includes(x));
    if (doppie.length > 0) errori.push(`tracce già tra gli allergeni (${doppie.join(', ')})`);
    if (((dati['costoAcquisto'] ?? null) === null) !== ((dati['costoUnita'] ?? null) === null))
      errori.push('costo d’acquisto e unità vanno indicati insieme');
    const valida = schemaDatiSchedaMateria.safeParse(dati);
    if (!valida.success && errori.length === 0) errori.push('valori fuori dai limiti ammessi');
    return {
      riga: k + 2,
      nome,
      stato: nomiEsistenti.has(chiave) ? ('esistente' as const) : ('nuova' as const),
      errori,
      dati: valida.success ? valida.data : {},
    };
  });
  return { errori: [], righe };
}

// ── Ricette (una riga per riga di composizione) ──

export const COLONNE_CSV_RICETTE = [
  'ricetta',
  'tipo',
  'resa_percentuale',
  'peso_porzione_g',
  'porzioni_per_ricetta',
  'ingrediente',
  'quantita',
  'unita',
] as const;

export interface RicettaCsv {
  nome: string;
  tipo: string;
  resaPercentuale: number | null;
  pesoPorzioneG: number | null;
  porzioniPerRicetta: number | null;
  righe: readonly { ingrediente: string; quantita: number; unita: string }[];
}

export function csvRicette(ricette: readonly RicettaCsv[]): string {
  return scriviCsv(
    COLONNE_CSV_RICETTE,
    ricette.flatMap((r) => {
      const testa = [
        r.nome,
        r.tipo,
        numeroTesto(r.resaPercentuale),
        numeroTesto(r.pesoPorzioneG),
        numeroTesto(r.porzioniPerRicetta),
      ];
      return r.righe.length === 0
        ? [[...testa, '', '', '']]
        : r.righe.map((x) => [...testa, x.ingrediente, numeroTesto(x.quantita), x.unita]);
    }),
  );
}

export interface RicettaAnalizzata extends RigaImportCsv {
  tipo: (typeof TIPI_RICETTA)[number];
  resaPercentuale: number | null;
  pesoPorzioneG: number | null;
  porzioniPerRicetta: number | null;
  righe: {
    ingrediente: string;
    /** Materia prima o ricetta (anche tra quelle del file) a cui rimanda il nome. */
    tipoIngrediente: 'materia' | 'ricetta';
    quantita: number;
    unita: (typeof UNITA_INGREDIENTE)[number];
  }[];
}

/**
 * Analizza il CSV delle ricette: le righe con lo stesso nome di ricetta formano la sua
 * composizione (nell'ordine del file); l'ingrediente è una materia prima per nome, altrimenti
 * una ricetta (già presente o nel file). Un ingrediente ignoto è un errore: non si creano
 * materie prime dall'import delle ricette.
 */
export function analizzaCsvRicette(
  testo: string,
  materie: ReadonlySet<string>,
  ricetteEsistenti: ReadonlySet<string>,
): { errori: string[]; ricette: RicettaAnalizzata[] } {
  if (codificaErrata(testo)) return { errori: [ERRORE_CODIFICA_CSV], ricette: [] };
  const tabella = leggiCsv(testo);
  const [intestazione, ...corpo] = tabella;
  if (!intestazione) return { errori: ['File vuoto'], ricette: [] };
  if (corpo.length > LIMITI_IMPORT_CSV.righe)
    return { errori: [`Troppe righe (massimo ${String(LIMITI_IMPORT_CSV.righe)})`], ricette: [] };
  const { pos, mancanti } = indici(intestazione, COLONNE_CSV_RICETTE, ['ricetta']);
  if (mancanti.length > 0) return { errori: ['Manca la colonna «ricetta»'], ricette: [] };
  const perNome = new Map<string, RicettaAnalizzata>();
  corpo.forEach((r, k) => {
    const cella = (c: (typeof COLONNE_CSV_RICETTE)[number]) => {
      const i = pos.get(c) ?? -1;
      return i < 0 ? '' : (r[i] ?? '');
    };
    const nome = cella('ricetta').replace(/\s+/g, ' ');
    const chiave = chiaveNome(nome);
    let ric = perNome.get(chiave);
    if (!ric) {
      const errori: string[] = [];
      if (!nome) errori.push('nome della ricetta mancante');
      if (nome.length > 80) errori.push('nome della ricetta troppo lungo');
      const tipoTesto = cella('tipo') || 'prodotto';
      const tipo = TIPI_RICETTA.find((t) => t === tipoTesto);
      if (!tipo) errori.push(`tipo: usare ${TIPI_RICETTA.join(' o ')}`);
      const num = (c: (typeof COLONNE_CSV_RICETTE)[number], intero = false) => {
        const n = numeroCsv(cella(c));
        if (n === null) return null;
        if (Number.isNaN(n) || n <= 0 || (intero && !Number.isInteger(n))) {
          errori.push(`${c}: numero non valido`);
          return null;
        }
        return n;
      };
      ric = {
        riga: k + 2,
        nome,
        stato: ricetteEsistenti.has(chiave) ? 'esistente' : 'nuova',
        errori,
        tipo: tipo ?? 'prodotto',
        resaPercentuale: num('resa_percentuale'),
        pesoPorzioneG: num('peso_porzione_g'),
        porzioniPerRicetta: num('porzioni_per_ricetta', true),
        righe: [],
      };
      perNome.set(chiave, ric);
    }
    const ingrediente = cella('ingrediente').replace(/\s+/g, ' ');
    if (!ingrediente) return; // ricetta senza composizione
    const q = numeroCsv(cella('quantita'));
    const unita = UNITA_INGREDIENTE.find((u) => u === cella('unita'));
    const riga = `riga ${String(k + 2)}`;
    if (q === null || Number.isNaN(q) || q <= 0 || q > 1_000_000)
      ric.errori.push(`${riga}: quantità non valida`);
    if (!unita) ric.errori.push(`${riga}: unità (usare ${UNITA_INGREDIENTE.join(', ')})`);
    if (ric.righe.length >= RIGHE_MAX_COMPOSIZIONE)
      ric.errori.push(`${riga}: oltre ${String(RIGHE_MAX_COMPOSIZIONE)} ingredienti`);
    if (q !== null && !Number.isNaN(q) && q > 0 && unita)
      ric.righe.push({ ingrediente, tipoIngrediente: 'materia', quantita: q, unita });
  });
  // Ingredienti risolti dopo aver letto tutto il file (un semilavorato può seguire).
  for (const ric of perNome.values())
    for (const x of ric.righe) {
      const c = chiaveNome(x.ingrediente);
      if (materie.has(c)) x.tipoIngrediente = 'materia';
      else if (perNome.has(c) || ricetteEsistenti.has(c)) {
        x.tipoIngrediente = 'ricetta';
        if (c === chiaveNome(ric.nome)) ric.errori.push(`«${x.ingrediente}» usa sé stessa`);
      } else ric.errori.push(`«${x.ingrediente}»: né materia prima né ricetta`);
    }
  return { errori: [], ricette: [...perNome.values()] };
}
