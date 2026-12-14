/** F-226: planimetrie dei locali della sede, dentro `withTenant` (RLS tenant + sede). */
import { asc, eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { locale, planimetriaLocale } from './schema.js';

export type RigaPlanimetriaLocale = typeof planimetriaLocale.$inferSelect;

/** Planimetrie della sede con il nome del locale, nell'ordine dei locali (archiviati esclusi). */
export async function elencoPlanimetrie(
  tx: Tx,
  sedeId: string,
): Promise<(RigaPlanimetriaLocale & { locale: string })[]> {
  const righe = await tx
    .select({ p: planimetriaLocale, locale: locale.nome, archiviato: locale.archiviatoIl })
    .from(planimetriaLocale)
    .innerJoin(locale, eq(locale.id, planimetriaLocale.localeId))
    .where(eq(planimetriaLocale.sedeId, sedeId))
    .orderBy(asc(locale.ordine), asc(locale.nome));
  return righe.filter((r) => r.archiviato === null).map((r) => ({ ...r.p, locale: r.locale }));
}

export async function leggiPlanimetriaLocale(
  tx: Tx,
  localeId: string,
): Promise<RigaPlanimetriaLocale | null> {
  const [r] = await tx
    .select()
    .from(planimetriaLocale)
    .where(eq(planimetriaLocale.localeId, localeId));
  return r ?? null;
}

/** Crea o sostituisce la planimetria del locale (una per locale). */
export async function salvaPlanimetriaLocale(
  tx: Tx,
  riga: Pick<
    RigaPlanimetriaLocale,
    | 'tenantId'
    | 'sedeId'
    | 'localeId'
    | 'fileId'
    | 'proporzione'
    | 'marcatori'
    | 'flussi'
    | 'note'
    | 'aggiornatoDa'
  >,
): Promise<RigaPlanimetriaLocale> {
  const [r] = await tx
    .insert(planimetriaLocale)
    .values(riga)
    .onConflictDoUpdate({
      target: [planimetriaLocale.tenantId, planimetriaLocale.localeId],
      set: {
        fileId: riga.fileId,
        proporzione: riga.proporzione,
        marcatori: riga.marcatori,
        flussi: riga.flussi,
        note: riga.note,
        aggiornatoDa: riga.aggiornatoDa,
        aggiornatoIl: sql`now()`,
      },
    })
    .returning();
  if (!r) throw new Error('planimetria non salvata');
  return r;
}
