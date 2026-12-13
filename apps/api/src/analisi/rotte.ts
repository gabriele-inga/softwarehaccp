/**
 * Analisi microbiologiche e di laboratorio (F-222, docs/06): piano di campionamento della sede
 * (voci motivate da un pericolo del piano HACCP, parametri con criteri configurati dall'azienda,
 * nessun default) e registro degli esiti con referto allegato (file della funzionalità registri,
 * già passati dall'antivirus). L'esito di ogni parametro lo calcola il server sul criterio; dove
 * il criterio manca resta "da valutare" o lo indica chi registra. Esito non soddisfacente ⇒ NC
 * su richiesta (spunta alla registrazione o pulsante sull'esito), mai in automatico.
 * Prossimo campionamento calcolato dall'intervallo della voce ⇒ scadenze e avvisi.
 * Permessi (docs/08): lettura con `piano` o `registri` in lettura; piano di campionamento e
 * valutazione degli esiti "da valutare" con `piano` in scrittura; esiti con `registri` in
 * scrittura; NC con `nc` in scrittura.
 */
import { randomUUID } from 'node:crypto';
import {
  audit,
  creaVoceCampionamento,
  elencoVociCampionamento,
  esitiAnalisiPeriodo,
  esitiVoceCampionamento,
  inserisciEsitoAnalisi,
  leggiEsitoAnalisi,
  leggiFile,
  leggiSede,
  leggiVoceCampionamento,
  modificaEsitoAnalisi,
  modificaVoceCampionamento,
  pericoliCampionamento,
  pericoliCollegabili,
  ultimoEsitoVoce,
  withTenant,
  type Db,
  type PericoloCampionamento,
  type RigaEsitoAnalisi,
  type RigaVoceCampionamento,
  type Tx,
} from '@haccp/db';
import {
  can,
  dataLocale,
  esitoComplessivoAnalisi,
  prossimaData,
  schemaCriterioAnalisi,
  schemaDatiVoceAnalisi,
  schemaElencoPericoliCollegabili,
  schemaElencoVociAnalisi,
  schemaErrore,
  schemaEsitoAnalisi,
  schemaFrequenzaManutenzione,
  schemaModificaVoceAnalisi,
  schemaNuovoEsitoAnalisi,
  schemaParametriEsitoAnalisi,
  schemaParametriSede,
  schemaParametriVoceAnalisi,
  schemaParametroAnalisi,
  schemaRisultatoAnalisi,
  schemaSchedaVoceAnalisi,
  schemaValutazioneEsitoAnalisi,
  schemaVoceAnalisi,
  statoScadenza,
  statoVoceAnalisi,
  valutaRisultatoAnalisi,
  type AnalisiIspezione,
  type DatiParametroAnalisi,
  type EsitoAnalisi,
  type EsitoAnalisiRegistrato,
  type MatriceAnalisi,
  type ParametroAnalisi,
  type RisultatoAnalisi,
  type Scadenza,
  type VoceAnalisi,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { apriNc } from '../nc/servizio.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';

const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };

const intervalloDi = (v: unknown) => (v === null ? null : schemaFrequenzaManutenzione.parse(v));
const parametriDi = (v: unknown): ParametroAnalisi[] => z.array(schemaParametroAnalisi).parse(v);
const risultatiDi = (v: unknown): RisultatoAnalisi[] => z.array(schemaRisultatoAnalisi).parse(v);

/** Lettura del piano di campionamento e degli esiti: `piano` o `registri` in lettura. */
export const puoLeggereAnalisi = (ctx: ContestoRichiesta, sedeId: string) =>
  can(ctx, 'piano', 'lettura', sedeId) || can(ctx, 'registri', 'lettura', sedeId);

function richiediLettura(ctx: ContestoRichiesta, sedeId: string) {
  if (!can(ctx, 'piano', 'lettura', sedeId)) richiedi(ctx, 'registri', 'lettura', sedeId);
}

/** Testo del pericolo collegato (fotografato sulla voce). */
const testoPericolo = (p: PericoloCampionamento) => `${p.descrizione} · ${p.fase}`;

