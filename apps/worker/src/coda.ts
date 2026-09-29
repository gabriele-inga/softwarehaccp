import { createHash } from 'node:crypto';
import {
  tenantDaElaborare,
  UTENTE_SISTEMA,
  withTenant,
  type ContestoTenant,
  type Db,
  type Tx,
} from '@haccp/db';
import { z } from 'zod';
import type { Log } from './log.js';

/** Ripetizioni di un job fallito, con backoff esponenziale tra `ritardoSecondi` e `ritardoMaxSecondi`. */
export interface Ripetizioni {
  volte: number;
  ritardoSecondi: number;
  ritardoMaxSecondi: number;
}

export const RIPETIZIONI_DEFAULT: Ripetizioni = {
  volte: 5,
  ritardoSecondi: 30,
  ritardoMaxSecondi: 3600,
};

export interface OpzioniAccodamento {
  /** Ritarda l'esecuzione di questi secondi. */
  traSecondi?: number;
  /** Id (uuid) del job: un secondo invio con lo stesso id viene ignorato (restituisce `null`). */
  id?: string;
}

/** Valida i dati con lo schema del job e lo accoda; restituisce l'id del job o `null` se già presente. */
export type Accoda = <D>(
  def: DefinizioneJob<D>,
  dati: D,
  opzioni?: OpzioniAccodamento,
) => Promise<string | null>;

/** Contesto passato al gestore di ogni esecuzione. */
export interface ContestoJob {
  id: string;
  /** 0 al primo tentativo, poi il numero della ripetizione. */
  ripetizione: number;
  db: Db;
  log: Log;
  accoda: Accoda;
}

export interface DefinizioneJob<D = unknown> {
  /** Nome della coda (unico). */
  nome: string;
  /** Schema dei dati: validati all'accodamento e di nuovo all'esecuzione. Solo identificativi. */
  dati: z.ZodType<D>;
  esegui(dati: D, ctx: ContestoJob): Promise<void>;
  ripetizioni?: Partial<Ripetizioni>;
  /** Tempo massimo di un tentativo prima che pg-boss lo consideri fallito. */
  scadenzaSecondi?: number;
  /** Job ricorrente: cron nel fuso `Europe/Rome`, con i dati di ogni esecuzione. */
  ricorrenza?: { cron: string; dati: D };
}

/** Identità del contesto `withTenant` dei job di sistema (da `@haccp/db`): nessun utente reale. */
export { UTENTE_SISTEMA };

/** Contesto `withTenant` dei job di sistema: da passare anche ad `audit()` (attore `sistema`). */
export function contestoSistema(tenantId: string): ContestoTenant {
  return { tenantId, userId: UTENTE_SISTEMA, sedi: '*' };
}

export const nomeDeadLetter = (nome: string): string => `${nome}__dead`;

/** Definisce un job generico; serve solo all'inferenza del tipo dei dati. */
export function definisciJob<D>(def: DefinizioneJob<D>): DefinizioneJob<D> {
  return def;
}

/** Dati di un job per tenant: quelli del job più `tenantId` (dati vuoti ⇒ solo `tenantId`). */
export type DatiTenant<D> = (string extends keyof D ? unknown : D) & { tenantId: string };

/**
 * Job per tenant: i dati includono `tenantId` e il gestore riceve la transazione di `withTenant`
 * (utente di sistema, tutte le sedi). La RLS limita il job al solo tenant indicato.
 */
export function jobPerTenant<D extends object>(
  def: Omit<DefinizioneJob<D>, 'esegui' | 'ricorrenza'> & {
    esegui: (tx: Tx, dati: DatiTenant<D>, ctx: ContestoJob) => Promise<void>;
  },
): DefinizioneJob<DatiTenant<D>> {
  const { esegui, dati, ...resto } = def;
  return {
    ...resto,
    dati: z.intersection(z.object({ tenantId: z.uuid() }), dati),
    esegui: (d, ctx) => withTenant(ctx.db, contestoSistema(d.tenantId), (tx) => esegui(tx, d, ctx)),
  };
}

/** Uuid deterministico (formato v8) derivato dal testo: stessa chiave ⇒ stesso id. */
export function idDeterministico(chiave: string): string {
  const h = createHash('sha256').update(chiave).digest('hex');
  const variante = ((parseInt(h.charAt(16), 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-${variante}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/**
 * Job ricorrente che si espande su tutti i tenant non disdetti ("fan-out"): a ogni esecuzione
 * accoda `job` una volta per tenant. L'id di ogni job figlio dipende da coda, tenant e finestra
 * (`finestraSecondi`, allineata all'epoca UTC): una seconda esecuzione nella stessa finestra
 * (cron doppio, ripetizione dopo un errore) non crea duplicati. Anche `job` va registrato nel worker.
 */
export function jobSuTuttiITenant<D extends object>(opzioni: {
  nome: string;
  cron: string;
  job: DefinizioneJob<DatiTenant<D>>;
  dati: D;
  finestraSecondi: number;
  adesso?: () => Date;
}): DefinizioneJob<Record<string, never>> {
  const finestraSecondi = z.number().int().min(60).parse(opzioni.finestraSecondi);
  const adesso = opzioni.adesso ?? (() => new Date());
  return {
    nome: opzioni.nome,
    dati: z.object({}).strict(),
    ricorrenza: { cron: opzioni.cron, dati: {} },
    esegui: async (_, { db, log, accoda }) => {
      const finestra = Math.floor(adesso().getTime() / 1000 / finestraSecondi);
      const tenant = await tenantDaElaborare(db);
      let accodati = 0;
      for (const tenantId of tenant) {
        const id = idDeterministico(`${opzioni.job.nome}|${tenantId}|${String(finestra)}`);
        const dati = { ...opzioni.dati, tenantId } as DatiTenant<D>;
        if ((await accoda(opzioni.job, dati, { id })) !== null) accodati += 1;
      }
      log('info', 'job accodato per ogni tenant', {
        coda: opzioni.job.nome,
        finestra,
        tenant: tenant.length,
        accodati,
      });
    },
  };
}
