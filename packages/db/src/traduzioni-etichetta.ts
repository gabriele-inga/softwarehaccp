/**
 * Traduzioni dei testi di etichetta (F-311, corsia B), dentro `withTenant`: una riga per lingua
 * e per ricetta o materia prima (upsert), mai cancellata: la storia sta nell'audit.
 */
import { and, eq } from 'drizzle-orm';
import type { Tx } from './client.js';
import { traduzioneEtichetta } from './schema.js';

export type RigaTraduzioneEtichetta = typeof traduzioneEtichetta.$inferSelect;

/** Tutte le traduzioni dell'azienda in una lingua. */
export async function traduzioniInLingua(
  tx: Tx,
  lingua: string,
): Promise<RigaTraduzioneEtichetta[]> {
  return tx.select().from(traduzioneEtichetta).where(eq(traduzioneEtichetta.lingua, lingua));
}

export interface TestiTraduzione {
  nome: string | null;
  conservazione?: string | null;
  istruzioniUso?: string | null;
}

/** Upsert della traduzione di una ricetta. */
export async function salvaTraduzioneRicetta(
  tx: Tx,
  tenantId: string,
  v: { lingua: string; ricettaId: string; aggiornatoDa: string } & TestiTraduzione,
): Promise<'crea' | 'modifica'> {
  const [prima] = await tx
    .select({ id: traduzioneEtichetta.id })
    .from(traduzioneEtichetta)
    .where(
      and(eq(traduzioneEtichetta.lingua, v.lingua), eq(traduzioneEtichetta.ricettaId, v.ricettaId)),
    );
  await tx
    .insert(traduzioneEtichetta)
    .values({ tenantId, ...v })
    .onConflictDoUpdate({
      target: [
        traduzioneEtichetta.tenantId,
        traduzioneEtichetta.lingua,
        traduzioneEtichetta.ricettaId,
      ],
      set: {
        nome: v.nome,
        conservazione: v.conservazione ?? null,
        istruzioniUso: v.istruzioniUso ?? null,
        aggiornatoDa: v.aggiornatoDa,
        aggiornatoIl: new Date(),
      },
    });
  return prima ? 'modifica' : 'crea';
}

/** Upsert del nome tradotto di una materia prima. */
export async function salvaTraduzioneMateria(
  tx: Tx,
  tenantId: string,
  v: { lingua: string; materiaPrimaId: string; nome: string | null; aggiornatoDa: string },
): Promise<'crea' | 'modifica'> {
  const [prima] = await tx
    .select({ id: traduzioneEtichetta.id })
    .from(traduzioneEtichetta)
    .where(
      and(
        eq(traduzioneEtichetta.lingua, v.lingua),
        eq(traduzioneEtichetta.materiaPrimaId, v.materiaPrimaId),
      ),
    );
  await tx
    .insert(traduzioneEtichetta)
    .values({ tenantId, ...v })
    .onConflictDoUpdate({
      target: [
        traduzioneEtichetta.tenantId,
        traduzioneEtichetta.lingua,
        traduzioneEtichetta.materiaPrimaId,
      ],
      set: { nome: v.nome, aggiornatoDa: v.aggiornatoDa, aggiornatoIl: new Date() },
    });
  return prima ? 'modifica' : 'crea';
}
