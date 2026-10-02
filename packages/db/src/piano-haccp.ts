/** Piano HACCP (F-060): piani, versioni e sezioni, dentro `withTenant`. */
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import {
  faseProcesso,
  matriceRischio,
  pericolo,
  piano,
  pianoSezione,
  pianoVersione,
  puntoControllo,
  puntoCritico,
} from './schema.js';

export type RigaPiano = typeof piano.$inferSelect;
export type RigaPianoVersione = typeof pianoVersione.$inferSelect;
export type RigaPianoSezione = typeof pianoSezione.$inferSelect;

export function elencoPiani(tx: Tx): Promise<RigaPiano[]> {
  return tx.select().from(piano).orderBy(asc(piano.titolo));
}

export async function leggiPiano(tx: Tx, id: string): Promise<RigaPiano | null> {
  const [r] = await tx.select().from(piano).where(eq(piano.id, id));
  return r ?? null;
}

/** Nuovo piano con la versione 1 in bozza e le sezioni di partenza indicate. */
export async function creaPiano(
  tx: Tx,
  d: {
    tenantId: string;
    sedeId: string | null;
    titolo: string;
    sezioni: readonly { chiave: string; titolo: string }[];
  },
): Promise<{ piano: RigaPiano; versione: RigaPianoVersione }> {
  const [p] = await tx
    .insert(piano)
    .values({ tenantId: d.tenantId, sedeId: d.sedeId, titolo: d.titolo })
    .returning();
  if (!p) throw new Error('piano non creato');
  const [v] = await tx
    .insert(pianoVersione)
    .values({ tenantId: d.tenantId, pianoId: p.id, numero: 1 })
    .returning();
  if (!v) throw new Error('versione non creata');
  if (d.sezioni.length > 0) {
    await tx.insert(pianoSezione).values(
      d.sezioni.map((s, i) => ({
        tenantId: d.tenantId,
        versioneId: v.id,
        chiave: s.chiave,
        titolo: s.titolo,
        ordine: i,
      })),
    );
  }
  const [aggiornato] = await tx
    .update(piano)
    .set({ versioneCorrenteId: v.id })
    .where(eq(piano.id, p.id))
    .returning();
  return { piano: aggiornato ?? p, versione: v };
}

export async function modificaTitoloPiano(tx: Tx, id: string, titolo: string) {
  const [r] = await tx
    .update(piano)
    .set({ titolo, aggiornatoIl: sql`now()` })
    .where(eq(piano.id, id))
    .returning();
  return r ?? null;
}

export function versioniPiano(tx: Tx, pianoId: string): Promise<RigaPianoVersione[]> {
  return tx
    .select()
    .from(pianoVersione)
    .where(eq(pianoVersione.pianoId, pianoId))
    .orderBy(desc(pianoVersione.numero));
}

export async function leggiVersionePiano(tx: Tx, id: string): Promise<RigaPianoVersione | null> {
  const [r] = await tx.select().from(pianoVersione).where(eq(pianoVersione.id, id));
  return r ?? null;
}

export function sezioniVersione(tx: Tx, versioneId: string): Promise<RigaPianoSezione[]> {
  return tx
    .select()
    .from(pianoSezione)
    .where(eq(pianoSezione.versioneId, versioneId))
    .orderBy(asc(pianoSezione.ordine), asc(pianoSezione.creatoIl));
}

export async function leggiSezione(
  tx: Tx,
  id: string,
  versioneId: string,
): Promise<RigaPianoSezione | null> {
  const [r] = await tx
    .select()
    .from(pianoSezione)
    .where(and(eq(pianoSezione.id, id), eq(pianoSezione.versioneId, versioneId)));
  return r ?? null;
}

/** F-065: sezione per id, di qualunque versione. */
export async function sezionePerId(tx: Tx, id: string): Promise<RigaPianoSezione | null> {
  const [r] = await tx.select().from(pianoSezione).where(eq(pianoSezione.id, id));
  return r ?? null;
}

