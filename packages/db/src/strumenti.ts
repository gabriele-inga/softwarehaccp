/** Strumenti di misura (F-221): anagrafica per sede e tarature/verifiche, dentro `withTenant`. */
import { and, asc, desc, eq, gte, inArray, isNotNull, lte, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { attrezzatura, strumentoMisura, verificaStrumento } from './schema.js';
import type { ScadenzaDaValutare } from './scadenze.js';

export type RigaStrumento = typeof strumentoMisura.$inferSelect;
export type RigaVerificaStrumento = typeof verificaStrumento.$inferSelect;
export type StrumentoConAttrezzatura = RigaStrumento & { attrezzatura: string | null };

/** Strumenti (della sede o dell'attrezzatura indicate) con il nome dell'attrezzatura. */
export async function elencoStrumenti(
  tx: Tx,
  filtri: { sedeId?: string; attrezzaturaId?: string; soloAttivi?: boolean },
): Promise<StrumentoConAttrezzatura[]> {
  const righe = await tx
    .select({ s: strumentoMisura, attrezzatura: attrezzatura.nome })
    .from(strumentoMisura)
    .leftJoin(attrezzatura, eq(attrezzatura.id, strumentoMisura.attrezzaturaId))
    .where(
      and(
        filtri.sedeId ? eq(strumentoMisura.sedeId, filtri.sedeId) : undefined,
        filtri.attrezzaturaId
          ? eq(strumentoMisura.attrezzaturaId, filtri.attrezzaturaId)
          : undefined,
        filtri.soloAttivi ? eq(strumentoMisura.attivo, true) : undefined,
      ),
    )
    .orderBy(desc(strumentoMisura.attivo), asc(strumentoMisura.nome));
  return righe.map((r) => ({ ...r.s, attrezzatura: r.attrezzatura }));
}

export async function leggiStrumento(tx: Tx, id: string): Promise<StrumentoConAttrezzatura | null> {
  const [r] = await tx
    .select({ s: strumentoMisura, attrezzatura: attrezzatura.nome })
    .from(strumentoMisura)
    .leftJoin(attrezzatura, eq(attrezzatura.id, strumentoMisura.attrezzaturaId))
    .where(eq(strumentoMisura.id, id));
  return r ? { ...r.s, attrezzatura: r.attrezzatura } : null;
}

/** Nomi degli strumenti indicati (per registri e storico). */
export async function nomiStrumenti(tx: Tx, ids: string[]): Promise<Map<string, string>> {
  const unici = [...new Set(ids)];
  if (unici.length === 0) return new Map();
  const righe = await tx
    .select({ id: strumentoMisura.id, nome: strumentoMisura.nome })
    .from(strumentoMisura)
    .where(inArray(strumentoMisura.id, unici));
  return new Map(righe.map((r) => [r.id, r.nome]));
}

export async function creaStrumento(
  tx: Tx,
  riga: Omit<typeof strumentoMisura.$inferInsert, 'id' | 'creatoIl' | 'aggiornatoIl'>,
): Promise<RigaStrumento> {
  const [r] = await tx.insert(strumentoMisura).values(riga).returning();
  if (!r) throw new Error('strumento non creato');
  return r;
}

export async function modificaStrumento(
  tx: Tx,
  id: string,
  campi: Partial<
    Omit<typeof strumentoMisura.$inferInsert, 'id' | 'tenantId' | 'sedeId' | 'creatoIl'>
  >,
): Promise<RigaStrumento | null> {
  const [r] = await tx
    .update(strumentoMisura)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(strumentoMisura.id, id))
    .returning();
  return r ?? null;
}

export function verificheStrumento(tx: Tx, strumentoId: string) {
  return tx
    .select()
    .from(verificaStrumento)
    .where(eq(verificaStrumento.strumentoId, strumentoId))
    .orderBy(desc(verificaStrumento.eseguitaIl), desc(verificaStrumento.creatoIl));
}

/** F-252: verifiche e tarature della sede eseguite nel periodo (pacchetto per l'ispezione). */
export function verificheStrumentiPeriodo(tx: Tx, d: { sedeId: string; dal: string; al: string }) {
  return tx
    .select({
      strumento: strumentoMisura.nome,
      codice: strumentoMisura.codice,
      unitaMisura: strumentoMisura.unitaMisura,
      tipo: verificaStrumento.tipo,
      eseguitaIl: verificaStrumento.eseguitaIl,
      eseguitaDaTesto: verificaStrumento.eseguitaDaTesto,
      valoreRiferimento: verificaStrumento.valoreRiferimento,
      valoreLetto: verificaStrumento.valoreLetto,
      tolleranza: verificaStrumento.tolleranza,
      esito: verificaStrumento.esito,
      note: verificaStrumento.note,
      certificati: verificaStrumento.certificati,
    })
    .from(verificaStrumento)
    .innerJoin(strumentoMisura, eq(strumentoMisura.id, verificaStrumento.strumentoId))
    .where(
      and(
        eq(verificaStrumento.sedeId, d.sedeId),
        gte(verificaStrumento.eseguitaIl, d.dal),
        lte(verificaStrumento.eseguitaIl, d.al),
      ),
    )
    .orderBy(desc(verificaStrumento.eseguitaIl), desc(verificaStrumento.creatoIl));
}

export async function inserisciVerificaStrumento(
  tx: Tx,
  riga: Omit<typeof verificaStrumento.$inferInsert, 'id' | 'creatoIl'>,
): Promise<RigaVerificaStrumento> {
  const [r] = await tx.insert(verificaStrumento).values(riga).returning();
  if (!r) throw new Error('verifica non registrata');
  return r;
}

/** F-070: strumenti attivi con la prossima verifica entro `entro` (per gli avvisi). */
export async function strumentiInScadenza(tx: Tx, entro: string): Promise<ScadenzaDaValutare[]> {
  const righe = await tx
    .select({
      id: strumentoMisura.id,
      sedeId: strumentoMisura.sedeId,
      nome: strumentoMisura.nome,
      scadenza: strumentoMisura.prossimaVerificaIl,
      preavvisoGiorni: strumentoMisura.preavvisoGiorni,
    })
    .from(strumentoMisura)
    .where(
      and(
        eq(strumentoMisura.attivo, true),
        isNotNull(strumentoMisura.prossimaVerificaIl),
        lte(strumentoMisura.prossimaVerificaIl, entro),
      ),
    );
  return righe.map((r) => ({ ...r, scadenza: r.scadenza ?? '' }));
}
