/** Indirizzi e file delle prove del CRM: scritti da `e2e/server.ts` nella cartella di stato. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { CredenzialiCrm } from '@haccp/demo/crm';
import { indirizzoCrm, porteCrmE2e } from '@haccp/demo/porte';
import { FILE_STATO, type StatoDb } from '../ambiente.js';

export const PORTA_CRM = porteCrmE2e().servizio;
/** Il nome scritto nel browser: il servizio rifiuta ogni altro `Host`. */
export const URL_CRM = indirizzoCrm(PORTA_CRM);

/** Destinatari degli avvisi (`AVVISI_DEMO` di `demo/crm.ts`), riscritti qui apposta. */
export const TITOLARI = ['titolare.uno@example.test', 'titolare.due@example.test'];

const CARTELLA_STATO = dirname(FILE_STATO);

export interface StatoCrm {
  url: string;
  operatori: (CredenzialiCrm & { id: string })[];
  /** Cartella dove il ricevitore SMTP locale salva le email di avviso. */
  email: string;
}

export const statoCrm = (): StatoCrm =>
  JSON.parse(readFileSync(join(CARTELLA_STATO, 'crm.json'), 'utf8')) as StatoCrm;

export const urlAdminDb = (): string =>
  (JSON.parse(readFileSync(FILE_STATO, 'utf8')) as StatoDb).urlAdmin;

export interface EmailAvviso {
  ricevutaIl: string;
  a: string[];
  oggetto: string;
  testo: string;
}

const lette = new Map<string, EmailAvviso>();

/** Tutte le email arrivate finora, dalla più vecchia. */
export function emailRicevute(): EmailAvviso[] {
  const { email: cartella } = statoCrm();
  if (!existsSync(cartella)) return [];
  const file = readdirSync(cartella)
    .filter((n) => n.endsWith('.json'))
    .sort();
  for (const nome of file) {
    if (lette.has(nome)) continue;
    try {
      lette.set(nome, JSON.parse(readFileSync(join(cartella, nome), 'utf8')) as EmailAvviso);
    } catch {
      // Scritta a metà: si rilegge al giro dopo.
    }
  }
  return file.flatMap((n) => lette.get(n) ?? []);
}