export function vocePubblica(
  v: RigaVoceCampionamento,
  pericoli: Map<string, PericoloCampionamento>,
  oggi: string,
): VoceAnalisi {
  const p = v.pericoloId ? pericoli.get(v.pericoloId) : undefined;
  return {
    id: v.id,
    sedeId: v.sedeId,
    nome: v.nome,
    matrice: v.matrice as MatriceAnalisi,
    oggetto: v.oggetto,
    pericoloId: v.pericoloId,
    pericoloTesto: p ? testoPericolo(p) : v.pericoloTesto,
    pericoloAttuale: p?.attuale ?? false,
    motivazione: v.motivazione,
    parametri: parametriDi(v.parametri),
    laboratorio: v.laboratorio,
    intervallo: intervalloDi(v.intervallo),
    prossimoIl: v.prossimoIl,
    preavvisoGiorni: v.preavvisoGiorni,
    ultimoCampionamentoIl: v.ultimoCampionamentoIl,
    ultimoEsito: v.ultimoEsito as EsitoAnalisi | null,
    stato: statoVoceAnalisi(v, oggi),
    attiva: v.attiva,
  };
}

export const esitoPubblico = (e: RigaEsitoAnalisi): EsitoAnalisiRegistrato => ({
  id: e.id,
  voceId: e.voceId,
  campionatoIl: e.campionatoIl,
  laboratorio: e.laboratorio,
  numeroReferto: e.numeroReferto,
  refertoIl: e.refertoIl,
  referti: e.referti,
  risultati: risultatiDi(e.risultati),
  esito: e.esito as EsitoAnalisi,
  note: e.note,
  ncId: e.ncId,
  valutatoIl: e.valutatoIl?.toISOString() ?? null,
});

async function pubbliche(tx: Tx, righe: RigaVoceCampionamento[]): Promise<VoceAnalisi[]> {
  const oggi = dataLocale(new Date());
  const pericoli = await pericoliCampionamento(
    tx,
    righe.flatMap((v) => (v.pericoloId ? [v.pericoloId] : [])),
  );
  return righe.map((v) => vocePubblica(v, pericoli, oggi));
}

/** Campi confrontati per l'audit delle modifiche. */
const CAMPI = [
  'nome',
  'matrice',
  'oggetto',
  'pericoloId',
  'pericoloTesto',
  'motivazione',
  'parametri',
  'laboratorio',
  'intervallo',
  'prossimoIl',
  'preavvisoGiorni',
  'attiva',
] as const;

async function voceOppure404(tx: Tx, id: string, sedeId: string) {
  const v = await leggiVoceCampionamento(tx, id);
  if (v?.sedeId !== sedeId) throw nonTrovato();
  return v;
}

async function esitoOppure404(tx: Tx, id: string, voce: RigaVoceCampionamento) {
  const e = await leggiEsitoAnalisi(tx, id);
  if (e?.voceId !== voce.id) throw nonTrovato();
  return e;
}

/** Il pericolo è nella versione in uso di un piano della sede o aziendale (422 altrimenti). */
async function pericoloValido(tx: Tx, pericoloId: string, sedeId: string) {
  const p = (await pericoliCampionamento(tx, [pericoloId])).get(pericoloId);
  if (!p?.attuale || (p.pianoSedeId !== null && p.pianoSedeId !== sedeId)) {
    throw new ErroreApi(
      422,
      'PERICOLO_NON_VALIDO',
      'Il pericolo non è nella versione in uso di un piano HACCP della sede o aziendale',
    );
  }
  return p;
}

/** Id dei parametri: si conservano quelli esistenti, ai nuovi lo assegna il server. */
function parametriSalvati(
  dati: readonly DatiParametroAnalisi[],
  esistenti: readonly ParametroAnalisi[] = [],
): ParametroAnalisi[] {
  const ids = new Set(esistenti.map((p) => p.id));
  return dati.map((p) => ({
    id: p.id && ids.has(p.id) ? p.id : randomUUID(),
    nome: p.nome.trim(),
    metodo: p.metodo?.trim() || null,
    criterio: p.criterio ? schemaCriterioAnalisi.parse(p.criterio) : null,
    fonte: p.fonte?.trim() || null,
  }));
}

