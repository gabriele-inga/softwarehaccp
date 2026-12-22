/**
 * Archivio documenti (F-055, docs/06): categorie configurabili, documenti aziendali o di sede con
 * il file della prima versione, ricerca e filtri (anche per stato della scadenza). Il download
 * passa dalla rotta dei file (URL firmato + audit). Il Dipendente vede solo le categorie
 * visibili ai dipendenti (docs/08).
 */
import {
  aggiungiVersione,
  audit,
  bloccaChiave,
  creaCategoria,
  creaDocumento,
  elencoCategorie,
  elencoDocumenti,
  esitoVersioneDocumento,
  leggiFirma,
  leggiCategoria,
  leggiDocumento,
  leggiFile,
  leggiFornitore,
  leggiSede,
  leggiVersioneDocumento,
  modificaCategoria,
  modificaDocumento,
  nomiUtenti,
  versioniDocumento,
  withTenant,
  type Db,
  type RigaCategoria,
  type RigaDocumento,
  type RigaVersioneDocumento,
  type Tx,
} from '@haccp/db';
import {
  can,
  dataLocale,
  schemaCategoriaDocumento,
  schemaDatiCategoria,
  schemaDettaglioDocumento,
  schemaDocumento,
  schemaElencoCategorie,
  schemaElencoDocumenti,
  schemaElencoScadenze,
  schemaEsitoVersione,
  schemaFiltriScadenze,
  schemaErrore,
  schemaFiltriDocumenti,
  schemaModificaDocumento,
  schemaNuovaVersioneDocumento,
  schemaNuovoDocumento,
  schemaVersioneDocumento,
  schemaParametriTenant,
  statoScadenza,
  type Documento,
  type Scadenza,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { scadenzeManutenzioni } from '../attrezzature/manutenzioni.js';
import { scadenzeStrumenti } from '../strumenti/rotte.js';
import { scadenzeRiesami } from '../riesame/rotte.js';
import { scadenzeAnalisi } from '../analisi/rotte.js';
import { scadenzeFormazione } from '../formazione/rotte.js';
import { ErroreApi } from '../errori.js';
import { contenutoFirmabile, hashCanonico } from '../firme/servizio.js';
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
const idUsato = () => new ErroreApi(409, 'ID_GIA_USATO', 'Identificativo già usato');
const parametriDocumento = z.object({ tenantId: z.uuid(), documentoId: z.uuid() });
const parametriVersione = z.object({
  tenantId: z.uuid(),
  documentoId: z.uuid(),
  versioneId: z.uuid(),
});
const parametriCategoria = z.object({ tenantId: z.uuid(), categoriaId: z.uuid() });

const categoriaPubblica = (c: RigaCategoria) => ({
  id: c.id,
  nome: c.nome,
  richiedeApprovazione: c.richiedeApprovazione,
  preavvisoScadenzaGiorni: c.preavvisoScadenzaGiorni,
  visibileDipendenti: c.visibileDipendenti,
  attiva: c.attiva,
});

/** Categorie che chi chiede può vedere (il Dipendente solo quelle visibili ai dipendenti). */
export const categorieVisibili = (ctx: ContestoRichiesta, categorie: RigaCategoria[]) =>
  ctx.ruolo === 'dipendente' ? categorie.filter((c) => c.visibileDipendenti) : categorie;

/** Scrittura sulla sede del documento, o aziendale per i documenti senza sede. */
const puoScrivere = (ctx: ContestoRichiesta, sedeId: string | null) =>
  can(ctx, 'documenti', 'scrittura', sedeId);

/** F-057: documenti in scadenza o scaduti visibili a chi chiede, dal più vicino. */
export async function scadenzeVisibili(
  tx: Tx,
  ctx: ContestoRichiesta,
  sede?: string,
  tutte = false,
) {
  const categorie = categorieVisibili(ctx, await elencoCategorie(tx));
  const oggi = dataLocale(new Date());
  const righe = await elencoDocumenti(tx, { sede, soloCategorie: categorie.map((c) => c.id) });
  const scadenze = righe.flatMap((d) => {
    const c = categorie.find((x) => x.id === d.categoriaId);
    const stato = statoScadenza(d.scadenza, c?.preavvisoScadenzaGiorni ?? null, oggi);
    return d.scadenza &&
      (stato === 'in_scadenza' || stato === 'scaduto' || (tutte && stato === 'valido'))
      ? [
          {
            tipo: 'documento' as const,
            id: d.id,
            titolo: d.titolo,
            sedeId: d.sedeId,
            scadenza: d.scadenza,
            stato,
          },
        ]
      : [];
  });
  scadenze.sort((a, b) => (a.scadenza < b.scadenza ? -1 : a.scadenza > b.scadenza ? 1 : 0));
  return scadenze;
}

/** F-148: documenti non scaduti della sede e aziendali che chi chiede può vedere. */
export async function documentiValidi(tx: Tx, ctx: ContestoRichiesta, sede: string) {
  const categorie = categorieVisibili(ctx, await elencoCategorie(tx));
  const oggi = dataLocale(new Date());
  const righe = await elencoDocumenti(tx, { sede, soloCategorie: categorie.map((c) => c.id) });
  return righe
    .filter((d) => d.scadenza === null || d.scadenza >= oggi)
    .map((d) => ({
      id: d.id,
      titolo: d.titolo,
      categoria: categorie.find((c) => c.id === d.categoriaId)?.nome ?? '',
      aziendale: d.sedeId === null,
      scadenza: d.scadenza,
    }));
}

/** Lettura delle attrezzature in almeno una sede (o in quella indicata). */
function puoVedereManutenzioni(ctx: ContestoRichiesta, sede?: string): boolean {
  const sedi = sede ? [sede] : ctx.sedi === '*' ? [undefined] : ctx.sedi;
  return sedi.some(
    (s) => can(ctx, 'manutenzioni', 'lettura', s) || can(ctx, 'config_registri', 'lettura', s),
  );
}

/**
 * F-057/F-157/F-059: scadenze unificate dalla più vicina: documenti (con `documenti` in
 * lettura), piani di manutenzione e strumenti di misura (F-221, per chi vede le attrezzature
 * della sede), attestati, riesami periodici dei piani (F-228) e campionamenti (F-222).
 */
export async function scadenzeUnificate(
  tx: Tx,
  ctx: ContestoRichiesta,
  sede?: string,
  /** F-097: anche quelle non ancora nel preavviso (per il calendario). */
  ancheValide = false,
) {
  const documenti = can(ctx, 'documenti', 'lettura', sede)
    ? await scadenzeVisibili(tx, ctx, sede, ancheValide)
    : [];
  const tutte: Scadenza[] = [
    ...documenti,
    ...(await scadenzeManutenzioni(tx, ctx, sede, ancheValide)),
    // F-221: prossime verifiche degli strumenti di misura.
    ...(await scadenzeStrumenti(tx, ctx, sede, ancheValide)),
    ...(await scadenzeFormazione(tx, ctx, sede, ancheValide)),
    // F-228: prossimo riesame periodico dei piani (con `piano` in lettura).
    ...(await scadenzeRiesami(tx, ctx, sede, ancheValide)),
    // F-222: prossimo campionamento del piano delle analisi (con `piano` o `registri` in lettura).
    ...(await scadenzeAnalisi(tx, ctx, sede, ancheValide)),
  ];
  return tutte.sort((a, b) => (a.scadenza < b.scadenza ? -1 : a.scadenza > b.scadenza ? 1 : 0));
}

export async function pubblici(
  tx: Tx,
  ctx: ContestoRichiesta,
  righe: RigaDocumento[],
  categorie: RigaCategoria[],
): Promise<Documento[]> {
  const oggi = dataLocale(new Date());
  const correnti = new Map<string, RigaVersioneDocumento>();
  for (const d of righe) {
    if (!d.versioneCorrenteId) continue;
    const v = (await versioniDocumento(tx, d.id)).find((x) => x.id === d.versioneCorrenteId);
    if (v) correnti.set(d.id, v);
  }
  const nomi = await nomiUtenti(
    tx,
    [...correnti.values()].map((v) => v.caricataDa),
  );
  // F-232: nome del fornitore dei documenti collegati a un fornitore.
  const fornitori = new Map<string, string>();
  for (const id of new Set(righe.flatMap((d) => (d.fornitoreId ? [d.fornitoreId] : [])))) {
    const f = await leggiFornitore(tx, id);
    if (f) fornitori.set(id, f.ragioneSociale);
  }
  return righe.map((d) => {
    const c = categorie.find((x) => x.id === d.categoriaId);
    const v = correnti.get(d.id);
    return {
      id: d.id,
      sedeId: d.sedeId,
      categoria: { id: d.categoriaId, nome: c?.nome ?? '' },
      titolo: d.titolo,
      descrizione: d.descrizione,
      scadenza: d.scadenza,
      statoScadenza: statoScadenza(d.scadenza, c?.preavvisoScadenzaGiorni ?? null, oggi),
      stato: d.stato as 'attivo' | 'archiviato',
      versioneCorrente: v ? versionePubblica(v, nomi, d.versioneCorrenteId) : null,
      modificabile: puoScrivere(ctx, d.sedeId),
      fornitore: d.fornitoreId
        ? { id: d.fornitoreId, nome: fornitori.get(d.fornitoreId) ?? '' }
        : null,
    };
  });
}

export const versionePubblica = (
  v: RigaVersioneDocumento,
  nomi: Map<string, string>,
  corrente: string | null,
) => ({
  id: v.id,
  numero: v.numero,
  fileId: v.fileId,
  nomeFile: v.nomeFile,
  note: v.note,
  caricataDa: { id: v.caricataDa, nome: nomi.get(v.caricataDa) ?? '' },
  caricataIl: v.caricataIl.toISOString(),
  stato: v.stato as 'bozza' | 'approvata' | 'rifiutata',
  corrente: v.id === corrente,
  approvataDa: v.approvataDa ? { id: v.approvataDa, nome: nomi.get(v.approvataDa) ?? '' } : null,
  approvataIl: v.approvataIl?.toISOString() ?? null,
  notaRifiuto: v.notaRifiuto,
  firmaId: v.firmaId,
});

/** Dettaglio del documento come in `GET /documenti/:id` (riusato dal manuale HACCP, F-174). */
export async function dettaglioDocumento(
  tx: Tx,
  ctx: ContestoRichiesta,
  d: RigaDocumento,
  categorie: RigaCategoria[],
) {
  const [documento] = await pubblici(tx, ctx, [d], categorie);
  if (!documento) throw nonTrovato();
  // Chi non può scrivere vede solo le versioni approvate (non le bozze né le rifiutate).
  const versioni = (await versioniDocumento(tx, d.id)).filter(
    (v) => documento.modificabile || v.stato === 'approvata',
  );
  const nomi = await nomiUtenti(
    tx,
    versioni.flatMap((v) => [v.caricataDa, ...(v.approvataDa ? [v.approvataDa] : [])]),
  );
  return {
    documento,
    versioni: versioni.map((v) => versionePubblica(v, nomi, d.versioneCorrenteId)),
    approvabile: can(ctx, 'documenti', 'approvazione', d.sedeId),
  };
}

export function rotteDocumenti(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  /** Documento visibile a chi chiede (RLS di sede + categorie del Dipendente), altrimenti 404. */
  async function documentoVisibile(tx: Tx, ctx: ContestoRichiesta, id: string) {
    const d = await leggiDocumento(tx, id);
    if (!d) throw nonTrovato();
    richiedi(ctx, 'documenti', 'lettura', d.sedeId);
    const categorie = categorieVisibili(ctx, await elencoCategorie(tx));
    if (!categorie.some((c) => c.id === d.categoriaId)) throw nonTrovato();
    return { d, categorie };
  }

  app.get(
    '/categorie-documento',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Categorie dei documenti',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaElencoCategorie, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'documenti', 'lettura');
      const righe = await withTenant(db, contestoDb(ctx), (tx) => elencoCategorie(tx));
      return { categorie: categorieVisibili(ctx, righe).map(categoriaPubblica) };
    },
  );

  app.post(
    '/categorie-documento',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Nuova categoria (preavviso e approvazione configurabili)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaDatiCategoria,
        response: { 201: schemaCategoriaDocumento, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'documenti', 'gestione');
      const b = req.body;
      const c = await withTenant(db, contestoDb(ctx), async (tx) => {
        const nuova = await creaCategoria(tx, {
          tenantId: ctx.tenantId,
          nome: b.nome,
          richiedeApprovazione: b.richiedeApprovazione ?? false,
          preavvisoScadenzaGiorni: b.preavvisoScadenzaGiorni ?? null,
          visibileDipendenti: b.visibileDipendenti ?? false,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'categoria_documento',
          entitaId: nuova.id,
          dopo: categoriaPubblica(nuova),
        });
        return nuova;
      });
      return reply.code(201).send(categoriaPubblica(c));
    },
  );

  app.patch(
    '/categorie-documento/:categoriaId',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Modifica una categoria',
        security: [{ sessione: [] }],
        params: parametriCategoria,
        body: schemaDatiCategoria.partial(),
        response: { 200: schemaCategoriaDocumento, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'documenti', 'gestione');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiCategoria(tx, req.params.categoriaId);
        if (!prima) throw nonTrovato();
        const dopo = await modificaCategoria(tx, prima.id, req.body);
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'categoria_documento',
          entitaId: prima.id,
          prima: categoriaPubblica(prima),
          dopo: categoriaPubblica(dopo),
        });
        return categoriaPubblica(dopo);
      });
    },
  );

  app.get(
    '/documenti',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Archivio: ricerca per titolo, filtri per categoria, sede e scadenza',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: schemaFiltriDocumenti,
        response: { 200: schemaElencoDocumenti, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const q = req.query;
      richiedi(ctx, 'documenti', 'lettura', q.sede && q.sede !== 'aziendali' ? q.sede : undefined);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const categorie = categorieVisibili(ctx, await elencoCategorie(tx));
        const righe = await elencoDocumenti(tx, {
          q: q.q,
          categoriaId: q.categoria,
          sede: q.sede,
          archiviati: q.archiviati,
          soloCategorie: categorie.map((c) => c.id),
          fornitoreId: q.fornitore,
        });
        const documenti = await pubblici(tx, ctx, righe, categorie);
        return {
          documenti: q.scadenza
            ? documenti.filter((d) => d.statoScadenza === q.scadenza)
            : documenti,
        };
      });
    },
  );

  app.post(
    '/documenti',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Nuovo documento con il file della prima versione',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaNuovoDocumento,
        response: { 201: schemaDocumento, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const b = req.body;
      richiedi(ctx, 'documenti', 'scrittura', b.sedeId);
      const doc = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (b.sedeId && !(await leggiSede(tx, b.sedeId))) throw nonTrovato();
        // F-401: stesso id = stesso invio ripetuto ⇒ il documento già creato, non un doppione.
        if (b.id) {
          await bloccaChiave(tx, `documento:${b.id}`);
          const esistente = await leggiDocumento(tx, b.id);
          if (esistente) {
            if (esistente.creatoDa !== ctx.userId || esistente.sedeId !== b.sedeId) throw idUsato();
            const [gia] = await pubblici(tx, ctx, [esistente], await elencoCategorie(tx));
            if (!gia) throw nonTrovato();
            return gia;
          }
        }
        const categoria = await leggiCategoria(tx, b.categoriaId);
        if (!categoria?.attiva) {
          throw new ErroreApi(422, 'CATEGORIA_NON_VALIDA', 'Categoria non valida');
        }
        const f = await leggiFile(tx, b.fileId);
        if (f?.stato !== 'caricato' || f.funzionalita !== 'documenti' || f.sedeId !== b.sedeId) {
          throw new ErroreApi(422, 'FILE_NON_VALIDO', 'File non caricato o di un’altra sede');
        }
        // F-232: documento di un fornitore dell'anagrafica (scheda tecnica, allergeni…).
        if (b.fornitoreId && !(await leggiFornitore(tx, b.fornitoreId))) {
          throw new ErroreApi(422, 'FORNITORE_NON_VALIDO', 'Fornitore inesistente');
        }
        const nuovo = await creaDocumento(tx, {
          ...(b.id ? { id: b.id } : {}),
          fornitoreId: b.fornitoreId ?? null,
          tenantId: ctx.tenantId,
          sedeId: b.sedeId,
          categoriaId: categoria.id,
          titolo: b.titolo,
          descrizione: b.descrizione ?? null,
          scadenza: b.scadenza ?? null,
          creatoDa: ctx.userId,
        });
        // Se la categoria richiede l'approvazione la prima versione nasce in bozza (F-058).
        const versione = await aggiungiVersione(tx, {
          tenantId: ctx.tenantId,
          sedeId: b.sedeId,
          documentoId: nuovo.id,
          fileId: f.id,
          note: b.note ?? null,
          caricataDa: ctx.userId,
          stato: categoria.richiedeApprovazione ? 'bozza' : 'approvata',
        });
        const finale = categoria.richiedeApprovazione
          ? nuovo
          : ((await modificaDocumento(tx, nuovo.id, { versioneCorrenteId: versione.id })) ?? nuovo);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'documento',
          entitaId: nuovo.id,
          sedeId: b.sedeId,
          dopo: {
            titolo: b.titolo,
            categoriaId: categoria.id,
            scadenza: b.scadenza ?? null,
            versione: versione.numero,
            fileId: f.id,
            statoVersione: versione.stato,
            fornitoreId: b.fornitoreId ?? null,
          },
        });
        const [pubblico] = await pubblici(tx, ctx, [finale], await elencoCategorie(tx));
        if (!pubblico) throw nonTrovato();
        return pubblico;
      });
      return reply.code(201).send(doc);
    },
  );

  app.get(
    '/documenti/:documentoId',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Documento con le versioni',
        security: [{ sessione: [] }],
        params: parametriDocumento,
        response: { 200: schemaDettaglioDocumento, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const { d, categorie } = await documentoVisibile(tx, ctx, req.params.documentoId);
        return dettaglioDocumento(tx, ctx, d, categorie);
      });
    },
  );

  app.patch(
    '/documenti/:documentoId',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Modifica titolo, descrizione, categoria, scadenza o archivia',
        security: [{ sessione: [] }],
        params: parametriDocumento,
        body: schemaModificaDocumento,
        response: { 200: schemaDocumento, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const { d } = await documentoVisibile(tx, ctx, req.params.documentoId);
        richiedi(ctx, 'documenti', 'scrittura', d.sedeId);
        if (b.categoriaId && !(await leggiCategoria(tx, b.categoriaId))?.attiva) {
          throw new ErroreApi(422, 'CATEGORIA_NON_VALIDA', 'Categoria non valida');
        }
        const dopo = await modificaDocumento(tx, d.id, b);
        if (!dopo) throw nonTrovato();
        const campi = Object.keys(b) as (keyof typeof b)[];
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'documento',
          entitaId: d.id,
          sedeId: d.sedeId,
          prima: Object.fromEntries(campi.map((k) => [k, d[k]])),
          dopo: Object.fromEntries(campi.map((k) => [k, dopo[k]])),
        });
        const [pubblico] = await pubblici(tx, ctx, [dopo], await elencoCategorie(tx));
        if (!pubblico) throw nonTrovato();
        return pubblico;
      });
    },
  );

  // F-056: nuova versione. Le precedenti restano consultabili e scaricabili (mai eliminate); se
  // la categoria richiede l'approvazione la versione nasce in bozza e quella in vigore non cambia
  // fino all'approvazione (F-058).
  app.post(
    '/documenti/:documentoId/versioni',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Nuova versione del documento (in bozza se la categoria richiede approvazione)',
        security: [{ sessione: [] }],
        params: parametriDocumento,
        body: schemaNuovaVersioneDocumento,
        response: { 201: schemaVersioneDocumento, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const b = req.body;
      const versione = await withTenant(db, contestoDb(ctx), async (tx) => {
        // F-401: le nuove versioni dello stesso documento passano una alla volta.
        await bloccaChiave(tx, `documento:${req.params.documentoId}`);
        const { d, categorie } = await documentoVisibile(tx, ctx, req.params.documentoId);
        richiedi(ctx, 'documenti', 'scrittura', d.sedeId);
        // F-401: stesso id = stesso invio ripetuto ⇒ la versione già creata.
        if (b.id) {
          const gia = await leggiVersioneDocumento(tx, b.id);
          if (gia) {
            if (gia.documentoId !== d.id || gia.caricataDa !== ctx.userId) throw idUsato();
            return versionePubblica(
              gia,
              await nomiUtenti(tx, [gia.caricataDa]),
              d.versioneCorrenteId,
            );
          }
        }
        if (d.stato !== 'attivo') {
          throw new ErroreApi(422, 'DOCUMENTO_ARCHIVIATO', 'Il documento è archiviato');
        }
        const categoria = categorie.find((c) => c.id === d.categoriaId);
        const conApprovazione = categoria?.richiedeApprovazione ?? false;
        const esistenti = await versioniDocumento(tx, d.id);
        // F-401: chi salva non ha visto l'ultima versione (salvata da un'altra scheda o persona).
        if (b.dopoVersioneId !== undefined && (esistenti[0]?.id ?? null) !== b.dopoVersioneId) {
          throw new ErroreApi(
            409,
            'VERSIONE_CAMBIATA',
            'Nel frattempo è stata salvata un’altra versione del documento: ricarica la pagina.',
          );
        }
        if (conApprovazione && esistenti.some((v) => v.stato === 'bozza')) {
          throw new ErroreApi(
            409,
            'VERSIONE_IN_APPROVAZIONE',
            'C’è già una versione in attesa di approvazione',
          );
        }
        const f = await leggiFile(tx, b.fileId);
        if (f?.stato !== 'caricato' || f.funzionalita !== 'documenti' || f.sedeId !== d.sedeId) {
          throw new ErroreApi(422, 'FILE_NON_VALIDO', 'File non caricato o di un’altra sede');
        }
        const nuova = await aggiungiVersione(tx, {
          ...(b.id ? { id: b.id } : {}),
          tenantId: ctx.tenantId,
          sedeId: d.sedeId,
          documentoId: d.id,
          fileId: f.id,
          note: b.note ?? null,
          caricataDa: ctx.userId,
          stato: conApprovazione ? 'bozza' : 'approvata',
        });
        const campi = {
          ...(conApprovazione ? {} : { versioneCorrenteId: nuova.id }),
          ...(b.scadenza !== undefined ? { scadenza: b.scadenza } : {}),
        };
        const dopo =
          Object.keys(campi).length > 0 ? ((await modificaDocumento(tx, d.id, campi)) ?? d) : d;
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'documento_versione',
          entitaId: nuova.id,
          sedeId: d.sedeId,
          prima: { versioneCorrenteId: d.versioneCorrenteId, scadenza: d.scadenza },
          dopo: {
            documentoId: d.id,
            numero: nuova.numero,
            fileId: f.id,
            stato: nuova.stato,
            versioneCorrenteId: dopo.versioneCorrenteId,
            scadenza: dopo.scadenza,
          },
        });
        const [conNome] = (await versioniDocumento(tx, d.id)).filter((v) => v.id === nuova.id);
        if (!conNome) throw nonTrovato();
        return versionePubblica(
          conNome,
          await nomiUtenti(tx, [ctx.userId]),
          dopo.versioneCorrenteId,
        );
      });
      return reply.code(201).send(versione);
    },
  );

  // F-058: approvazione o rifiuto di una bozza con la firma elettronica semplice di chi decide
  // (flag A sui documenti). L'approvazione rende la versione quella in vigore.
  app.post(
    '/documenti/:documentoId/versioni/:versioneId/esito',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Approva o rifiuta (con nota) una versione in bozza, con la propria firma',
        security: [{ sessione: [] }],
        params: parametriVersione,
        body: schemaEsitoVersione,
        response: { 200: schemaVersioneDocumento, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { esito, firmaId, nota } = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const { d } = await documentoVisibile(tx, ctx, req.params.documentoId);
        const v = await leggiVersioneDocumento(tx, req.params.versioneId);
        if (v?.documentoId !== d.id) throw nonTrovato();
        richiedi(ctx, 'documenti', 'approvazione', d.sedeId);
        if (v.stato !== 'bozza') {
          throw new ErroreApi(422, 'VERSIONE_NON_IN_BOZZA', 'La versione non è in attesa');
        }
        const azione = esito === 'approvata' ? 'approva' : 'rifiuta';
        const f = await leggiFirma(tx, firmaId);
        const contenuto = await contenutoFirmabile(tx, 'documento_versione', v.id);
        if (
          !f ||
          f.entitaTipo !== 'documento_versione' ||
          f.entitaId !== v.id ||
          f.azione !== azione ||
          f.utenteId !== ctx.userId ||
          !contenuto ||
          f.hashContenuto !== hashCanonico(contenuto.contenuto)
        ) {
          throw new ErroreApi(422, 'FIRMA_OBBLIGATORIA', 'Serve la tua firma sulla versione');
        }
        const dopo = await esitoVersioneDocumento(tx, v.id, {
          stato: esito,
          approvataDa: ctx.userId,
          approvataIl: new Date(),
          notaRifiuto: esito === 'rifiutata' ? (nota?.trim() ?? null) : null,
          firmaId: f.id,
        });
        if (!dopo) {
          throw new ErroreApi(422, 'VERSIONE_NON_IN_BOZZA', 'La versione non è in attesa');
        }
        const documentoDopo =
          esito === 'approvata'
            ? ((await modificaDocumento(tx, d.id, { versioneCorrenteId: v.id })) ?? d)
            : d;
        await audit(tx, contestoAudit(ctx), {
          azione: esito === 'approvata' ? 'approva' : 'rifiuta',
          entitaTipo: 'documento_versione',
          entitaId: v.id,
          sedeId: d.sedeId,
          prima: { stato: v.stato, versioneCorrenteId: d.versioneCorrenteId },
          dopo: {
            documentoId: d.id,
            numero: v.numero,
            stato: esito,
            versioneCorrenteId: documentoDopo.versioneCorrenteId,
            firmaId: f.id,
            nota: esito === 'rifiutata' ? (nota?.trim() ?? null) : null,
          },
        });
        const nomi = await nomiUtenti(tx, [v.caricataDa, ctx.userId]);
        return versionePubblica(
          { ...v, ...dopo, nomeFile: v.nomeFile },
          nomi,
          documentoDopo.versioneCorrenteId,
        );
      });
    },
  );

  // F-057: scadenze unificate (per ora i documenti attivi con versione in vigore o in bozza),
  // solo quelle in scadenza o scadute, dalla più vicina.
  app.get(
    '/scadenze',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Scadenze in arrivo o passate (documenti, manutenzioni, formazione)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: schemaFiltriScadenze,
        response: { 200: schemaElencoScadenze, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sede } = req.query;
      const documenti = can(ctx, 'documenti', 'lettura', sede);
      const manutenzioni = puoVedereManutenzioni(ctx, sede);
      const formazione = can(ctx, 'formazione', 'lettura', sede);
      if (!documenti && !manutenzioni && !formazione) richiedi(ctx, 'documenti', 'lettura', sede);
      return withTenant(db, contestoDb(ctx), async (tx) => ({
        scadenze: await scadenzeUnificate(tx, ctx, sede),
      }));
    },
  );
}
