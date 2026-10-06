/**
 * Cruscotto (F-072, docs/07 W-03): conteggi di una sede in un periodo, dentro `withTenant`
 * (RLS tenant + sede). Solo i controlli configurati: nessun giudizio di conformità.
 */
import { and, eq, gte, inArray, lt, lte, notInArray, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { versioneCorrente } from './registrazioni.js';
import {
  controlloAtteso,
  gravitaNc,
  nonConformita,
  puntoControllo,
  registrazione,
} from './schema.js';

export interface DatiDashboard {
  attesi: number;
  eseguiti: number;
  mancati: number;
  inFinestra: number;
  tardivi: number;
  fuoriLimite: number;
  ncAperte: { gravitaId: string | null; nome: string | null; colore: string | null; n: number }[];
  puntiIncompleti: number;
}

/** Periodo [da, adesso]: controlli con la finestra già iniziata; registrazioni eseguite nel periodo. */
export async function datiDashboard(
  tx: Tx,
  sedeId: string,
  da: Date,
  adesso: Date,
): Promise<DatiDashboard> {
  const controlli = await tx
    .select({
      eseguiti: sql<number>`count(*) filter (where ${controlloAtteso.stato} = 'eseguito')::int`,
      mancati: sql<number>`count(*) filter (where ${controlloAtteso.stato} = 'mancato' or (${controlloAtteso.stato} = 'atteso' and ${controlloAtteso.finestraFine} <= ${adesso.toISOString()}::timestamptz))::int`,
      attesi: sql<number>`count(*)::int`,
      inFinestra: sql<number>`count(*) filter (where ${controlloAtteso.stato} = 'eseguito' and ${registrazione.eseguitaIl} < ${controlloAtteso.finestraFine} and not ${registrazione.tardiva})::int`,
      tardivi: sql<number>`count(*) filter (where ${controlloAtteso.stato} = 'eseguito' and (${registrazione.eseguitaIl} >= ${controlloAtteso.finestraFine} or ${registrazione.tardiva}))::int`,
    })
    .from(controlloAtteso)
    .leftJoin(registrazione, eq(registrazione.id, controlloAtteso.registrazioneId))
    .where(
      and(
        eq(controlloAtteso.sedeId, sedeId),
        gte(controlloAtteso.finestraInizio, da),
        lte(controlloAtteso.finestraInizio, adesso),
        inArray(controlloAtteso.stato, ['atteso', 'eseguito', 'mancato']),
      ),
    );
  const [fuori] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(registrazione)
    .where(
      and(
        eq(registrazione.sedeId, sedeId),
        eq(registrazione.esito, 'non_conforme'),
        gte(registrazione.eseguitaIl, da),
        lt(registrazione.eseguitaIl, adesso),
        versioneCorrente,
      ),
    );
  const nc = await tx
    .select({
      gravitaId: nonConformita.gravitaId,
      nome: gravitaNc.nome,
      colore: gravitaNc.colore,
      ordine: gravitaNc.ordine,
      n: sql<number>`count(*)::int`,
    })
    .from(nonConformita)
    .leftJoin(gravitaNc, eq(gravitaNc.id, nonConformita.gravitaId))
    .where(
      and(
        eq(nonConformita.sedeId, sedeId),
        notInArray(nonConformita.stato, ['chiusa', 'annullata']),
      ),
    )
    .groupBy(nonConformita.gravitaId, gravitaNc.nome, gravitaNc.colore, gravitaNc.ordine)
    .orderBy(sql`${gravitaNc.ordine} nulls last`);
  const [incompleti] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(puntoControllo)
    .where(
      and(
        eq(puntoControllo.sedeId, sedeId),
        eq(puntoControllo.attivo, true),
        eq(puntoControllo.configurato, false),
      ),
    );
  const c = controlli[0];
  return {
    attesi: c?.attesi ?? 0,
    eseguiti: c?.eseguiti ?? 0,
    mancati: c?.mancati ?? 0,
    inFinestra: c?.inFinestra ?? 0,
    tardivi: c?.tardivi ?? 0,
    fuoriLimite: fuori?.n ?? 0,
    ncAperte: nc.map((r) => ({ gravitaId: r.gravitaId, nome: r.nome, colore: r.colore, n: r.n })),
    puntiIncompleti: incompleti?.n ?? 0,
  };
}

export interface VoceAndamento {
  inizio: string;
  attesi: number;
  inFinestra: number;
  ncAperte: number;
  ncChiuse: number;
  fuoriLimite: number;
}

const UNITA = { giorno: 'day', settimana: 'week', mese: 'month' } as const;

/**
 * F-074: serie della sede da `da` ad `adesso`, raggruppate per giorno, settimana (ISO, da lunedì)
 * o mese nel fuso Europe/Rome. Chiave = primo giorno dell'intervallo; intervalli vuoti assenti.
 */
export async function andamentoSede(
  tx: Tx,
  sedeId: string,
  da: Date,
  adesso: Date,
  granularita: keyof typeof UNITA,
): Promise<VoceAndamento[]> {
  const unita = sql.raw(`'${UNITA[granularita]}'`);
  const chiave = (col: unknown) =>
    sql<string>`to_char(date_trunc(${unita}, ${col} at time zone 'Europe/Rome'), 'YYYY-MM-DD')`;
  const daIso = da.toISOString();
  const oraIso = adesso.toISOString();
  const kc = chiave(controlloAtteso.finestraInizio);
  const controlli = await tx
    .select({
      k: kc,
      attesi: sql<number>`count(*)::int`,
      inFinestra: sql<number>`count(*) filter (where ${controlloAtteso.stato} = 'eseguito' and ${registrazione.eseguitaIl} < ${controlloAtteso.finestraFine} and not ${registrazione.tardiva})::int`,
    })
    .from(controlloAtteso)
    .leftJoin(registrazione, eq(registrazione.id, controlloAtteso.registrazioneId))
    .where(
      and(
        eq(controlloAtteso.sedeId, sedeId),
        gte(controlloAtteso.finestraInizio, da),
        lte(controlloAtteso.finestraInizio, adesso),
        inArray(controlloAtteso.stato, ['atteso', 'eseguito', 'mancato']),
      ),
    )
    .groupBy(kc);
  const kf = chiave(registrazione.eseguitaIl);
  const fuori = await tx
    .select({ k: kf, n: sql<number>`count(*)::int` })
    .from(registrazione)
    .where(
      and(
        eq(registrazione.sedeId, sedeId),
        eq(registrazione.esito, 'non_conforme'),
        gte(registrazione.eseguitaIl, da),
        lt(registrazione.eseguitaIl, adesso),
        versioneCorrente,
      ),
    )
    .groupBy(kf);
  const ka = chiave(nonConformita.rilevataIl);
  const aperte = await tx
    .select({ k: ka, n: sql<number>`count(*)::int` })
    .from(nonConformita)
    .where(
      and(
        eq(nonConformita.sedeId, sedeId),
        sql`${nonConformita.stato} <> 'annullata'`,
        sql`${nonConformita.rilevataIl} >= ${daIso}::timestamptz`,
        sql`${nonConformita.rilevataIl} < ${oraIso}::timestamptz`,
      ),
    )
    .groupBy(ka);
  const kch = chiave(nonConformita.chiusaIl);
  const chiuse = await tx
    .select({ k: kch, n: sql<number>`count(*)::int` })
    .from(nonConformita)
    .where(
      and(
        eq(nonConformita.sedeId, sedeId),
        eq(nonConformita.stato, 'chiusa'),
        sql`${nonConformita.chiusaIl} >= ${daIso}::timestamptz`,
        sql`${nonConformita.chiusaIl} < ${oraIso}::timestamptz`,
      ),
    )
    .groupBy(kch);
  const mappa = new Map<string, VoceAndamento>();
  const voce = (k: string) => {
    const v = mappa.get(k) ?? {
      inizio: k,
      attesi: 0,
      inFinestra: 0,
      ncAperte: 0,
      ncChiuse: 0,
      fuoriLimite: 0,
    };
    mappa.set(k, v);
    return v;
  };
  for (const r of controlli)
    Object.assign(voce(r.k), { attesi: r.attesi, inFinestra: r.inFinestra });
  for (const r of fuori) voce(r.k).fuoriLimite = r.n;
  for (const r of aperte) voce(r.k).ncAperte = r.n;
  for (const r of chiuse) voce(r.k).ncChiuse = r.n;
  return [...mappa.values()].sort((a, b) => a.inizio.localeCompare(b.inizio));
}

export type TotaliPeriodo = Omit<VoceAndamento, 'inizio'>;

/** F-099: totali della sede tra `da` e `a` (stesse definizioni dell'andamento, F-074). */
export async function totaliPeriodoSede(
  tx: Tx,
  sedeId: string,
  da: Date,
  a: Date,
): Promise<TotaliPeriodo> {
  const voci = await andamentoSede(tx, sedeId, da, a, 'mese');
  const totale: TotaliPeriodo = {
    attesi: 0,
    inFinestra: 0,
    ncAperte: 0,
    ncChiuse: 0,
    fuoriLimite: 0,
  };
  for (const v of voci) {
    totale.attesi += v.attesi;
    totale.inFinestra += v.inFinestra;
    totale.ncAperte += v.ncAperte;
    totale.ncChiuse += v.ncChiuse;
    totale.fuoriLimite += v.fuoriLimite;
  }
  return totale;
}
