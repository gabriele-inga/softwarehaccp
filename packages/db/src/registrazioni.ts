/** Registrazioni (F-030): query da usare dentro `withTenant` (RLS: tenant + sede). */
import { and, asc, desc, eq, gt, gte, inArray, lt, lte, or, sql, type SQL } from 'drizzle-orm';
import type { Tx } from './client.js';
import {
  controlloAtteso,
  locale,
  modelloRegistro,
  modelloRegistroVersione,
  puntoControllo,
  registrazione,
  sede,
  utente,
} from './schema.js';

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

/** F-031: versione che corregge `id`, se esiste (al massimo una: vincolo unico). */
export async function correzioneDi(tx: Tx, id: string): Promise<RigaRegistrazione | null> {
  const [r] = await tx.select().from(registrazione).where(eq(registrazione.sostituisceId, id));
  return r ?? null;
}

/**
 * F-031: tutte le versioni della catena che contiene `id`, dalla prima alla più recente
 * (vuota se la registrazione non esiste o non è visibile).
 */
export async function catenaVersioni(tx: Tx, id: string): Promise<RigaRegistrazione[]> {
  let corrente = await leggiRegistrazione(tx, id);
  if (!corrente) return [];
  while (corrente.sostituisceId) {
    const prima = await leggiRegistrazione(tx, corrente.sostituisceId);
    if (!prima) break;
    corrente = prima;
  }
  const catena = [corrente];
  for (let dopo = await correzioneDi(tx, corrente.id); dopo; dopo = await correzioneDi(tx, dopo.id))
    catena.push(dopo);
  return catena;
}

/**
 * F-031: inserisce una correzione (nuova versione). `null` se un'altra correzione della stessa
 * versione è arrivata prima (vincolo unico su `sostituisce_id`) o l'id è già usato.
 */
export async function inserisciCorrezione(
  tx: Tx,
  riga: NuovaRigaRegistrazione & { sostituisceId: string; motivoCorrezione: string },
): Promise<RigaRegistrazione | null> {
  const [inserita] = await tx.insert(registrazione).values(riga).onConflictDoNothing().returning();
  return inserita ?? null;
}

/** Condizione SQL: la registrazione è la versione più recente (nessuno la corregge). */
export const versioneCorrente = sql`not exists (select 1 from ${registrazione} as r2 where r2.sostituisce_id = ${registrazione.id})`;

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
        versioneCorrente,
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

/** Nomi leggibili degli utenti (nome e cognome, altrimenti l'email) per lo storico. */
export async function nomiUtenti(tx: Tx, ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const righe = await tx
    .select({ id: utente.id, nome: utente.nome, cognome: utente.cognome, email: utente.email })
    .from(utente)
    .where(inArray(utente.id, [...new Set(ids)]));
  return new Map(
    righe.map((u) => [u.id, [u.nome, u.cognome].filter(Boolean).join(' ') || u.email]),
  );
}

export interface FiltriStoricoDb {
  sedeId: string;
  puntoId?: string | undefined;
  da?: Date | undefined;
  a?: Date | undefined;
  esito?: string | undefined;
  tardive?: boolean | undefined;
  offline?: boolean | undefined;
  /** Dopo questa voce (ordine: eseguita_il, id decrescenti). */
  dopo?: { eseguitaIl: Date; id: string } | undefined;
  limite: number;
}

/**
 * F-049: storico di una sede, solo versioni correnti (le correzioni sostituiscono l'originale
 * nell'elenco; la catena si legge con `catenaVersioni`). Paginazione a cursore.
 */
export async function storicoRegistrazioni(tx: Tx, f: FiltriStoricoDb) {
  const condizioni: (SQL | undefined)[] = [
    eq(registrazione.sedeId, f.sedeId),
    versioneCorrente,
    f.puntoId ? eq(registrazione.puntoControlloId, f.puntoId) : undefined,
    f.da ? gte(registrazione.eseguitaIl, f.da) : undefined,
    f.a ? lt(registrazione.eseguitaIl, f.a) : undefined,
    f.esito ? eq(registrazione.esito, f.esito) : undefined,
    f.tardive === undefined ? undefined : eq(registrazione.tardiva, f.tardive),
    f.offline === undefined ? undefined : eq(registrazione.offline, f.offline),
    f.dopo
      ? or(
          lt(registrazione.eseguitaIl, f.dopo.eseguitaIl),
          and(eq(registrazione.eseguitaIl, f.dopo.eseguitaIl), lt(registrazione.id, f.dopo.id)),
        )
      : undefined,
  ];
  return tx
    .select({
      riga: registrazione,
      puntoNome: puntoControllo.nome,
      locale: locale.nome,
      autoreNome: utente.nome,
      autoreCognome: utente.cognome,
      autoreEmail: utente.email,
    })
    .from(registrazione)
    .innerJoin(puntoControllo, eq(puntoControllo.id, registrazione.puntoControlloId))
    .leftJoin(locale, eq(locale.id, puntoControllo.localeId))
    .innerJoin(utente, eq(utente.id, registrazione.eseguitaDa))
    .where(and(...condizioni))
    .orderBy(desc(registrazione.eseguitaIl), desc(registrazione.id))
    .limit(f.limite + 1);
}

/**
 * F-077: tutte le versioni delle registrazioni di una sede eseguite in [da, a) (le correzioni
 * conservano l'orario dell'originale), con punto, locale, registro, campi della versione del
 * modello e autore, per l'export in PDF.
 */
export function registrazioniPeriodo(tx: Tx, sedeId: string, da: Date, a: Date) {
  return tx
    .select({
      riga: registrazione,
      puntoNome: puntoControllo.nome,
      locale: locale.nome,
      registro: modelloRegistro.nome,
      campi: modelloRegistroVersione.campi,
      autoreNome: utente.nome,
      autoreCognome: utente.cognome,
      autoreEmail: utente.email,
    })
    .from(registrazione)
    .innerJoin(puntoControllo, eq(puntoControllo.id, registrazione.puntoControlloId))
    .leftJoin(locale, eq(locale.id, puntoControllo.localeId))
    .innerJoin(modelloRegistro, eq(modelloRegistro.id, registrazione.modelloId))
    .innerJoin(
      modelloRegistroVersione,
      and(
        eq(modelloRegistroVersione.modelloId, registrazione.modelloId),
        eq(modelloRegistroVersione.versione, registrazione.modelloVersione),
      ),
    )
    .innerJoin(utente, eq(utente.id, registrazione.eseguitaDa))
    .where(
      and(
        eq(registrazione.sedeId, sedeId),
        gte(registrazione.eseguitaIl, da),
        lt(registrazione.eseguitaIl, a),
      ),
    )
    .orderBy(
      asc(modelloRegistro.nome),
      asc(puntoControllo.nome),
      asc(registrazione.eseguitaIl),
      asc(registrazione.versione),
    );
}
