/** Porte e percorsi condivisi tra il launcher (`server.ts`), la config e le fixture E2E. */
import { fileURLToPath } from 'node:url';
import { porteE2e } from '@haccp/demo/porte';

/** Porte spostabili con `HACCP_OFFSET_PORTE` (multiplo di 10, vedi `demo/porte.ts`). */
const PORTE = porteE2e();

/** Porte dedicate: non si scontrano con `pnpm dev` (3000/5173). */
export const PORTA_WEB = PORTE.web;
export const PORTA_API = PORTE.api;
export const URL_WEB = `http://localhost:${String(PORTA_WEB)}`;
/**
 * Risponde solo quando servizi e dati demo sono pronti: è l'URL che Playwright attende prima
 * di iniziare i test (il web è pronto prima che i dati demo siano caricati).
 */
export const PORTA_PRONTO = PORTE.pronto;
export const URL_PRONTO = `http://127.0.0.1:${String(PORTA_PRONTO)}`;

/** Dove il launcher scrive l'URL admin del DB per le fixture (cartella ignorata da git). */
export const FILE_STATO = fileURLToPath(
  new URL(`./${PORTE.cartellaStato}/db.json`, import.meta.url),
);
/** Credenziali dei dati demo caricati dal launcher (F-136). */
export const FILE_DEMO = fileURLToPath(
  new URL(`./${PORTE.cartellaStato}/demo.json`, import.meta.url),
);

export interface StatoDb {
  urlAdmin: string;
}
