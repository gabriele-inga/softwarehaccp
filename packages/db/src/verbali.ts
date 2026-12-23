/**
 * F-436: verbali di visita della sede, dentro `withTenant` (la RLS limita alle sedi in ambito).
 * Un verbale chiuso lo protegge anche il trigger `verbale_visita_chiuso`.
 */
import { and, desc, eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import type { ScadenzaDaValutare } from './scadenze.js';
import { verbaleVisita } from './schema.js';

export type RigaVerbaleVisita = typeof verbaleVisita.$inferSelect;

export function elencoVerbaliVisita(tx: Tx, sedeId: string): Promise<RigaVerbaleVisita[]> {
  return tx
    .select()
    .from(verbaleVisita)
    .where(eq(verbaleVisita.sedeId, sedeId))
    .orderBy(desc(verbaleVisita.dataVisita), desc(verbaleVisita.creatoIl));
}

export async function leggiVerbaleVisita(tx: Tx, id: string): Promise<RigaVerbaleVisita | null> {
  const [r] = await tx.select().from(verbaleVisita).where(eq(verbaleVisita.id, id));
  return r ?? null;
}

export async function creaVerbaleVisita(
  tx: Tx,
  d: typeof verbaleVisita.$inferInsert,
): Promise<RigaVerbaleVisita> {
  const [r] = await tx.insert(verbaleVisita).values(d).returning();
  if (!r) throw new Error('verbale non inserito');
  return r;
}

/** Aggiorna un verbale ancora in bozza (null se nel frattempo è stato chiuso). */
export async function aggiornaBozzaVerbale(
  tx: Tx,
  id: string,
  campi: Partial<
    Pick<
      RigaVerbaleVisita,
      | 'dataVisita'
      | 'presenti'
      | 'puntiVerificati'
      | 'rilievi'
      | 'azioni'
      | 'note'
      | 'stato'
      | 'chiusoIl'
      | 'chiusoDa'
    >
  >,
): Promise<RigaVerbaleVisita | null> {
  const [r] = await tx
    .update(verbaleVisita)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(and(eq(verbaleVisita.id, id), eq(verbaleVisita.stato, 'bozza')))
    .returning();
  return r ?? null;
}

/** Sostituisce le azioni (solo il segno «fatta» cambia su un verbale chiuso: lo vuole il trigger). */
export async function aggiornaAzioniVerbale(
  tx: Tx,
  id: string,
  azioni: unknown,
): Promise<RigaVerbaleVisita | null> {
  const [r] = await tx
    .update(verbaleVisita)
    .set({ azioni, aggiornatoIl: sql`now()` })
    .where(eq(verbaleVisita.id, id))
    .returning();
  return r ?? null;
}

/**
 * Azioni concordate nei verbali chiusi, non ancora fatte, con scadenza entro `entro` (giorno
 * locale, compreso), nella forma dello scadenziario del consulente (`id` = azione).
 */
export async function azioniVerbaliAperte(tx: Tx, entro: string): Promise<ScadenzaDaValutare[]> {
  const righe = await tx.execute<{
    verbale_id: string;
    sede_id: string;
    azione_id: string;
    descrizione: string;
    responsabile: string;
    scadenza: string;
  }>(sql`
    select v.id as verbale_id, v.sede_id, a->>'id' as azione_id,
           a->>'descrizione' as descrizione, a->>'responsabile' as responsabile,
           a->>'scadenza' as scadenza
      from verbale_visita v, jsonb_array_elements(v.azioni) a
     where v.stato = 'chiuso'
       and a->>'fattaIl' is null
       and (a->>'scadenza') <= ${entro}
     order by a->>'scadenza', v.data_visita`);
  return [...righe].map((r) => ({
    id: r.azione_id,
    sedeId: r.sede_id,
    nome: r.descrizione,
    descrizione: r.responsabile,
    scadenza: r.scadenza,
    preavvisoGiorni: null,
    verbaleId: r.verbale_id,
  }));
}
