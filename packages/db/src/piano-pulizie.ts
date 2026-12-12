/** Piano pulizie (F-041): voci di sede collegate a un punto di controllo, dentro `withTenant`. */
import { and, asc, count, desc, eq, gte, lt, or, sql, type SQL } from 'drizzle-orm';
import type { Tx } from './client.js';
import { versioneCorrente } from './registrazioni.js';
import {
  locale,
  prodottoPulizia,
  puntoControllo,
  registrazione,
  utente,
  vocePianoPulizie,
} from './schema.js';

export type RigaVocePulizie = typeof vocePianoPulizie.$inferSelect;

export async function creaVocePulizie(
  tx: Tx,
  riga: Omit<typeof vocePianoPulizie.$inferInsert, 'id' | 'creatoIl' | 'aggiornatoIl'>,
): Promise<RigaVocePulizie> {
  const [r] = await tx.insert(vocePianoPulizie).values(riga).returning();
  if (!r) throw new Error('voce non creata');
  return r;
}

export async function leggiVocePulizie(
  tx: Tx,
  id: string,
  sedeId: string,
): Promise<RigaVocePulizie | null> {
  const [r] = await tx
    .select()
    .from(vocePianoPulizie)
    .where(and(eq(vocePianoPulizie.id, id), eq(vocePianoPulizie.sedeId, sedeId)));
  return r ?? null;
}

/** F-155: aggiorna i campi descrittivi della voce (il punto collegato si aggiorna a parte). */
export async function modificaVocePulizie(
  tx: Tx,
  id: string,
  sedeId: string,
  campi: Partial<
    Pick<
      RigaVocePulizie,
      'superficie' | 'localeId' | 'prodotto' | 'prodottoId' | 'metodo' | 'verifica'
    >
  >,
): Promise<RigaVocePulizie | null> {
  const [r] = await tx
    .update(vocePianoPulizie)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(and(eq(vocePianoPulizie.id, id), eq(vocePianoPulizie.sedeId, sedeId)))
    .returning();
  return r ?? null;
}

/** Voci della sede con il punto collegato e il nome del locale, per locale e superficie. */
export function vociPianoPulizie(tx: Tx, sedeId: string) {
  return tx
    .select({
      voce: vocePianoPulizie,
      locale: locale.nome,
      // F-225: prodotto dell'anagrafica collegato (null se assente).
      prodotto: prodottoPulizia,
      punto: {
        nome: puntoControllo.nome,
        attivo: puntoControllo.attivo,
        configurato: puntoControllo.configurato,
        frequenza: puntoControllo.frequenza,
      },
    })
    .from(vocePianoPulizie)
    .innerJoin(puntoControllo, eq(puntoControllo.id, vocePianoPulizie.puntoControlloId))
    .leftJoin(locale, eq(locale.id, vocePianoPulizie.localeId))
    .leftJoin(prodottoPulizia, eq(prodottoPulizia.id, vocePianoPulizie.prodottoId))
    .where(eq(vocePianoPulizie.sedeId, sedeId))
    .orderBy(asc(locale.nome), asc(vocePianoPulizie.superficie));
}

/** F-173: filtri dello storico delle pulizie e sanificazioni della sede. */
export interface FiltriStoricoPulizie {
  sedeId: string;
  da?: Date | undefined;
  a?: Date | undefined;
  localeId?: string | undefined;
  addettoId?: string | undefined;
  attivita?: string | undefined;
  /** Dopo questa voce (ordine: eseguita_il, id decrescenti). */
  dopo?: { eseguitaIl: Date; id: string } | undefined;
  /** Senza limite: tutte (export PDF). Con limite se ne legge una in più per il cursore. */
  limite?: number | undefined;
}

