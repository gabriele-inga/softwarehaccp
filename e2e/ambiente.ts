/** Porte e percorsi condivisi tra il launcher (`server.ts`), la config e le fixture E2E. */
import { fileURLToPath } from 'node:url';

/** Porte dedicate: non si scontrano con `pnpm dev` (3000/5173). */
export const PORTA_WEB = 5174;
export const PORTA_API = 3100;
export const URL_WEB = `http://localhost:${String(PORTA_WEB)}`;
/**
 * Risponde solo quando servizi e dati demo sono pronti: è l'URL che Playwright attende prima
 * di iniziare i test (il web è pronto prima che i dati demo siano caricati).
 */
export const PORTA_PRONTO = 5175;
export const URL_PRONTO = `http://127.0.0.1:${String(PORTA_PRONTO)}`;

/** Dove il launcher scrive l'URL admin del DB per le fixture (cartella ignorata da git). */
export const FILE_STATO = fileURLToPath(new URL('./.stato/db.json', import.meta.url));
/** Credenziali dei dati demo caricati dal launcher (F-136). */
export const FILE_DEMO = fileURLToPath(new URL('./.stato/demo.json', import.meta.url));

export interface StatoDb {
  urlAdmin: string;
}
