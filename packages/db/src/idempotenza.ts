/**
 * F-401: invii ripetuti (doppio tocco, nuovo tentativo dopo una risposta persa) e modifiche
 * concorrenti da due schede. Query da usare dentro `withTenant`.
 */
import { and, eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { ncEvento, nonConformita } from './schema.js';
import type { RigaNc } from './nc.js';

/**
 * Blocco consultivo su una chiave fino alla fine della transazione: due richieste con la stessa
 * chiave (es. lo stesso id deciso dal client) passano una alla volta, così la seconda vede ciò
 * che la prima ha scritto.
 */
export async function bloccaChiave(tx: Tx, chiave: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${chiave}, 0))`);
}

/**
 * NC letta bloccando la riga fino alla fine della transazione: le scritture concorrenti sulla
 * stessa NC (passaggi di stato, modifiche, commenti) si mettono in fila e ognuna legge lo stato
 * lasciato dalla precedente.
 */
export async function leggiNcPerModifica(tx: Tx, id: string): Promise<RigaNc | null> {
  const [r] = await tx.select().from(nonConformita).where(eq(nonConformita.id, id)).for('update');
  return r ?? null;
}

/** C'è già un evento della NC di questo tipo con questo valore in `dati` (invio ripetuto)? */
export async function eventoNcGiaPresente(
  tx: Tx,
  ncId: string,
  tipo: string,
  campo: string,
  valore: string,
): Promise<boolean> {
  const [r] = await tx
    .select({ id: ncEvento.id })
    .from(ncEvento)
    .where(
      and(
        eq(ncEvento.ncId, ncId),
        eq(ncEvento.tipo, tipo),
        sql`${ncEvento.dati} ->> ${campo} = ${valore}`,
      ),
    )
    .limit(1);
  return r !== undefined;
}