function controllaDate(...date: (string | null | undefined)[]) {
  const oggi = dataLocale(new Date());
  if (date.some((d) => d && d > oggi)) {
    throw new ErroreApi(422, 'DATA_NEL_FUTURO', 'La data è nel futuro');
  }
}

const numeroIt = (n: number) => String(n).replace('.', ',');

/** Risultato come lo legge una persona (per la descrizione della NC). */
function testoRisultato(r: RisultatoAnalisi): string {
  if (r.testo) return r.testo;
  if (r.valore !== null) {
    const unita = r.criterio?.tipo === 'limite' ? ` ${r.criterio.unita}` : '';
    return `${r.minoreDi ? '< ' : ''}${numeroIt(r.valore)}${unita}`;
  }
  if (r.rilevato !== null) return r.rilevato ? 'rilevato' : 'non rilevato';
  return 'valutato a mano';
}

function testoCriterio(r: RisultatoAnalisi): string | null {
  const c = r.criterio;
  if (!c) return null;
  if (c.tipo === 'assenza') return `assente${c.quantita ? ` ${c.quantita}` : ''}`;
  return c.limiteMassimo == null
    ? `≤ ${numeroIt(c.limite)} ${c.unita}`
    : `m ${numeroIt(c.limite)}, M ${numeroIt(c.limiteMassimo)} ${c.unita}`;
}

async function apriNcEsito(
  tx: Tx,
  ctx: ContestoRichiesta,
  voce: RigaVoceCampionamento,
  e: { campionatoIl: string; numeroReferto: string | null; risultati: RisultatoAnalisi[] },
) {
  const parametri = e.risultati
    .filter((r) => r.esito === 'non_soddisfacente')
    .map((r) => {
      const criterio = testoCriterio(r);
      return `${r.nome}: ${testoRisultato(r)}${criterio ? ` (criterio ${criterio})` : ''}`;
    });
  const nc = await apriNc(tx, ctx, {
    sedeId: voce.sedeId,
    origine: 'manuale',
    titolo: `${voce.nome}: esito di laboratorio non soddisfacente`,
    descrizione:
      [
        `Campionamento del ${e.campionatoIl.split('-').reverse().join('/')} (${voce.oggetto})`,
        e.numeroReferto ? `referto n. ${e.numeroReferto}` : null,
        ...parametri,
      ]
        .filter(Boolean)
        .join(' — ') || null,
    rilevataIl: new Date(`${e.campionatoIl}T12:00:00Z`),
  });
  if (!nc) throw new Error('NC non aperta');
  return nc;
}

/** Riepilogo dell'ultimo esito e prossimo campionamento della voce, con audit. */
async function aggiornaRiepilogo(
  tx: Tx,
  ctx: ContestoRichiesta,
  voce: RigaVoceCampionamento,
  campi: { ultimoCampionamentoIl?: string; ultimoEsito: EsitoAnalisi; prossimoIl?: string },
  esitoId: string,
) {
  await modificaVoceCampionamento(tx, voce.id, campi);
  await audit(tx, contestoAudit(ctx), {
    azione: 'modifica',
    entitaTipo: 'voce_campionamento',
    entitaId: voce.id,
    sedeId: voce.sedeId,
    prima: {
      ultimoCampionamentoIl: voce.ultimoCampionamentoIl,
      ultimoEsito: voce.ultimoEsito,
      prossimoIl: voce.prossimoIl,
    },
    dopo: { ...campi, esitoId },
  });
}

