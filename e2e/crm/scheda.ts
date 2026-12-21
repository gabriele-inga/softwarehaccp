/**
 * Scheda dell'azienda vista dal servizio (F-348) e valori attesi rifatti dalle tabelle grezze. I
 * numeri si riferiscono a `calcolatoIl`, come nell'elenco; l'attività si legge al momento.
 */
import { expect, type Page } from '@playwright/test';
import postgres from 'postgres';
import { urlAdminDb } from './ambiente.js';
import { giornoRoma } from './verifica/calcolo.js';

export interface Scheda {
  azienda: {
    id: string;
    ragioneSociale: string;
    piva: string | null;
    tipologiaAttivita: string | null;
    stato: string;
    piano: string;
    eccezioni: Record<string, boolean>;
    iscrittaIl: string;
    sedi: { nome: string; comune: string | null; provincia: string | null; archiviata: boolean }[];
  };
  riepilogo: {
    ultimoAccesso: string | null;
    ultimaOperazione: string | null;
    utentiAttivi7: number;
    utentiAttivi30: number;
    utentiTotali: number;
    operazioni7: number;
    operazioni30: number;
    spazioByte: number;
    indicatore: string | null;
    indicatoreRegola: number | null;
    indicatoreNumeri: Record<string, number>;
    passi: Record<'sede' | 'invito' | 'giro' | 'registrazione', string | null>;
  } | null;
  commerciale: {
    statoCommerciale: string;
    fineProva: string | null;
    assegnatario: { id: string; nome: string } | null;
  };
  referenti: {
    id: string;
    nome: string;
    ruolo: string | null;
    telefono: string | null;
    email: string | null;
    principale: boolean;
    versione: number;
  }[];
  etichette: { id: string; nome: string; colore: string }[];
  oggi: string;
  calcolatoIl: string | null;
  riepilogoVecchio: boolean;
}

export interface Voce {
  modulo: string;
  operazioni: number;
}
export interface Utilizzo {
  perModulo: Voce[];
  totale: number;
  settimane: { dal: string; operazioni: number; utentiAttivi: number }[];
  calcolatoIl: string | null;
}
export interface Attivita {
  dal: string;
  al: string;
  giorni: { giorno: string; operazioni: number; voci: Voce[] }[];
  precedente: string | null;
}

/** Lettura dal servizio con la sessione già aperta nel browser. */
export async function leggi(
  page: Page,
  percorso: string,
): Promise<{ stato: number; corpo: unknown }> {
  const { stato, testo } = await page.evaluate(async (p) => {
    const r = await fetch(p, { headers: { 'x-requested-with': 'crm' } });
    return { stato: r.status, testo: await r.text() };
  }, percorso);
  return { stato, corpo: JSON.parse(testo) as unknown };
}

async function leggiBene<T>(page: Page, percorso: string): Promise<T> {
  const r = await leggi(page, percorso);
  expect(r.stato, percorso).toBe(200);
  return r.corpo as T;
}

export const scheda = (page: Page, id: string): Promise<Scheda> =>
  leggiBene(page, `/api/aziende/${id}`);
export const utilizzo = (page: Page, id: string, periodo: number): Promise<Utilizzo> =>
  leggiBene(page, `/api/aziende/${id}/utilizzo?periodo=${String(periodo)}`);
export const attivita = (
  page: Page,
  id: string,
  parametri: Record<string, string> = {},
): Promise<Attivita> =>
  leggiBene(page, `/api/aziende/${id}/attivita?${new URLSearchParams(parametri).toString()}`);

// ── Valori attesi ──

/** Modulo dei soli tipi usati dalle aziende di esempio, riscritto a mano (docs/12-crm.md §2.3). */
const MODULO: Record<string, string> = {
  registrazione: 'registri',
  voce_piano_pulizie: 'pulizie',
  lotto_produzione: 'tracciabilita',
  non_conformita: 'non_conformita',
  documento: 'documenti',
  piano_versione: 'piano_haccp',
  azienda: 'configurazione',
};

export interface OperazioneGrezza {
  giorno: string;
  modulo: string;
}

/** Operazioni degli utenti di un'azienda fino a quell'istante, con il giorno a Roma. */
export async function operazioniGrezze(aziendaId: string, fino: Date): Promise<OperazioneGrezza[]> {
  const sql = postgres(urlAdminDb(), { max: 1, onnotice: () => undefined });
  try {
    const righe = await sql<{ il: Date; entita_tipo: string }[]>`
      select il, entita_tipo from audit_log
      where tenant_id = ${aziendaId} and attore = 'utente' and il <= ${fino}`;
    return righe.map((r) => {
      const modulo = MODULO[r.entita_tipo];
      if (!modulo) throw new Error(`tipo senza modulo nella prova: ${r.entita_tipo}`);
      return { giorno: giornoRoma(r.il), modulo };
    });
  } finally {
    await sql.end({ timeout: 5 });
  }
}

export const piuGiorni = (giorno: string, n: number): string =>
  new Date(Date.parse(`${giorno}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Quante operazioni per modulo. */
export function perModulo(operazioni: OperazioneGrezza[]): Record<string, number> {
  const r: Record<string, number> = {};
  for (const { modulo } of operazioni) r[modulo] = (r[modulo] ?? 0) + 1;
  return r;
}

/** Le voci del servizio nella stessa forma: ogni modulo una volta sola, mai a zero, in ordine. */
export function daVoci(voci: Voce[]): Record<string, number> {
  const quante = voci.map((v) => v.operazioni);
  expect(quante, 'dal modulo più usato').toEqual([...quante].sort((a, b) => b - a));
  expect(Math.min(1, ...quante), 'solo moduli usati').toBe(1);
  expect(new Set(voci.map((v) => v.modulo)).size, 'moduli ripetuti').toBe(voci.length);
  return Object.fromEntries(voci.map((v) => [v.modulo, v.operazioni]));
}

/** Le ultime 12 settimane, dal lunedì, zeri compresi; l'ultima è quella in corso. */
export function settimaneAttese(
  operazioni: OperazioneGrezza[],
  oggi: string,
): { dal: string; operazioni: number }[] {
  const daLunedi = (new Date(`${oggi}T00:00:00Z`).getUTCDay() + 6) % 7;
  const lunedi = piuGiorni(oggi, -daLunedi);
  return Array.from({ length: 12 }, (_, i) => {
    const dal = piuGiorni(lunedi, (i - 11) * 7);
    const al = piuGiorni(dal, 6);
    return { dal, operazioni: operazioni.filter((o) => o.giorno >= dal && o.giorno <= al).length };
  });
}

/** Operazioni per giorno e per modulo, solo i giorni che ne hanno, dal più recente. */
export function giorniAttesi(
  operazioni: OperazioneGrezza[],
): { giorno: string; operazioni: number; voci: Record<string, number> }[] {
  return [...new Set(operazioni.map((o) => o.giorno))]
    .sort()
    .reverse()
    .map((giorno) => {
      const sue = operazioni.filter((o) => o.giorno === giorno);
      return { giorno, operazioni: sue.length, voci: perModulo(sue) };
    });
}
