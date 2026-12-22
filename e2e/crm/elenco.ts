/**
 * Elenco delle aziende visto dal servizio e valori attesi dal calcolo indipendente
 * (`verifica/calcolo.ts`). Qui niente testi della pagina: stanno in `pagina-elenco.ts`.
 */
import { expect, type Page } from '@playwright/test';
import postgres from 'postgres';
import { urlAdminDb } from './ambiente.js';
import { ATTESI, AZIENDE_TESTI_DIFFICILI } from './attesi.js';
import { calcola, giorniFa, giornoRoma, leggiGrezzi, type Misure } from './verifica/calcolo.js';

export interface RigaElenco {
  id: string;
  ragioneSociale: string;
  piva: string | null;
  comuni: string[];
  sediAttive: number;
  stato: string;
  piano: string;
  iscrittaIl: string;
  ultimoAccesso: string | null;
  utentiAttivi7: number;
  utentiAttivi30: number;
  operazioni7: number;
  indicatore: string | null;
  indicatoreRegola: number | null;
  indicatoreNumeri: Record<string, number>;
  fineProva: string | null;
  statoCommerciale: string;
  etichette: { id: string; nome: string; colore: string }[];
  /** Scadenza del promemoria aperto più vicino, di chiunque sia (F-357). */
  prossimoPromemoria: string | null;
}

export interface RispostaElenco {
  aziende: RigaElenco[];
  totale: number;
  conteggi: { tutte: number; inScadenza: number; daRichiamare: number };
  oggi: string;
  calcolatoIl: string | null;
  riepilogoVecchio: boolean;
}

export interface FiltriElenco {
  cerca?: string;
  stato?: string;
  piano?: string;
  indicatore?: string;
  statoCommerciale?: string;
  etichetta?: string;
  vista?: 'in_scadenza' | 'da_richiamare';
  ordina?: 'nome' | 'iscrizione' | 'ultimo_accesso' | 'indicatore' | 'fine_prova';
  direzione?: 'asc' | 'desc';
  pagina?: number;
  perPagina?: number;
}

/** Aziende di esempio (`AZIENDE_CRM`): i 14 profili e le 4 dai testi difficili. */
export const NOMI_ESEMPIO = [...ATTESI.map((a) => a.ragioneSociale), ...AZIENDE_TESTI_DIFFICILI];

/** Chiede l'elenco al servizio con la sessione già aperta nel browser. */
export async function cercaAziende(page: Page, filtri: FiltriElenco = {}): Promise<RispostaElenco> {
  const { stato, corpo } = await page.evaluate(async (dati) => {
    const r = await fetch('/api/aziende/cerca', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-requested-with': 'crm' },
      body: JSON.stringify(dati),
    });
    return { stato: r.status, corpo: await r.text() };
  }, filtri);
  expect(stato, `ricerca ${JSON.stringify(filtri)}`).toBe(200);
  return JSON.parse(corpo) as RispostaElenco;
}

/** Tutte le righe che rispettano i filtri, una pagina dopo l'altra. */
export async function tutteLeAziende(
  page: Page,
  filtri: FiltriElenco = {},
): Promise<RispostaElenco> {
  const prima = await cercaAziende(page, { ...filtri, pagina: 1, perPagina: 100 });
  const aziende = [...prima.aziende];
  for (let pagina = 2; aziende.length < prima.totale; pagina++) {
    const r = await cercaAziende(page, { ...filtri, pagina, perPagina: 100 });
    expect(r.calcolatoIl, 'nessun ricalcolo tra una pagina e l’altra').toBe(prima.calcolatoIl);
    expect(r.aziende.length, `pagina ${String(pagina)} non vuota`).toBeGreaterThan(0);
    aziende.push(...r.aziende);
  }
  expect(new Set(aziende.map((a) => a.id)).size, 'nessuna riga ripetuta').toBe(prima.totale);
  return { ...prima, aziende };
}

