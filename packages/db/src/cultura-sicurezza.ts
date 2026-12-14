/**
 * Cultura della sicurezza alimentare (F-233): impostazioni, evidenze, comunicazioni al personale
 * con presa visione facoltativa, segnalazioni del personale e conteggi per il riepilogo della
 * sezione del piano, dentro `withTenant` (RLS tenant + sede).
 */
import { and, desc, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import type { Tx } from './client.js';
import {
  comunicazionePersonale,
  culturaImpostazioni,
  evidenzaCultura,
  presaVisioneComunicazione,
  segnalazionePersonale,
} from './schema.js';

export type RigaEvidenzaCultura = typeof evidenzaCultura.$inferSelect;
export type RigaComunicazione = typeof comunicazionePersonale.$inferSelect;
export type RigaSegnalazione = typeof segnalazionePersonale.$inferSelect;

export async function leggiImpostazioniCultura(
  tx: Tx,
  sedeId: string,
): Promise<{ questionarioAttivo: boolean }> {
  const [r] = await tx
    .select({ questionarioAttivo: culturaImpostazioni.questionarioAttivo })
    .from(culturaImpostazioni)
    .where(eq(culturaImpostazioni.sedeId, sedeId));
  // Nessuna riga = valori di partenza: questionario spento.
  return r ?? { questionarioAttivo: false };
}

export async function salvaImpostazioniCultura(
  tx: Tx,
  riga: { tenantId: string; sedeId: string; questionarioAttivo: boolean },
): Promise<void> {
  await tx
    .insert(culturaImpostazioni)
    .values(riga)
    .onConflictDoUpdate({
      target: [culturaImpostazioni.tenantId, culturaImpostazioni.sedeId],
      set: { questionarioAttivo: riga.questionarioAttivo, aggiornatoIl: sql`now()` },
    });
}

/** Evidenze non eliminate della sede, dalla più recente. */
export function elencoEvidenzeCultura(tx: Tx, sedeId: string): Promise<RigaEvidenzaCultura[]> {
  return tx
    .select()
    .from(evidenzaCultura)
    .where(and(eq(evidenzaCultura.sedeId, sedeId), isNull(evidenzaCultura.eliminataIl)))
    .orderBy(desc(evidenzaCultura.data), desc(evidenzaCultura.creatoIl));
}

export async function leggiEvidenzaCultura(
  tx: Tx,
  id: string,
): Promise<RigaEvidenzaCultura | null> {
  const [r] = await tx
    .select()
    .from(evidenzaCultura)
    .where(and(eq(evidenzaCultura.id, id), isNull(evidenzaCultura.eliminataIl)));
  return r ?? null;
}

export async function creaEvidenzaCultura(
  tx: Tx,
  riga: Omit<
    typeof evidenzaCultura.$inferInsert,
    'id' | 'creatoIl' | 'aggiornatoIl' | 'eliminataIl'
  >,
): Promise<RigaEvidenzaCultura> {
  const [r] = await tx.insert(evidenzaCultura).values(riga).returning();
  if (!r) throw new Error('evidenza non creata');
  return r;
}

export async function modificaEvidenzaCultura(
  tx: Tx,
  id: string,
  campi: Partial<
    Omit<typeof evidenzaCultura.$inferInsert, 'id' | 'tenantId' | 'sedeId' | 'creatoIl'>
  >,
): Promise<RigaEvidenzaCultura | null> {
  const [r] = await tx
    .update(evidenzaCultura)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(evidenzaCultura.id, id))
    .returning();
  return r ?? null;
}

/** Comunicazioni della sede, dalla più recente. */
export function elencoComunicazioni(tx: Tx, sedeId: string): Promise<RigaComunicazione[]> {
  return tx
    .select()
    .from(comunicazionePersonale)
    .where(eq(comunicazionePersonale.sedeId, sedeId))
    .orderBy(desc(comunicazionePersonale.pubblicataIl));
}

export async function leggiComunicazione(tx: Tx, id: string): Promise<RigaComunicazione | null> {
  const [r] = await tx
    .select()
    .from(comunicazionePersonale)
    .where(eq(comunicazionePersonale.id, id));
  return r ?? null;
}

export async function creaComunicazione(
  tx: Tx,
  riga: Omit<
    typeof comunicazionePersonale.$inferInsert,
    'id' | 'creatoIl' | 'aggiornatoIl' | 'pubblicataIl'
  >,
): Promise<RigaComunicazione> {
  const [r] = await tx.insert(comunicazionePersonale).values(riga).returning();
  if (!r) throw new Error('comunicazione non creata');
  return r;
}

