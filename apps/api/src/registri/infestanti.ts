/**
 * Controllo infestanti (F-042): planimetria delle postazioni per sede. Le postazioni sono punti
 * di controllo dal template "infestanti" (creazione guidata), con l'esito "Attività rilevata"
 * non conforme per definizione del registro.
 */
import {
  audit,
  impostaPlanimetriaInfestanti,
  leggiFile,
  leggiSede,
  withTenant,
  type Db,
} from '@haccp/db';
import {
  schemaErrore,
  schemaParametriSede,
  schemaPlanimetria,
  schemaPlanimetriaLettura,
  TIPI_PLANIMETRIA,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { ErroreApi } from '../errori.js';
import type { ArchivioFile } from '../file/archivio.js';
import { SCADENZA_URL_SECONDI } from '../file/rotte.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';
import { verificaNonInfetto } from '../file/rotte.js';

const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };
const TIPI = new Set<string>(TIPI_PLANIMETRIA);

export function rotteInfestanti(
  istanza: FastifyInstance,
  { db, archivio }: { db: Db; archivio: ArchivioFile },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/sedi/:sedeId/infestanti/planimetria',
    {
      schema: {
        tags: ['registri'],
        summary: 'Planimetria delle postazioni del controllo infestanti della sede',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaPlanimetriaLettura, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'lettura', sedeId);
      const f = await withTenant(db, contestoDb(ctx), async (tx) => {
        const s = await leggiSede(tx, sedeId);
        if (!s) throw nonTrovato();
        return s.planimetriaInfestantiFileId ? leggiFile(tx, s.planimetriaInfestantiFileId) : null;
      });
      if (!f) return { fileId: null, url: null, scadeIl: null };
      verificaNonInfetto(f);
      // Il file è del consulente (config_registri): chi compila lo vede tramite il registro.
      const url = await archivio.urlScaricamento(f.chiaveStorage, {
        nome: f.nomeOriginale,
        mime: f.mime,
        scadenzaSecondi: SCADENZA_URL_SECONDI,
      });
      return {
        fileId: f.id,
        url,
        scadeIl: new Date(Date.now() + SCADENZA_URL_SECONDI * 1000).toISOString(),
      };
    },
  );

  app.put(
    '/sedi/:sedeId/infestanti/planimetria',
    {
      schema: {
        tags: ['registri'],
        summary: 'Imposta o toglie la planimetria (immagine già caricata della stessa sede)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaPlanimetria,
        response: { 200: schemaPlanimetria, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      const { fileId } = req.body;
      richiedi(ctx, 'config_registri', 'gestione', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (fileId) {
          const f = await leggiFile(tx, fileId);
          if (
            f?.stato !== 'caricato' ||
            !TIPI.has(f.mime) ||
            (f.sedeId !== null && f.sedeId !== sedeId)
          ) {
            throw new ErroreApi(
              422,
              'PLANIMETRIA_NON_VALIDA',
              'La planimetria deve essere un’immagine PNG, JPEG o WebP già caricata per questa sede',
            );
          }
        }
        const esito = await impostaPlanimetriaInfestanti(tx, sedeId, fileId);
        if (!esito) throw nonTrovato();
        if (esito.prima !== fileId) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'sede',
            entitaId: sedeId,
            sedeId,
            prima: { planimetriaInfestantiFileId: esito.prima },
            dopo: { planimetriaInfestantiFileId: fileId },
          });
        }
        return { fileId };
      });
    },
  );
}