/** Il primo calcolo parte all'avvio del servizio e può finire dopo l'apertura della pagina. */
export async function aspettaIlCalcolo(page: Page, timeout = 30_000): Promise<Date> {
  let il: string | null = null;
  await expect
    .poll(async () => (il = (await cercaAziende(page, { perPagina: 1 })).calcolatoIl), {
      message: 'primo calcolo dei riepiloghi',
      timeout,
    })
    .not.toBeNull();
  return new Date(il ?? '');
}

/** Misure rifatte dalle tabelle grezze all'istante dichiarato dal CRM. Chiave: id dell'azienda. */
export async function misureIndipendenti(calcolatoIl: Date): Promise<Map<string, Misure>> {
  const sql = postgres(urlAdminDb(), { max: 1, onnotice: () => undefined });
  try {
    return calcola(await leggiGrezzi(sql), calcolatoIl);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

/** Numeri che accompagnano ogni regola dell'indicatore (contratto F-346). */
function numeriDellaRegola(m: Misure, giornoCalcolo: string): Record<string, number> {
  const giorniAccesso = m.ultimoAccesso ? giorniFa(m.ultimoAccesso, giornoCalcolo) : null;
  const accesso: Record<string, number> = giorniAccesso === null ? {} : { giorniAccesso };
  switch (m.regola) {
    case 1:
      return { giorniIscrizione: m.eta };
    case 2:
    case 4:
      return accesso;
    case 6:
      return { passi: m.passiFatti };
    case 7:
      return { ...accesso, operazioni7: m.operazioni7 };
    default:
      return {};
  }
}

/** Le colonne dell'elenco che nascono da un calcolo, come le deve dare il servizio. */
export function rigaAttesa(m: Misure, calcolatoIl: Date) {
  return {
    id: m.aziendaId,
    ragioneSociale: m.ragioneSociale,
    comuni: [...m.comuni].sort(),
    sediAttive: m.sediAttive,
    stato: m.stato,
    piano: m.piano,
    iscrittaIl: m.iscrittaIl,
    ultimoAccesso: m.ultimoAccesso,
    utentiAttivi7: m.utentiAttivi7,
    utentiAttivi30: m.utentiAttivi30,
    operazioni7: m.operazioni7,
    indicatore: m.indicatore,
    indicatoreRegola: m.regola,
    indicatoreNumeri: numeriDellaRegola(m, giornoRoma(calcolatoIl)),
    fineProva: m.fineProva,
  };
}

/** Una riga del servizio ridotta alle stesse colonne. */
export function rigaMostrata(r: RigaElenco): ReturnType<typeof rigaAttesa> {
  return {
    id: r.id,
    ragioneSociale: r.ragioneSociale,
    comuni: [...r.comuni].sort(),
    sediAttive: r.sediAttive,
    stato: r.stato,
    piano: r.piano,
    iscrittaIl: r.iscrittaIl,
    ultimoAccesso: r.ultimoAccesso,
    utentiAttivi7: r.utentiAttivi7,
    utentiAttivi30: r.utentiAttivi30,
    operazioni7: r.operazioni7,
    indicatore: r.indicatore as Misure['indicatore'],
    indicatoreRegola: r.indicatoreRegola ?? -1,
    indicatoreNumeri: r.indicatoreNumeri,
    fineProva: r.fineProva,
  };
}

/** Ordine atteso dei nomi: «mai» è l'accesso più lontano, a parità decide l'id. */
export function inOrdine(
  misure: Misure[],
  chiave: 'ultimoAccesso' | 'iscrittaIl',
  direzione: 'asc' | 'desc',
): string[] {
  const verso = direzione === 'asc' ? 1 : -1;
  const confronta = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  return [...misure]
    .sort(
      (a, b) =>
        verso * confronta(a[chiave] ?? '', b[chiave] ?? '') || confronta(a.aziendaId, b.aziendaId),
    )
    .map((m) => m.ragioneSociale);
}