export async function creaSezione(
  tx: Tx,
  riga: Omit<typeof pianoSezione.$inferInsert, 'id' | 'creatoIl' | 'aggiornatoIl'>,
): Promise<RigaPianoSezione> {
  const [r] = await tx.insert(pianoSezione).values(riga).returning();
  if (!r) throw new Error('sezione non creata');
  return r;
}

export async function modificaSezione(
  tx: Tx,
  id: string,
  campi: Partial<Pick<RigaPianoSezione, 'titolo' | 'contenuto' | 'ordine'>>,
): Promise<RigaPianoSezione | null> {
  const [r] = await tx
    .update(pianoSezione)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(pianoSezione.id, id))
    .returning();
  return r ?? null;
}

export async function eliminaSezione(tx: Tx, id: string): Promise<void> {
  await tx.delete(pianoSezione).where(eq(pianoSezione.id, id));
}

export type RigaFase = typeof faseProcesso.$inferSelect;

/** F-061: fasi di processo della versione, nell'ordine. */
export function fasiVersione(tx: Tx, versioneId: string): Promise<RigaFase[]> {
  return tx
    .select()
    .from(faseProcesso)
    .where(eq(faseProcesso.versioneId, versioneId))
    .orderBy(asc(faseProcesso.ordine), asc(faseProcesso.creatoIl));
}

export async function fasePerId(tx: Tx, id: string): Promise<RigaFase | null> {
  const [r] = await tx.select().from(faseProcesso).where(eq(faseProcesso.id, id));
  return r ?? null;
}

export async function creaFase(
  tx: Tx,
  riga: Omit<typeof faseProcesso.$inferInsert, 'id' | 'creatoIl' | 'aggiornatoIl'>,
): Promise<RigaFase> {
  const [r] = await tx.insert(faseProcesso).values(riga).returning();
  if (!r) throw new Error('fase non creata');
  return r;
}

export async function modificaFase(
  tx: Tx,
  id: string,
  campi: Partial<Pick<RigaFase, 'codice' | 'nome' | 'descrizione' | 'ordine' | 'fasiPrecedenti'>>,
): Promise<RigaFase | null> {
  const [r] = await tx
    .update(faseProcesso)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(faseProcesso.id, id))
    .returning();
  return r ?? null;
}

/** Elimina la fase e la toglie dai predecessori delle altre fasi della versione. */
export async function eliminaFase(tx: Tx, fase: RigaFase): Promise<void> {
  await tx.delete(faseProcesso).where(eq(faseProcesso.id, fase.id));
  await tx
    .update(faseProcesso)
    .set({ fasiPrecedenti: sql`array_remove(${faseProcesso.fasiPrecedenti}, ${fase.id}::uuid)` })
    .where(eq(faseProcesso.versioneId, fase.versioneId));
}

export async function impostaDiagramma(tx: Tx, versioneId: string, fileId: string | null) {
  await tx
    .update(pianoVersione)
    .set({ diagrammaFileId: fileId })
    .where(eq(pianoVersione.id, versioneId));
}

export type RigaMatrice = typeof matriceRischio.$inferSelect;
export type RigaPericolo = typeof pericolo.$inferSelect;

/** F-062: la matrice del rischio del tenant, se configurata. */
export async function leggiMatrice(tx: Tx): Promise<RigaMatrice | null> {
  const [r] = await tx.select().from(matriceRischio).limit(1);
  return r ?? null;
}

export async function salvaMatrice(
  tx: Tx,
  d: Pick<RigaMatrice, 'tenantId' | 'nome' | 'assi' | 'operazione' | 'soglie'>,
): Promise<RigaMatrice> {
  const [r] = await tx
    .insert(matriceRischio)
    .values(d)
    .onConflictDoUpdate({
      target: matriceRischio.tenantId,
      set: {
        nome: d.nome,
        assi: d.assi,
        operazione: d.operazione,
        soglie: d.soglie,
        aggiornatoIl: sql`now()`,
      },
    })
    .returning();
  if (!r) throw new Error('matrice non salvata');
  return r;
}

