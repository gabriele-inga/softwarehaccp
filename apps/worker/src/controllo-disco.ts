/**
 * F-092: controllo orario dello spazio su disco del VPS. Per ogni cartella configurata
 * (`DISCO_CARTELLE`) legge l'occupazione del file system che la contiene e, oltre la soglia
 * (`DISCO_SOGLIA_PERCENTO`), registra l'allarme `disco.pieno` nel log ed email all'operatore
 * piattaforma (una al giorno per cartella finché il problema resta).
 */
import { statfs } from 'node:fs/promises';
import { z } from 'zod';
import { definisciJob, idDeterministico, type ContestoJob, type DefinizioneJob } from './coda.js';
import type { jobEmail } from './email/invio.js';

export const NOME_CONTROLLO_DISCO = 'controllo-disco';
/** Ogni ora (parametro tecnico). */
export const CRON_CONTROLLO_DISCO = '35 * * * *';

/** Percentuale occupata come `df`: i blocchi riservati a root non contano come liberi. */
export function percentualeOccupata(s: { blocks: number; bfree: number; bavail: number }): number {
  const usati = s.blocks - s.bfree;
  const totale = usati + s.bavail;
  return totale <= 0 ? 0 : Math.ceil((usati / totale) * 100);
}

export type LeggiDisco = (cartella: string) => Promise<{
  blocks: number;
  bfree: number;
  bavail: number;
}>;

export function jobControlloDisco(o: {
  cartelle: string[];
  sogliaPercento: number;
  email: ReturnType<typeof jobEmail>;
  leggi?: LeggiDisco;
  adesso?: () => Date;
}): DefinizioneJob {
  const leggi = o.leggi ?? ((c: string) => statfs(c));
  const adesso = o.adesso ?? (() => new Date());
  return definisciJob({
    nome: NOME_CONTROLLO_DISCO,
    dati: z.object({}).strict(),
    ricorrenza: { cron: CRON_CONTROLLO_DISCO, dati: {} },
    esegui: async (_dati, ctx: ContestoJob) => {
      const giorno = adesso().toISOString().slice(0, 10);
      for (const cartella of o.cartelle) {
        let occupato: number;
        try {
          occupato = percentualeOccupata(await leggi(cartella));
        } catch (e) {
          ctx.log('avviso', 'spazio su disco non leggibile', { cartella, errore: String(e) });
          continue;
        }
        if (occupato < o.sogliaPercento) {
          ctx.log('info', 'spazio su disco in regola', { cartella, occupato });
          continue;
        }
        ctx.log('errore', 'ALLARME disco.pieno', { cartella, occupato, soglia: o.sogliaPercento });
        await ctx.accoda(
          o.email,
          {
            modello: 'allarme_disco',
            destinatario: { tipo: 'operatore' },
            parametri: {
              cartella,
              occupato: String(occupato),
              soglia: String(o.sogliaPercento),
            },
          },
          { id: idDeterministico(`allarme-disco|${cartella}|${giorno}`) },
        );
      }
    },
  });
}
