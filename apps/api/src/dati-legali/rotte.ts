/**
 * Dati del titolare, SCIA e visura camerale (F-171, docs/06 "Dati legali, SCIA e visura").
 * Azienda: titolare o legale rappresentante, sede legale, REA, Camera di commercio, PEC e
 * visura; sede: SCIA/notifica sanitaria ed eventuale riconoscimento con la ricevuta. Tutto
 * facoltativo. Lettura con `anagrafica` in lettura, modifica con `anagrafica` in scrittura
 * (Admin e Consulente di default); gli allegati stanno nell'archivio documenti e richiedono
 * anche `documenti` in scrittura. Ogni modifica nell'audit: i valori dei dati personali del
 * titolare non vi sono copiati (solo i nomi dei campi), così la cancellazione è effettiva.
 */
import {
  aggiungiVersione,
  audit,
  creaCategoria,
  creaDocumento,
  elencoCategorie,
  leggiAzienda,
  leggiDatiLegali,
  leggiDocumento,
  leggiFile,
  leggiSciaSede,
  leggiSede,
  leggiVersioneDocumento,
  modificaDocumento,
  salvaDatiLegali,
  salvaSciaSede,
  withTenant,
  type Db,
  type RigaCategoria,
  type RigaDatiLegali,
  type RigaSciaSede,
  type Tx,
} from '@haccp/db';
import {
  CAMPI_DATI_LEGALI,
  CAMPI_SCIA,
  CAMPI_TITOLARE,
  can,
  CATEGORIA_SCIA,
  CATEGORIA_VISURA,
  schemaDatiLegali,
  schemaErrore,
  schemaExportTitolare,
  schemaModificaDatiLegali,
  schemaModificaScia,
  schemaNuovoAllegatoLegale,
  schemaParametriSede,
  schemaParametriTenant,
  schemaSciaSede,
  TITOLO_RICEVUTA_SCIA,
  TITOLO_VISURA,
  type AllegatoLegale,
  type AnagraficaIspezione,
  type CampiDatiLegali,
  type CampiScia,
  type DatiLegali,
  type ExportTitolare,
  type SciaSede,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { categorieVisibili } from '../documenti/rotte.js';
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
const PERSONALI = new Set<string>(CAMPI_TITOLARE);

const campiDatiLegali = (r: RigaDatiLegali | null): CampiDatiLegali =>
  Object.fromEntries(CAMPI_DATI_LEGALI.map((c) => [c, r?.[c] ?? null])) as CampiDatiLegali;
const campiScia = (r: RigaSciaSede | null): CampiScia =>
  Object.fromEntries(CAMPI_SCIA.map((c) => [c, r?.[c] ?? null])) as CampiScia;

/**
 * Voce di audit di una modifica: valori prima/dopo dei campi dell'impresa cambiati; per i dati
 * personali del titolare solo l'elenco dei campi cambiati (`titolareModificato`).
 */
function vociAudit(prima: Record<string, string | null>, dopo: Record<string, string | null>) {
  const cambiati = Object.keys(dopo).filter((k) => (prima[k] ?? null) !== (dopo[k] ?? null));
  const p: Record<string, unknown> = {};
  const d: Record<string, unknown> = {};
  const personali = cambiati.filter((k) => PERSONALI.has(k));
  for (const k of cambiati.filter((x) => !PERSONALI.has(x))) {
    p[k] = prima[k] ?? null;
    d[k] = dopo[k] ?? null;
  }
  if (personali.length > 0) d['titolareModificato'] = personali;
  return { cambiati: cambiati.length, prima: p, dopo: d };
}

/** Allegato visibile a chi chiede (documento attivo, categoria e sede leggibili), o `null`. */
async function allegatoVisibile(
  tx: Tx,
  ctx: ContestoRichiesta,
  documentoId: string | null,
  dataDocumento: string | null,
): Promise<AllegatoLegale | null> {
  if (!documentoId) return null;
  const d = await leggiDocumento(tx, documentoId);
  if (d?.stato !== 'attivo' || !can(ctx, 'documenti', 'lettura', d.sedeId)) return null;
  if (!categorieVisibili(ctx, await elencoCategorie(tx)).some((c) => c.id === d.categoriaId))
    return null;
  const v = d.versioneCorrenteId ? await leggiVersioneDocumento(tx, d.versioneCorrenteId) : null;
  return {
    documentoId: d.id,
    titolo: d.titolo,
    dataDocumento,
    versione: v ? { numero: v.numero, fileId: v.fileId, nomeFile: v.nomeFile } : null,
  };
}

/** Categoria dell'archivio per nome; se manca si crea (senza approvazione, non per i dipendenti). */
async function categoria(tx: Tx, ctx: ContestoRichiesta, nome: string): Promise<RigaCategoria> {
  const chiave = nome.toLocaleLowerCase('it');
  const esistente = (await elencoCategorie(tx)).find(
    (c) => c.attiva && c.nome.trim().toLocaleLowerCase('it') === chiave,
  );
  if (esistente) return esistente;
  const nuova = await creaCategoria(tx, {
    tenantId: ctx.tenantId,
    nome,
    richiedeApprovazione: false,
    preavvisoScadenzaGiorni: null,
    visibileDipendenti: false,
  });
  await audit(tx, contestoAudit(ctx), {
    azione: 'crea',
    entitaTipo: 'categoria_documento',
    entitaId: nuova.id,
    dopo: { nome: nuova.nome, richiedeApprovazione: false },
  });
  return nuova;
}

/**
 * Salva il file come nuova versione del documento dell'allegato (creato se manca o archiviato)
 * e restituisce l'id del documento. Se la categoria richiede l'approvazione la versione resta
 * in bozza fino all'approvazione nell'archivio (F-058).
 */
async function allega(
  tx: Tx,
  ctx: ContestoRichiesta,
  o: {
    sedeId: string | null;
    nomeCategoria: string;
    titolo: string;
    documentoIdAttuale: string | null;
    fileId: string;
  },
): Promise<string> {
  const f = await leggiFile(tx, o.fileId);
  if (f?.stato !== 'caricato' || f.funzionalita !== 'documenti' || f.sedeId !== o.sedeId)
    throw new ErroreApi(422, 'FILE_NON_VALIDO', 'File non caricato o di un’altra sede');
  const attuale = o.documentoIdAttuale ? await leggiDocumento(tx, o.documentoIdAttuale) : null;
  let d = attuale?.stato === 'attivo' ? attuale : null;
  const categorie = await elencoCategorie(tx);
  let cat = d ? categorie.find((c) => c.id === d?.categoriaId) : undefined;
  if (!d) {
    cat = await categoria(tx, ctx, o.nomeCategoria);
    d = await creaDocumento(tx, {
      tenantId: ctx.tenantId,
      sedeId: o.sedeId,
      categoriaId: cat.id,
      titolo: o.titolo,
      descrizione: null,
      scadenza: null,
      creatoDa: ctx.userId,
    });
    await audit(tx, contestoAudit(ctx), {
      azione: 'crea',
      entitaTipo: 'documento',
      entitaId: d.id,
      sedeId: o.sedeId,
      dopo: { titolo: d.titolo, categoriaId: cat.id },
    });
  }
  const conApprovazione = cat?.richiedeApprovazione ?? false;
  const versione = await aggiungiVersione(tx, {
    tenantId: ctx.tenantId,
    sedeId: o.sedeId,
    documentoId: d.id,
    fileId: f.id,
    note: null,
    caricataDa: ctx.userId,
    stato: conApprovazione ? 'bozza' : 'approvata',
  });
  if (!conApprovazione) await modificaDocumento(tx, d.id, { versioneCorrenteId: versione.id });
  await audit(tx, contestoAudit(ctx), {
    azione: 'crea',
    entitaTipo: 'documento_versione',
    entitaId: versione.id,
    sedeId: o.sedeId,
    prima: { versioneCorrenteId: d.versioneCorrenteId },
    dopo: { documentoId: d.id, numero: versione.numero, fileId: f.id, stato: versione.stato },
  });
  return d.id;
}

async function vistaDatiLegali(tx: Tx, ctx: ContestoRichiesta): Promise<DatiLegali> {
  const r = await leggiDatiLegali(tx);
  const puoModificare = can(ctx, 'anagrafica', 'scrittura');
  return {
    puoModificare,
    puoAllegare: puoModificare && can(ctx, 'documenti', 'scrittura', null),
    campi: campiDatiLegali(r),
    visura: await allegatoVisibile(tx, ctx, r?.visuraDocumentoId ?? null, r?.visuraData ?? null),
    aggiornatoIl: r?.aggiornatoIl.toISOString() ?? null,
  };
}

async function vistaScia(tx: Tx, ctx: ContestoRichiesta, sedeId: string): Promise<SciaSede> {
  const r = await leggiSciaSede(tx, sedeId);
  const puoModificare = can(ctx, 'anagrafica', 'scrittura', sedeId);
  return {
    sedeId,
    puoModificare,
    puoAllegare: puoModificare && can(ctx, 'documenti', 'scrittura', sedeId),
    campi: campiScia(r),
    ricevuta: await allegatoVisibile(
      tx,
      ctx,
      r?.ricevutaDocumentoId ?? null,
      r?.ricevutaData ?? null,
    ),
    aggiornatoIl: r?.aggiornatoIl.toISOString() ?? null,
  };
}

/** F-171: anagrafica, titolare, SCIA e allegati per la modalità ispezione della sede. */
export async function anagraficaIspezione(
  tx: Tx,
  ctx: ContestoRichiesta,
  sedeId: string,
): Promise<AnagraficaIspezione | null> {
  const azienda = await leggiAzienda(tx, ctx.tenantId);
  if (!azienda) return null;
  const legali = await leggiDatiLegali(tx);
  const scia = await leggiSciaSede(tx, sedeId);
  return {
    ragioneSociale: azienda.ragioneSociale,
    piva: azienda.piva,
    codiceFiscale: azienda.codiceFiscale,
    azienda: legali ? campiDatiLegali(legali) : null,
    visura: await allegatoVisibile(
      tx,
      ctx,
      legali?.visuraDocumentoId ?? null,
      legali?.visuraData ?? null,
    ),
    scia: scia ? campiScia(scia) : null,
    ricevuta: await allegatoVisibile(
      tx,
      ctx,
      scia?.ricevutaDocumentoId ?? null,
      scia?.ricevutaData ?? null,
    ),
  };
}

export function rotteDatiLegali(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/azienda/dati-legali',
    {
      schema: {
        tags: ['azienda'],
        summary: 'Titolare, sede legale, REA, PEC e visura camerale dell’azienda',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaDatiLegali, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'lettura');
      return withTenant(db, contestoDb(ctx), (tx) => vistaDatiLegali(tx, ctx));
    },
  );

  app.patch(
    '/azienda/dati-legali',
    {
      schema: {
        tags: ['azienda'],
        summary:
          'Modifica titolare, sede legale, REA, Camera di commercio e PEC (tutti facoltativi)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaModificaDatiLegali,
        response: { 200: schemaDatiLegali, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      const campi = Object.fromEntries(
        Object.entries(req.body).filter(([, v]) => v !== undefined),
      ) as Partial<CampiDatiLegali>;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiDatiLegali(tx);
        const voce = vociAudit(campiDatiLegali(prima), { ...campiDatiLegali(prima), ...campi });
        if (voce.cambiati > 0) {
          const r = await salvaDatiLegali(tx, {
            tenantId: ctx.tenantId,
            utenteId: ctx.userId,
            campi,
          });
          await audit(tx, contestoAudit(ctx), {
            azione: prima ? 'modifica' : 'crea',
            entitaTipo: 'dati_legali_azienda',
            entitaId: r.id,
            prima: voce.prima,
            dopo: voce.dopo,
          });
        }
        return vistaDatiLegali(tx, ctx);
      });
    },
  );

  // Diritto alla cancellazione (docs/10): svuota i dati personali del titolare.
  app.delete(
    '/azienda/dati-legali/titolare',
    {
      schema: {
        tags: ['azienda'],
        summary: 'Cancella i dati personali del titolare o legale rappresentante',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaDatiLegali, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiDatiLegali(tx);
        const presenti = CAMPI_TITOLARE.filter((c) => prima?.[c] != null);
        if (prima && presenti.length > 0) {
          await salvaDatiLegali(tx, {
            tenantId: ctx.tenantId,
            utenteId: ctx.userId,
            campi: Object.fromEntries(CAMPI_TITOLARE.map((c) => [c, null])),
          });
          await audit(tx, contestoAudit(ctx), {
            azione: 'cancellazione_dati_personali',
            entitaTipo: 'dati_legali_azienda',
            entitaId: prima.id,
            dopo: { titolareCancellato: presenti },
          });
        }
        return vistaDatiLegali(tx, ctx);
      });
    },
  );

  // Diritto di accesso / portabilità (docs/10): i dati del titolare in JSON.
  app.get(
    '/azienda/dati-legali/titolare/export',
    {
      schema: {
        tags: ['azienda'],
        summary: 'Dati personali del titolare in JSON (diritto di accesso)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaExportTitolare, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      const esito = await withTenant(db, contestoDb(ctx), async (tx): Promise<ExportTitolare> => {
        const azienda = await leggiAzienda(tx, ctx.tenantId);
        if (!azienda) throw nonTrovato();
        const r = await leggiDatiLegali(tx);
        await audit(tx, contestoAudit(ctx), {
          azione: 'export_dati_personali',
          entitaTipo: 'dati_legali_azienda',
          entitaId: r?.id ?? null,
          dopo: { titolare: true },
        });
        return {
          generatoIl: new Date().toISOString(),
          ragioneSociale: azienda.ragioneSociale,
          titolare: Object.fromEntries(
            CAMPI_TITOLARE.map((c) => [c, r?.[c] ?? null]),
          ) as ExportTitolare['titolare'],
          aggiornatoIl: r?.aggiornatoIl.toISOString() ?? null,
        };
      });
      void reply.header(
        'content-disposition',
        `attachment; filename="dati-titolare-${esito.generatoIl.slice(0, 10)}.json"`,
      );
      return esito;
    },
  );

  app.post(
    '/azienda/dati-legali/visura',
    {
      schema: {
        tags: ['azienda'],
        summary: 'Allega la visura camerale (nuova versione nell’archivio documenti) con la data',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaNuovoAllegatoLegale,
        response: { 200: schemaDatiLegali, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      richiedi(ctx, 'documenti', 'scrittura', null);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiDatiLegali(tx);
        const documentoId = await allega(tx, ctx, {
          sedeId: null,
          nomeCategoria: CATEGORIA_VISURA,
          titolo: TITOLO_VISURA,
          documentoIdAttuale: prima?.visuraDocumentoId ?? null,
          fileId: req.body.fileId,
        });
        const dataDocumento = req.body.dataDocumento ?? null;
        const r = await salvaDatiLegali(tx, {
          tenantId: ctx.tenantId,
          utenteId: ctx.userId,
          campi: { visuraDocumentoId: documentoId, visuraData: dataDocumento },
        });
        await audit(tx, contestoAudit(ctx), {
          azione: prima ? 'modifica' : 'crea',
          entitaTipo: 'dati_legali_azienda',
          entitaId: r.id,
          prima: {
            visuraDocumentoId: prima?.visuraDocumentoId ?? null,
            visuraData: prima?.visuraData ?? null,
          },
          dopo: { visuraDocumentoId: documentoId, visuraData: dataDocumento },
        });
        return vistaDatiLegali(tx, ctx);
      });
    },
  );

  app.get(
    '/sedi/:sedeId/scia',
    {
      schema: {
        tags: ['sedi'],
        summary: 'SCIA/notifica sanitaria della sede, riconoscimento e ricevuta',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaSciaSede, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'anagrafica', 'lettura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        return vistaScia(tx, ctx, sedeId);
      });
    },
  );

  app.patch(
    '/sedi/:sedeId/scia',
    {
      schema: {
        tags: ['sedi'],
        summary: 'Modifica i dati della SCIA e del riconoscimento (tutti facoltativi)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaModificaScia,
        response: { 200: schemaSciaSede, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'anagrafica', 'scrittura', sedeId);
      const campi = Object.fromEntries(
        Object.entries(req.body).filter(([, v]) => v !== undefined),
      ) as Partial<CampiScia>;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const prima = await leggiSciaSede(tx, sedeId);
        const voce = vociAudit(campiScia(prima), { ...campiScia(prima), ...campi });
        if (voce.cambiati > 0) {
          const r = await salvaSciaSede(tx, {
            tenantId: ctx.tenantId,
            sedeId,
            utenteId: ctx.userId,
            campi,
          });
          await audit(tx, contestoAudit(ctx), {
            azione: prima ? 'modifica' : 'crea',
            entitaTipo: 'scia_sede',
            entitaId: r.id,
            sedeId,
            prima: voce.prima,
            dopo: voce.dopo,
          });
        }
        return vistaScia(tx, ctx, sedeId);
      });
    },
  );

  app.post(
    '/sedi/:sedeId/scia/ricevuta',
    {
      schema: {
        tags: ['sedi'],
        summary:
          'Allega la ricevuta della SCIA (nuova versione nell’archivio documenti) con la data',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaNuovoAllegatoLegale,
        response: { 200: schemaSciaSede, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'anagrafica', 'scrittura', sedeId);
      richiedi(ctx, 'documenti', 'scrittura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const prima = await leggiSciaSede(tx, sedeId);
        const documentoId = await allega(tx, ctx, {
          sedeId,
          nomeCategoria: CATEGORIA_SCIA,
          titolo: TITOLO_RICEVUTA_SCIA,
          documentoIdAttuale: prima?.ricevutaDocumentoId ?? null,
          fileId: req.body.fileId,
        });
        const dataDocumento = req.body.dataDocumento ?? null;
        const r = await salvaSciaSede(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          utenteId: ctx.userId,
          campi: { ricevutaDocumentoId: documentoId, ricevutaData: dataDocumento },
        });
        await audit(tx, contestoAudit(ctx), {
          azione: prima ? 'modifica' : 'crea',
          entitaTipo: 'scia_sede',
          entitaId: r.id,
          sedeId,
          prima: {
            ricevutaDocumentoId: prima?.ricevutaDocumentoId ?? null,
            ricevutaData: prima?.ricevutaData ?? null,
          },
          dopo: { ricevutaDocumentoId: documentoId, ricevutaData: dataDocumento },
        });
        return vistaScia(tx, ctx, sedeId);
      });
    },
  );
}
