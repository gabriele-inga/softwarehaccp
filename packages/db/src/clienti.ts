/** Sintesi di un'azienda per "I miei clienti" (F-023): dentro `withTenant`, nell'ambito sedi. */
import { sql } from 'drizzle-orm';
import type { Tx } from './client.js';

export interface SintesiCliente {
  sedi: number;
  punti: number;
  puntiDaConfigurare: number;
  ncAperte: number;
  /** F-430: NC aperte con una gravità di colore rosso (la più alta della matrice aziendale). */
  ncGravi: number;
  /** F-075: controlli mancati negli ultimi 7 giorni. */
  mancati: number;
  /** F-075: documenti, attestati e manutenzioni scaduti o nel preavviso. */
  scadenze: number;
  /** F-430: di quelle, già scadute (data prima di oggi, ora italiana). */
  scadute: number;
  /** F-430: punti attivi con i valori di ESEMPIO ancora da confermare (F-403). */
  valoriEsempio: number;
  /** F-430: piani con il riesame periodico scaduto o nel preavviso (F-228). */
  riesami: number;
  /** F-430: versioni del piano inviate in approvazione e documenti in bozza da approvare. */
  daApprovare: number;
  /** F-433: controlli attesi finiti negli ultimi 7 giorni, non annullati (totale dei mancati). */
  attesi: number;
  /** F-433: ultima registrazione eseguita (ISO), nelle sedi consentite; nulla se nessuna. */
  ultimaRegistrazione: string | null;
  /** F-433: controlli attesi finiti negli ultimi `giorniFermo` giorni, non annullati. */
  attesiNelPeriodo: number;
}

const OGGI = sql`(now() at time zone 'Europe/Rome')::date`;

export async function sintesiCliente(tx: Tx, giorniFermo = 7): Promise<SintesiCliente> {
  const [r] = await tx.execute<{
    sedi: number;
    punti: number;
    incompleti: number;
    nc: number;
    nc_gravi: number;
    mancati: number;
    scadenze: number;
    scadute: number;
    esempio: number;
    riesami: number;
    da_approvare: number;
    attesi: number;
    ultima: number | null;
    attesi_periodo: number;
  }>(sql`
    with
      nc as (select n.gravita_id from non_conformita n where n.stato not in ('chiusa', 'annullata')),
      sc as (
        select d.scadenza as il, coalesce(c.preavviso_scadenza_giorni, 0) as preavviso
          from documento d join categoria_documento c on c.id = d.categoria_id
          where d.stato = 'attivo' and d.scadenza is not null
        union all
        select a.scade_il, coalesce(a.preavviso_giorni, 0)
          from attestato_formazione a join addetto x on x.id = a.addetto_id
          where a.attivo and x.attivo and a.scade_il is not null
        union all
        select p.prossima_il, coalesce(p.preavviso_giorni, 0)
          from manutenzione_piano p join attrezzatura t on t.id = p.attrezzatura_id
          where p.attivo and t.attiva)
    select
      (select count(*)::int from sede where archiviata_il is null) as sedi,
      (select count(*)::int from punto_controllo where attivo) as punti,
      (select count(*)::int from punto_controllo where attivo and not configurato) as incompleti,
      (select count(*)::int from nc) as nc,
      (select count(*)::int from nc join gravita_nc g on g.id = nc.gravita_id
        where g.colore = 'rosso') as nc_gravi,
      (select count(*)::int from controllo_atteso
        where finestra_inizio >= now() - interval '7 days'
          and (stato = 'mancato' or (stato = 'atteso' and finestra_fine <= now()))) as mancati,
      (select count(*)::int from sc where sc.il <= ${OGGI} + sc.preavviso) as scadenze,
      (select count(*)::int from sc where sc.il < ${OGGI}) as scadute,
      (select count(*)::int from punto_controllo where attivo and valori_esempio) as esempio,
      -- Il piano non ha la policy sede_scope (isolamento.test.ts): la sede si verifica qui.
      (select count(*)::int from piano
        where (sede_id is null or app_sede_consentita(sede_id))
          and riesame_prossimo_il is not null
          and riesame_prossimo_il <= ${OGGI} + coalesce(riesame_preavviso_giorni, 0)) as riesami,
      (select count(*)::int from piano_versione v join piano p on p.id = v.piano_id
        where v.stato = 'in_approvazione'
          and (p.sede_id is null or app_sede_consentita(p.sede_id)))
      + (select count(*)::int from documento_versione v
          join documento d on d.id = v.documento_id
          join categoria_documento c on c.id = d.categoria_id
        where v.stato = 'bozza' and c.richiede_approvazione) as da_approvare,
      (select count(*)::int from controllo_atteso
        where finestra_inizio >= now() - interval '7 days' and finestra_fine <= now()
          and stato <> 'annullato') as attesi,
      (select extract(epoch from max(eseguita_il))::float8 from registrazione
        where eseguita_il <= now()) as ultima,
      (select count(*)::int from controllo_atteso
        where finestra_fine > now() - make_interval(days => ${giorniFermo})
          and finestra_fine <= now() and stato <> 'annullato') as attesi_periodo`);
  return {
    sedi: r?.sedi ?? 0,
    punti: r?.punti ?? 0,
    puntiDaConfigurare: r?.incompleti ?? 0,
    ncAperte: r?.nc ?? 0,
    ncGravi: r?.nc_gravi ?? 0,
    mancati: r?.mancati ?? 0,
    scadenze: r?.scadenze ?? 0,
    scadute: r?.scadute ?? 0,
    valoriEsempio: r?.esempio ?? 0,
    riesami: r?.riesami ?? 0,
    daApprovare: r?.da_approvare ?? 0,
    attesi: r?.attesi ?? 0,
    ultimaRegistrazione: r?.ultima == null ? null : new Date(r.ultima * 1000).toISOString(),
    attesiNelPeriodo: r?.attesi_periodo ?? 0,
  };
}