/** Prese visione delle comunicazioni indicate (tutte, o di un solo utente). */
export function preseVisione(
  tx: Tx,
  comunicazioni: string[],
  utenteId?: string,
): Promise<{ comunicazioneId: string; utenteId: string; lettaIl: Date }[]> {
  if (comunicazioni.length === 0) return Promise.resolve([]);
  return tx
    .select({
      comunicazioneId: presaVisioneComunicazione.comunicazioneId,
      utenteId: presaVisioneComunicazione.utenteId,
      lettaIl: presaVisioneComunicazione.lettaIl,
    })
    .from(presaVisioneComunicazione)
    .where(
      and(
        inArray(presaVisioneComunicazione.comunicazioneId, comunicazioni),
        utenteId ? eq(presaVisioneComunicazione.utenteId, utenteId) : undefined,
      ),
    )
    .orderBy(presaVisioneComunicazione.lettaIl);
}

/** Registra la presa visione (idempotente): `true` se è nuova. */
export async function registraPresaVisione(
  tx: Tx,
  riga: { tenantId: string; sedeId: string; comunicazioneId: string; utenteId: string },
): Promise<boolean> {
  const r = await tx
    .insert(presaVisioneComunicazione)
    .values(riga)
    .onConflictDoNothing({
      target: [presaVisioneComunicazione.comunicazioneId, presaVisioneComunicazione.utenteId],
    })
    .returning({ id: presaVisioneComunicazione.id });
  return r.length > 0;
}

/** Segnalazioni della sede (o solo quelle di un autore), dalla più recente. */
export function elencoSegnalazioni(
  tx: Tx,
  sedeId: string,
  autoreId?: string,
): Promise<RigaSegnalazione[]> {
  return tx
    .select()
    .from(segnalazionePersonale)
    .where(
      and(
        eq(segnalazionePersonale.sedeId, sedeId),
        autoreId ? eq(segnalazionePersonale.autoreId, autoreId) : undefined,
      ),
    )
    .orderBy(desc(segnalazionePersonale.creatoIl));
}

export async function leggiSegnalazione(tx: Tx, id: string): Promise<RigaSegnalazione | null> {
  const [r] = await tx.select().from(segnalazionePersonale).where(eq(segnalazionePersonale.id, id));
  return r ?? null;
}

export async function creaSegnalazione(
  tx: Tx,
  riga: { tenantId: string; sedeId: string; testo: string; autoreId: string },
): Promise<RigaSegnalazione> {
  const [r] = await tx.insert(segnalazionePersonale).values(riga).returning();
  if (!r) throw new Error('segnalazione non creata');
  return r;
}

export async function chiudiSegnalazione(
  tx: Tx,
  id: string,
  campi: {
    stato: 'gestita' | 'nc';
    ncId?: string | null;
    notaGestione?: string | null;
    da: string;
  },
): Promise<RigaSegnalazione | null> {
  const [r] = await tx
    .update(segnalazionePersonale)
    .set({
      stato: campi.stato,
      ncId: campi.ncId ?? null,
      notaGestione: campi.notaGestione ?? null,
      gestitaDa: campi.da,
      gestitaIl: sql`now()`,
      aggiornatoIl: sql`now()`,
    })
    .where(and(eq(segnalazionePersonale.id, id), eq(segnalazionePersonale.stato, 'aperta')))
    .returning();
  return r ?? null;
}

/** Conteggi grezzi per il riepilogo (`riepilogoCultura` di `@haccp/shared`). */
export interface ConteggiCultura {
  evidenze: Record<string, { n: number; ultimaIl: string | null }>;
  indicatori: {
    addettiAttivi: number;
    addettiConAttestato: number;
    attestatiScaduti: number;
    comunicazioni: number;
    segnalazioni: number;
    segnalazioniNc: number;
    attrezzatureAttive: number;
    strumentiAttivi: number;
    versioniApprovate: number;
    ultimaApprovazioneIl: string | null;
    proposteAperte: number;
    ncAperte: number;
    verificheCompletate: number;
    ultimoRiesameIl: string | null;
  };
}

const dataIso = (v: unknown): string | null =>
  v === null || v === undefined
    ? null
    : v instanceof Date
      ? v.toISOString().slice(0, 10)
      : String(v).slice(0, 10);

/**
 * Conteggi delle evidenze già presenti nell'app per le sedi indicate (`null` = tutte quelle
 * visibili) e per i piani indicati (revisioni, proposte, riesami). `oggi` in formato ISO.
 */