export function pericoliVersione(tx: Tx, versioneId: string): Promise<RigaPericolo[]> {
  return tx
    .select()
    .from(pericolo)
    .where(eq(pericolo.versioneId, versioneId))
    .orderBy(asc(pericolo.creatoIl));
}

export async function pericoloPerId(tx: Tx, id: string): Promise<RigaPericolo | null> {
  const [r] = await tx.select().from(pericolo).where(eq(pericolo.id, id));
  return r ?? null;
}

export async function creaPericolo(
  tx: Tx,
  riga: Omit<typeof pericolo.$inferInsert, 'id' | 'creatoIl' | 'aggiornatoIl'>,
): Promise<RigaPericolo> {
  const [r] = await tx.insert(pericolo).values(riga).returning();
  if (!r) throw new Error('pericolo non creato');
  return r;
}

export async function modificaPericolo(
  tx: Tx,
  id: string,
  campi: Partial<
    Pick<
      RigaPericolo,
      'faseId' | 'categoria' | 'descrizione' | 'valutazione' | 'significativo' | 'misureControllo'
    >
  >,
): Promise<RigaPericolo | null> {
  const [r] = await tx
    .update(pericolo)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(pericolo.id, id))
    .returning();
  return r ?? null;
}

export async function eliminaPericolo(tx: Tx, id: string): Promise<void> {
  await tx.delete(pericolo).where(eq(pericolo.id, id));
}

export type RigaPuntoCritico = typeof puntoCritico.$inferSelect;
export type CampiPuntoCritico = Pick<
  RigaPuntoCritico,
  | 'faseId'
  | 'pericoloId'
  | 'tipo'
  | 'codice'
  | 'limitiCritici'
  | 'monitoraggio'
  | 'azioniCorrettive'
  | 'verifiche'
  | 'responsabile'
>;

/** F-063: punti critici della versione, per codice. */
export function puntiCriticiVersione(tx: Tx, versioneId: string): Promise<RigaPuntoCritico[]> {
  return tx
    .select()
    .from(puntoCritico)
    .where(eq(puntoCritico.versioneId, versioneId))
    .orderBy(asc(puntoCritico.codice));
}

export async function puntoCriticoPerId(tx: Tx, id: string): Promise<RigaPuntoCritico | null> {
  const [r] = await tx.select().from(puntoCritico).where(eq(puntoCritico.id, id));
  return r ?? null;
}

export async function creaPuntoCritico(
  tx: Tx,
  riga: CampiPuntoCritico & { tenantId: string; versioneId: string },
): Promise<RigaPuntoCritico | null> {
  const [r] = await tx.insert(puntoCritico).values(riga).onConflictDoNothing().returning();
  return r ?? null;
}

export async function modificaPuntoCritico(
  tx: Tx,
  id: string,
  campi: Partial<CampiPuntoCritico>,
): Promise<RigaPuntoCritico | null> {
  const [r] = await tx
    .update(puntoCritico)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(puntoCritico.id, id))
    .returning();
  return r ?? null;
}

export async function eliminaPuntoCritico(tx: Tx, id: string): Promise<void> {
  await tx.delete(puntoCritico).where(eq(puntoCritico.id, id));
}

/**
 * Punti di controllo collegati per codice (visibili a chi chiede), della sede indicata o di
 * tutte: il collegamento vale per ogni versione del piano con lo stesso codice.
 */
export async function puntiCollegatiPerCodice(
  tx: Tx,
  codici: readonly string[],
  sedeId: string | null,
): Promise<Map<string, number>> {
  if (codici.length === 0) return new Map();
  const righe = await tx
    .select({ codice: puntoControllo.puntoCriticoCodice, n: sql<number>`count(*)::int` })
    .from(puntoControllo)
    .where(
      and(
        inArray(puntoControllo.puntoCriticoCodice, [...codici]),
        eq(puntoControllo.attivo, true),
        sedeId ? eq(puntoControllo.sedeId, sedeId) : undefined,
      ),
    )
    .groupBy(puntoControllo.puntoCriticoCodice);
  return new Map(righe.flatMap((r) => (r.codice ? [[r.codice, r.n]] : [])));
}
