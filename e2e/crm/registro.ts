/** Registro del CRM visto dal servizio (F-348) e, per confronto, letto dal database. */
import { expect, type Page } from '@playwright/test';
import postgres from 'postgres';
import { urlAdminDb } from './ambiente.js';
import { leggi } from './scheda.js';

export interface RigaRegistro {
  progressivo: number;
  il: string;
  attore: string;
  operatore: { id: string; nome: string } | null;
  azione: string;
  esito: string;
  azienda: { id: string; nome: string } | null;
  dettagli: Record<string, unknown>;
  indirizzo: string | null;
  browser: string | null;
}
export interface PaginaRegistro {
  righe: RigaRegistro[];
  altre: boolean;
  azienda?: { id: string; nome: string };
}

const indirizzo = (filtri: Record<string, string | number>): string =>
  `/api/registro?${new URLSearchParams(
    Object.entries(filtri).map(([k, v]) => [k, String(v)]),
  ).toString()}`;

export async function registro(
  page: Page,
  filtri: Record<string, string | number> = {},
): Promise<PaginaRegistro> {
  const r = await leggi(page, indirizzo(filtri));
  expect(r.stato, JSON.stringify(filtri)).toBe(200);
  return r.corpo as PaginaRegistro;
}

/** Stato della risposta a una richiesta che va rifiutata. */
export const statoRegistro = async (
  page: Page,
  filtri: Record<string, string | number>,
): Promise<number> => (await leggi(page, indirizzo(filtri))).stato;

/** Righe scritte davvero, dalla più recente. */
export async function righeNelDatabase(
  operatoreId: string,
): Promise<{ progressivo: number; azione: string; dettagli: Record<string, unknown> }[]> {
  const sql = postgres(urlAdminDb(), { max: 1, onnotice: () => undefined });
  try {
    return await sql<{ progressivo: number; azione: string; dettagli: Record<string, unknown> }[]>`
      select progressivo::int, azione, dettagli from crm.registro
      where operatore_id = ${operatoreId} order by progressivo desc`;
  } finally {
    await sql.end({ timeout: 5 });
  }
}
