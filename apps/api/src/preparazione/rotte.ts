/**
 * Preparazione al controllo (F-229, docs/06): voci della checklist §26 delle linee guida
 * calcolate dai dati della sede, con stati neutri (`valutaAutovalutazione` in `@haccp/shared`). Serve il
 * cruscotto in lettura sulla sede; ogni area entra solo con il permesso di lettura della sua
 * funzione, altrimenti la voce è "non visibile". Sola lettura: niente audit (come il cruscotto).
 */
import {
  elencoDdt,
  elencoFornitori,
  elencoLotti,
  elencoNc,
  elencoPiani,
  elencoStrumenti,
  elencoVerificheInterne,
  fasiVersione,
  leggiSciaSede,
  leggiSede,
  pericoliVersione,
  proposteAperte,
  puntiCriticiVersione,
  registriAutovalutazione,
  sezioniVersione,
  datiDashboard,
  versioniPiano,
  withTenant,
  type Db,
  type Tx,
} from '@haccp/db';
import {
  can,
  CAMPI_SCIA,
  dataLocale,
  giornoLocale,
  GIORNI_ISPEZIONE_PREDEFINITI,
  haFunzione,
  schemaErrore,
  schemaParametriSede,
  schemaPeriodoIspezione,
  schemaPreparazioneControllo,
  statoStrumento,
  valutaAutovalutazione,
  type DatiAutovalutazione,
  type PreparazioneControllo,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { puoLeggereAttrezzature } from '../attrezzature/rotte.js';
import { scadenzeManutenzioni } from '../attrezzature/manutenzioni.js';
import { scadenzeVisibili } from '../documenti/rotte.js';
import { ErroreApi } from '../errori.js';
import { riepilogoFormazione } from '../formazione/rotte.js';
import { manualeIspezione } from '../manuali/rotte.js';
import { riepilogoRiesame } from '../riesame/rotte.js';
import { puoLeggereAnalisi, riepilogoAnalisi } from '../analisi/rotte.js';
import { contesto, contestoDb, richiedi, type ContestoRichiesta } from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore };

