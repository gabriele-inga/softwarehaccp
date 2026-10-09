/**
 * F-091: controllo quotidiano dei backup. Il servizio `backup` scrive l'esito di ogni backup e
 * di ogni prova di ripristino in `<BACKUP_STATO_DIR>/{backup,prova-ripristino}.json`; questo job
 * li legge e, se un backup è fallito, manca da troppo o la prova di ripristino è fallita,
 * registra l'allarme `backup.fallito` nel log ed email all'operatore piattaforma.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { definisciJob, idDeterministico, type ContestoJob, type DefinizioneJob } from './coda.js';
import type { jobEmail } from './email/invio.js';

export const NOME_CONTROLLO_BACKUP = 'controllo-backup';
/** Ogni mattina, dopo il backup notturno (parametro tecnico, ora di Roma). */
export const CRON_CONTROLLO_BACKUP = '20 7 * * *';
/** Oltre queste ore senza un backup riuscito scatta l'allarme (parametro tecnico). */
export const ORE_MASSIME_SENZA_BACKUP = 30;

const schemaEsito = z.object({
  il: z.iso.datetime(),
  esito: z.enum(['ok', 'errore']),
  messaggio: z.string().default(''),
});
export type EsitoBackup = z.infer<typeof schemaEsito>;

export type MotivoAllarme = 'fallito' | 'assente' | 'ripristino_fallito';

async function leggiEsito(file: string): Promise<EsitoBackup | null> {
  try {
    const letto = schemaEsito.safeParse(JSON.parse(await readFile(file, 'utf8')));
    return letto.success ? letto.data : null;
  } catch {
    return null;
  }
}

/** Motivi di allarme dagli esiti scritti dal servizio di backup (vuoto = tutto a posto). */
export function valutaBackup(
  backup: EsitoBackup | null,
  prova: EsitoBackup | null,
  adesso: Date,
): MotivoAllarme[] {
  const motivi: MotivoAllarme[] = [];
  if (backup?.esito === 'errore') motivi.push('fallito');
  else if (
    !backup ||
    adesso.getTime() - Date.parse(backup.il) > ORE_MASSIME_SENZA_BACKUP * 3_600_000
  )
    motivi.push('assente');
  if (prova?.esito === 'errore') motivi.push('ripristino_fallito');
  return motivi;
}

export function jobControlloBackup(o: {
  cartellaStato: string;
  email: ReturnType<typeof jobEmail>;
  adesso?: () => Date;
}): DefinizioneJob {
  const adesso = o.adesso ?? (() => new Date());
  return definisciJob({
    nome: NOME_CONTROLLO_BACKUP,
    dati: z.object({}).strict(),
    ricorrenza: { cron: CRON_CONTROLLO_BACKUP, dati: {} },
    esegui: async (_dati, ctx: ContestoJob) => {
      const ora = adesso();
      const backup = await leggiEsito(join(o.cartellaStato, 'backup.json'));
      const prova = await leggiEsito(join(o.cartellaStato, 'prova-ripristino.json'));
      const motivi = valutaBackup(backup, prova, ora);
      if (motivi.length === 0) {
        ctx.log('info', 'backup in regola', { ultimoBackup: backup?.il ?? null });
        return;
      }
      const giorno = ora.toISOString().slice(0, 10);
      for (const motivo of motivi) {
        const esito = motivo === 'ripristino_fallito' ? prova : backup;
        ctx.log('errore', 'ALLARME backup.fallito', {
          motivo,
          il: esito?.il ?? null,
          messaggio: esito?.messaggio ?? null,
        });
        // Un'email al giorno per motivo: si ripete finché il problema resta.
        await ctx.accoda(
          o.email,
          {
            modello: 'allarme_backup',
            destinatario: { tipo: 'operatore' },
            parametri: { motivo, il: esito?.il ?? 'mai' },
          },
          { id: idDeterministico(`allarme-backup|${motivo}|${giorno}`) },
        );
      }
    },
  });
}
