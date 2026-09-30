/** Registrazioni (F-030): query da usare dentro `withTenant` (RLS: tenant + sede). */
import { and, asc, desc, eq, gt, gte, inArray, lt, lte, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { controlloAtteso, locale, puntoControllo, registrazione, sede } from './schema.js';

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

/**
 * F-032: dati della schermata "Oggi" di una sede. Controlli attesi con finestra che si
 * sovrappone a [da, a), registrazioni eseguite in [da, a), punti "a evento" attivi.
 */
export async function oggiDellaSede(tx: Tx, sedeId: string, da: Date, a: Date) {
  const controlli = await tx
    .select({
      controlloId: controlloAtteso.id,
      puntoId: controlloAtteso.puntoControlloId,
      nome: puntoControllo.nome,
      locale: locale.nome,
      finestraInizio: controlloAtteso.finestraInizio,
      finestraFine: controlloAtteso.finestraFine,
      stato: controlloAtteso.stato,
    })
    .from(controlloAtteso)
    .innerJoin(puntoControllo, eq(puntoControllo.id, controlloAtteso.puntoControlloId))
    .leftJoin(locale, eq(locale.id, puntoControllo.localeId))
    .where(
      and(
        eq(controlloAtteso.sedeId, sedeId),
        lt(controlloAtteso.finestraInizio, a),
        gt(controlloAtteso.finestraFine, da),
        inArray(controlloAtteso.stato, ['atteso', 'mancato']),
      ),
    )
    .orderBy(asc(controlloAtteso.finestraInizio), asc(puntoControllo.nome));
  const fatti = await tx
    .select({
      registrazioneId: registrazione.id,
      puntoId: registrazione.puntoControlloId,
      nome: puntoControllo.nome,
      eseguitaIl: registrazione.eseguitaIl,
      esito: registrazione.esito,
      valori: registrazione.valori,
      tardiva: registrazione.tardiva,
    })
    .from(registrazione)
    .innerJoin(puntoControllo, eq(puntoControllo.id, registrazione.puntoControlloId))
    .where(
      and(
        eq(registrazione.sedeId, sedeId),
        gte(registrazione.eseguitaIl, da),
        lt(registrazione.eseguitaIl, a),
      ),
    )
    .orderBy(desc(registrazione.eseguitaIl));
  const aEvento = await tx
    .select({ puntoId: puntoControllo.id, nome: puntoControllo.nome, locale: locale.nome })
    .from(puntoControllo)
    .leftJoin(locale, eq(locale.id, puntoControllo.localeId))
    .where(
      and(
        eq(puntoControllo.sedeId, sedeId),
        eq(puntoControllo.attivo, true),
        eq(puntoControllo.configurato, true),
        sql`${puntoControllo.frequenza}->>'tipo' = 'a_evento'`,
      ),
    )
    .orderBy(asc(puntoControllo.nome));
  return { controlli, fatti, aEvento };
}
