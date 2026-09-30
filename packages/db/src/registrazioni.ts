/** Registrazioni (F-030): query da usare dentro `withTenant` (RLS: tenant + sede). */
import { and, eq, gt, inArray, lte, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { controlloAtteso, registrazione, sede } from './schema.js';

export type RigaRegistrazione = typeof registrazione.$inferSelect;
export type NuovaRigaRegistrazione = Omit<typeof registrazione.$inferInsert, 'hash' | 'ricevutaIl'>;

export async function leggiRegistrazione(tx: Tx, id: string): Promise<RigaRegistrazione | null> {
  const [r] = await tx.select().from(registrazione).where(eq(registrazione.id, id));
  return r ?? null;
}

/**
 * Inserisce la registrazione se l'id non esiste ancora (idempotenza sull'id del client).
 * `nuova: false` ⇒ c'era già: si restituisce quella salvata.
 */
export async function inserisciRegistrazione(
  tx: Tx,
  riga: NuovaRigaRegistrazione,
): Promise<{ nuova: boolean; riga: RigaRegistrazione }> {
  const [inserita] = await tx.insert(registrazione).values(riga).onConflictDoNothing().returning();
  if (inserita) return { nuova: true, riga: inserita };
  const esistente = await leggiRegistrazione(tx, riga.id);
  if (!esistente) throw new Error('registrazione con id già usato in un altro contesto');
  return { nuova: false, riga: esistente };
}

/**
 * Controllo atteso del punto la cui finestra contiene `eseguitaIl` e non ancora eseguito
 * (anche se già segnato mancato: inserimento tardivo). `null` se non ce n'è.
 */
export async function controlloDaCollegare(
  tx: Tx,
  puntoId: string,
  eseguitaIl: Date,
): Promise<string | null> {
  const [r] = await tx
    .select({ id: controlloAtteso.id })
    .from(controlloAtteso)
    .where(
      and(
        eq(controlloAtteso.puntoControlloId, puntoId),
        lte(controlloAtteso.finestraInizio, eseguitaIl),
        gt(controlloAtteso.finestraFine, eseguitaIl),
        inArray(controlloAtteso.stato, ['atteso', 'mancato']),
      ),
    )
    .orderBy(controlloAtteso.finestraInizio)
    .limit(1)
    .for('update');
  return r?.id ?? null;
}

export async function segnaEseguito(tx: Tx, controlloId: string, registrazioneId: string) {
  await tx
    .update(controlloAtteso)
    .set({ stato: 'eseguito', registrazioneId, aggiornatoIl: sql`now()` })
    .where(eq(controlloAtteso.id, controlloId));
}

/** Soglia di "inserimento tardivo" della sede (minuti), se configurata. */
export async function sogliaTardiva(tx: Tx, sedeId: string): Promise<number | null> {
  const [r] = await tx
    .select({ soglia: sede.sogliaTardivaMinuti })
    .from(sede)
    .where(eq(sede.id, sedeId));
  return r?.soglia ?? null;
}
