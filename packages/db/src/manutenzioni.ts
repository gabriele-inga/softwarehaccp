/** Manutenzioni (F-048): piani per attrezzatura e interventi, dentro `withTenant`. */
import { and, asc, desc, eq, isNull, lt, ne, or, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { attrezzatura, manutenzioneIntervento, manutenzionePiano } from './schema.js';

export type RigaPianoManutenzione = typeof manutenzionePiano.$inferSelect;
export type RigaIntervento = typeof manutenzioneIntervento.$inferSelect;

export function pianiAttrezzatura(tx: Tx, attrezzaturaId: string) {
  return tx
    .select()
    .from(manutenzionePiano)
    .where(eq(manutenzionePiano.attrezzaturaId, attrezzaturaId))
    .orderBy(asc(manutenzionePiano.prossimaIl));
}

export async function leggiPianoManutenzione(
  tx: Tx,
  id: string,
  attrezzaturaId: string,
): Promise<RigaPianoManutenzione | null> {
  const [r] = await tx
    .select()
    .from(manutenzionePiano)
    .where(and(eq(manutenzionePiano.id, id), eq(manutenzionePiano.attrezzaturaId, attrezzaturaId)));
  return r ?? null;
}

export async function creaPianoManutenzione(
  tx: Tx,
  riga: Omit<typeof manutenzionePiano.$inferInsert, 'id' | 'creatoIl' | 'aggiornatoIl'>,
): Promise<RigaPianoManutenzione> {
  const [r] = await tx.insert(manutenzionePiano).values(riga).returning();
  if (!r) throw new Error('piano non creato');
  return r;
}

export async function modificaPianoManutenzione(
  tx: Tx,
  id: string,
  campi: Partial<
    Pick<
      RigaPianoManutenzione,
      'descrizione' | 'frequenza' | 'prossimaIl' | 'fornitoreId' | 'attivo'
    >
  >,
): Promise<RigaPianoManutenzione | null> {
  const [r] = await tx
    .update(manutenzionePiano)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(manutenzionePiano.id, id))
    .returning();
  return r ?? null;
}

export function interventiAttrezzatura(tx: Tx, attrezzaturaId: string) {
  return tx
    .select()
    .from(manutenzioneIntervento)
    .where(eq(manutenzioneIntervento.attrezzaturaId, attrezzaturaId))
    .orderBy(desc(manutenzioneIntervento.eseguitoIl), desc(manutenzioneIntervento.creatoIl));
}

export async function inserisciIntervento(
  tx: Tx,
  riga: Omit<typeof manutenzioneIntervento.$inferInsert, 'id' | 'creatoIl'>,
): Promise<RigaIntervento> {
  const [r] = await tx.insert(manutenzioneIntervento).values(riga).returning();
  if (!r) throw new Error('intervento non registrato');
  return r;
}

/** F-157: piani attivi di attrezzature in uso (della sede, se indicata) con il nome. */
export function pianiAttivi(tx: Tx, sedeId?: string) {
  return tx
    .select({ piano: manutenzionePiano, attrezzatura: attrezzatura.nome })
    .from(manutenzionePiano)
    .innerJoin(attrezzatura, eq(attrezzatura.id, manutenzionePiano.attrezzaturaId))
    .where(
      and(
        eq(manutenzionePiano.attivo, true),
        eq(attrezzatura.attiva, true),
        sedeId ? eq(manutenzionePiano.sedeId, sedeId) : undefined,
      ),
    )
    .orderBy(asc(manutenzionePiano.prossimaIl));
}

/** F-157: piani scaduti (prima di `oggi`) la cui scadenza non è ancora stata notificata. */
export function scadutiDaNotificare(tx: Tx, oggi: string) {
  return tx
    .select({ piano: manutenzionePiano, attrezzatura: attrezzatura.nome })
    .from(manutenzionePiano)
    .innerJoin(attrezzatura, eq(attrezzatura.id, manutenzionePiano.attrezzaturaId))
    .where(
      and(
        eq(manutenzionePiano.attivo, true),
        eq(attrezzatura.attiva, true),
        lt(manutenzionePiano.prossimaIl, oggi),
        or(
          isNull(manutenzionePiano.notificataScadenza),
          ne(manutenzionePiano.notificataScadenza, manutenzionePiano.prossimaIl),
        ),
      ),
    );
}

export async function segnaScadenzaNotificata(tx: Tx, id: string, scadenza: string) {
  await tx
    .update(manutenzionePiano)
    .set({ notificataScadenza: scadenza })
    .where(eq(manutenzionePiano.id, id));
}
