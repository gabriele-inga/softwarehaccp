/**
 * F-346: calcolo dei riepiloghi dell'elenco (docs/12-crm.md §3.4). Legge solo dalle funzioni di
 * `crm_lettura` e scrive solo nello schema `crm`, in un'unica transazione: se qualcosa va storto
 * restano i numeri di prima e una riga che lo dice.
 *
 * La transazione è `READ COMMITTED`: con uno stato fisso (`REPEATABLE READ`) fallirebbe ogni volta
 * che qualcuno scrive nel registro mentre si calcola, perché la testa del registro è una riga
 * sola. `now()` è comunque lo stesso per tutte le misure: è l'istante salvato in `calcolato_il`.
 */
import { crm } from '@haccp/db';
import type postgres from 'postgres';
import type { Sql } from '../contesto.js';
import { eccezioniMostrabili } from '../eccezioni.js';
import { calcolaIndicatore } from './indicatore.js';

/** Chi ha chiesto il calcolo: il servizio (all'avvio e ogni ora) o il comando sul server. */
export type OrigineCalcolo = 'servizio' | 'comando';

export type EsitoCalcolo =
  | { esito: 'ok'; calcolatoIl: Date; aziende: number; durataMs: number }
  /** Un altro calcolo è in corso: non si è fatto niente. */
  | { esito: 'occupato' }
  /** `causa` è per il log del servizio: nel database va solo un testo nostro. */
  | { esito: 'errore'; causa: unknown };

/** Giorni di operazioni conservati, oggi compreso. */
export const GIORNI_CONSERVATI = 400;
/** Giorni riscritti a ogni calcolo, oggi compreso. */
const GIORNI_RISCRITTI = 3;
/** Giorni letti per volta: ogni query ha un tempo massimo (S-38). */
const GIORNI_PER_LETTURA = 20;
const RIGHE_PER_SCRITTURA = 5_000;
const AZIENDE_PER_SCRITTURA = 500;
/** Chiave del blocco: un solo calcolo alla volta, anche tra servizio e comando. */
export const BLOCCO_CALCOLO = 7_346_001;

