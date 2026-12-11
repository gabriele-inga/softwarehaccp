/**
 * Analisi microbiologiche e di laboratorio (F-222): piano di campionamento della sede e registro
 * degli esiti, dentro `withTenant`.
 */
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, or, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import {
  esitoAnalisi,
  faseProcesso,
  pericolo,
  piano,
  pianoVersione,
  voceCampionamento,
} from './schema.js';
import type { ScadenzaDaValutare } from './scadenze.js';

export type RigaVoceCampionamento = typeof voceCampionamento.$inferSelect;
export type RigaEsitoAnalisi = typeof esitoAnalisi.$inferSelect;

export function elencoVociCampionamento(
  tx: Tx,
  filtri: { sedeId?: string; soloAttive?: boolean },
): Promise<RigaVoceCampionamento[]> {
  return tx
    .select()
    .from(voceCampionamento)
    .where(
      and(
        filtri.sedeId ? eq(voceCampionamento.sedeId, filtri.sedeId) : undefined,
        filtri.soloAttive ? eq(voceCampionamento.attiva, true) : undefined,
      ),
    )
    .orderBy(desc(voceCampionamento.attiva), asc(voceCampionamento.nome));
}

export async function leggiVoceCampionamento(
  tx: Tx,
  id: string,
): Promise<RigaVoceCampionamento | null> {
  const [r] = await tx.select().from(voceCampionamento).where(eq(voceCampionamento.id, id));
  return r ?? null;
}

export async function creaVoceCampionamento(
  tx: Tx,
  riga: Omit<typeof voceCampionamento.$inferInsert, 'id' | 'creatoIl' | 'aggiornatoIl'>,
): Promise<RigaVoceCampionamento> {
  const [r] = await tx.insert(voceCampionamento).values(riga).returning();
  if (!r) throw new Error('voce di campionamento non creata');
  return r;
}

export async function modificaVoceCampionamento(
  tx: Tx,
  id: string,
  campi: Partial<
    Omit<typeof voceCampionamento.$inferInsert, 'id' | 'tenantId' | 'sedeId' | 'creatoIl'>
  >,
): Promise<RigaVoceCampionamento | null> {
  const [r] = await tx
    .update(voceCampionamento)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(voceCampionamento.id, id))
    .returning();
  return r ?? null;
}

export function esitiVoceCampionamento(tx: Tx, voceId: string): Promise<RigaEsitoAnalisi[]> {
  return tx
    .select()
    .from(esitoAnalisi)
    .where(eq(esitoAnalisi.voceId, voceId))
    .orderBy(desc(esitoAnalisi.campionatoIl), desc(esitoAnalisi.creatoIl));
}

export async function leggiEsitoAnalisi(tx: Tx, id: string): Promise<RigaEsitoAnalisi | null> {
  const [r] = await tx.select().from(esitoAnalisi).where(eq(esitoAnalisi.id, id));
  return r ?? null;
}

export async function inserisciEsitoAnalisi(
  tx: Tx,
  riga: Omit<typeof esitoAnalisi.$inferInsert, 'id' | 'creatoIl'>,
): Promise<RigaEsitoAnalisi> {
  const [r] = await tx.insert(esitoAnalisi).values(riga).returning();
  if (!r) throw new Error('esito non registrato');
  return r;
}

/** Solo valutazione (risultati, esito, chi e quando) e NC collegata. */
export async function modificaEsitoAnalisi(
  tx: Tx,
  id: string,
  campi: Partial<
    Pick<
      typeof esitoAnalisi.$inferInsert,
      'risultati' | 'esito' | 'ncId' | 'valutatoDa' | 'valutatoIl'
    >
  >,
): Promise<RigaEsitoAnalisi | null> {
  const [r] = await tx.update(esitoAnalisi).set(campi).where(eq(esitoAnalisi.id, id)).returning();
  return r ?? null;
}

/** Esito più recente della voce (data di campionamento, poi inserimento). */
export async function ultimoEsitoVoce(tx: Tx, voceId: string): Promise<RigaEsitoAnalisi | null> {
  const [r] = await tx
    .select()
    .from(esitoAnalisi)
    .where(eq(esitoAnalisi.voceId, voceId))
    .orderBy(desc(esitoAnalisi.campionatoIl), desc(esitoAnalisi.creatoIl))
    .limit(1);
  return r ?? null;
}

