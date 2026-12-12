/**
 * Profilo regionale (F-230, corsia B): Regione dell'azienda e requisiti formativi o adempimenti
 * regionali (testo, link, allegato, scadenza). Lettura con `formazione` (anche il Dipendente,
 * per l'avvio); modifica con `config_registri` in gestione (Amministratore e Consulente), con
 * audit. Gli allegati sono file della funzionalità `documenti` dell'azienda.
 */
import {
  adempimentiRegionali,
  audit,
  creaAdempimentoRegionale,
  leggiAdempimentoRegionale,
  leggiFile,
  leggiRegione,
  modificaAdempimentoRegionale,
  salvaRegione,
  withTenant,
  type Db,
  type RigaAdempimentoRegionale,
  type Tx,
} from '@haccp/db';
import {
  CODICI_REGIONE,
  dataLocale,
  schemaAdempimentoRegionale,
  schemaDatiAdempimentoRegionale,
  schemaErrore,
  schemaFiltriProfiloRegionale,
  schemaModificaAdempimentoRegionale,
  schemaModificaProfiloRegionale,
  schemaParametriTenant,
  schemaProfiloRegionale,
  statoScadenza,
  type AdempimentoRegionale,
  type CodiceRegione,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

const pubblico = (r: RigaAdempimentoRegionale, oggi: string): AdempimentoRegionale => ({
  id: r.id,
  tipo: r.tipo === 'adempimento' ? 'adempimento' : 'formazione',
  titolo: r.titolo,
  descrizione: r.descrizione,
  link: r.link,
  fonte: r.fonte,
  fileId: r.fileId,
  scadeIl: r.scadeIl,
  preavvisoGiorni: r.preavvisoGiorni,
  statoScadenza: statoScadenza(r.scadeIl, r.preavvisoGiorni, oggi),
  attivo: r.attivo,
});

const fotografia = (r: RigaAdempimentoRegionale) => ({
  tipo: r.tipo,
  titolo: r.titolo,
  link: r.link,
  fonte: r.fonte,
  fileId: r.fileId,
  scadeIl: r.scadeIl,
  preavvisoGiorni: r.preavvisoGiorni,
  attivo: r.attivo,
});

const regioneValida = (r: string | null): CodiceRegione | null =>
  (CODICI_REGIONE as readonly string[]).includes(r ?? '') ? (r as CodiceRegione) : null;

/** L'allegato è un file dell'azienda già caricato, della funzionalità `documenti`. */
async function controllaFile(tx: Tx, fileId: string | null | undefined) {
  if (!fileId) return;
  const f = await leggiFile(tx, fileId);
  if (f?.stato !== 'caricato' || f.funzionalita !== 'documenti' || f.sedeId !== null) {
    throw new ErroreApi(422, 'FILE_NON_VALIDO', 'Allegato non caricato');
  }
}

export function rotteRegionale(
  istanza: FastifyInstance,
  { db, adesso = () => new Date() }: { db: Db; adesso?: () => Date },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametri = z.object({ tenantId: z.uuid(), adempimentoId: z.uuid() });

  app.get(
    '/profilo-regionale',
    {
      schema: {
        tags: ['formazione'],
        summary: 'Regione dell’azienda e requisiti o adempimenti regionali',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: schemaFiltriProfiloRegionale,
        response: { 200: schemaProfiloRegionale, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'formazione', 'lettura');
      const oggi = dataLocale(adesso());
      return withTenant(db, contestoDb(ctx), async (tx) => ({
        regione: regioneValida(await leggiRegione(tx)),
        adempimenti: (await adempimentiRegionali(tx, { tutti: req.query.tutti })).map((r) =>
          pubblico(r, oggi),
        ),
      }));
    },
  );

  app.put(
    '/profilo-regionale',
    {
      schema: {
        tags: ['formazione'],
        summary: 'Imposta la Regione dell’azienda',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaModificaProfiloRegionale,
        response: { 200: schemaModificaProfiloRegionale, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'gestione');
      const { regione } = req.body;
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiRegione(tx);
        await salvaRegione(tx, ctx.tenantId, regione);
        await audit(tx, contestoAudit(ctx), {
          azione: prima ? 'modifica' : 'crea',
          entitaTipo: 'profilo_regionale',
          entitaId: ctx.tenantId,
          prima: prima ? { regione: prima } : null,
          dopo: { regione },
        });
      });
      return { regione };
    },
  );

  app.post(
    '/adempimenti-regionali',
    {
      schema: {
        tags: ['formazione'],
        summary: 'Nuovo requisito formativo o adempimento regionale',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaDatiAdempimentoRegionale,
        response: { 201: schemaAdempimentoRegionale, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'gestione');
      const b = req.body;
      const r = await withTenant(db, contestoDb(ctx), async (tx) => {
        await controllaFile(tx, b.fileId);
        const nuovo = await creaAdempimentoRegionale(tx, ctx.tenantId, {
          tipo: b.tipo,
          titolo: b.titolo,
          descrizione: b.descrizione ?? null,
          link: b.link ?? null,
          fonte: b.fonte ?? null,
          fileId: b.fileId ?? null,
          scadeIl: b.scadeIl ?? null,
          preavvisoGiorni: b.preavvisoGiorni ?? null,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'adempimento_regionale',
          entitaId: nuovo.id,
          dopo: fotografia(nuovo),
        });
        return nuovo;
      });
      return reply.code(201).send(pubblico(r, dataLocale(adesso())));
    },
  );

  app.patch(
    '/adempimenti-regionali/:adempimentoId',
    {
      schema: {
        tags: ['formazione'],
        summary: 'Modifica o disattiva un requisito o adempimento regionale',
        security: [{ sessione: [] }],
        params: parametri,
        body: schemaModificaAdempimentoRegionale,
        response: { 200: schemaAdempimentoRegionale, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'gestione');
      const b = req.body;
      const r = await withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiAdempimentoRegionale(tx, req.params.adempimentoId);
        if (!prima) throw nonTrovato();
        if (b.fileId !== undefined && b.fileId !== prima.fileId) await controllaFile(tx, b.fileId);
        const dopo = await modificaAdempimentoRegionale(tx, prima.id, {
          ...(b.tipo !== undefined ? { tipo: b.tipo } : {}),
          ...(b.titolo !== undefined ? { titolo: b.titolo } : {}),
          ...(b.descrizione !== undefined ? { descrizione: b.descrizione } : {}),
          ...(b.link !== undefined ? { link: b.link } : {}),
          ...(b.fonte !== undefined ? { fonte: b.fonte } : {}),
          ...(b.fileId !== undefined ? { fileId: b.fileId } : {}),
          ...(b.scadeIl !== undefined ? { scadeIl: b.scadeIl } : {}),
          ...(b.preavvisoGiorni !== undefined ? { preavvisoGiorni: b.preavvisoGiorni } : {}),
          ...(b.attivo !== undefined ? { attivo: b.attivo } : {}),
        });
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'adempimento_regionale',
          entitaId: dopo.id,
          prima: fotografia(prima),
          dopo: fotografia(dopo),
        });
        return dopo;
      });
      return pubblico(r, dataLocale(adesso()));
    },
  );
}