export async function conteggiCultura(
  tx: Tx,
  ambito: { sedeIds: string[] | null; pianoIds: string[]; oggi: string },
): Promise<ConteggiCultura> {
  const { sedeIds, pianoIds, oggi } = ambito;
  const inSede = (colonna: SQL): SQL =>
    sedeIds === null
      ? sql`true`
      : sedeIds.length === 0
        ? sql`false`
        : sql`${colonna} in (${sql.join(
            sedeIds.map((s) => sql`${s}::uuid`),
            sql`, `,
          )})`;
  const inPiani = (colonna: SQL): SQL =>
    pianoIds.length === 0
      ? sql`false`
      : sql`${colonna} in (${sql.join(
          pianoIds.map((p) => sql`${p}::uuid`),
          sql`, `,
        )})`;
  const evidenze = await tx.execute<{ componente: string; n: number; ultima: unknown }>(sql`
    select componente, count(*)::int as n, max(data) as ultima
      from evidenza_cultura
     where eliminata_il is null and ${inSede(sql`sede_id`)}
     group by componente`);
  const [addetti] = await tx.execute<{ attivi: number; formati: number; scaduti: number }>(sql`
    with a as (
      select a.id from addetto a
       where a.attivo
         and (${sedeIds === null ? sql`true` : sql`exists (select 1 from addetto_sede s where s.addetto_id = a.id and ${inSede(sql`s.sede_id`)})`})
    )
    select (select count(*) from a)::int as attivi,
           (select count(distinct f.addetto_id) from attestato_formazione f
             where f.attivo and f.addetto_id in (select id from a))::int as formati,
           (select count(*) from attestato_formazione f
             where f.attivo and f.scade_il < ${oggi}::date
               and f.addetto_id in (select id from a))::int as scaduti`);
  const [altri] = await tx.execute<{
    comunicazioni: number;
    segnalazioni: number;
    segnalazioni_nc: number;
    attrezzature: number;
    strumenti: number;
    nc_aperte: number;
    verifiche: number;
  }>(sql`
    select
      (select count(*) from comunicazione_personale where ${inSede(sql`sede_id`)})::int as comunicazioni,
      (select count(*) from segnalazione_personale where ${inSede(sql`sede_id`)})::int as segnalazioni,
      (select count(*) from segnalazione_personale where stato = 'nc' and ${inSede(sql`sede_id`)})::int as segnalazioni_nc,
      (select count(*) from attrezzatura where attiva and ${inSede(sql`sede_id`)})::int as attrezzature,
      (select count(*) from strumento_misura where attivo and ${inSede(sql`sede_id`)})::int as strumenti,
      (select count(*) from non_conformita
        where stato in ('aperta', 'in_trattamento', 'in_verifica') and ${inSede(sql`sede_id`)})::int as nc_aperte,
      (select count(*) from verifica_interna
        where stato = 'completata' and ${inSede(sql`sede_id`)})::int as verifiche`);
  const [piani] = await tx.execute<{
    approvate: number;
    ultima: unknown;
    proposte: number;
    riesame: unknown;
  }>(sql`
    select
      (select count(*) from piano_versione
        where stato in ('approvata', 'superata') and ${inPiani(sql`piano_id`)})::int as approvate,
      (select (max(approvata_il) at time zone 'Europe/Rome')::date from piano_versione
        where ${inPiani(sql`piano_id`)}) as ultima,
      (select count(*) from proposta_piano
        where stato = 'aperta' and ${inPiani(sql`piano_id`)})::int as proposte,
      (select max(eseguito_il) from riesame_piano
        where stato = 'firmato' and ${inPiani(sql`piano_id`)}) as riesame`);
  return {
    evidenze: Object.fromEntries(
      [...evidenze].map((r) => [r.componente, { n: r.n, ultimaIl: dataIso(r.ultima) }]),
    ),
    indicatori: {
      addettiAttivi: addetti?.attivi ?? 0,
      addettiConAttestato: addetti?.formati ?? 0,
      attestatiScaduti: addetti?.scaduti ?? 0,
      comunicazioni: altri?.comunicazioni ?? 0,
      segnalazioni: altri?.segnalazioni ?? 0,
      segnalazioniNc: altri?.segnalazioni_nc ?? 0,
      attrezzatureAttive: altri?.attrezzature ?? 0,
      strumentiAttivi: altri?.strumenti ?? 0,
      versioniApprovate: piani?.approvate ?? 0,
      ultimaApprovazioneIl: dataIso(piani?.ultima),
      proposteAperte: piani?.proposte ?? 0,
      ncAperte: altri?.nc_aperte ?? 0,
      verificheCompletate: altri?.verifiche ?? 0,
      ultimoRiesameIl: dataIso(piani?.riesame),
    },
  };
}
