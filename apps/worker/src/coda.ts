import { withTenant, type Db, type Tx } from '@haccp/db';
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

/** Contesto passato al gestore di ogni esecuzione. */
export interface ContestoJob {
  id: string;
  /** 0 al primo tentativo, poi il numero della ripetizione. */
  ripetizione: number;
  db: Db;
  log: Log;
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

/** Identità del contesto `withTenant` dei job di sistema: non corrisponde a nessun utente. */
export const UTENTE_SISTEMA = '00000000-0000-0000-0000-000000000000';

export const nomeDeadLetter = (nome: string): string => `${nome}__dead`;

/** Definisce un job generico; serve solo all'inferenza del tipo dei dati. */
export function definisciJob<D>(def: DefinizioneJob<D>): DefinizioneJob<D> {
  return def;
}

type DatiTenant<D> = D & { tenantId: string };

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
    esegui: (d, ctx) =>
      withTenant(ctx.db, { tenantId: d.tenantId, userId: UTENTE_SISTEMA, sedi: '*' }, (tx) =>
        esegui(tx, d, ctx),
      ),
  };
}