const piuGiorni = (giorno: string, n: number): string =>
  new Date(Date.parse(`${giorno}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const minimo = (a: string, b: string): string => (a < b ? a : b);
const massimo = (a: string, b: string): string => (a > b ? a : b);

function* aBlocchi<T>(righe: readonly T[], quante: number): Generator<T[]> {
  for (let i = 0; i < righe.length; i += quante) yield righe.slice(i, i + quante);
}

/** Riscrive `crm.utilizzo_giornaliero` da `dal` a `oggi` e toglie i giorni troppo vecchi. */
async function riscriviOperazioni(tx: Sql, dal: string, oggi: string): Promise<void> {
  await tx`
    delete from crm.utilizzo_giornaliero
    where giorno >= ${dal}::date or giorno < ${piuGiorni(oggi, 1 - GIORNI_CONSERVATI)}::date`;
  for (let da = dal; da <= oggi; da = piuGiorni(da, GIORNI_PER_LETTURA)) {
    const al = minimo(piuGiorni(da, GIORNI_PER_LETTURA - 1), oggi);
    const somme = new Map<string, { a: string; g: string; m: string; n: number }>();
    for (const r of await crm.operazioniGiornaliereCrm(tx, { dal: da, al })) {
      const m = crm.moduloCrm(r.entitaTipo);
      const chiave = `${r.aziendaId} ${r.giorno} ${m}`;
      const s = somme.get(chiave);
      if (s) s.n += r.operazioni;
      else somme.set(chiave, { a: r.aziendaId, g: r.giorno, m, n: r.operazioni });
    }
    for (const b of aBlocchi([...somme.values()], RIGHE_PER_SCRITTURA)) {
      await tx`
        insert into crm.utilizzo_giornaliero (azienda_id, giorno, modulo, operazioni)
        select * from unnest(${b.map((x) => x.a)}::uuid[], ${b.map((x) => x.g)}::date[],
          ${b.map((x) => x.m)}::text[], ${b.map((x) => x.n)}::integer[])`;
    }
  }
}

async function riscriviRiepiloghi(tx: Sql, oggi: string, adesso: Date): Promise<number> {
  // Prima di leggere le aziende: se un cambio di stato o piano tocca una riga da qui in poi, alla
  // fine la versione è diversa e la riga si salta (F-353). Confrontare le ore non basterebbe: un
  // cambio può scrivere la riga prima della partenza del calcolo e confermarla dopo la lettura.
  const versioni = Object.fromEntries(
    (
      await tx<{ id: string; versione: string }[]>`
        select azienda_id as id, calcolato_il::text as versione from crm.riepilogo_azienda`
    ).map((r) => [r.id, r.versione]),
  );
  const aziende = await crm.aziendeCrm(tx);
  const utilizzo = new Map((await crm.utilizzoAziendeCrm(tx)).map((u) => [u.aziendaId, u]));
  const operazioni = new Map(
    (
      await tx<{ azienda_id: string; n7: number; n30: number }[]>`
        select azienda_id, sum(operazioni)::int as n30,
          coalesce(sum(operazioni) filter (where giorno > ${oggi}::date - 7), 0)::int as n7
        from crm.utilizzo_giornaliero where giorno > ${oggi}::date - 30 group by azienda_id`
    ).map((r) => [r.azienda_id, r]),
  );
  const righe = aziende.flatMap((a) => {
    // Nata tra una lettura e l'altra: entra nel prossimo calcolo.
    const u = utilizzo.get(a.aziendaId);
    if (!u) return [];
    const o = operazioni.get(a.aziendaId) ?? { n7: 0, n30: 0 };
    const passi = [u.primaSede, u.primoInvitoAccettato, u.giroFinito, u.primaRegistrazione];
    const i = calcolaIndicatore({
      oggi,
      stato: a.stato,
      iscrittaIl: a.iscrittaIl,
      ultimoAccesso: u.ultimoAccesso,
      operazioni7: o.n7,
      operazioni30: o.n30,
      passi: passi.filter((p) => p !== null).length,
    });
    return [
      {
        azienda_id: a.aziendaId,
        ragione_sociale: a.ragioneSociale,
        piva: a.piva,
        tipologia_attivita: a.tipologiaAttivita,
        stato: a.stato,
        piano: a.piano,
        eccezioni: Object.keys(eccezioniMostrabili(a.featureFlags)).length,
        iscritta_il: a.iscrittaIl,
        sedi_attive: a.sediAttive,
        comuni: a.comuni,
        ultimo_accesso: u.ultimoAccesso,
        ultima_operazione: u.ultimaOperazione,
        utenti_attivi_7: u.utentiAttivi7,
        utenti_attivi_30: u.utentiAttivi30,
        utenti_totali: u.utentiTotali,
        operazioni_7: o.n7,
        operazioni_30: o.n30,
        passo_sede: u.primaSede,
        passo_invito: u.primoInvitoAccettato,
        passo_giro: u.giroFinito,
        passo_registrazione: u.primaRegistrazione,
        spazio_byte: u.spazioByte,
        indicatore: i.livello,
        indicatore_regola: i.regola,
        indicatore_numeri: i.numeri,
      },
    ];
  });
  for (const b of aBlocchi(righe, AZIENDE_PER_SCRITTURA)) {
    await tx`
      insert into crm.riepilogo_azienda as r (azienda_id, ragione_sociale, piva,
        tipologia_attivita, stato, piano, eccezioni, iscritta_il, sedi_attive, comuni,
        ultimo_accesso, ultima_operazione, utenti_attivi_7, utenti_attivi_30, utenti_totali,
        operazioni_7, operazioni_30, passo_sede, passo_invito, passo_giro, passo_registrazione,
        spazio_byte, indicatore, indicatore_regola, indicatore_numeri, calcolato_il)
      select x.*, ${adesso}::timestamptz
      from pg_catalog.jsonb_to_recordset(${tx.json(b)}) as x(azienda_id uuid,
        ragione_sociale text, piva text, tipologia_attivita text, stato text, piano text,
        eccezioni integer, iscritta_il date, sedi_attive integer, comuni text[],
        ultimo_accesso date, ultima_operazione date, utenti_attivi_7 integer,
        utenti_attivi_30 integer, utenti_totali integer, operazioni_7 integer,
        operazioni_30 integer, passo_sede date, passo_invito date, passo_giro date,
        passo_registrazione date, spazio_byte bigint, indicatore text,
        indicatore_regola smallint, indicatore_numeri jsonb)
      on conflict (azienda_id) do update set
        ragione_sociale = excluded.ragione_sociale, piva = excluded.piva,
        tipologia_attivita = excluded.tipologia_attivita, stato = excluded.stato,
        piano = excluded.piano, eccezioni = excluded.eccezioni,
        iscritta_il = excluded.iscritta_il, sedi_attive = excluded.sedi_attive,
        comuni = excluded.comuni, ultimo_accesso = excluded.ultimo_accesso,
        ultima_operazione = excluded.ultima_operazione,
        utenti_attivi_7 = excluded.utenti_attivi_7, utenti_attivi_30 = excluded.utenti_attivi_30,
        utenti_totali = excluded.utenti_totali, operazioni_7 = excluded.operazioni_7,
        operazioni_30 = excluded.operazioni_30, passo_sede = excluded.passo_sede,
        passo_invito = excluded.passo_invito, passo_giro = excluded.passo_giro,
        passo_registrazione = excluded.passo_registrazione, spazio_byte = excluded.spazio_byte,
        indicatore = excluded.indicatore, indicatore_regola = excluded.indicatore_regola,
        indicatore_numeri = excluded.indicatore_numeri, calcolato_il = excluded.calcolato_il
      where r.calcolato_il = (${tx.json(
        Object.fromEntries(b.map((x) => [x.azienda_id, versioni[x.azienda_id] ?? null])),
      )}::jsonb ->> r.azienda_id::text)::timestamptz`;
  }
  return righe.length;
}

/**
 * Un calcolo completo. Le operazioni si riscrivono dagli ultimi 3 giorni, o da quando è riuscito
 * l'ultimo calcolo se è più indietro (servizio spento). Il comando riscrive tutti i giorni
 * conservati: rimedia anche a una storia cambiata nel passato.
 */
export async function calcolaRiepiloghi(
  sql: postgres.Sql,
  origine: OrigineCalcolo,
): Promise<EsitoCalcolo> {
  const inizio = performance.now();
  try {
    return await sql.begin(async (tx): Promise<EsitoCalcolo> => {
      const [blocco] = await tx<{ preso: boolean }[]>`
        select pg_catalog.pg_try_advisory_xact_lock(${BLOCCO_CALCOLO}) as preso`;
      if (!blocco?.preso) return { esito: 'occupato' };
      const [t] = await tx<{ adesso: Date; oggi: string; ultimo: string | null }[]>`
        select now() as adesso, (now() at time zone 'Europe/Rome')::date::text as oggi,
          (select (max(iniziato_il) at time zone 'Europe/Rome')::date::text
           from crm.calcolo where esito = 'ok') as ultimo`;
      if (!t) throw new Error('calcolo: nessuna ora dal database');
      const primo = piuGiorni(t.oggi, 1 - GIORNI_CONSERVATI);
      const dal =
        origine === 'comando' || t.ultimo === null
          ? primo
          : massimo(primo, minimo(t.ultimo, piuGiorni(t.oggi, 1 - GIORNI_RISCRITTI)));
      await riscriviOperazioni(tx, dal, t.oggi);
      const aziende = await riscriviRiepiloghi(tx, t.oggi, t.adesso);
      const durataMs = Math.round(performance.now() - inizio);
      await tx`
        insert into crm.calcolo (iniziato_il, finito_il, esito, aziende, durata_ms)
        values (${t.adesso}, pg_catalog.clock_timestamp(), 'ok', ${aziende}, ${durataMs})`;
      // Per ultima: la testa del registro resta occupata solo per un attimo.
      await crm.scriviRegistroCrm(tx, {
        attore: 'sistema',
        azione: 'riepiloghi.calcolati',
        dettagli: { origine, aziende, operazioniDal: dal },
      });
      return { esito: 'ok', calcolatoIl: t.adesso, aziende, durataMs };
    });
  } catch (causa) {
    await segnaErrore(sql, origine, causa, Math.round(performance.now() - inizio));
    return { esito: 'errore', causa };
  }
}

/** Traccia del calcolo fallito, a parte. Mai il messaggio di PostgreSQL: può contenere dati. */
async function segnaErrore(
  sql: postgres.Sql,
  origine: OrigineCalcolo,
  causa: unknown,
  durataMs: number,
): Promise<void> {
  const codice = (causa as { code?: unknown } | null)?.code;
  const breve = typeof codice === 'string' && /^[A-Z0-9_]{1,40}$/.test(codice) ? codice : null;
  try {
    await sql.begin(async (tx) => {
      await tx`
        insert into crm.calcolo (finito_il, esito, durata_ms, errore)
        values (pg_catalog.clock_timestamp(), 'errore', ${durataMs},
          ${breve ? `Calcolo non riuscito (${breve})` : 'Calcolo non riuscito'})`;
      await crm.scriviRegistroCrm(tx, {
        attore: 'sistema',
        azione: 'riepiloghi.calcolati',
        esito: 'errore',
        dettagli: { origine, codice: breve },
      });
    });
  } catch {
    // Database irraggiungibile: chi ha chiamato riceve comunque la causa e la scrive nel log.
  }
}

export interface EsitoPulizia {
  provvisori: number;
  sessioni: number;
  sfide: number;
  attivazioni: number;
  note: number;
  referenti: number;
}

/** Toglie accessi, collegamenti, note e referenti finiti da tempo (`crm.pulizia`). Nel registro se ha tolto qualcosa. */
export async function pulisci(sql: postgres.Sql): Promise<EsitoPulizia> {
  return sql.begin(async (tx) => {
    const [r] = await tx<Record<keyof EsitoPulizia, number>[]>`
      select provvisori_svuotati::int as provvisori, sessioni::int as sessioni,
        sfide::int as sfide, attivazioni::int as attivazioni, note::int as note,
        referenti::int as referenti from crm.pulizia()`;
    const esito: EsitoPulizia = {
      provvisori: r?.provvisori ?? 0,
      sessioni: r?.sessioni ?? 0,
      sfide: r?.sfide ?? 0,
      attivazioni: r?.attivazioni ?? 0,
      note: r?.note ?? 0,
      referenti: r?.referenti ?? 0,
    };
    if (Object.values(esito).some((n) => n > 0)) {
      await crm.scriviRegistroCrm(tx, {
        attore: 'sistema',
        azione: 'pulizia.eseguita',
        dettagli: { ...esito },
      });
    }
    return esito;
  });
}
