/**
 * F-238: testo scritto nel software di un documento dell'archivio (docs/06). Il contenuto è JSON
 * a blocchi validato (mai HTML). Il browser genera il file Word dal contenuto e lo salva come
 * nuova versione con la rotta di F-056; poi registra qui il contenuto di quella versione. La
 * bozza si salva in automatico (senza audit: non è ancora un documento). Permessi `documenti`,
 * con le stesse regole di visibilità delle categorie dell'archivio. F-251: le immagini del testo
 * passano anche dall'api (`/testi/immagini/:fileId`), così il file Word le include anche quando lo
 * storage non consente la lettura dal browser (CORS).
 */
import {
  audit,
  elencoCategorie,
  leggiDocumento,
  leggiFile,
  leggiTestoDocumento,
  salvaBozzaTesto,
  salvaTestoDocumento,
  versioneDelDocumento,
  withTenant,
  type Db,
  type Tx,
} from '@haccp/db';
import {
  can,
  fileDelContenuto,
  schemaParametriFile,
  schemaBozzaTesto,
  schemaContenutoTesto,
  schemaErrore,
  schemaSalvaTesto,
  schemaTestoDocumento,
  type ContenutoTesto,
  type TestoDocumento,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { categorieVisibili } from '../documenti/rotte.js';
import { ErroreApi } from '../errori.js';
import type { ArchivioFile } from '../file/archivio.js';
import type { ArchivioLocale } from '../file/archivio-locale.js';
import { verificaAnteprimaConsentita } from '../file/rotte.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };
const parametri = z.object({ tenantId: z.uuid(), documentoId: z.uuid() });
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

async function documentoVisibile(tx: Tx, ctx: ContestoRichiesta, id: string) {
  const d = await leggiDocumento(tx, id);
  if (!d) throw nonTrovato();
  richiedi(ctx, 'documenti', 'lettura', d.sedeId);
  const categorie = categorieVisibili(ctx, await elencoCategorie(tx));
  if (!categorie.some((c) => c.id === d.categoriaId)) throw nonTrovato();
  return d;
}

/** Le immagini devono essere file caricati dei documenti, della stessa sede del documento. */
async function verificaImmagini(tx: Tx, c: ContenutoTesto, sedeId: string | null) {
  for (const id of fileDelContenuto(c)) {
    const f = await leggiFile(tx, id);
    if (
      f?.stato !== 'caricato' ||
      f.funzionalita !== 'documenti' ||
      f.sedeId !== sedeId ||
      !f.mime.startsWith('image/')
    ) {
      throw new ErroreApi(422, 'FILE_NON_VALIDO', 'Immagine non caricata o di un’altra sede');
    }
  }
}

const pubblico = (
  r: NonNullable<Awaited<ReturnType<typeof leggiTestoDocumento>>>,
): TestoDocumento => ({
  documentoId: r.documentoId,
  contenuto: schemaContenutoTesto.parse(r.contenuto),
  bozza: r.bozza === null ? null : schemaContenutoTesto.parse(r.bozza),
  bozzaIl: r.bozzaIl?.toISOString() ?? null,
  versioneId: r.versioneId,
  aggiornatoIl: r.aggiornatoIl.toISOString(),
});

export function rotteTestiDocumento(
  istanza: FastifyInstance,
  { db, archivio }: { db: Db; archivio: ArchivioFile | ArchivioLocale },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  // F-251: contenuto di un'immagine dei documenti, letto dall'api (stessa origine del software).
  // Stesse regole dello scaricamento per l'anteprima (F-237): `documenti` in lettura sulla sede
  // del file, file verificato dall'antivirus, evento `anteprima` nell'audit. Solo immagini.
  app.get(
    '/testi/immagini/:fileId',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Immagine di un documento scritto nel software (per il file Word)',
        security: [{ sessione: [] }],
        params: schemaParametriFile,
        response: { 200: z.any(), ...errori, 409: schemaErrore },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const f = await withTenant(db, contestoDb(ctx), (tx) => leggiFile(tx, req.params.fileId));
      if (f?.stato !== 'caricato' || f.funzionalita !== 'documenti' || !f.mime.startsWith('image/'))
        throw nonTrovato();
      richiedi(ctx, 'documenti', 'lettura', f.sedeId ?? undefined);
      verificaAnteprimaConsentita(f);
      const dati = await archivio.leggi(f.chiaveStorage, f.dimensione);
      if (dati?.length !== f.dimensione) throw nonTrovato();
      await withTenant(db, contestoDb(ctx), (tx) =>
        audit(tx, contestoAudit(ctx), {
          azione: 'anteprima',
          entitaTipo: 'file',
          entitaId: f.id,
          sedeId: f.sedeId,
        }),
      );
      return reply
        .header('content-type', f.mime)
        .header('content-disposition', 'inline')
        .header('cache-control', 'private, no-store')
        .send(dati);
    },
  );

  app.get(
    '/documenti/:documentoId/testo',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Testo scritto nel software di un documento (con la bozza)',
        security: [{ sessione: [] }],
        params: parametri,
        response: { 200: schemaTestoDocumento, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const d = await documentoVisibile(tx, ctx, req.params.documentoId);
        const r = await leggiTestoDocumento(tx, d.id);
        if (!r) throw nonTrovato();
        const t = pubblico(r);
        if (can(ctx, 'documenti', 'scrittura', d.sedeId)) return t;
        // La bozza è di chi scrive. Chi ha solo la lettura vede il testo solo se è quello della
        // versione in vigore (F-211): una versione in attesa di approvazione o rifiutata no (F-058).
        if (r.versioneId !== d.versioneCorrenteId) throw nonTrovato();
        return { ...t, bozza: null, bozzaIl: null };
      });
    },
  );

  app.put(
    '/documenti/:documentoId/testo/bozza',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Salvataggio automatico della bozza del testo',
        security: [{ sessione: [] }],
        params: parametri,
        body: schemaBozzaTesto,
        response: { 200: schemaTestoDocumento, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const d = await documentoVisibile(tx, ctx, req.params.documentoId);
        richiedi(ctx, 'documenti', 'scrittura', d.sedeId);
        if (d.stato !== 'attivo') {
          throw new ErroreApi(422, 'DOCUMENTO_ARCHIVIATO', 'Il documento è archiviato');
        }
        await verificaImmagini(tx, req.body.contenuto, d.sedeId);
        return pubblico(
          await salvaBozzaTesto(tx, {
            tenantId: ctx.tenantId,
            sedeId: d.sedeId,
            documentoId: d.id,
            bozza: req.body.contenuto,
            utenteId: ctx.userId,
          }),
        );
      });
    },
  );

  app.put(
    '/documenti/:documentoId/testo',
    {
      schema: {
        tags: ['documenti'],
        summary: 'Contenuto della versione appena salvata (file Word generato dal testo)',
        security: [{ sessione: [] }],
        params: parametri,
        body: schemaSalvaTesto,
        response: { 200: schemaTestoDocumento, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const d = await documentoVisibile(tx, ctx, req.params.documentoId);
        richiedi(ctx, 'documenti', 'scrittura', d.sedeId);
        const v = await versioneDelDocumento(tx, d.id, b.versioneId);
        if (!v) throw new ErroreApi(422, 'VERSIONE_NON_VALIDA', 'Versione di un altro documento');
        // Solo la versione appena caricata da chi salva il testo.
        if (v.caricataDa !== ctx.userId) {
          throw new ErroreApi(422, 'VERSIONE_NON_VALIDA', 'Versione caricata da un’altra persona');
        }
        await verificaImmagini(tx, b.contenuto, d.sedeId);
        const prima = await leggiTestoDocumento(tx, d.id);
        const r = await salvaTestoDocumento(tx, {
          tenantId: ctx.tenantId,
          sedeId: d.sedeId,
          documentoId: d.id,
          contenuto: b.contenuto,
          versioneId: v.id,
          utenteId: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: prima ? 'modifica' : 'crea',
          entitaTipo: 'documento_testo',
          entitaId: d.id,
          sedeId: d.sedeId,
          ...(prima
            ? { prima: { versioneId: prima.versioneId, blocchi: blocchiDi(prima.contenuto) } }
            : {}),
          dopo: { versioneId: v.id, numero: v.numero, blocchi: b.contenuto.blocchi.length },
        });
        return pubblico(r);
      });
    },
  );
}

const blocchiDi = (c: unknown) => schemaContenutoTesto.safeParse(c).data?.blocchi.length ?? 0;