/** Prossimi campionamenti nel preavviso o scaduti (o tutti, per il calendario), per chi li vede. */
export async function scadenzeAnalisi(
  tx: Tx,
  ctx: ContestoRichiesta,
  sede?: string,
  tutte = false,
): Promise<Scadenza[]> {
  const oggi = dataLocale(new Date());
  const righe = await elencoVociCampionamento(tx, { sedeId: sede, soloAttive: true });
  return righe.flatMap((v) => {
    if (!v.prossimoIl || !puoLeggereAnalisi(ctx, v.sedeId)) return [];
    const stato = statoScadenza(v.prossimoIl, v.preavvisoGiorni, oggi);
    const mostra = stato === 'in_scadenza' || stato === 'scaduto' || (tutte && stato === 'valido');
    return mostra
      ? [
          {
            tipo: 'analisi' as const,
            id: v.id,
            titolo: v.nome,
            sedeId: v.sedeId,
            scadenza: v.prossimoIl,
            stato,
          },
        ]
      : [];
  });
}

/** Esiti campionati nel periodo per la vista ispezione e il link dell'organo di controllo. */
export async function analisiIspezione(
  tx: Tx,
  sedeId: string,
  dal: string,
  al: string,
): Promise<AnalisiIspezione[]> {
  return (await esitiAnalisiPeriodo(tx, { sedeId, dal, al })).map((e) => ({
    ...e,
    matrice: e.matrice as MatriceAnalisi,
    esito: e.esito as EsitoAnalisi,
  }));
}

/** Piano di campionamento della sede per stato (preparazione al controllo, F-229). */
export async function riepilogoAnalisi(tx: Tx, sedeId: string) {
  const oggi = dataLocale(new Date());
  const voci = await elencoVociCampionamento(tx, { sedeId, soloAttive: true });
  const stati = voci.map((v) => statoVoceAnalisi(v, oggi));
  const scadenze = voci.map((v) => statoScadenza(v.prossimoIl, v.preavvisoGiorni, oggi));
  const date = voci.flatMap((v) => (v.ultimoCampionamentoIl ? [v.ultimoCampionamentoIl] : []));
  return {
    voci: voci.length,
    nonSoddisfacenti: stati.filter((s) => s === 'non_soddisfacente').length,
    daValutare: stati.filter((s) => s === 'da_valutare').length,
    scaduti: scadenze.filter((s) => s === 'scaduto').length,
    inScadenza: scadenze.filter((s) => s === 'in_scadenza').length,
    conEsito: date.length,
    ultimoIl: date.length > 0 ? date.reduce((a, b) => (a > b ? a : b)) : null,
  };
}

