/**
 * F-346: ancore del registro (docs/12-crm.md §3.4, S-59). La catena di hash dice se il registro è
 * coerente con se stesso; chi può riscrivere il database potrebbe però rifarla tutta. Per questo la
 * testa della catena si copia ogni giorno in un file fuori dal database,
 * `CRM_ANCORE_DIR/registro.jsonl`: una riga per ancora, solo in aggiunta.
 *
 * Il servizio scrive, i comandi leggono soltanto. Un'ancora che manca o non si legge non è mai un
 * confronto riuscito.
 */
import { randomUUID } from 'node:crypto';
import { open, readFile, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { crm } from '@haccp/db';
import type postgres from 'postgres';
import { z } from 'zod';
import type { Sql } from '../contesto.js';

export const FILE_ANCORE = 'registro.jsonl';

const schemaAncora = z.strictObject({
  progressivo: z.int().positive(),
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  il: z.iso.datetime(),
});
export type Ancora = z.infer<typeof schemaAncora>;

export type EsitoConfronto =
  | { stato: 'torna'; ancora: Ancora }
  /** Il registro non contiene più quella riga, o la contiene diversa. */
  | { stato: 'non_torna'; ancora: Ancora }
  /** Mai salvata nessuna ancora: installazione nuova. */
  | { stato: 'assente' }
  /** Il file non c'è, ma nel registro risulta già scritta un'ancora. */
  | { stato: 'scomparsa' }
  | { stato: 'illeggibile' };

type Lettura = { testo: string; ultima: Ancora } | 'assente' | 'illeggibile';

async function leggiAncore(cartella: string): Promise<Lettura> {
  let testo: string;
  try {
    testo = await readFile(join(cartella, FILE_ANCORE), 'utf8');
  } catch (e) {
    return (e as { code?: unknown } | null)?.code === 'ENOENT' ? 'assente' : 'illeggibile';
  }
  try {
    // Ogni riga deve essere valida e i progressivi crescere: un file toccato a metà non vale.
    let ultima: Ancora | null = null;
    for (const riga of testo.trimEnd().split('\n')) {
      const a: Ancora = schemaAncora.parse(JSON.parse(riga));
      if (ultima && a.progressivo <= ultima.progressivo) return 'illeggibile';
      ultima = a;
    }
    return ultima && testo.endsWith('\n') ? { testo, ultima } : 'illeggibile';
  } catch {
    return 'illeggibile';
  }
}

async function confronta(sql: Sql, lettura: Lettura): Promise<EsitoConfronto> {
  if (lettura === 'illeggibile') return { stato: 'illeggibile' };
  if (lettura === 'assente') {
    const gia = await sql`select 1 from crm.registro where azione = 'registro.ancorato' limit 1`;
    return { stato: gia.length > 0 ? 'scomparsa' : 'assente' };
  }
  const ancora = lettura.ultima;
  const [r] = await sql<{ hash: string }[]>`
    select hash from crm.registro where progressivo = ${ancora.progressivo}`;
  return { stato: r?.hash === ancora.hash ? 'torna' : 'non_torna', ancora };
}

/** Confronta il registro con l'ultima ancora, senza scrivere niente (comandi e servizio). */
export async function confrontaAncora(sql: Sql, cartella: string): Promise<EsitoConfronto> {
  return confronta(sql, await leggiAncore(cartella));
}

/** File nuovo accanto e poi scambio: chi legge vede il file di prima o quello nuovo, mai metà. */
async function scriviAncore(cartella: string, testo: string): Promise<void> {
  const provvisorio = join(cartella, `.${FILE_ANCORE}.${randomUUID()}`);
  try {
    const f = await open(provvisorio, 'wx', 0o640);
    try {
      // I permessi di `open` passano dalla maschera del processo: qui si fissano davvero.
      await f.chmod(0o640);
      await f.writeFile(testo, 'utf8');
      await f.sync();
    } finally {
      await f.close();
    }
    await rename(provvisorio, join(cartella, FILE_ANCORE));
  } catch (e) {
    await unlink(provvisorio).catch(() => undefined);
    throw e;
  }
}

export type EsitoAncoraggio =
  | { esito: 'ancorato'; progressivo: number }
  | {
      esito: 'allarme';
      motivo: 'catena_rotta' | 'non_torna' | 'illeggibile' | 'scomparsa';
      /** Presente se nemmeno la riga dell'allarme si è potuta scrivere: per il log. */
      rigaNonScritta?: unknown;
    };

/**
 * Verifica giornaliera del servizio: ricalcola la catena, la confronta con l'ultima ancora e solo
 * se tutto torna aggiunge la testa. In caso di allarme il file resta com'è, da esaminare, e il
 * motivo torna a chi chiama anche se la riga nel registro non si può scrivere. Se lancia, la
 * verifica non è stata fatta: anche quello è un allarme.
 */
export async function verificaEAncora(
  sql: postgres.Sql,
  cartella: string,
  adesso: Date,
): Promise<EsitoAncoraggio> {
  // La testa si legge prima della verifica: la catena ricalcolata la comprende di sicuro.
  const [testa] = await sql<{ progressivo: string; hash: string }[]>`
    select progressivo, hash from crm.registro order by progressivo desc limit 1`;
  const catena = await crm.verificaRegistroCrm(sql);
  const lettura = await leggiAncore(cartella);
  const confronto = await confronta(sql, lettura);

  const allarme = async (
    motivo: Extract<EsitoAncoraggio, { esito: 'allarme' }>['motivo'],
  ): Promise<EsitoAncoraggio> => {
    const scrittura = crm.scriviRegistroCrm(sql, {
      attore: 'sistema',
      azione: 'registro.allarme',
      esito: 'errore',
      dettagli: {
        motivo,
        primoAnelloRotto: catena.primoAnelloRotto,
        ancora: 'ancora' in confronto ? confronto.ancora.progressivo : null,
      },
    });
    try {
      await scrittura;
      return { esito: 'allarme', motivo };
    } catch (rigaNonScritta) {
      return { esito: 'allarme', motivo, rigaNonScritta };
    }
  };

  if (!catena.integra) return allarme('catena_rotta');
  if (confronto.stato !== 'torna' && confronto.stato !== 'assente') return allarme(confronto.stato);

  // Registro vuoto: la prima riga la scrive questa verifica, l'ancora arriva domani.
  const progressivo = testa ? Number(testa.progressivo) : 0;
  const ultima = typeof lettura === 'string' ? null : lettura.ultima;
  if (testa && progressivo > (ultima?.progressivo ?? 0)) {
    const riga: Ancora = { progressivo, hash: testa.hash, il: adesso.toISOString() };
    const prima = typeof lettura === 'string' ? '' : lettura.testo;
    await scriviAncore(cartella, `${prima}${JSON.stringify(riga)}\n`);
    await crm.scriviRegistroCrm(sql, {
      attore: 'sistema',
      azione: 'registro.ancorato',
      dettagli: { progressivo, righe: catena.righe },
    });
  }
  return { esito: 'ancorato', progressivo };
}
