/** App di test su PostgreSQL reale (ruolo `app_user`) + connessione superutente per preparare i dati. */
import type {} from '@haccp/db/test/setup-globale';
import { creaDb, type Db } from '@haccp/db';
import { schemaJobEmail, type JobEmail } from '@haccp/shared';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import postgres from 'postgres';
import { inject } from 'vitest';
import { buildApp, HEADER_ANTI_CSRF } from '../src/app.js';
import { creaAuth, type Auth } from '../src/auth/auth.js';
import { archivioMemoria, type ArchivioMemoria } from './archivio-memoria.js';

export interface AppTest {
  app: FastifyInstance;
  /** Dipendenze reali dell'app, per montare rotte di prova (es. l'ambito tenant). */
  dipendenze: { db: Db; auth: Auth; chiaveDueFattori: Buffer };
  /** Storage dei file in memoria (F-012). */
  archivio: ArchivioMemoria;
  /** Email accodate dall'api (al posto della coda pg-boss), già validate. */
  email: JobEmail[];
  /** F-069: tenant per cui l'api ha chiesto lo smistamento immediato delle notifiche. */
  smistati: string[];
  /** F-076: esportazioni accodate per il worker. */
  exportAccodati: { tenantId: string; exportId: string }[];
  /** Superutente sul DB di test: scavalca la RLS, solo per preparare/ispezionare i dati. */
  admin: postgres.Sql;
  chiudi: () => Promise<void>;
}

export function creaAppTest(
  opzioni: Pick<
    Parameters<typeof buildApp>[0],
    | 'fastify'
    | 'tracciatoErrori'
    | 'limitiAccesso'
    | 'hsts'
    | 'accodaScansione'
    | 'chiavePubblicaPush'
  > = {},
): AppTest {
  const { url, urlAdmin } = inject('dbTest');
  const conn = creaDb(url, { max: 5 });
  const email: JobEmail[] = [];
  const accodaEmail = (job: JobEmail) => {
    email.push(schemaJobEmail.parse(job));
    return Promise.resolve();
  };
  const smistati: string[] = [];
  const exportAccodati: { tenantId: string; exportId: string }[] = [];
  const auth = creaAuth({
    accodaEmail,
    db: conn.db,
    segreto: 'segreto-dei-test-lungo-almeno-32-caratteri',
    baseUrl: 'http://localhost:5173',
  });
  const chiaveDueFattori = Buffer.alloc(32, 42);
  const archivio = archivioMemoria();
  const app = buildApp({
    // Molti accessi dallo stesso indirizzo nei test: i limiti si provano in `sicurezza.test.ts`.
    limitiAccesso: false,
    ...opzioni,
    db: conn.db,
    auth,
    accodaEmail,
    chiaveDueFattori,
    archivio,
    dimensioneMaxFile: 1024 * 1024,
    accodaExport: (job) => {
      exportAccodati.push(job);
      return Promise.resolve();
    },
    smistaNotifiche: (tenantId) => {
      smistati.push(tenantId);
      return Promise.resolve();
    },
  });
  const urlAdminDb = new URL(urlAdmin);
  urlAdminDb.pathname = new URL(url).pathname;
  const admin = postgres(urlAdminDb.toString(), { max: 1, onnotice: () => undefined });
  return {
    app,
    dipendenze: { db: conn.db, auth, chiaveDueFattori },
    email,
    smistati,
    exportAccodati,
    archivio,
    admin,
    chiudi: async () => {
      await app.close();
      await conn.chiudi();
      await admin.end({ timeout: 5 });
    },
  };
}

/** Header da aggiungere a ogni mutazione (anti-CSRF). */
export const CSRF = { [HEADER_ANTI_CSRF.nome]: HEADER_ANTI_CSRF.valore };

/** Coppie `nome=valore` dei cookie impostati da una risposta, pronte per l'header `cookie`. */
export function cookieDi(res: LightMyRequestResponse): string {
  const valore = res.headers['set-cookie'];
  const elenco = Array.isArray(valore) ? valore : valore ? [valore] : [];
  return elenco
    .map((c) => c.split(';')[0] ?? '')
    .filter((c) => !c.endsWith('='))
    .join('; ');
}

/**
 * Segna la 2FA come già attiva (segreto fittizio): per i test in cui un Admin/Consulente deve
 * usare le rotte aziendali senza ripetere l'attivazione (F-011).
 */
export async function dueFattoriGiaAttiva(admin: postgres.Sql, utenteId: string): Promise<void> {
  await admin`insert into due_fattori (utente_id, segreto_cifrato, attivata_il)
    values (${utenteId}, 'v1.fittizio', now())`;
}
