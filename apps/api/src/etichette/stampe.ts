/**
 * Stampa delle etichette di prodotto su fogli e rotoli (F-307, corsia B; docs/06): ogni stampa
 * e ristampa è una riga del registro con audit e un PDF generato dal worker nel formato scelto
 * (F-145). L'etichetta mantiene misure e caratteri del suo formato (F-305), oppure prende quelli
 * del posto senza scendere sotto il carattere minimo (F-336): se il testo non ci sta la richiesta
 * si rifiuta, non si taglia.
 */
import {
  audit,
  creaExport,
  creaStampaEtichette,
  elencoStampeEtichette,
  leggiLayoutEtichetta,
  leggiStampaEtichette,
  nomiUtenti,
  withTenant,
  type Db,
  type RigaStampaEtichette,
  type Tx,
} from '@haccp/db';
import {
  adattaEtichetta,
  etichettaNelPosto,
  etichettaVuota,
  formatoAdattabile,
  MISURE_FORMATO_ETICHETTA,
  ordineCompleto,
  postiPerPagina,
  scalaValida,
  schemaElencoStampeEtichette,
  schemaErrore,
  schemaEsitoStampaEtichette,
  schemaFoglioStampa,
  schemaParametriStampaEtichette,
  schemaParametriTenant,
  schemaRichiestaRistampaEtichette,
  schemaRichiestaStampaEtichette,
  type EsitoAdattamento,
  type EtichettaComposta,
  type FormatoStampa,
  type StampaEtichetta,
  type StampaEtichette,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { pubblico as exportPubblico, type AccodaExport } from '../export/rotte.js';
import type { ArchivioFile } from '../file/archivio.js';
import { richiediLetturaRicette } from '../ricette/rotte.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';
import { formatoPerStampa } from './formati.js';
import { etichettaDi, prodottoDaEtichettare, richiediMercato } from './rotte.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

type ParametriStampa = z.infer<typeof schemaParametriStampaEtichette>;

/** Parametri di stampa salvati o richiesti, senza i valori assenti. */
type ParametriEtichetta = Omit<ParametriStampa, 'foglio'>;

/** L'etichetta composta come nel PDF, con l'impaginazione dell'azienda. */
async function etichettaDaStampare(tx: Tx, p: ParametriEtichetta) {
  const stampa: StampaEtichetta = {
    lotto: p.lotto,
    dataProduzione: p.dataProduzione,
    formato: p.formato ?? 'completo',
    codice: p.codice ?? 'nessuno',
    lingua: p.lingua ?? 'it',
    mercato: p.mercato ?? 'ue',
    ...(p.pesoNettoG ? { pesoNettoG: p.pesoNettoG } : {}),
    ...(p.prezzoKg !== null && p.prezzoKg !== undefined ? { prezzoKg: p.prezzoKg } : {}),
  };
  const { anteprima } = await etichettaDi(tx, p.ricettaId, stampa, false);
  if (etichettaVuota(anteprima))
    throw new ErroreApi(
      422,
      'ETICHETTA_VUOTA',
      'Su questo modello non c’è ancora niente da stampare: completa i dati dell’etichetta o scrivi lotto e data di produzione',
    );
  const l = await leggiLayoutEtichetta(tx);
  return {
    e: anteprima,
    opzioni: {
      ordine: ordineCompleto(l?.ordine ?? null),
      scala: scalaValida(l?.scala),
      confezionePiccola: p.confezionePiccola ?? false,
    },
  };
}

/** 422 se il testo non sta nelle misure: `dettagli.blocchi` dice che cosa resterebbe fuori. */
function richiediEntra(esito: EsitoAdattamento | null): void {
  if (esito?.entra) return;
  throw new ErroreApi(
    422,
    'ETICHETTA_NON_ENTRA',
    'L’etichetta non entra in queste misure senza tagliare il testo o scendere sotto il carattere minimo: scegli un formato di stampa più grande o un modello di etichetta con meno indicazioni',
    esito ? { blocchi: esito.blocchi } : undefined,
  );
}

/**
 * PDF singolo: lingua e modello ammessi nel paese di vendita (F-337) e, per i formati che si
 * adattano, testo che sta nelle misure scelte (F-336).
 */
export async function verificaStampaSingola(tx: Tx, p: ParametriEtichetta): Promise<void> {
  richiediMercato({ mercato: p.mercato, lingua: p.lingua, formato: p.formato });
  const formato = p.formato ?? 'completo';
  if (!formatoAdattabile(formato)) return;
  const base = MISURE_FORMATO_ETICHETTA[formato];
  const { e, opzioni } = await etichettaDaStampare(tx, p);
  richiediEntra(
    adattaEtichetta(
      e,
      {
        larghezzaMm: p.larghezzaMm ?? base.larghezzaMm,
        altezzaMm: p.altezzaMm ?? base.altezzaMm,
      },
      opzioni,
    ),
  );
}

/** Il foglio con le misure del formato, dopo i controlli (etichetta che entra, posti saltati). */
function foglio(
  formato: FormatoStampa,
  {
    e,
    opzioni,
  }: { e: EtichettaComposta; opzioni: NonNullable<Parameters<typeof adattaEtichetta>[2]> },
  copie: number,
  salta: number,
): ParametriStampa['foglio'] {
  richiediEntra(etichettaNelPosto(e, formato, opzioni));
  const posti = postiPerPagina(formato);
  const s = formato.tipo === 'rotolo' ? 0 : salta;
  if (s >= posti)
    throw new ErroreApi(422, 'VALIDAZIONE', 'Posti già usati non validi', {
      salta: [`Al massimo ${String(posti - 1)}`],
    });
  return {
    ...schemaFoglioStampa.omit({ copie: true, salta: true }).parse(formato),
    copie,
    salta: s,
  };
}

/** Crea l'esportazione e la riga del registro, con l'audit di entrambe. */
async function registra(
  tx: Tx,
  ctx: ContestoRichiesta,
  archivio: ArchivioFile,
  p: ParametriStampa,
  ristampaDi: string | null,
) {
  const e = await creaExport(tx, {
    tenantId: ctx.tenantId,
    sedeId: null,
    richiestoDa: ctx.userId,
    tipo: 'etichetta_prodotto',
    parametri: p,
  });
  await audit(tx, contestoAudit(ctx), {
    azione: 'export',
    entitaTipo: 'export_job',
    entitaId: e.id,
    dopo: { tipo: e.tipo, stato: 'in_coda' },
  });
  const riga = await creaStampaEtichette(tx, {
    tenantId: ctx.tenantId,
    ricettaId: p.ricettaId,
    formatoId: p.foglio.id,
    exportId: e.id,
    copie: p.foglio.copie,
    salta: p.foglio.salta,
    lotto: p.lotto,
    parametri: p,
    ristampaDi,
    stampataDa: ctx.userId,
  });
  await audit(tx, contestoAudit(ctx), {
    azione: ristampaDi ? 'ristampa' : 'crea',
    entitaTipo: 'stampa_etichetta_prodotto',
    entitaId: riga.id,
    dopo: {
      ricettaId: riga.ricettaId,
      formatoId: riga.formatoId,
      copie: riga.copie,
      salta: riga.salta,
      lotto: riga.lotto,
      exportId: e.id,
      ristampaDi,
    },
  });
  const nomi = await nomiUtenti(tx, [ctx.userId]);
  return {
    stampa: stampaPubblica(riga, p.foglio.nome, nomi.get(ctx.userId) ?? ''),
    export: await exportPubblico(tx, e, archivio, new Date()),
  };
}

function stampaPubblica(r: RigaStampaEtichette, formatoNome: string, operatore: string) {
  const p = schemaParametriStampaEtichette.safeParse(r.parametri);
  return {
    id: r.id,
    ricettaId: r.ricettaId,
    formatoStampa: { id: r.formatoId, nome: formatoNome },
    formato: p.success ? (p.data.formato ?? 'completo') : 'completo',
    copie: r.copie,
    salta: r.salta,
    lotto: r.lotto,
    lingua: p.success ? (p.data.lingua ?? 'it') : 'it',
    mercato: p.success ? (p.data.mercato ?? 'ue') : 'ue',
    ristampaDi: r.ristampaDi,
    exportId: r.exportId,
    operatore,
    stampataIl: r.stampataIl.toISOString(),
  } satisfies StampaEtichette;
}

export function rotteStampeEtichette(
  istanza: FastifyInstance,
  { db, archivio, accodaExport }: { db: Db; archivio: ArchivioFile; accodaExport: AccodaExport },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriRicetta = schemaParametriTenant.extend({ ricettaId: z.uuid() });
  const parametriStampa = parametriRicetta.extend({ stampaId: z.uuid() });

  app.get(
    '/ricette/:ricettaId/etichetta/stampe',
    {
      schema: {
        tags: ['etichette'],
        summary: 'Registro delle stampe delle etichette del prodotto (F-307)',
        security: [{ sessione: [] }],
        params: parametriRicetta,
        response: { 200: schemaElencoStampeEtichette, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        await prodottoDaEtichettare(tx, req.params.ricettaId);
        const righe = await elencoStampeEtichette(tx, req.params.ricettaId);
        const nomi = await nomiUtenti(
          tx,
          righe.map((r) => r.stampa.stampataDa),
        );
        return {
          stampe: righe.map((r) =>
            stampaPubblica(r.stampa, r.formatoNome, nomi.get(r.stampa.stampataDa) ?? ''),
          ),
        };
      });
    },
  );

  app.post(
    '/ricette/:ricettaId/etichetta/stampe',
    {
      schema: {
        tags: ['etichette'],
        summary: 'Stampa le etichette del prodotto su un foglio o un rotolo (PDF dal worker)',
        security: [{ sessione: [] }],
        params: parametriRicetta,
        body: schemaRichiestaStampaEtichette,
        response: { 202: schemaEsitoStampaEtichette, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'export', 'scrittura');
      richiediLetturaRicette(ctx);
      const b = req.body;
      const esito = await withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await prodottoDaEtichettare(tx, req.params.ricettaId);
        const formato = await formatoPerStampa(tx, b.formatoStampaId);
        const p: ParametriEtichetta = {
          ricettaId: r.id,
          lotto: b.lotto ?? null,
          dataProduzione: b.dataProduzione ?? null,
          formato: b.formato,
          pesoNettoG: b.pesoNettoG ?? null,
          prezzoKg: b.prezzoKg ?? null,
          codice: b.codice,
          lingua: b.lingua,
          mercato: b.mercato,
          confezionePiccola: b.confezionePiccola,
        };
        const f = foglio(formato, await etichettaDaStampare(tx, p), b.copie, b.salta);
        return registra(tx, ctx, archivio, { ...p, foglio: f }, null);
      });
      await accodaExport({ tenantId: ctx.tenantId, exportId: esito.export.id });
      return reply.code(202).send(esito);
    },
  );

  app.post(
    '/ricette/:ricettaId/etichetta/stampe/:stampaId/ristampa',
    {
      schema: {
        tags: ['etichette'],
        summary:
          'Ristampa con gli stessi dati dell’etichetta (nuova riga del registro, audit e PDF)',
        security: [{ sessione: [] }],
        params: parametriStampa,
        body: schemaRichiestaRistampaEtichette,
        response: { 202: schemaEsitoStampaEtichette, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'export', 'scrittura');
      richiediLetturaRicette(ctx);
      const b = req.body;
      const esito = await withTenant(db, contestoDb(ctx), async (tx) => {
        await prodottoDaEtichettare(tx, req.params.ricettaId);
        const o = await leggiStampaEtichette(tx, req.params.ricettaId, req.params.stampaId);
        if (!o) throw nonTrovato();
        const prima = schemaParametriStampaEtichette.parse(o.stampa.parametri);
        // Formato scelto, altrimenti quello della stampa originale (422 se disattivato).
        const formato = await formatoPerStampa(tx, b.formatoStampaId ?? o.stampa.formatoId);
        const p: ParametriStampa = {
          ...prima,
          foglio: foglio(formato, await etichettaDaStampare(tx, prima), b.copie, b.salta),
        };
        return registra(tx, ctx, archivio, p, o.stampa.ristampaDi ?? o.stampa.id);
      });
      await accodaExport({ tenantId: ctx.tenantId, exportId: esito.export.id });
      return reply.code(202).send(esito);
    },
  );
}