/** Esiti campionati nel periodo nella sede, con la voce (vista ispezione, F-148/F-172). */
export async function esitiAnalisiPeriodo(tx: Tx, d: { sedeId: string; dal: string; al: string }) {
  return tx
    .select({
      voce: voceCampionamento.nome,
      matrice: voceCampionamento.matrice,
      oggetto: voceCampionamento.oggetto,
      campionatoIl: esitoAnalisi.campionatoIl,
      laboratorio: esitoAnalisi.laboratorio,
      numeroReferto: esitoAnalisi.numeroReferto,
      esito: esitoAnalisi.esito,
      referti: esitoAnalisi.referti,
    })
    .from(esitoAnalisi)
    .innerJoin(voceCampionamento, eq(voceCampionamento.id, esitoAnalisi.voceId))
    .where(
      and(
        eq(esitoAnalisi.sedeId, d.sedeId),
        gte(esitoAnalisi.campionatoIl, d.dal),
        lte(esitoAnalisi.campionatoIl, d.al),
      ),
    )
    .orderBy(desc(esitoAnalisi.campionatoIl), desc(esitoAnalisi.creatoIl));
}

/** F-070: voci attive con il prossimo campionamento entro `entro` (per gli avvisi). */
export async function vociCampionamentoInScadenza(
  tx: Tx,
  entro: string,
): Promise<ScadenzaDaValutare[]> {
  const righe = await tx
    .select({
      id: voceCampionamento.id,
      sedeId: voceCampionamento.sedeId,
      nome: voceCampionamento.nome,
      scadenza: voceCampionamento.prossimoIl,
      preavvisoGiorni: voceCampionamento.preavvisoGiorni,
    })
    .from(voceCampionamento)
    .where(
      and(
        eq(voceCampionamento.attiva, true),
        isNotNull(voceCampionamento.prossimoIl),
        lte(voceCampionamento.prossimoIl, entro),
      ),
    );
  return righe.map((r) => ({ ...r, scadenza: r.scadenza ?? '' }));
}

export interface PericoloCampionamento {
  id: string;
  descrizione: string;
  categoria: string;
  fase: string;
  piano: string;
  pianoSedeId: string | null;
  /** Il pericolo è nella versione in uso del suo piano. */
  attuale: boolean;
}

const colonnePericolo = {
  id: pericolo.id,
  descrizione: pericolo.descrizione,
  categoria: pericolo.categoria,
  fase: faseProcesso.nome,
  piano: piano.titolo,
  pianoSedeId: piano.sedeId,
  attuale: sql<boolean>`${piano.versioneCorrenteId} = ${pericolo.versioneId}`,
};

const daPericolo = (tx: Tx) =>
  tx
    .select(colonnePericolo)
    .from(pericolo)
    .innerJoin(faseProcesso, eq(faseProcesso.id, pericolo.faseId))
    .innerJoin(pianoVersione, eq(pianoVersione.id, pericolo.versioneId))
    .innerJoin(piano, eq(piano.id, pianoVersione.pianoId));

/** Pericoli della versione in uso dei piani della sede e aziendali (collegabili a una voce). */
export function pericoliCollegabili(tx: Tx, sedeId: string): Promise<PericoloCampionamento[]> {
  return daPericolo(tx)
    .where(
      and(
        sql`${piano.versioneCorrenteId} = ${pericolo.versioneId}`,
        or(isNull(piano.sedeId), eq(piano.sedeId, sedeId)),
      ),
    )
    .orderBy(asc(piano.titolo), asc(faseProcesso.ordine), asc(pericolo.creatoIl));
}

/** Pericoli indicati (anche di versioni precedenti), per validare e mostrare i collegamenti. */
export async function pericoliCampionamento(
  tx: Tx,
  ids: string[],
): Promise<Map<string, PericoloCampionamento>> {
  const unici = [...new Set(ids)];
  if (unici.length === 0) return new Map();
  const righe = await daPericolo(tx).where(inArray(pericolo.id, unici));
  return new Map(righe.map((r) => [r.id, r]));
}