function condizioniStoricoPulizie(f: FiltriStoricoPulizie): (SQL | undefined)[] {
  return [
    eq(registrazione.sedeId, f.sedeId),
    eq(vocePianoPulizie.sedeId, f.sedeId),
    versioneCorrente,
    f.da ? gte(registrazione.eseguitaIl, f.da) : undefined,
    f.a ? lt(registrazione.eseguitaIl, f.a) : undefined,
    f.localeId ? eq(vocePianoPulizie.localeId, f.localeId) : undefined,
    f.addettoId ? eq(registrazione.eseguitaDa, f.addettoId) : undefined,
    f.attivita ? eq(vocePianoPulizie.attivita, f.attivita) : undefined,
    f.dopo
      ? or(
          lt(registrazione.eseguitaIl, f.dopo.eseguitaIl),
          and(eq(registrazione.eseguitaIl, f.dopo.eseguitaIl), lt(registrazione.id, f.dopo.id)),
        )
      : undefined,
  ];
}

/**
 * F-173: esecuzioni delle voci del piano pulizie (versioni correnti delle registrazioni sui
 * punti collegati), dalla più recente, con voce, locale e addetto che ha registrato.
 */
export async function storicoPulizie(tx: Tx, f: FiltriStoricoPulizie) {
  const q = tx
    .select({
      id: registrazione.id,
      eseguitaIl: registrazione.eseguitaIl,
      ricevutaIl: registrazione.ricevutaIl,
      tardiva: registrazione.tardiva,
      motivoRitardo: registrazione.motivoRitardo,
      versione: registrazione.versione,
      esito: registrazione.esito,
      voceId: vocePianoPulizie.id,
      attivita: vocePianoPulizie.attivita,
      superficie: vocePianoPulizie.superficie,
      localeId: vocePianoPulizie.localeId,
      locale: locale.nome,
      prodotto: sql<string | null>`coalesce(${prodottoPulizia.nome}, ${vocePianoPulizie.prodotto})`,
      addettoId: utente.id,
      addettoNome: utente.nome,
      addettoCognome: utente.cognome,
      addettoEmail: utente.email,
    })
    .from(registrazione)
    .innerJoin(
      vocePianoPulizie,
      eq(vocePianoPulizie.puntoControlloId, registrazione.puntoControlloId),
    )
    .leftJoin(locale, eq(locale.id, vocePianoPulizie.localeId))
    .leftJoin(prodottoPulizia, eq(prodottoPulizia.id, vocePianoPulizie.prodottoId))
    .innerJoin(utente, eq(utente.id, registrazione.eseguitaDa))
    .where(and(...condizioniStoricoPulizie(f)))
    .orderBy(desc(registrazione.eseguitaIl), desc(registrazione.id));
  return f.limite === undefined ? q : q.limit(f.limite + 1);
}

/** F-173: numero di esecuzioni che rispettano i filtri (senza cursore). */
export async function contaStoricoPulizie(
  tx: Tx,
  f: Omit<FiltriStoricoPulizie, 'dopo' | 'limite'>,
): Promise<number> {
  const [r] = await tx
    .select({ n: count() })
    .from(registrazione)
    .innerJoin(
      vocePianoPulizie,
      eq(vocePianoPulizie.puntoControlloId, registrazione.puntoControlloId),
    )
    .where(and(...condizioniStoricoPulizie(f)));
  return r?.n ?? 0;
}

/** F-173: addetti che hanno registrato almeno una pulizia o sanificazione nella sede. */
export function addettiPulizie(tx: Tx, sedeId: string) {
  return tx
    .selectDistinct({
      id: utente.id,
      nome: utente.nome,
      cognome: utente.cognome,
      email: utente.email,
    })
    .from(registrazione)
    .innerJoin(
      vocePianoPulizie,
      eq(vocePianoPulizie.puntoControlloId, registrazione.puntoControlloId),
    )
    .innerJoin(utente, eq(utente.id, registrazione.eseguitaDa))
    .where(and(eq(registrazione.sedeId, sedeId), eq(vocePianoPulizie.sedeId, sedeId)))
    .orderBy(asc(utente.nome), asc(utente.cognome), asc(utente.email), asc(utente.id));
}
