/**
 * Lotti di produzione (F-204, docs/06): un prodotto (ricetta) prodotto nella sede, con codice
 * lotto unico nell'azienda (inserito o generato dal formato dell'azienda), stato, residuo e i lotti
 * consumati (materie prime ricevute o altri lotti di produzione, a monte).
 * Formato e codici prodotto: `config_registri` (lettura anche con `registri` scrittura). Lotti:
 * `registri` sulla sede; cambio di stato ed eliminazione con l'approvazione su `registri`.
 */
import {
  arrotonda,
  audit,
  bloccaCompletamenti,
  bloccaLottiDaConsumare,
  cambiaStatoLottoProduzione,
  composizioneDi,
  consumiDi,
  costiDeiLotti,
  creaLottoProduzione,
  discendentiLotto,
  durataProdotto,
  elencoCodiciMateria,
  elencoCodiciProdotto,
  elencoLottiProduzione,
  eliminaLottoProduzione,
  leggiCodiceMateria,
  leggiCodiceProdotto,
  leggiMateriaPrima,
  leggiFormatoCodiceLotto,
  leggiLottoProduzione,
  leggiRicetta,
  lottiMateriaPrimaConResiduo,
  nomiUtenti,
  prossimoProgressivo,
  registraConsumi,
  salvaCodiceMateria,
  salvaCodiceProdotto,
  salvaFormatoCodiceLotto,
  spedizioniDiLotto,
  withTenant,
  type Db,
  type RigaElencoLottiProduzione,
  type RigaFormatoCodiceLotto,
  type Tx,
} from '@haccp/db';
import {
  aggiungiGiorni,
  can,
  chiaveProgressivo,
  componiCodiceLotto,
  convertiQuantita,
  costoEffettivoLotto,
  dataLocale,
  dosiPerQuantita,
  euroAiCentesimi,
  formatoUsaProdotto,
  LUNGHEZZA_MASSIMA_CODICE_LOTTO,
  lottoConsumabileDopo,
  lottoScaduto,
  lottoUtilizzabile,
  millesimi,
  proponiFefo,
  quantitaIngrediente,
  schemaAggiuntaConsumi,
  schemaCambioStatoLotto,
  schemaConfigCodiceLotto,
  schemaConfigCodiceLottoMateria,
  schemaDatiCodiceProdotto,
  schemaDatiFormatoCodiceLotto,
  schemaDatiLottoProduzione,
  schemaElencoLottiProduzione,
  schemaErrore,
  schemaFabbisogno,
  schemaFiltriFabbisogno,
  schemaFiltriLottiProduzione,
  schemaFiltriLottiUtilizzabili,
  schemaFormatoCodiceLotto,
  schemaLottiUtilizzabili,
  schemaLottoProduzione,
  schemaParametriSede,
  statoEffettivoLotto,
  type AzzeramentoProgressivo,
  type ConsumoLotto,
  type FormatoCodiceLotto,
  type LottoProduzione,
  type StatoLottoProduzione,
  type UnitaLottoProduzione,
  type VoceLottoProduzione,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { csv } from '../csv.js';
import { ErroreApi } from '../errori.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
/** Tentativi se il codice generato è già stato inserito a mano. */
const TENTATIVI_CODICE = 20;

function richiediLetturaFormato(ctx: ContestoRichiesta) {
  const sedi = ctx.sedi === '*' ? [undefined] : [undefined, ...ctx.sedi];
  const puo = sedi.some(
    // F-248: chi registra lotti di produzione o ricevuti (codici interni F-240) sa se si generano.
    (s) =>
      can(ctx, 'config_registri', 'lettura', s) ||
      can(ctx, 'produzione', 'scrittura', s) ||
      can(ctx, 'registri', 'scrittura', s),
  );
  if (!puo) richiedi(ctx, 'config_registri', 'lettura');
}

const formatoPubblico = (f: RigaFormatoCodiceLotto): FormatoCodiceLotto => ({
  formato: f.formato,
  azzeramento: f.azzeramento as AzzeramentoProgressivo,
  perProdotto: f.perProdotto,
  aggiornatoIl: f.aggiornatoIl.toISOString(),
});

function voceLotto(r: RigaElencoLottiProduzione, nomi: Map<string, string>): VoceLottoProduzione {
  const l = r.lotto;
  const stato = l.stato as StatoLottoProduzione;
  const residuo = arrotonda(r.residuo);
  return {
    id: l.id,
    sedeId: l.sedeId,
    ricettaId: l.ricettaId,
    prodotto: r.prodotto,
    codiceProdotto: r.codiceProdotto,
    codice: l.codice,
    prodottoIl: l.prodottoIl,
    scadenza: l.scadenza,
    tipoScadenza: l.tipoScadenza as 'scadenza' | 'tmc' | null,
    quantita: l.quantita,
    residuo,
    unita: l.unita as UnitaLottoProduzione,
    confezioni: l.confezioni,
    linea: l.linea,
    stato,
    statoEffettivo: statoEffettivoLotto(stato, residuo),
    note: l.note,
    operatore: nomi.get(l.creatoDa) ?? '',
    daCompletare: r.numeroConsumi === 0,
    riusi: r.riusi,
    numeroSpedizioni: r.numeroSpedizioni,
  };
}

async function dettaglio(tx: Tx, sedeId: string, id: string): Promise<LottoProduzione | null> {
  const [r] = await elencoLottiProduzione(tx, sedeId, { id });
  if (!r) return null;
  const nomi = await nomiUtenti(tx, [r.lotto.creatoDa]);
  return {
    ...voceLotto(r, nomi),
    consumi: await consumiDi(tx, id),
    spedizioni: await spedizioniDiLotto(tx, id),
  };
}

/**
 * F-207: costo effettivo (euro per unità) di un lotto di produzione dai lotti consumati: lotti
 * ricevuti con il costo d'acquisto (convertito nell'unità del lotto), lotti di produzione con il
 * loro costo effettivo (fino a 10 livelli). `null` se un costo non è noto.
 */
export async function costoEffettivo(
  tx: Tx,
  sedeId: string,
  id: string,
  memo = new Map<string, ReturnType<typeof costoEffettivoLotto>>(),
  livello = 0,
): Promise<ReturnType<typeof costoEffettivoLotto>> {
  if (livello > 10) return null;
  // F-211: ogni lotto si calcola una volta per richiesta (un lotto consumato da molti altri, a
  // più livelli, altrimenti si ricalcolerebbe in modo esponenziale).
  if (memo.has(id)) return memo.get(id) ?? null;
  const costo = await calcolaCostoEffettivo(tx, sedeId, id, memo, livello);
  memo.set(id, costo);
  return costo;
}

async function calcolaCostoEffettivo(
  tx: Tx,
  sedeId: string,
  id: string,
  memo: Map<string, ReturnType<typeof costoEffettivoLotto>>,
  livello: number,
): Promise<ReturnType<typeof costoEffettivoLotto>> {
  const [l] = await elencoLottiProduzione(tx, sedeId, { id });
  if (!l) return null;
  const consumi = await consumiDi(tx, id);
  const costi = await costiDeiLotti(
    tx,
    consumi.flatMap((c) => (c.lottoId ? [c.lottoId] : [])),
  );
  const righe: { quantita: number; costoUnitario: number | null }[] = [];
  for (const c of consumi) {
    let unitario: number | null = null;
    if (c.lottoId) {
      const k = costi.get(c.lottoId);
      const uno = k ? convertiQuantita(1, c.unita ?? k.unita, k.unita) : null;
      unitario = k && uno ? uno.times(k.costoUnitario).toNumber() : null;
    } else if (c.lottoProduzioneId) {
      const d = await costoEffettivo(tx, sedeId, c.lottoProduzioneId, memo, livello + 1);
      unitario = d ? d.toNumber() : null;
    }
    righe.push({ quantita: c.quantita, costoUnitario: unitario });
  }
  return costoEffettivoLotto(righe, l.lotto.quantita);
}

/**
 * Lotti consumati: ognuno una volta sola, della sede, con giacenza, bloccati fino alla fine della
 * transazione. F-273: con `dopo` la produzione è già registrata e si completa più tardi; valgono
 * anche i lotti segnati esauriti dal giorno della produzione in poi, perché quel giorno c'erano.
 */
async function controllaConsumi(
  tx: Tx,
  sedeId: string,
  consumi: readonly ConsumoLotto[],
  dopo?: { prodottoIl: string },
): Promise<void> {
  const idLotti = consumi.flatMap((c) => ('lottoId' in c ? [c.lottoId] : []));
  const idProduzioni = consumi.flatMap((c) =>
    'lottoProduzioneId' in c ? [c.lottoProduzioneId] : [],
  );
  if (
    new Set(idLotti).size !== idLotti.length ||
    new Set(idProduzioni).size !== idProduzioni.length
  )
    throw new ErroreApi(422, 'CONSUMO_RIPETUTO', 'Ogni lotto si indica una volta sola');
  const bloccati = await bloccaLottiDaConsumare(tx, {
    lotti: idLotti,
    produzioni: idProduzioni,
  });
  for (const c of consumi) {
    if ('lottoId' in c) {
      const l = bloccati.lotti.find((x) => x.id === c.lottoId);
      const esaurito = l?.esauritoIl && !(dopo && dataLocale(l.esauritoIl) >= dopo.prodottoIl);
      if (l?.sedeId !== sedeId || esaurito)
        throw new ErroreApi(422, 'LOTTO_NON_VALIDO', 'Lotto non in giacenza in questa sede');
      if (l.bloccato)
        throw new ErroreApi(422, 'LOTTO_BLOCCATO', 'Lotto bloccato: non si può usare', {
          lottoId: l.id,
        });
      if (l.quantita !== null && arrotonda(l.quantita - l.consumato) < c.quantita)
        throw new ErroreApi(422, 'GIACENZA_INSUFFICIENTE', 'Quantità oltre la giacenza', {
          lottoId: l.id,
          residuo: arrotonda(l.quantita - l.consumato),
        });
    } else {
      const p = bloccati.produzioni.find((x) => x.id === c.lottoProduzioneId);
      if (
        p?.sedeId !== sedeId ||
        !(dopo ? lottoConsumabileDopo : lottoUtilizzabile)(
          p.stato as StatoLottoProduzione,
          p.residuo,
        )
      )
        throw new ErroreApi(
          422,
          'LOTTO_NON_UTILIZZABILE',
          'Lotto di produzione bloccato, richiamato, esaurito o di un’altra sede',
        );
      if (arrotonda(p.residuo) < c.quantita)
        throw new ErroreApi(422, 'GIACENZA_INSUFFICIENTE', 'Quantità oltre la giacenza', {
          lottoProduzioneId: p.id,
          residuo: arrotonda(p.residuo),
        });
    }
  }
}

const righeConsumo = (
  ctx: ContestoRichiesta,
  sedeId: string,
  lottoProduzioneId: string,
  consumi: readonly ConsumoLotto[],
) =>
  consumi.map((c) => ({
    tenantId: ctx.tenantId,
    sedeId,
    lottoProduzioneId,
    lottoId: 'lottoId' in c ? c.lottoId : null,
    daLottoProduzioneId: 'lottoProduzioneId' in c ? c.lottoProduzioneId : null,
    quantita: c.quantita,
  }));

const dataIt = (giorno: string | null) => (giorno ? giorno.split('-').reverse().join('/') : '');

export function rotteLottiProduzione(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriLotto = schemaParametriSede.extend({ lottoId: z.uuid() });

  app.get(
    '/codici-lotto',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Formato del codice dei lotti di produzione e codici dei prodotti',
        security: [{ sessione: [] }],
        response: { 200: schemaConfigCodiceLotto, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaFormato(ctx);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const f = await leggiFormatoCodiceLotto(tx, 'produzione');
        return {
          formato: f ? formatoPubblico(f) : null,
          prodotti: await elencoCodiciProdotto(tx),
        };
      });
    },
  );

  app.put(
    '/codici-lotto/formato',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Imposta il formato del codice dei lotti di produzione',
        security: [{ sessione: [] }],
        body: schemaDatiFormatoCodiceLotto,
        response: { 200: schemaFormatoCodiceLotto, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiFormatoCodiceLotto(tx, 'produzione');
        const f = await salvaFormatoCodiceLotto(tx, {
          tenantId: ctx.tenantId,
          tipo: 'produzione',
          formato: req.body.formato,
          azzeramento: req.body.azzeramento,
          perProdotto: req.body.perProdotto,
          aggiornatoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: prima ? 'modifica' : 'crea',
          entitaTipo: 'formato_codice_lotto',
          entitaId: f.id,
          prima: prima
            ? {
                formato: prima.formato,
                azzeramento: prima.azzeramento,
                perProdotto: prima.perProdotto,
              }
            : null,
          dopo: { formato: f.formato, azzeramento: f.azzeramento, perProdotto: f.perProdotto },
        });
        return formatoPubblico(f);
      });
    },
  );

  // F-240: formato del codice lotto interno dei lotti ricevuti e codici delle materie prime.
  app.get(
    '/codici-lotto/materie',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Formato del codice lotto interno dei lotti ricevuti e codici delle materie prime',
        security: [{ sessione: [] }],
        response: { 200: schemaConfigCodiceLottoMateria, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaFormato(ctx);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const f = await leggiFormatoCodiceLotto(tx, 'materia_prima');
        return {
          formato: f ? formatoPubblico(f) : null,
          materie: await elencoCodiciMateria(tx),
        };
      });
    },
  );

  app.put(
    '/codici-lotto/materie/formato',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Imposta il formato del codice lotto interno dei lotti ricevuti',
        security: [{ sessione: [] }],
        body: schemaDatiFormatoCodiceLotto,
        response: { 200: schemaFormatoCodiceLotto, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiFormatoCodiceLotto(tx, 'materia_prima');
        const f = await salvaFormatoCodiceLotto(tx, {
          tenantId: ctx.tenantId,
          tipo: 'materia_prima',
          formato: req.body.formato,
          azzeramento: req.body.azzeramento,
          perProdotto: req.body.perProdotto,
          aggiornatoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: prima ? 'modifica' : 'crea',
          entitaTipo: 'formato_codice_lotto',
          entitaId: f.id,
          prima: prima
            ? {
                formato: prima.formato,
                azzeramento: prima.azzeramento,
                perProdotto: prima.perProdotto,
              }
            : null,
          dopo: {
            tipo: 'materia_prima',
            formato: f.formato,
            azzeramento: f.azzeramento,
            perProdotto: f.perProdotto,
          },
        });
        return formatoPubblico(f);
      });
    },
  );

  app.put(
    '/codici-lotto/materie/:materiaPrimaId',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Assegna o toglie il codice di una materia prima per il codice lotto interno',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid(), materiaPrimaId: z.uuid() }),
        body: schemaDatiCodiceProdotto,
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      const { materiaPrimaId } = req.params;
      await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiMateriaPrima(tx, materiaPrimaId))) throw nonTrovato();
        const prima = await leggiCodiceMateria(tx, materiaPrimaId);
        const ok = await salvaCodiceMateria(tx, {
          tenantId: ctx.tenantId,
          materiaPrimaId,
          codice: req.body.codice,
          utenteId: ctx.userId,
        });
        if (!ok)
          throw new ErroreApi(
            409,
            'CODICE_MATERIA_OCCUPATO',
            'Codice già usato da un’altra materia prima',
          );
        if (prima !== req.body.codice)
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'codice_materia_prima',
            entitaId: materiaPrimaId,
            prima: { codice: prima },
            dopo: { codice: req.body.codice },
          });
      });
      return reply.code(204).send(null);
    },
  );

  app.put(
    '/codici-lotto/prodotti/:ricettaId',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Assegna o toglie il codice di un prodotto per il codice lotto',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid(), ricettaId: z.uuid() }),
        body: schemaDatiCodiceProdotto,
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiRicetta(tx, req.params.ricettaId))) throw nonTrovato();
        const prima = await leggiCodiceProdotto(tx, req.params.ricettaId);
        const ok = await salvaCodiceProdotto(tx, {
          tenantId: ctx.tenantId,
          ricettaId: req.params.ricettaId,
          codice: req.body.codice,
          utenteId: ctx.userId,
        });
        if (!ok)
          throw new ErroreApi(
            409,
            'CODICE_PRODOTTO_OCCUPATO',
            'Codice già usato da un altro prodotto',
          );
        if (prima !== req.body.codice)
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'codice_prodotto',
            entitaId: req.params.ricettaId,
            prima: { codice: prima },
            dopo: { codice: req.body.codice },
          });
      });
      return reply.code(204).send(null);
    },
  );

  app.get(
    '/sedi/:sedeId/lotti-produzione',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Lotti di produzione della sede, dal più recente',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriLottiProduzione,
        response: { 200: schemaElencoLottiProduzione, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'produzione', 'lettura', req.params.sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const righe = await elencoLottiProduzione(tx, req.params.sedeId, {
          cerca: req.query.cerca,
        });
        const nomi = await nomiUtenti(
          tx,
          righe.map((r) => r.lotto.creatoDa),
        );
        const lotti = righe.map((r) => voceLotto(r, nomi));
        return {
          lotti: req.query.stato
            ? lotti.filter((l) =>
                req.query.stato === 'da_completare'
                  ? l.daCompletare
                  : l.statoEffettivo === req.query.stato,
              )
            : lotti,
        };
      });
    },
  );

  app.get(
    '/sedi/:sedeId/lotti-produzione.csv',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Elenco CSV dei lotti di produzione della sede',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: z.string(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'produzione', 'lettura', sedeId);
      const lotti = await withTenant(db, contestoDb(ctx), async (tx) => {
        const righe = await elencoLottiProduzione(tx, sedeId);
        const nomi = await nomiUtenti(
          tx,
          righe.map((r) => r.lotto.creatoDa),
        );
        await audit(tx, contestoAudit(ctx), {
          azione: 'export',
          entitaTipo: 'lotto_produzione',
          sedeId,
          dopo: { formato: 'csv', righe: righe.length },
        });
        return righe.map((r) => voceLotto(r, nomi));
      });
      return reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header('content-disposition', 'attachment; filename="lotti-produzione.csv"')
        .send(
          csv(
            [
              'Lotto',
              'Prodotto',
              'Codice prodotto',
              'Prodotto il',
              'Scadenza',
              'Quantità',
              'Residuo',
              'Unità',
              'Confezioni',
              'Linea',
              'Stato',
              'Lotti consumati',
            ],
            lotti.map((l) => [
              l.codice,
              l.prodotto,
              l.codiceProdotto ?? '',
              dataIt(l.prodottoIl),
              dataIt(l.scadenza),
              l.quantita,
              l.residuo,
              l.unita,
              l.confezioni ?? '',
              l.linea ?? '',
              l.statoEffettivo,
              l.daCompletare ? 'da completare' : 'indicati',
            ]),
          ),
        );
    },
  );

  // F-243: fabbisogno degli ingredienti dalla ricetta e proposta FEFO dei lotti della sede.
  app.get(
    '/sedi/:sedeId/lotti-produzione/fabbisogno',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Fabbisogno di un prodotto e lotti proposti in ordine di scadenza',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriFabbisogno,
        response: { 200: schemaFabbisogno, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'produzione', 'lettura', sedeId);
      const q = req.query;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const ricetta = await leggiRicetta(tx, q.ricettaId);
        if (!ricetta?.attiva) {
          throw new ErroreApi(404, 'NON_TROVATO', 'Prodotto non trovato');
        }
        const composizione = await composizioneDi(tx, [ricetta.id]);
        const calcolate =
          q.quantita !== undefined && q.unita
            ? dosiPerQuantita(
                {
                  composizione,
                  resaPercentuale: ricetta.resaPercentuale,
                  porzioniPerRicetta: ricetta.porzioniPerRicetta,
                },
                q.quantita,
                q.unita,
              )
            : null;
        const dosi = q.dosi ?? calcolate;
        const oggi = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
        const materie = (await lottiMateriaPrimaConResiduo(tx, sedeId)).filter(
          (l) => l.residuo === null || l.residuo > 0,
        );
        const produzioni = (await elencoLottiProduzione(tx, sedeId)).filter((p) =>
          lottoUtilizzabile(p.lotto.stato as StatoLottoProduzione, p.residuo),
        );
        const righe = composizione.map((c) => {
          const base = {
            posizione: c.posizione,
            materiaPrimaId: c.materiaPrimaId,
            sottoRicettaId: c.sottoRicettaId,
            nome: c.nome,
            unita: c.unita,
          };
          const vuota = { scaduti: 0, respinti: 0, unitaDiverse: 0 };
          if (dosi === null)
            return { ...base, quantita: null, prelievi: [], mancante: 0, esclusi: vuota };
          const quantita = quantitaIngrediente(c.quantita, dosi);
          const candidati = c.materiaPrimaId
            ? materie
                .filter((l) => l.materiaPrimaId === c.materiaPrimaId)
                .map((l) => ({
                  id: l.id,
                  tipo: 'materia' as const,
                  codice: l.codice,
                  scadenza: l.scadenza,
                  residuo: l.residuo,
                  unita: l.unita,
                  respinto: l.respinto,
                }))
            : produzioni
                .filter((p) => p.lotto.ricettaId === c.sottoRicettaId)
                .map((p) => ({
                  id: p.lotto.id,
                  tipo: 'produzione' as const,
                  codice: p.lotto.codice,
                  scadenza: p.lotto.scadenza,
                  residuo: arrotonda(p.residuo),
                  unita: p.lotto.unita,
                  respinto: false,
                }));
          const proposta = proponiFefo({ quantita, unita: c.unita }, candidati, oggi);
          return {
            ...base,
            quantita: quantita.toNumber(),
            prelievi: proposta.prelievi.map((x) => {
              const l = candidati.find((y) => y.id === x.lottoId);
              return {
                tipo: l?.tipo ?? 'materia',
                lottoId: x.lottoId,
                codice: l?.codice ?? '',
                scadenza: l?.scadenza ?? null,
                quantita: x.quantita.toNumber(),
                unita: l?.unita ?? null,
              };
            }),
            mancante: proposta.mancante.toNumber(),
            esclusi: proposta.esclusi,
          };
        });
        return {
          ricettaId: ricetta.id,
          dosi: dosi === null ? null : millesimi(dosi),
          dosiCalcolate: q.dosi === undefined && calcolate !== null,
          resaIndicata: ricetta.resaPercentuale !== null,
          righe,
        };
      });
    },
  );

  app.get(
    '/sedi/:sedeId/lotti-produzione/utilizzabili',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Lotti ricevuti e lotti di produzione che si possono consumare nella sede',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriLottiUtilizzabili,
        response: { 200: schemaLottiUtilizzabili, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'produzione', 'lettura', sedeId);
      // Collaudo M-04: i lotti scaduti (giorno locale Europe/Rome, stessa regola della proposta
      // FEFO) non si propongono tra quelli da consumare.
      const oggi = dataLocale(new Date());
      return withTenant(db, contestoDb(ctx), async (tx) => {
        // F-273: per completare un lotto già registrato conta il giorno in cui è stato prodotto.
        const per = req.query.per ? await leggiLottoProduzione(tx, req.query.per) : null;
        if (req.query.per && per?.sedeId !== sedeId) throw nonTrovato();
        const giorno = per && per.prodottoIl < oggi ? per.prodottoIl : oggi;
        const esclusi = per ? await discendentiLotto(tx, per.id) : new Set<string>();
        for (const c of per ? await consumiDi(tx, per.id) : [])
          esclusi.add(c.lottoId ?? c.lottoProduzioneId ?? '');
        const usabile = per ? lottoConsumabileDopo : lottoUtilizzabile;
        const materie = await lottiMateriaPrimaConResiduo(tx, sedeId, per?.prodottoIl);
        const produzioni = await elencoLottiProduzione(tx, sedeId);
        return {
          materiePrime: materie
            .filter(
              (l) =>
                !esclusi.has(l.id) &&
                (l.residuo === null || l.residuo > 0) &&
                !lottoScaduto(l.scadenza, giorno),
            )
            .map((l) => ({
              id: l.id,
              materiaPrimaId: l.materiaPrimaId,
              materia: l.materia,
              codice: l.codice,
              scadenza: l.scadenza,
              residuo: l.residuo,
              unita: l.unita,
            })),
          produzioni: produzioni
            .filter(
              (p) =>
                !esclusi.has(p.lotto.id) &&
                usabile(p.lotto.stato as StatoLottoProduzione, p.residuo) &&
                !lottoScaduto(p.lotto.scadenza, giorno),
            )
            .map((p) => ({
              id: p.lotto.id,
              ricettaId: p.lotto.ricettaId,
              prodotto: p.prodotto,
              codice: p.lotto.codice,
              scadenza: p.lotto.scadenza,
              residuo: arrotonda(p.residuo),
              unita: p.lotto.unita as UnitaLottoProduzione,
            })),
        };
      });
    },
  );

  app.get(
    '/sedi/:sedeId/lotti-produzione/:lottoId',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Dettaglio di un lotto di produzione con i lotti consumati',
        security: [{ sessione: [] }],
        params: parametriLotto,
        response: { 200: schemaLottoProduzione, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'produzione', 'lettura', req.params.sedeId);
      const l = await withTenant(db, contestoDb(ctx), async (tx) => {
        const d = await dettaglio(tx, req.params.sedeId, req.params.lottoId);
        // F-207: il costo solo a chi vede i costi delle materie prime (anagrafica).
        if (!d || !can(ctx, 'food_cost', 'lettura')) return d;
        const costo = await costoEffettivo(tx, req.params.sedeId, req.params.lottoId);
        return { ...d, costoEffettivo: costo ? euroAiCentesimi(costo) : null };
      });
      if (!l) throw nonTrovato();
      return l;
    },
  );

  app.post(
    '/sedi/:sedeId/lotti-produzione',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Registra un lotto di produzione con i lotti consumati',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaDatiLottoProduzione,
        response: { 201: schemaLottoProduzione, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'produzione', 'scrittura', sedeId);
      const b = req.body;
      // F-211: un lotto nasce «rilasciato» solo con l'approvazione, come il cambio di stato.
      if (b.stato === 'rilasciato') richiedi(ctx, 'produzione', 'approvazione', sedeId);
      const creato = await withTenant(db, contestoDb(ctx), async (tx) => {
        const ricetta = await leggiRicetta(tx, b.ricettaId);
        if (!ricetta?.attiva)
          throw new ErroreApi(422, 'RICETTA_NON_VALIDA', 'Prodotto inesistente o disattivato');

        await controllaConsumi(tx, sedeId, b.consumi);

        // Scadenza: indicata, oppure dalla durata del prodotto (dati di etichetta), se c'è.
        const durata = b.scadenza ? null : await durataProdotto(tx, ricetta.id);
        const scadenza =
          b.scadenza ?? (durata ? aggiungiGiorni(b.prodottoIl, durata.giorni) : null);
        const tipoScadenza = scadenza ? (b.tipoScadenza ?? durata?.tipo ?? 'scadenza') : null;

        const valori = {
          tenantId: ctx.tenantId,
          sedeId,
          ricettaId: ricetta.id,
          prodottoIl: b.prodottoIl,
          scadenza,
          tipoScadenza,
          quantita: b.quantita,
          unita: b.unita,
          confezioni: b.confezioni ?? null,
          linea: b.linea || null,
          stato: b.stato,
          note: b.note || null,
          creatoDa: ctx.userId,
        };
        let riga = null;
        if (b.codice) {
          riga = await creaLottoProduzione(tx, { ...valori, codice: b.codice });
          if (!riga) throw new ErroreApi(409, 'CODICE_LOTTO_OCCUPATO', 'Codice lotto già usato');
        } else {
          const f = await leggiFormatoCodiceLotto(tx, 'produzione');
          if (!f)
            throw new ErroreApi(
              422,
              'FORMATO_ASSENTE',
              'Indica il codice lotto o imposta il formato dell’azienda',
            );
          const codiceProdotto = formatoUsaProdotto(f.formato)
            ? await leggiCodiceProdotto(tx, ricetta.id)
            : null;
          if (formatoUsaProdotto(f.formato) && !codiceProdotto)
            throw new ErroreApi(
              422,
              'CODICE_PRODOTTO_ASSENTE',
              'Il formato usa il codice prodotto: assegnalo al prodotto',
            );
          const chiave = chiaveProgressivo(
            { azzeramento: f.azzeramento as AzzeramentoProgressivo, perProdotto: f.perProdotto },
            b.prodottoIl,
            ricetta.id,
          );
          for (let i = 0; i < TENTATIVI_CODICE && !riga; i++) {
            const progressivo = await prossimoProgressivo(tx, ctx.tenantId, 'produzione', chiave);
            const codice = componiCodiceLotto(f.formato, {
              data: b.prodottoIl,
              progressivo,
              codiceProdotto,
            });
            if (codice.length > LUNGHEZZA_MASSIMA_CODICE_LOTTO)
              throw new ErroreApi(422, 'CODICE_TROPPO_LUNGO', 'Il codice generato è troppo lungo');
            riga = await creaLottoProduzione(tx, { ...valori, codice });
          }
          if (!riga)
            throw new ErroreApi(409, 'CODICE_LOTTO_OCCUPATO', 'Riprova: codici lotto già usati');
        }
        await registraConsumi(tx, righeConsumo(ctx, sedeId, riga.id, b.consumi));
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'lotto_produzione',
          entitaId: riga.id,
          sedeId,
          dopo: {
            codice: riga.codice,
            ricettaId: riga.ricettaId,
            prodottoIl: riga.prodottoIl,
            scadenza: riga.scadenza,
            quantita: riga.quantita,
            unita: riga.unita,
            stato: riga.stato,
            consumi: b.consumi,
          },
        });
        return dettaglio(tx, sedeId, riga.id);
      });
      if (!creato) throw nonTrovato();
      return reply.code(201).send(creato);
    },
  );

  // F-273: la produzione si registra subito e i lotti consumati si aggiungono più tardi.
  app.post(
    '/sedi/:sedeId/lotti-produzione/:lottoId/consumi',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Aggiunge i lotti consumati a un lotto di produzione già registrato',
        security: [{ sessione: [] }],
        params: parametriLotto,
        body: schemaAggiuntaConsumi,
        response: { 201: schemaLottoProduzione, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, lottoId } = req.params;
      richiedi(ctx, 'produzione', 'scrittura', sedeId);
      const { consumi } = req.body;
      const l = await withTenant(db, contestoDb(ctx), async (tx) => {
        await bloccaCompletamenti(tx, sedeId);
        const lotto = await leggiLottoProduzione(tx, lottoId);
        if (lotto?.sedeId !== sedeId) throw nonTrovato();
        const id = consumi.map((c) => ('lottoId' in c ? c.lottoId : c.lottoProduzioneId));
        const presenti = await consumiDi(tx, lottoId);
        if (presenti.some((c) => id.includes(c.lottoId ?? c.lottoProduzioneId ?? '')))
          throw new ErroreApi(422, 'CONSUMO_GIA_INDICATO', 'Un lotto è già tra quelli consumati');
        const ottenuti = await discendentiLotto(tx, lottoId);
        if (id.some((x) => ottenuti.has(x)))
          throw new ErroreApi(
            422,
            'LOTTO_CIRCOLARE',
            'Un lotto scelto è stato fatto con questo: non può esserne un ingrediente',
          );
        await controllaConsumi(tx, sedeId, consumi, lotto);
        await registraConsumi(tx, righeConsumo(ctx, sedeId, lottoId, consumi));
        await audit(tx, contestoAudit(ctx), {
          azione: 'aggiungi_consumi',
          entitaTipo: 'lotto_produzione',
          entitaId: lottoId,
          sedeId,
          dopo: { codice: lotto.codice, consumi },
        });
        return dettaglio(tx, sedeId, lottoId);
      });
      if (!l) throw nonTrovato();
      return reply.code(201).send(l);
    },
  );

  app.put(
    '/sedi/:sedeId/lotti-produzione/:lottoId/stato',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Cambia lo stato di un lotto di produzione (rilascio, blocco, richiamo…)',
        security: [{ sessione: [] }],
        params: parametriLotto,
        body: schemaCambioStatoLotto,
        response: { 200: schemaLottoProduzione, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, lottoId } = req.params;
      richiedi(ctx, 'produzione', 'approvazione', sedeId);
      const l = await withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiLottoProduzione(tx, lottoId);
        if (prima?.sedeId !== sedeId) throw nonTrovato();
        // F-211: entrare o uscire da «richiamato» è una decisione del richiamo (F-206/F-244).
        if (
          prima.stato !== req.body.stato &&
          (prima.stato === 'richiamato' || req.body.stato === 'richiamato')
        )
          richiedi(ctx, 'richiami', 'approvazione', sedeId);
        if (prima.stato !== req.body.stato) {
          await cambiaStatoLottoProduzione(tx, lottoId, req.body.stato);
          await audit(tx, contestoAudit(ctx), {
            azione: 'cambia_stato',
            entitaTipo: 'lotto_produzione',
            entitaId: lottoId,
            sedeId,
            prima: { stato: prima.stato },
            dopo: { stato: req.body.stato },
            motivo: req.body.nota ?? null,
          });
        }
        return dettaglio(tx, sedeId, lottoId);
      });
      if (!l) throw nonTrovato();
      return l;
    },
  );

  app.delete(
    '/sedi/:sedeId/lotti-produzione/:lottoId',
    {
      schema: {
        tags: ['lotti'],
        summary: 'Elimina un lotto non riusato né spedito e ripristina le giacenze consumate',
        security: [{ sessione: [] }],
        params: parametriLotto,
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, lottoId } = req.params;
      richiedi(ctx, 'produzione', 'approvazione', sedeId);
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const l = await dettaglio(tx, sedeId, lottoId);
        if (!l) throw nonTrovato();
        if (l.riusi > 0)
          throw new ErroreApi(
            409,
            'LOTTO_RIUSATO',
            'Il lotto è stato usato in un’altra produzione: non si può eliminare',
          );
        if (l.numeroSpedizioni > 0)
          throw new ErroreApi(
            409,
            'LOTTO_SPEDITO',
            'Il lotto è stato spedito: non si può eliminare',
          );
        await eliminaLottoProduzione(tx, lottoId);
        await audit(tx, contestoAudit(ctx), {
          azione: 'elimina',
          entitaTipo: 'lotto_produzione',
          entitaId: lottoId,
          sedeId,
          prima: {
            codice: l.codice,
            ricettaId: l.ricettaId,
            prodottoIl: l.prodottoIl,
            quantita: l.quantita,
            unita: l.unita,
            stato: l.stato,
            consumi: l.consumi.map((c) => ({
              lottoId: c.lottoId,
              lottoProduzioneId: c.lottoProduzioneId,
              quantita: c.quantita,
            })),
          },
        });
      });
      return reply.code(204).send(null);
    },
  );
}