export function rotteAnalisi(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/sedi/:sedeId/analisi',
    {
      schema: {
        tags: ['analisi'],
        summary: 'Piano di campionamento della sede (analisi di laboratorio)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaElencoVociAnalisi, 403: schemaErrore, 404: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiediLettura(ctx, sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        return { voci: await pubbliche(tx, await elencoVociCampionamento(tx, { sedeId })) };
      });
    },
  );

  app.get(
    '/sedi/:sedeId/analisi/pericoli',
    {
      schema: {
        tags: ['analisi'],
        summary: 'Pericoli dei piani HACCP della sede (e aziendali) da collegare a una voce',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaElencoPericoliCollegabili, 403: schemaErrore, 404: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'piano', 'lettura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        return {
          pericoli: (await pericoliCollegabili(tx, sedeId)).map((p) => ({
            id: p.id,
            descrizione: p.descrizione,
            categoria: p.categoria,
            fase: p.fase,
            piano: p.piano,
            aziendale: p.pianoSedeId === null,
          })),
        };
      });
    },
  );

  app.post(
    '/sedi/:sedeId/analisi',
    {
      schema: {
        tags: ['analisi'],
        summary: 'Nuova voce del piano di campionamento (criteri e frequenza senza default)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaDatiVoceAnalisi,
        response: { 201: schemaVoceAnalisi, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'piano', 'scrittura', sedeId);
      const b = req.body;
      const creata = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const p = await pericoloValido(tx, b.pericoloId, sedeId);
        const riga = await creaVoceCampionamento(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          nome: b.nome,
          matrice: b.matrice,
          oggetto: b.oggetto,
          pericoloId: p.id,
          pericoloTesto: testoPericolo(p),
          motivazione: b.motivazione ?? null,
          parametri: parametriSalvati(b.parametri),
          laboratorio: b.laboratorio ?? null,
          intervallo: b.intervallo ?? null,
          prossimoIl: b.prossimoIl ?? null,
          preavvisoGiorni: b.preavvisoGiorni ?? null,
        });
        const [v] = await pubbliche(tx, [riga]);
        if (!v) throw new Error('voce non creata');
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'voce_campionamento',
          entitaId: v.id,
          sedeId,
          dopo: Object.fromEntries(CAMPI.map((k) => [k, v[k]])),
        });
        return v;
      });
      return reply.code(201).send(creata);
    },
  );

  app.get(
    '/sedi/:sedeId/analisi/:voceId',
    {
      schema: {
        tags: ['analisi'],
        summary: 'Voce del piano di campionamento con il registro degli esiti',
        security: [{ sessione: [] }],
        params: schemaParametriVoceAnalisi,
        response: { 200: schemaSchedaVoceAnalisi, 403: schemaErrore, 404: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, voceId } = req.params;
      richiediLettura(ctx, sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const v = await voceOppure404(tx, voceId, sedeId);
        const [pubblica] = await pubbliche(tx, [v]);
        if (!pubblica) throw nonTrovato();
        return {
          ...pubblica,
          esiti: (await esitiVoceCampionamento(tx, v.id)).map(esitoPubblico),
        };
      });
    },
  );

  app.patch(
    '/sedi/:sedeId/analisi/:voceId',
    {
      schema: {
        tags: ['analisi'],
        summary: 'Modifica, ricollega o disattiva una voce del piano di campionamento',
        security: [{ sessione: [] }],
        params: schemaParametriVoceAnalisi,
        body: schemaModificaVoceAnalisi,
        response: { 200: schemaVoceAnalisi, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, voceId } = req.params;
      richiedi(ctx, 'piano', 'scrittura', sedeId);
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const attuale = await voceOppure404(tx, voceId, sedeId);
        const { parametri, pericoloId, ...resto } = b;
        const campi: Parameters<typeof modificaVoceCampionamento>[2] = Object.fromEntries(
          Object.entries(resto).filter(([, v]) => v !== undefined),
        );
        if (pericoloId !== undefined && pericoloId !== attuale.pericoloId) {
          const p = await pericoloValido(tx, pericoloId, sedeId);
          campi.pericoloId = p.id;
          campi.pericoloTesto = testoPericolo(p);
        }
        if (parametri !== undefined) {
          campi.parametri = parametriSalvati(parametri, parametriDi(attuale.parametri));
        }
        await modificaVoceCampionamento(tx, voceId, campi);
        const aggiornata = await leggiVoceCampionamento(tx, voceId);
        if (!aggiornata) throw nonTrovato();
        const [prima, dopo] = await pubbliche(tx, [attuale, aggiornata]);
        if (!prima || !dopo) throw nonTrovato();
        const cambiati = CAMPI.filter((k) => JSON.stringify(prima[k]) !== JSON.stringify(dopo[k]));
        if (cambiati.length > 0) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'voce_campionamento',
            entitaId: voceId,
            sedeId,
            prima: Object.fromEntries(cambiati.map((k) => [k, prima[k]])),
            dopo: Object.fromEntries(cambiati.map((k) => [k, dopo[k]])),
          });
        }
        return dopo;
      });
    },
  );

  app.post(
    '/sedi/:sedeId/analisi/:voceId/esiti',
    {
      schema: {
        tags: ['analisi'],
        summary:
          'Registra l’esito di un campionamento (valutato sui criteri della voce, prossima data)',
        security: [{ sessione: [] }],
        params: schemaParametriVoceAnalisi,
        body: schemaNuovoEsitoAnalisi,
        response: { 201: schemaEsitoAnalisi, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, voceId } = req.params;
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      const b = req.body;
      if (b.apriNc) richiedi(ctx, 'nc', 'scrittura', sedeId);
      controllaDate(b.campionatoIl, b.refertoIl);
      const esito = await withTenant(db, contestoDb(ctx), async (tx) => {
        const voce = await voceOppure404(tx, voceId, sedeId);
        if (!voce.attiva) {
          throw new ErroreApi(422, 'VOCE_DISATTIVATA', 'La voce del piano è disattivata');
        }
        const parametri = new Map(parametriDi(voce.parametri).map((p) => [p.id, p]));
        const risultati: RisultatoAnalisi[] = b.risultati.map((r) => {
          const p = parametri.get(r.parametroId);
          if (!p) {
            throw new ErroreApi(
              422,
              'PARAMETRO_NON_VALIDO',
              'Il parametro non è tra quelli della voce del piano',
            );
          }
          const calcolato = valutaRisultatoAnalisi(p.criterio, r);
          return {
            parametroId: p.id,
            nome: p.nome,
            criterio: p.criterio,
            valore: r.valore ?? null,
            minoreDi: r.minoreDi ?? false,
            rilevato: r.rilevato ?? null,
            testo: r.testo ?? null,
            esito: calcolato ?? r.esito ?? 'da_valutare',
            manuale: calcolato === null && r.esito !== undefined,
          };
        });
        const complessivo = esitoComplessivoAnalisi(risultati.map((r) => r.esito));
        if (b.apriNc && complessivo !== 'non_soddisfacente') {
          throw new ErroreApi(
            422,
            'NC_NON_PREVISTA',
            'La non conformità si apre solo con esito non soddisfacente',
          );
        }
        for (const fileId of b.referti ?? []) {
          const f = await leggiFile(tx, fileId);
          if (f?.stato !== 'caricato' || f.funzionalita !== 'registri' || f.sedeId !== sedeId) {
            throw new ErroreApi(
              422,
              'ALLEGATO_NON_VALIDO',
              'Referto non caricato o di un’altra sede',
            );
          }
        }
        const dati = {
          campionatoIl: b.campionatoIl,
          numeroReferto: b.numeroReferto ?? null,
          risultati,
        };
        const nc = b.apriNc ? await apriNcEsito(tx, ctx, voce, dati) : null;
        const riga = await inserisciEsitoAnalisi(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          voceId: voce.id,
          campionatoIl: b.campionatoIl,
          laboratorio: b.laboratorio,
          numeroReferto: b.numeroReferto ?? null,
          refertoIl: b.refertoIl ?? null,
          referti: b.referti ?? [],
          risultati,
          esito: complessivo,
          note: b.note ?? null,
          ncId: nc?.id ?? null,
          registratoDa: ctx.userId,
        });
        const pubblico = esitoPubblico(riga);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'esito_analisi',
          entitaId: riga.id,
          sedeId,
          dopo: { ...pubblico },
        });
        // Solo l'esito più recente aggiorna il riepilogo e il prossimo campionamento.
        if (!voce.ultimoCampionamentoIl || b.campionatoIl >= voce.ultimoCampionamentoIl) {
          const intervallo = intervalloDi(voce.intervallo);
          await aggiornaRiepilogo(
            tx,
            ctx,
            voce,
            {
              ultimoCampionamentoIl: b.campionatoIl,
              ultimoEsito: complessivo,
              ...(intervallo ? { prossimoIl: prossimaData(b.campionatoIl, intervallo) } : {}),
            },
            riga.id,
          );
        }
        return pubblico;
      });
      return reply.code(201).send(esito);
    },
  );

  // Completa la valutazione dei parametri "da valutare" (criterio mancante o non sufficiente).
  app.post(
    '/sedi/:sedeId/analisi/:voceId/esiti/:esitoId/valutazione',
    {
      schema: {
        tags: ['analisi'],
        summary: 'Completa la valutazione di un esito “da valutare”',
        security: [{ sessione: [] }],
        params: schemaParametriEsitoAnalisi,
        body: schemaValutazioneEsitoAnalisi,
        response: { 200: schemaEsitoAnalisi, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, voceId, esitoId } = req.params;
      richiedi(ctx, 'piano', 'scrittura', sedeId);
      const b = req.body;
      if (b.apriNc) richiedi(ctx, 'nc', 'scrittura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const voce = await voceOppure404(tx, voceId, sedeId);
        const e = await esitoOppure404(tx, esitoId, voce);
        if (e.esito !== 'da_valutare') {
          throw new ErroreApi(422, 'ESITO_GIA_VALUTATO', 'L’esito non è da valutare');
        }
        const indicati = new Map(b.risultati.map((r) => [r.parametroId, r.esito]));
        const prima = risultatiDi(e.risultati);
        const daValutare = prima.filter((r) => r.esito === 'da_valutare');
        if (
          daValutare.length !== indicati.size ||
          daValutare.some((r) => !indicati.has(r.parametroId))
        ) {
          throw new ErroreApi(
            422,
            'VALUTAZIONE_INCOMPLETA',
            'Indica l’esito di tutti e soli i parametri da valutare',
          );
        }
        const risultati = prima.map((r) => {
          const esito = indicati.get(r.parametroId);
          return esito ? { ...r, esito, manuale: true } : r;
        });
        const complessivo = esitoComplessivoAnalisi(risultati.map((r) => r.esito));
        if (b.apriNc && complessivo !== 'non_soddisfacente') {
          throw new ErroreApi(
            422,
            'NC_NON_PREVISTA',
            'La non conformità si apre solo con esito non soddisfacente',
          );
        }
        const nc =
          b.apriNc && !e.ncId
            ? await apriNcEsito(tx, ctx, voce, {
                campionatoIl: e.campionatoIl,
                numeroReferto: e.numeroReferto,
                risultati,
              })
            : null;
        const aggiornato = await modificaEsitoAnalisi(tx, e.id, {
          risultati,
          esito: complessivo,
          valutatoDa: ctx.userId,
          valutatoIl: new Date(),
          ...(nc ? { ncId: nc.id } : {}),
        });
        if (!aggiornato) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'esito_analisi',
          entitaId: e.id,
          sedeId,
          prima: { esito: e.esito, risultati: prima },
          dopo: { esito: complessivo, risultati, ncId: aggiornato.ncId },
        });
        if ((await ultimoEsitoVoce(tx, voce.id))?.id === e.id) {
          await aggiornaRiepilogo(tx, ctx, voce, { ultimoEsito: complessivo }, e.id);
        }
        return esitoPubblico(aggiornato);
      });
    },
  );

  // Esito non soddisfacente registrato senza NC: la apre dalla scheda.
  app.post(
    '/sedi/:sedeId/analisi/:voceId/esiti/:esitoId/nc',
    {
      schema: {
        tags: ['analisi'],
        summary: 'Apre una non conformità per un esito non soddisfacente',
        security: [{ sessione: [] }],
        params: schemaParametriEsitoAnalisi,
        response: { 201: z.object({ ncId: z.uuid() }), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, voceId, esitoId } = req.params;
      richiediLettura(ctx, sedeId);
      richiedi(ctx, 'nc', 'scrittura', sedeId);
      const ncId = await withTenant(db, contestoDb(ctx), async (tx) => {
        const voce = await voceOppure404(tx, voceId, sedeId);
        const e = await esitoOppure404(tx, esitoId, voce);
        if (e.esito !== 'non_soddisfacente') {
          throw new ErroreApi(
            422,
            'NC_NON_PREVISTA',
            'La non conformità si apre solo con esito non soddisfacente',
          );
        }
        if (e.ncId) throw new ErroreApi(422, 'NC_GIA_APERTA', 'La non conformità è già aperta');
        const nc = await apriNcEsito(tx, ctx, voce, {
          campionatoIl: e.campionatoIl,
          numeroReferto: e.numeroReferto,
          risultati: risultatiDi(e.risultati),
        });
        await modificaEsitoAnalisi(tx, e.id, { ncId: nc.id });
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'esito_analisi',
          entitaId: e.id,
          sedeId,
          prima: { ncId: null },
          dopo: { ncId: nc.id },
        });
        return nc.id;
      });
      return reply.code(201).send({ ncId });
    },
  );
}
