/**
 * F-106: durate di conservazione per categoria (`conservazione_dati`) e conteggio dei dati oltre
 * il periodo, dentro `withTenant` (RLS tenant e, sulle tabelle di sede, `sede_scope`). Nessuna
 * cancellazione: il report dice solo quanti dati hanno superato la durata decisa dall'azienda.
 *
 * Quali dati conta ogni categoria (docs/ricerche/F-106-conservazione-dati.md, "Scelte"):
 * - registrazioni: `registrazione` per giorno di esecuzione;
 * - non_conformita: NC chiuse o annullate per giorno di rilevazione (le aperte mai);
 * - piano: versioni `superata` per giorno di approvazione (quella in vigore mai);
 * - tracciabilita: lotti esauriti (ricevimento), DDT (data), lotti di produzione esauriti,
 *   preparazioni;
 * - documenti: versioni dell'archivio che non sono la corrente del documento (caricamento);
 * - formazione: attestati scaduti, per data di rilascio;
 * - audit: voci dell'audit log.
 */
import { sql, type SQL } from 'drizzle-orm';
import type { Tx } from './client.js';
import { conservazioneDati } from './schema.js';

export type RigaConservazione = typeof conservazioneDati.$inferSelect;

export async function regoleConservazione(tx: Tx): Promise<RigaConservazione[]> {
  return tx.select().from(conservazioneDati);
}

/** Crea o aggiorna la durata di una categoria (`null` = illimitata). */
export async function salvaRegolaConservazione(
  tx: Tx,
  o: { tenantId: string; utenteId: string; categoria: string; mesi: number | null },
): Promise<RigaConservazione> {
  const [r] = await tx
    .insert(conservazioneDati)
    .values({
      tenantId: o.tenantId,
      categoria: o.categoria,
      mesi: o.mesi,
      aggiornatoDa: o.utenteId,
    })
    .onConflictDoUpdate({
      target: [conservazioneDati.tenantId, conservazioneDati.categoria],
      set: { mesi: o.mesi, aggiornatoDa: o.utenteId, aggiornatoIl: sql`now()` },
    })
    .returning();
  if (!r) throw new Error('durata di conservazione non salvata');
  return r;
}

/** Giorno (Europe/Rome) di una colonna timestamptz. */
const giorno = (colonna: string) => sql.raw(`(${colonna} at time zone 'Europe/Rome')::date`);

/** Per ogni categoria: le date dei dati che conta (una select `d` per fonte). */
const FONTI: Record<string, SQL[]> = {
  registrazioni: [sql`select ${giorno('eseguita_il')} as d from registrazione`],
  non_conformita: [
    sql`select ${giorno('rilevata_il')} as d from non_conformita
        where stato in ('chiusa', 'annullata')`,
  ],
  piano: [
    sql`select ${giorno('coalesce(approvata_il, creato_il)')} as d from piano_versione
        where stato = 'superata'`,
  ],
  tracciabilita: [
    sql`select ${giorno('ricevuto_il')} as d from lotto where esaurito_il is not null`,
    sql`select data as d from ddt`,
    sql`select prodotto_il as d from lotto_produzione where stato = 'esaurito'`,
    sql`select ${giorno('preparata_il')} as d from preparazione`,
  ],
  documenti: [
    sql`select ${giorno('v.caricata_il')} as d from documento_versione v
        join documento doc on doc.tenant_id = v.tenant_id and doc.id = v.documento_id
        where doc.versione_corrente_id is distinct from v.id`,
  ],
  formazione: [
    sql`select rilasciato_il as d from attestato_formazione
        where scade_il is not null and scade_il < (now() at time zone 'Europe/Rome')::date`,
  ],
  audit: [sql`select ${giorno('il')} as d from audit_log`],
};

export interface ConteggioConservazione {
  /** Dati con data precedente al limite (`null` senza limite). */
  oltre: number | null;
  /** Data del dato più vecchio della categoria, o `null`. */
  piuVecchio: string | null;
}

/** Conteggio di una categoria rispetto alla data `limite` (`YYYY-MM-DD`, `null` = nessuno). */
export async function contaOltreConservazione(
  tx: Tx,
  categoria: string,
  limite: string | null,
): Promise<ConteggioConservazione> {
  const fonti = FONTI[categoria];
  if (!fonti) throw new Error(`categoria di conservazione sconosciuta: ${categoria}`);
  const unione = sql.join(fonti, sql` union all `);
  const [r] = await tx.execute<{ oltre: string | number | null; piu_vecchio: string | null }>(
    sql`select
          ${limite === null ? sql`null` : sql`count(*) filter (where d < ${limite}::date)`} as oltre,
          to_char(min(d), 'YYYY-MM-DD') as piu_vecchio
        from (${unione}) as dati`,
  );
  return {
    oltre: r?.oltre == null ? null : Number(r.oltre),
    piuVecchio: r?.piu_vecchio ?? null,
  };
}
