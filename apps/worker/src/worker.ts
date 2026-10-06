import { mascheraSegreti, SCHEMA_CODA, type Db } from '@haccp/db';
import type { TracciatoErrori } from '@haccp/shared';
import { PgBoss } from 'pg-boss';
import {
  nomeDeadLetter,
  RIPETIZIONI_DEFAULT,
  type Accoda,
  type DefinizioneJob,
  type OpzioniAccodamento,
} from './coda.js';
import { descriviErrore, logConsole, type Log } from './log.js';

export const FUSO_RICORRENZE = 'Europe/Rome';

export interface OpzioniWorker {
  /** URL del DB con il ruolo `app_user` (lo schema della coda lo installa `db:migrate`). */
  url: string;
  /** Pool drizzle per i gestori (`withTenant`). */
  db: Db;
  jobs: readonly DefinizioneJob[];
  log?: Log;
  /** Intervallo di polling delle code, in secondi (default pg-boss: 2). */
  pollingSecondi?: number;
  /** F-015: un job fallito all'ultima ripetizione si segnala a Sentry/GlitchTip. */
  tracciatoErrori?: TracciatoErrori;
}

export type { OpzioniAccodamento };

export interface Worker {
  /** Valida i dati con lo schema del job e lo accoda; restituisce l'id del job. */
  accoda: Accoda;
  ferma(): Promise<void>;
}

function comeOggetto(dati: unknown, nome: string): object {
  if (typeof dati !== 'object' || dati === null) {
    throw new Error(`I dati del job "${nome}" devono essere un oggetto`);
  }
  return dati;
}

/**
 * Avvia pg-boss, crea le code (ognuna con la propria dead-letter), registra i gestori e le
 * ricorrenze. pg-boss preleva i job con `FOR UPDATE SKIP LOCKED`: più worker in parallelo non
 * eseguono mai lo stesso tentativo due volte.
 */
export async function avviaWorker(opzioni: OpzioniWorker): Promise<Worker> {
  const log = opzioni.log ?? logConsole;
  const boss = new PgBoss({
    connectionString: opzioni.url,
    schema: SCHEMA_CODA,
    application_name: 'haccp-worker',
    // `app_user` non può modificare lo schema: installazione e migrazioni le fa `db:migrate`.
    migrate: false,
    createSchema: false,
    reindex: false,
  });
  // Durante l'arresto (Ctrl+C) il database può chiudersi prima del worker: niente allarmi.
  let inChiusura = false;
  boss.on('error', (e) => {
    if (!inChiusura) log('errore', 'errore della coda dei job', descriviErrore(e));
  });
  await boss.start();

  const accoda: Accoda = async (def, dati, o = {}) => {
    const valido = comeOggetto(def.dati.parse(dati), def.nome);
    return boss.send(def.nome, valido, {
      ...(o.traSecondi === undefined ? {} : { startAfter: o.traSecondi }),
      ...(o.id === undefined ? {} : { id: o.id }),
    });
  };

  const polling =
    opzioni.pollingSecondi === undefined ? {} : { pollingIntervalSeconds: opzioni.pollingSecondi };

  try {
    for (const def of opzioni.jobs) {
      const r = { ...RIPETIZIONI_DEFAULT, ...def.ripetizioni };
      const deadLetter = nomeDeadLetter(def.nome);
      const configurazione = {
        retryLimit: r.volte,
        retryDelay: r.ritardoSecondi,
        retryBackoff: true,
        retryDelayMax: r.ritardoMaxSecondi,
        deadLetter,
        ...(def.scadenzaSecondi === undefined ? {} : { expireInSeconds: def.scadenzaSecondi }),
      };
      await boss.createQueue(deadLetter);
      // `createQueue` non modifica una coda esistente: `updateQueue` allinea la configurazione.
      await boss.createQueue(def.nome, configurazione);
      await boss.updateQueue(def.nome, configurazione);

      await boss.work<unknown>(def.nome, polling, async (jobs) => {
        for (const job of jobs) {
          try {
            await def.esegui(def.dati.parse(job.data), {
              id: job.id,
              ripetizione: job.retryCount,
              db: opzioni.db,
              log,
              accoda,
            });
          } catch (e) {
            log('avviso', 'job fallito', {
              coda: def.nome,
              id: job.id,
              ripetizione: job.retryCount,
              ...descriviErrore(e),
            });
            if (job.retryCount >= r.volte) {
              await opzioni.tracciatoErrori?.cattura(e, {
                componente: 'worker',
                extra: { coda: def.nome, job: job.id, ripetizione: job.retryCount },
              });
            }
            throw e;
          }
        }
      });

      // Dead-letter: il job ha esaurito le ripetizioni. Resta tracciato (stato `failed` nella coda
      // originale) e viene segnalato qui; i dati contengono solo identificativi.
      await boss.work<unknown>(deadLetter, polling, (jobs) => {
        for (const job of jobs) {
          log('errore', 'job fallito definitivamente: ripetizioni esaurite', {
            coda: def.nome,
            id: job.id,
            // Token dei link (es. reset password) mai nel log.
            dati: mascheraSegreti(job.data),
          });
        }
        return Promise.resolve();
      });

      if (def.ricorrenza) {
        const dati = comeOggetto(def.dati.parse(def.ricorrenza.dati), def.nome);
        await boss.schedule(def.nome, def.ricorrenza.cron, dati, { tz: FUSO_RICORRENZE });
      } else {
        // Un job che non è più ricorrente non deve continuare a essere accodato dal cron.
        await boss.unschedule(def.nome);
      }
    }
  } catch (e) {
    await boss.stop({ graceful: false });
    throw e;
  }

  log('info', 'worker avviato', { code: opzioni.jobs.map((d) => d.nome) });

  return {
    accoda,
    async ferma() {
      if (inChiusura) return;
      inChiusura = true;
      await boss.stop({ graceful: true, timeout: 30_000 });
      log('info', 'worker fermato');
    },
  };
}
