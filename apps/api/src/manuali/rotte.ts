/**
 * Manuale HACCP della sede (F-174, docs/06): un documento dell'archivio collegato alla sede, uno
 * solo per sede. Si carica il proprio file (PDF o Word) come nuova versione oppure si prepara il
 * documento per compilarlo da un modello (F-166/F-167); versioni, approvazione con firma e
 * storico restano quelli dell'archivio (F-056/F-058). Permessi `documenti`, tutto nell'audit.
 */
import {
  aggiungiVersione,
  audit,
  creaCategoria,
  creaDocumento,
  elencoCategorie,
  impostaManualeSede,
  leggiDocumento,
  leggiFile,
  leggiManualeSede,
  leggiSede,
  leggiVersioneDocumento,
  modificaDocumento,
  ultimaCompilazioneDelDocumento,
  versioniDocumento,
  withTenant,
  type Db,
  type RigaCategoria,
  type RigaDocumento,
  type Tx,
} from '@haccp/db';
import {
  can,
  CATEGORIA_MANUALE_HACCP,
  schemaErrore,
  schemaManualeCreato,
  schemaManualeSede,
  schemaNuovoManuale,
  schemaParametriSede,
  TITOLO_MANUALE_HACCP,
  type Ispezione,
  type ManualeCreato,
  type ManualeSede,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { categorieVisibili, dettaglioDocumento } from '../documenti/rotte.js';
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

/** Documento del manuale della sede, se esiste ed è visibile a chi chiede. */
async function manualeVisibile(tx: Tx, ctx: ContestoRichiesta, sedeId: string) {
  const m = await leggiManualeSede(tx, sedeId);
  const d = m ? await leggiDocumento(tx, m.documentoId) : null;
  if (!d) return null;
  const categorie = categorieVisibili(ctx, await elencoCategorie(tx));
  return categorie.some((c) => c.id === d.categoriaId) ? { d, categorie } : null;
}

/** F-174: manuale in vigore della sede per la modalità ispezione (solo documenti attivi). */
export async function manualeIspezione(
  tx: Tx,
  ctx: ContestoRichiesta,
  sedeId: string,
): Promise<Ispezione['manuale']> {
  const visibile = await manualeVisibile(tx, ctx, sedeId);
  if (visibile?.d.stato !== 'attivo') return null;
  const { d } = visibile;
  const v = d.versioneCorrenteId ? await leggiVersioneDocumento(tx, d.versioneCorrenteId) : null;
  return {
    documentoId: d.id,
    titolo: d.titolo,
    versione: v
      ? {
          numero: v.numero,
          fileId: v.fileId,
          nomeFile: v.nomeFile,
          approvataIl: v.approvataIl?.toISOString() ?? null,
        }
      : null,
  };
}

/** Categoria dei manuali (per nome); se manca si crea, con approvazione (F-058). */
async function categoriaManuale(tx: Tx, ctx: ContestoRichiesta): Promise<RigaCategoria> {
  const nome = CATEGORIA_MANUALE_HACCP.toLocaleLowerCase('it');
  const esistente = (await elencoCategorie(tx)).find(
    (c) => c.attiva && c.nome.trim().toLocaleLowerCase('it') === nome,
  );
  if (esistente) return esistente;
  const nuova = await creaCategoria(tx, {
    tenantId: ctx.tenantId,
    nome: CATEGORIA_MANUALE_HACCP,
    richiedeApprovazione: true,
    preavvisoScadenzaGiorni: null,
    visibileDipendenti: false,
  });
  await audit(tx, contestoAudit(ctx), {
    azione: 'crea',
    entitaTipo: 'categoria_documento',
    entitaId: nuova.id,
    dopo: { nome: nuova.nome, richiedeApprovazione: true, manualeHaccp: true },
  });
  return nuova;
}

/**
 * Documento del manuale della sede pronto a ricevere una versione: quello collegato se attivo,
 * altrimenti un nuovo documento nella categoria "Manuale HACCP" collegato alla sede (F-174).
 * Usato anche dal manuale di autocontrollo generato (F-210). Creazioni nell'audit log.
 */
export async function documentoManualeSede(
  tx: Tx,
  ctx: ContestoRichiesta,
  sedeId: string,
  titolo?: string,
): Promise<{ d: RigaDocumento; categoria: RigaCategoria | undefined }> {
  const collegamento = await leggiManualeSede(tx, sedeId);
  const attuale = collegamento ? await leggiDocumento(tx, collegamento.documentoId) : null;
  if (attuale?.stato === 'attivo')
    return {
      d: attuale,
      categoria: (await elencoCategorie(tx)).find((c) => c.id === attuale.categoriaId),
    };
  const categoria = await categoriaManuale(tx, ctx);
  const d = await creaDocumento(tx, {
    tenantId: ctx.tenantId,
    sedeId,
    categoriaId: categoria.id,
    titolo: titolo ?? TITOLO_MANUALE_HACCP,
    descrizione: null,
    scadenza: null,
    creatoDa: ctx.userId,
  });
  await audit(tx, contestoAudit(ctx), {
    azione: 'crea',
    entitaTipo: 'documento',
    entitaId: d.id,
    sedeId,
    dopo: { titolo: d.titolo, categoriaId: categoria.id, manualeHaccp: true },
  });
  const riga = await impostaManualeSede(tx, {
    tenantId: ctx.tenantId,
    sedeId,
    documentoId: d.id,
    creatoDa: ctx.userId,
  });
  await audit(tx, contestoAudit(ctx), {
    azione: collegamento ? 'modifica' : 'crea',
    entitaTipo: 'manuale_haccp',
    entitaId: riga.id,
    sedeId,
    prima: collegamento ? { documentoId: collegamento.documentoId } : null,
    dopo: { documentoId: d.id },
  });
  return { d, categoria };
}

export function rotteManuali(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/sedi/:sedeId/manuale-haccp',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Manuale HACCP della sede con le versioni (nessuno se non ancora creato)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaManualeSede, ...errori },
      },
    },
    async (req): Promise<ManualeSede> => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'documenti', 'lettura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const visibile = await manualeVisibile(tx, ctx, sedeId);
        const ultima = visibile ? await ultimaCompilazioneDelDocumento(tx, visibile.d.id) : null;
        return {
          sedeId,
          puoScrivere: can(ctx, 'documenti', 'scrittura', sedeId),
          dettaglio: visibile
            ? await dettaglioDocumento(tx, ctx, visibile.d, visibile.categorie)
            : null,
          modelloId: ultima?.modelloId ?? null,
        };
      });
    },
  );

  // Crea il manuale della sede (se manca o se il precedente è archiviato) e, con `fileId`, ne
  // salva il file come nuova versione: in bozza se la categoria richiede l'approvazione, così
  // quella in vigore resta una sola finché la nuova non è approvata con firma.
  app.post(
    '/sedi/:sedeId/manuale-haccp',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Crea il manuale HACCP della sede o ne carica una nuova versione (PDF o Word)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaNuovoManuale,
        response: { 201: schemaManualeCreato, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      const b = req.body;
      richiedi(ctx, 'documenti', 'scrittura', sedeId);
      const esito = await withTenant(db, contestoDb(ctx), async (tx): Promise<ManualeCreato> => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const { d, categoria } = await documentoManualeSede(tx, ctx, sedeId, b.titolo);
        if (!b.fileId) return { documentoId: d.id, versione: null };

        const conApprovazione = categoria?.richiedeApprovazione ?? false;
        if (conApprovazione && (await versioniDocumento(tx, d.id)).some((v) => v.stato === 'bozza'))
          throw new ErroreApi(
            409,
            'VERSIONE_IN_APPROVAZIONE',
            'C’è già una versione in attesa di approvazione',
          );
        const f = await leggiFile(tx, b.fileId);
        if (f?.stato !== 'caricato' || f.funzionalita !== 'documenti' || f.sedeId !== sedeId)
          throw new ErroreApi(422, 'FILE_NON_VALIDO', 'File non caricato o di un’altra sede');
        const versione = await aggiungiVersione(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          documentoId: d.id,
          fileId: f.id,
          note: b.note ?? null,
          caricataDa: ctx.userId,
          stato: conApprovazione ? 'bozza' : 'approvata',
        });
        if (!conApprovazione)
          await modificaDocumento(tx, d.id, { versioneCorrenteId: versione.id });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'documento_versione',
          entitaId: versione.id,
          sedeId,
          prima: { versioneCorrenteId: d.versioneCorrenteId },
          dopo: {
            documentoId: d.id,
            numero: versione.numero,
            fileId: f.id,
            stato: versione.stato,
            manualeHaccp: true,
          },
        });
        return {
          documentoId: d.id,
          versione: {
            numero: versione.numero,
            stato: versione.stato as 'bozza' | 'approvata' | 'rifiutata',
          },
        };
      });
      return reply.code(201).send(esito);
    },
  );
}
