/**
 * File (F-012, docs/06): caricamento in due fasi (URL firmato ⇒ PUT diretto sullo storage ⇒
 * conferma verificata dal server) e scaricamento con URL firmato dopo il controllo dei permessi.
 * Caricamento confermato e scaricamento finiscono nell'audit log del tenant.
 */
import { randomUUID, createHash } from 'node:crypto';
import {
  audit,
  confermaFile,
  eliminaFileInAttesa,
  inserisciFileInAttesa,
  leggiFile,
  spazioUsatoFile,
  withTenant,
  type Db,
  type RigaFile,
} from '@haccp/db';
import {
  BYTE_PER_GB,
  CONFIG_PIANI,
  schemaCaricamento,
  schemaErrore,
  schemaFile,
  schemaParametriFile,
  schemaParametriTenant,
  schemaRichiestaCaricamento,
  schemaScaricamento,
  schemaScopoScaricamento,
  schemaSpazioFile,
  TIPI_FILE_AMMESSI,
  TIPI_FILE_SOLO_DOCUMENTI,
  type Funzionalita,
  type JobScansione,
  type StatoScansione,
  type TipoFile,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { ErroreApi } from '../errori.js';
import { puoAprireFileFormazione } from '../formazione/rotte.js';
import { contesto, contestoDb, richiedi, type ContestoRichiesta } from '../tenant/ambito.js';
import type { ArchivioFile } from './archivio.js';
import { contenutoDelTipo } from './tipi.js';

export interface DipendenzeFile {
  db: Db;
  archivio: ArchivioFile;
  /** Dimensione massima di un file in byte (parametro tecnico, `FILE_DIMENSIONE_MAX_MB`). */
  dimensioneMaxFile: number;
  /** F-100: accoda la scansione antivirus; assente ⇒ antivirus non configurato (`n/d`). */
  accodaScansione?: ((job: JobScansione) => Promise<void>) | undefined;
}

/** Validità degli URL firmati (docs/04: scadenza breve, al massimo 5 minuti). */
export const SCADENZA_URL_SECONDI = 5 * 60;

const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

const eTipoAmmesso = (mime: string): mime is TipoFile =>
  (TIPI_FILE_AMMESSI as readonly string[]).includes(mime);

function pubblico(f: RigaFile) {
  return {
    id: f.id,
    sedeId: f.sedeId,
    funzionalita: f.funzionalita as Funzionalita,
    nome: f.nomeOriginale,
    mime: f.mime,
    dimensione: f.dimensione,
    sha256: f.sha256,
    caricatoIl: (f.caricatoIl ?? f.creatoIl).toISOString(),
    statoScansione: f.statoScansione as StatoScansione,
  };
}

/** F-100: un file bloccato dall'antivirus non si scarica più (resta per l'audit). */
export function verificaNonInfetto(f: Pick<RigaFile, 'statoScansione'>): void {
  if (f.statoScansione === 'infetto') {
    throw new ErroreApi(
      422,
      'FILE_INFETTO',
      'Il file è stato bloccato: l’antivirus ha rilevato un contenuto dannoso',
    );
  }
}

/**
 * F-237: l'anteprima nel software mostra solo file già verificati dall'antivirus (o senza
 * scansione richiesta, `n/d`): in attesa o con la scansione non riuscita ⇒ 409. Lo scaricamento
 * esplicito resta possibile come prima (F-100), il file infetto no.
 */
export function verificaAnteprimaConsentita(f: Pick<RigaFile, 'statoScansione'>): void {
  verificaNonInfetto(f);
  if (f.statoScansione === 'in_attesa' || f.statoScansione === 'errore') {
    throw new ErroreApi(
      409,
      'FILE_NON_VERIFICATO',
      'Anteprima non disponibile: il controllo antivirus del file non è ancora concluso',
    );
  }
}

const contestoAudit = (ctx: ContestoRichiesta) => ({
  ...contestoDb(ctx),
  ip: ctx.ip,
  userAgent: ctx.userAgent,
  requestId: ctx.requestId,
});

const scadenza = () => new Date(Date.now() + SCADENZA_URL_SECONDI * 1000).toISOString();

/** Rotte da registrare dentro `ambitoTenant` (prefisso `/t/:tenantId`). */
export function rotteFile(istanza: FastifyInstance, dip: DipendenzeFile): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const { db, archivio, accodaScansione } = dip;

  /** File confermato e visibile (RLS: tenant e sedi in ambito), altrimenti 404. */
  async function fileCaricato(ctx: ContestoRichiesta, id: string): Promise<RigaFile> {
    const f = await withTenant(db, contestoDb(ctx), async (tx) => {
      const riga = await leggiFile(tx, id);
      // F-158: gli attestati di formazione si aprono solo se si vede l'addetto.
      if (riga?.funzionalita === 'formazione' && !(await puoAprireFileFormazione(tx, ctx, id)))
        return null;
      return riga;
    });
    if (f?.stato !== 'caricato') throw nonTrovato();
    return f;
  }

  app.post(
    '/file/upload-url',
    {
      schema: {
        tags: ['file'],
        summary: 'Prima fase del caricamento: URL firmato per il PUT diretto sullo storage',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaRichiestaCaricamento,
        response: {
          201: schemaCaricamento,
          400: schemaErrore,
          403: schemaErrore,
          404: schemaErrore,
        },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { nome, mime, dimensione, sha256, funzionalita, sedeId } = req.body;
      richiedi(ctx, funzionalita, 'scrittura', sedeId ?? undefined);
      if (
        !eTipoAmmesso(mime) ||
        (TIPI_FILE_SOLO_DOCUMENTI.includes(mime) && funzionalita !== 'documenti')
      ) {
        throw new ErroreApi(400, 'TIPO_NON_AMMESSO', 'Tipo di file non ammesso', {
          ammessi: TIPI_FILE_AMMESSI,
        });
      }
      if (dimensione > dip.dimensioneMaxFile) {
        throw new ErroreApi(400, 'FILE_TROPPO_GRANDE', 'File troppo grande', {
          massimoByte: dip.dimensioneMaxFile,
        });
      }
      const id = randomUUID();
      const chiaveStorage = `t/${ctx.tenantId}/${id}`;
      const limiteGb = CONFIG_PIANI[ctx.piano].limiti.storageGb;
      await withTenant(db, contestoDb(ctx), async (tx) => {
        // F-132: spazio del piano su tutto il tenant (caricati + in attesa), un caricamento alla
        // volta per azienda così due richieste insieme non superano il limite.
        if (limiteGb !== null) {
          const usatoByte = await spazioUsatoFile(tx, true);
          const massimoByte = limiteGb * BYTE_PER_GB;
          if (usatoByte + dimensione > massimoByte) {
            throw new ErroreApi(
              422,
              'LIMITE_PIANO',
              `Spazio per i file esaurito: il piano dell'azienda consente ${String(limiteGb)} GB`,
              { limite: 'storage', massimoByte, usatoByte },
            );
          }
        }
        await inserisciFileInAttesa(tx, {
          id,
          tenantId: ctx.tenantId,
          sedeId,
          funzionalita,
          chiaveStorage,
          nomeOriginale: nome,
          mime,
          dimensione,
          sha256,
          caricatoDa: ctx.userId,
        });
      });
      const { url, headers } = await archivio.urlCaricamento(chiaveStorage, {
        mime,
        scadenzaSecondi: SCADENZA_URL_SECONDI,
      });
      return reply.code(201).send({ fileId: id, url, headers, scadeIl: scadenza() });
    },
  );

  app.get(
    '/file/spazio',
    {
      schema: {
        tags: ['file'],
        summary: 'Spazio occupato dai file dell’azienda e limite del piano',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaSpazioFile, 403: schemaErrore, 404: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const limiteGb = CONFIG_PIANI[ctx.piano].limiti.storageGb;
      const usatoByte = await withTenant(db, contestoDb(ctx), (tx) => spazioUsatoFile(tx));
      return { usatoByte, limiteByte: limiteGb === null ? null : limiteGb * BYTE_PER_GB };
    },
  );

  app.post(
    '/file/:fileId/conferma',
    {
      schema: {
        tags: ['file'],
        summary: 'Seconda fase: il server verifica dimensione, SHA-256 e tipo del contenuto',
        security: [{ sessione: [] }],
        params: schemaParametriFile,
        response: {
          200: schemaFile,
          403: schemaErrore,
          404: schemaErrore,
          409: schemaErrore,
          422: schemaErrore,
        },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const f = await withTenant(db, contestoDb(ctx), (tx) => leggiFile(tx, req.params.fileId));
      // Solo chi ha avviato il caricamento lo conferma; per gli altri il file non esiste.
      if (!f || f.caricatoDa !== ctx.userId) throw nonTrovato();
      if (f.stato !== 'in_attesa') {
        throw new ErroreApi(409, 'FILE_GIA_CONFERMATO', 'Il file è già stato confermato');
      }
      richiedi(ctx, f.funzionalita as Funzionalita, 'scrittura', f.sedeId ?? undefined);

      const contenuto = await archivio.leggi(f.chiaveStorage, f.dimensione);
      if (!contenuto) {
        throw new ErroreApi(422, 'FILE_NON_CARICATO', 'Il file non risulta ancora caricato');
      }
      const valido =
        contenuto.length === f.dimensione &&
        createHash('sha256').update(contenuto).digest('hex') === f.sha256 &&
        eTipoAmmesso(f.mime) &&
        contenutoDelTipo(contenuto, f.mime);
      if (!valido) {
        // Contenuto diverso da quanto dichiarato: si scarta tutto, il caricamento va rifatto.
        await archivio.elimina(f.chiaveStorage);
        await withTenant(db, contestoDb(ctx), (tx) => eliminaFileInAttesa(tx, f.id));
        throw new ErroreApi(
          422,
          'FILE_NON_VALIDO',
          'Il contenuto non corrisponde al file dichiarato (dimensione, impronta o tipo)',
        );
      }

      // F-100: con la funzione del piano e l'antivirus configurato il file si scansiona.
      const scansione = accodaScansione !== undefined && ctx.funzioni.includes('antivirus_upload');
      const confermato = await withTenant(db, contestoDb(ctx), async (tx) => {
        const riga = await confermaFile(tx, f.id, { scansione });
        if (!riga)
          throw new ErroreApi(409, 'FILE_GIA_CONFERMATO', 'Il file è già stato confermato');
        await audit(tx, contestoAudit(ctx), {
          azione: 'carica',
          entitaTipo: 'file',
          entitaId: riga.id,
          sedeId: riga.sedeId,
          dopo: {
            nome: riga.nomeOriginale,
            mime: riga.mime,
            dimensione: riga.dimensione,
            sha256: riga.sha256,
            funzionalita: riga.funzionalita,
            statoScansione: riga.statoScansione,
          },
        });
        return riga;
      });
      if (scansione) {
        // Una coda non raggiungibile non annulla il caricamento: il file resta `in_attesa`.
        await accodaScansione({ tenantId: ctx.tenantId, fileId: confermato.id }).catch(
          (e: unknown) => {
            req.log.warn({ err: e, fileId: confermato.id }, 'scansione antivirus non accodata');
          },
        );
      }
      return reply.send(pubblico(confermato));
    },
  );

  app.get(
    '/file/:fileId',
    {
      schema: {
        tags: ['file'],
        summary: 'Metadati di un file',
        security: [{ sessione: [] }],
        params: schemaParametriFile,
        response: { 200: schemaFile, 403: schemaErrore, 404: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const f = await fileCaricato(ctx, req.params.fileId);
      richiedi(ctx, f.funzionalita as Funzionalita, 'lettura', f.sedeId ?? undefined);
      return pubblico(f);
    },
  );

  app.get(
    '/file/:fileId/download',
    {
      schema: {
        tags: ['file'],
        summary:
          'URL firmato per scaricare il file (valido 5 minuti); `scopo=anteprima` per il visualizzatore',
        security: [{ sessione: [] }],
        params: schemaParametriFile,
        querystring: schemaScopoScaricamento,
        response: {
          200: schemaScaricamento,
          403: schemaErrore,
          404: schemaErrore,
          409: schemaErrore,
          422: schemaErrore,
        },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const f = await fileCaricato(ctx, req.params.fileId);
      richiedi(ctx, f.funzionalita as Funzionalita, 'lettura', f.sedeId ?? undefined);
      const anteprima = req.query.scopo === 'anteprima';
      if (anteprima) verificaAnteprimaConsentita(f);
      else verificaNonInfetto(f);
      const url = await archivio.urlScaricamento(f.chiaveStorage, {
        nome: f.nomeOriginale,
        mime: f.mime,
        scadenzaSecondi: SCADENZA_URL_SECONDI,
      });
      await withTenant(db, contestoDb(ctx), (tx) =>
        audit(tx, contestoAudit(ctx), {
          azione: anteprima ? 'anteprima' : 'scarica',
          entitaTipo: 'file',
          entitaId: f.id,
          sedeId: f.sedeId,
        }),
      );
      return { url, scadeIl: scadenza() };
    },
  );
}
