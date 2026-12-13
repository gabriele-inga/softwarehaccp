/**
 * F-106: regole di conservazione per categoria e conteggio dei dati "oltre il periodo", dentro
 * `withTenant` (RLS: solo il tenant, e le sedi visibili). Nessuna cancellazione.
 */
import { and, asc, count, eq, isNotNull, isNull, lt, ne, or, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import {
  attestatoFormazione,
  auditLog,
  ddt,
  documento,
  documentoVersione,
  lotto,
  nonConformita,
  preparazione,
  registrazione,
  regolaConservazione,
} from './schema.js';

export type RigaRegolaConservazione = typeof regolaConservazione.$inferSelect;

export function regoleConservazione(tx: Tx): Promise<RigaRegolaConservazione[]> {
  return tx.select().from(regolaConservazione).orderBy(asc(regolaConservazione.categoria));
}

/** Imposta la durata di una categoria (riga creata alla prima modifica). */
export async function salvaRegolaConservazione(
  tx: Tx,
  riga: { tenantId: string; categoria: string; mesi: number | null; aggiornataDa: string },
): Promise<RigaRegolaConservazione> {
  const [r] = await tx
    .insert(regolaConservazione)
    .values(riga)
    .onConflictDoUpdate({
      target: [regolaConservazione.tenantId, regolaConservazione.categoria],
      set: { mesi: riga.mesi, aggiornataDa: riga.aggiornataDa, aggiornataIl: sql`now()` },
    })
    .returning();
  if (!r) throw new Error('regola di conservazione non salvata');
  return r;
}

const conta = async (p: Promise<{ n: number }[]>) => (await p)[0]?.n ?? 0;

/**
 * Righe con data di riferimento precedente a `limite`, per tabella. Date di riferimento:
 * registrazione eseguita, NC chiusa (le aperte non scadono), lotto ricevuto, DDT, preparazione,
 * versione di documento caricata e non corrente, attestato rilasciato, evento del registro.
 */
export async function contaOltreConservazione(
  tx: Tx,
  tabella: string,
  limite: Date,
): Promise<number> {
  const giorno = limite.toISOString().slice(0, 10);
  switch (tabella) {
    case 'registrazione':
      return conta(
        tx.select({ n: count() }).from(registrazione).where(lt(registrazione.eseguitaIl, limite)),
      );
    case 'non_conformita':
      return conta(
        tx
          .select({ n: count() })
          .from(nonConformita)
          .where(and(isNotNull(nonConformita.chiusaIl), lt(nonConformita.chiusaIl, limite))),
      );
    case 'lotto':
      return conta(tx.select({ n: count() }).from(lotto).where(lt(lotto.ricevutoIl, limite)));
    case 'ddt':
      return conta(tx.select({ n: count() }).from(ddt).where(lt(ddt.data, giorno)));
    case 'preparazione':
      return conta(
        tx.select({ n: count() }).from(preparazione).where(lt(preparazione.preparataIl, limite)),
      );
    case 'documento_versione':
      return conta(
        tx
          .select({ n: count() })
          .from(documentoVersione)
          .innerJoin(documento, eq(documento.id, documentoVersione.documentoId))
          .where(
            and(
              lt(documentoVersione.caricataIl, limite),
              or(
                isNull(documento.versioneCorrenteId),
                ne(documento.versioneCorrenteId, documentoVersione.id),
              ),
            ),
          ),
      );
    case 'attestato_formazione':
      return conta(
        tx
          .select({ n: count() })
          .from(attestatoFormazione)
          .where(lt(attestatoFormazione.rilasciatoIl, giorno)),
      );
    case 'audit_log':
      return conta(tx.select({ n: count() }).from(auditLog).where(lt(auditLog.il, limite)));
    default:
      throw new Error(`tabella di conservazione sconosciuta: ${tabella}`);
  }
}