/** Giorno di calendario spostato di `n` giorni. */
function spostaGiorno(giorno: string, n: number): string {
  const d = new Date(`${giorno}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const pieno = (t: string | null | undefined) => (t ?? '').trim() !== '';

/** Piani della sede e aziendali: versione approvata, revisioni in corso e contenuto. */
async function datiPiano(
  tx: Tx,
  sedeId: string,
): Promise<NonNullable<DatiAutovalutazione['piano']>> {
  const d: NonNullable<DatiAutovalutazione['piano']> = {
    approvati: 0,
    senzaApprovazione: 0,
    proposteAperte: 0,
    revisioniInCorso: 0,
    ultimaApprovazione: null,
    attivitaCompilata: true,
    diagramma: true,
    pericoli: 0,
    puntiCritici: 0,
    puntiCriticiIncompleti: 0,
  };
  for (const p of await elencoPiani(tx)) {
    if (p.sedeId !== null && p.sedeId !== sedeId) continue;
    const versioni = await versioniPiano(tx, p.id);
    const v = versioni.find((x) => x.stato === 'approvata');
    if (!v) {
      d.senzaApprovazione += 1;
      continue;
    }
    d.approvati += 1;
    d.proposteAperte += (await proposteAperte(tx, p.id)).length;
    d.revisioniInCorso += versioni.filter(
      (x) => x.numero > v.numero && (x.stato === 'bozza' || x.stato === 'in_approvazione'),
    ).length;
    const il = v.approvataIl ? dataLocale(v.approvataIl) : null;
    if (il && (!d.ultimaApprovazione || il > d.ultimaApprovazione)) d.ultimaApprovazione = il;
    const sezioni = await sezioniVersione(tx, v.id);
    if (!pieno(sezioni.find((s) => s.chiave === 'attivita')?.contenuto))
      d.attivitaCompilata = false;
    if (!v.diagrammaFileId && (await fasiVersione(tx, v.id)).length === 0) d.diagramma = false;
    d.pericoli += (await pericoliVersione(tx, v.id)).length;
    const ccp = (await puntiCriticiVersione(tx, v.id)).filter((x) => x.tipo === 'CCP');
    d.puntiCritici += ccp.length;
    d.puntiCriticiIncompleti += ccp.filter(
      (x) => !pieno(x.limitiCritici) || !pieno(x.monitoraggio),
    ).length;
  }
  return d;
}

/** Strumenti di misura attivi della sede per stato (F-221). */
async function datiStrumenti(
  tx: Tx,
  sedeId: string,
): Promise<NonNullable<DatiAutovalutazione['strumenti']>> {
  const oggi = dataLocale(new Date());
  const stati = (await elencoStrumenti(tx, { sedeId, soloAttivi: true })).map((s) =>
    statoStrumento(s, oggi),
  );
  const conta = (x: string) => stati.filter((s) => s === x).length;
  return {
    attivi: stati.length,
    fuoriTolleranza: conta('fuori_tolleranza'),
    scaduti: conta('scaduto'),
    inScadenza: conta('in_scadenza'),
    nonProgrammati: conta('non_programmato'),
  };
}

/** Riesame periodico dei piani della sede e aziendali (F-228). */
async function datiRiesame(
  tx: Tx,
  sedeId: string,
): Promise<NonNullable<DatiAutovalutazione['riesame']>> {
  const piani = (await elencoPiani(tx)).filter((p) => p.sedeId === null || p.sedeId === sedeId);
  const d: NonNullable<DatiAutovalutazione['riesame']> = {
    piani: piani.length,
    pianoId: piani.length === 1 ? (piani[0]?.id ?? null) : null,
    scaduti: 0,
    inScadenza: 0,
    nonProgrammati: 0,
    conRiesame: 0,
    ultimoIl: null,
    prossimoIl: null,
  };
  for (const p of piani) {
    const r = await riepilogoRiesame(tx, p);
    if (r.stato === 'scaduto') d.scaduti += 1;
    else if (r.stato === 'in_scadenza') d.inScadenza += 1;
    else if (r.stato === 'non_programmato') d.nonProgrammati += 1;
    if (r.ultimoIl) {
      d.conRiesame += 1;
      if (!d.ultimoIl || r.ultimoIl > d.ultimoIl) d.ultimoIl = r.ultimoIl;
    }
    if (r.prossimoIl && (!d.prossimoIl || r.prossimoIl < d.prossimoIl)) d.prossimoIl = r.prossimoIl;
  }
  return d;
}

async function raccogli(
  tx: Tx,
  ctx: ContestoRichiesta,
  sede: { id: string; planimetriaInfestantiFileId: string | null },
  periodo: { dal: string; al: string; da: Date; a: Date },
): Promise<DatiAutovalutazione> {
  const sedeId = sede.id;
  const vede = (f: Parameters<typeof can>[1]) => can(ctx, f, 'lettura', sedeId);
  const adesso = new Date();
  // Il periodo non va oltre adesso: i controlli futuri non sono ancora "mancati".
  const fine = periodo.a < adesso ? periodo.a : adesso;

  const conteggi =
    vede('registri') || vede('config_registri')
      ? {
          c: await datiDashboard(tx, sedeId, periodo.da, fine),
          r: await registriAutovalutazione(tx, sedeId, periodo.da, fine),
        }
      : null;

  let registri: DatiAutovalutazione['registri'] = null;
  if (conteggi && vede('registri')) {
    const { c, r } = conteggi;
    registri = {
      attesi: c.attesi,
      mancati: c.mancati,
      eseguiti: c.eseguiti,
      perTipo: r.perTipo,
      vociPulizie: r.vociPulizie,
      vociPulizieSenzaProdotto: r.vociPulizieSenzaProdotto,
      planimetriaInfestanti: sede.planimetriaInfestantiFileId !== null,
      ddt: (await elencoDdt(tx, sedeId, { dal: periodo.dal, al: periodo.al })).length,
      lottiInGiacenza: (await elencoLotti(tx, sedeId, { giacenza: true })).length,
    };
  }

  let configurazione: DatiAutovalutazione['configurazione'] = null;
  if (conteggi && vede('config_registri')) {
    configurazione = {
      puntiIncompleti: conteggi.c.puntiIncompleti,
      puntiValoriEsempio: conteggi.r.puntiValoriEsempio,
    };
  }

  let anagrafica: DatiAutovalutazione['anagrafica'] = null;
  if (vede('anagrafica')) {
    const scia = await leggiSciaSede(tx, sedeId);
    anagrafica = {
      sciaCompilata:
        !!scia && (CAMPI_SCIA.some((k) => scia[k] !== null) || scia.ricevutaDocumentoId !== null),
      fornitoriAttivi: (await elencoFornitori(tx, { soloAttivi: true })).length,
    };
  }

  let manutenzioni: DatiAutovalutazione['manutenzioni'] = null;
  if (puoLeggereAttrezzature(ctx, sedeId)) {
    const piani = await scadenzeManutenzioni(tx, ctx, sedeId, true);
    manutenzioni = {
      piani: piani.length,
      scaduti: piani.filter((p) => p.stato === 'scaduto').length,
      inScadenza: piani.filter((p) => p.stato === 'in_scadenza').length,
    };
  }

  // Strumenti di misura: lettura come le attrezzature (manutenzioni o configurazione registri).
  const strumenti = puoLeggereAttrezzature(ctx, sedeId) ? await datiStrumenti(tx, sedeId) : null;

  let nc: DatiAutovalutazione['nc'] = null;
  if (vede('nc')) {
    const aperte = await elencoNc(tx, sedeId, { stato: 'attive', limite: 10_000 });
    nc = {
      nelPeriodo: (await elencoNc(tx, sedeId, { da: periodo.da, a: periodo.a, limite: 10_000 }))
        .length,
      aperte: aperte.length,
      aperteSenzaAzione: aperte.filter((n) => !pieno(n.azioneCorrettiva)).length,
    };
  }

  let documenti: DatiAutovalutazione['documenti'] = null;
  let manuale: DatiAutovalutazione['manuale'] = null;
  if (vede('documenti')) {
    const scadenze = await scadenzeVisibili(tx, ctx, sedeId);
    documenti = {
      scaduti: scadenze.filter((s) => s.stato === 'scaduto').length,
      inScadenza: scadenze.filter((s) => s.stato === 'in_scadenza').length,
    };
    const m = await manualeIspezione(tx, ctx, sedeId);
    manuale = { presente: m !== null, approvato: m?.versione != null };
  }

  let verifiche: DatiAutovalutazione['verifiche'] = null;
  if (vede('piano')) {
    if (!haFunzione(ctx, 'audit_interni')) verifiche = 'non_attive';
    else {
      const completate = (await elencoVerificheInterne(tx, sedeId))
        .filter((v) => v.stato === 'completata' && v.eseguitaIl)
        .map((v) => dataLocale(v.eseguitaIl ?? new Date()))
        .sort();
      verifiche = { completate: completate.length, ultima: completate.at(-1) ?? null };
    }
  }

  return {
    piano: vede('piano') ? await datiPiano(tx, sedeId) : null,
    configurazione,
    anagrafica,
    registri,
    manutenzioni,
    strumenti,
    // Senza l'anagrafica si vedrebbero solo i propri attestati: la voce non sarebbe completa.
    formazione:
      vede('formazione') && can(ctx, 'anagrafica', 'lettura')
        ? await riepilogoFormazione(tx, ctx, sedeId)
        : null,
    nc,
    // F-222: piano di campionamento e esiti di laboratorio (piano o registri in lettura).
    analisi: puoLeggereAnalisi(ctx, sedeId) ? await riepilogoAnalisi(tx, sedeId) : null,
    manuale,
    verifiche,
    riesame: vede('piano') ? await datiRiesame(tx, sedeId) : null,
    documenti,
  };
}

export function rottePreparazioneControllo(istanza: FastifyInstance, { db }: { db: Db }): void {
  istanza.withTypeProvider<ZodTypeProvider>().get(
    '/sedi/:sedeId/preparazione-controllo',
    {
      schema: {
        tags: ['dashboard'],
        summary:
          'Preparazione al controllo: voci della checklist calcolate dai dati, con stati neutri',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaPeriodoIspezione,
        response: { 200: schemaPreparazioneControllo, ...errori },
      },
    },
    async (req): Promise<PreparazioneControllo> => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'dashboard', 'lettura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const sede = await leggiSede(tx, sedeId);
        if (!sede) throw new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
        // Stesso periodo della modalità ispezione: quello configurato sulla sede.
        const al = req.query.al ?? dataLocale(new Date());
        const dal =
          req.query.dal ??
          spostaGiorno(al, 1 - (sede.giorniIspezione ?? GIORNI_ISPEZIONE_PREDEFINITI));
        const periodo = { dal, al, da: giornoLocale(dal).inizio, a: giornoLocale(al).fine };
        const dati = await raccogli(tx, ctx, sede, periodo);
        return { sedeId, dal, al, voci: valutaAutovalutazione(dati) };
      });
    },
  );
}
