/**
 * Formati di stampa delle etichette (F-145, corsia B; docs/06): fogli a più etichette e rotoli
 * per le stampanti di etichette, con le misure decise dall'azienda. Lettura come le ricette (li
 * sceglie anche chi stampa le etichette interne), scrittura con `config_registri` e audit; mai
 * cancellati, si disattivano. Nessun valore normativo.
 */
import {
  audit,
  creaFormatoStampa,
  elencoFormatiStampa,
  leggiFormatoStampa,
  modificaFormatoStampa,
  withTenant,
  type Db,
  type RigaFormatoStampa,
  type Tx,
} from '@haccp/db';
import {
  problemiFormato,
  schemaDatiFormatoStampa,
  schemaElencoFormatiStampa,
  schemaErrore,
  schemaFormatoStampa,
  schemaModificaFormatoStampa,
  schemaParametriTenant,
  type FormatoStampa,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { richiediLetturaRicette } from '../ricette/rotte.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const nomeDuplicato = () =>
  new ErroreApi(409, 'NOME_DUPLICATO', 'Esiste già un formato di stampa con questo nome');

export const formatoPubblico = (r: RigaFormatoStampa): FormatoStampa => ({
  id: r.id,
  nome: r.nome,
  tipo: r.tipo === 'rotolo' ? 'rotolo' : 'foglio',
  paginaLarghezzaMm: r.paginaLarghezzaMm,
  paginaAltezzaMm: r.paginaAltezzaMm,
  etichettaLarghezzaMm: r.etichettaLarghezzaMm,
  etichettaAltezzaMm: r.etichettaAltezzaMm,
  colonne: r.colonne,
  righe: r.righe,
  margineAltoMm: r.margineAltoMm,
  margineSinistroMm: r.margineSinistroMm,
  spazioColonneMm: r.spazioColonneMm,
  spazioRigheMm: r.spazioRigheMm,
  attivo: r.attivo,
});

/** Formato attivo dell'azienda per una stampa; 422 se non c'è o è disattivato. */
export async function formatoPerStampa(tx: Tx, id: string): Promise<FormatoStampa> {
  const r = await leggiFormatoStampa(tx, id, { soloAttivo: true });
  if (!r)
    throw new ErroreApi(
      422,
      'FORMATO_NON_VALIDO',
      'Formato di stampa non trovato o disattivato: scegline un altro',
    );
  return formatoPubblico(r);
}

export function rotteFormatiStampa(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriFormato = schemaParametriTenant.extend({ formatoId: z.uuid() });

  app.get(
    '/etichette/formati',
    {
      schema: {
        tags: ['etichette'],
        summary: 'Formati di stampa delle etichette (solo attivi, salvo `tutti`)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: z.object({ tutti: z.stringbool().optional() }),
        response: { 200: schemaElencoFormatiStampa, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaRicette(ctx);
      return withTenant(db, contestoDb(ctx), async (tx) => ({
        formati: (await elencoFormatiStampa(tx, req.query.tutti === true)).map(formatoPubblico),
      }));
    },
  );

  app.post(
    '/etichette/formati',
    {
      schema: {
        tags: ['etichette'],
        summary: 'Nuovo formato di stampa delle etichette',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaDatiFormatoStampa,
        response: { 201: schemaFormatoStampa, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      const f = await withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await creaFormatoStampa(tx, ctx.tenantId, {
          ...req.body,
          aggiornatoDa: ctx.userId,
        });
        if (!r) throw nomeDuplicato();
        const dopo = formatoPubblico(r);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'formato_stampa_etichetta',
          entitaId: r.id,
          dopo,
        });
        return dopo;
      });
      return reply.code(201).send(f);
    },
  );

  app.patch(
    '/etichette/formati/:formatoId',
    {
      schema: {
        tags: ['etichette'],
        summary: 'Modifica o disattiva un formato di stampa',
        security: [{ sessione: [] }],
        params: parametriFormato,
        body: schemaModificaFormatoStampa,
        response: { 200: schemaFormatoStampa, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await leggiFormatoStampa(tx, req.params.formatoId);
        if (!r) throw nonTrovato();
        const prima = formatoPubblico(r);
        const { attivo, ...campi } = req.body;
        const nuovo = { ...prima, ...campi };
        const [problema] = problemiFormato(nuovo);
        if (problema)
          throw new ErroreApi(
            422,
            'FORMATO_NON_VALIDO',
            problema.codice.startsWith('rotolo')
              ? 'Nel rotolo c’è una sola etichetta per pagina, grande quanto la pagina meno i margini'
              : 'Le etichette non stanno nella pagina: controlla misure, colonne e righe',
            { problemi: problemiFormato(nuovo) },
          );
        let riga;
        try {
          riga = await modificaFormatoStampa(tx, r.id, {
            ...campi,
            ...(attivo === undefined ? {} : { attivo }),
            aggiornatoDa: ctx.userId,
          });
        } catch {
          throw nomeDuplicato();
        }
        if (!riga) throw nonTrovato();
        const dopo = formatoPubblico(riga);
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'formato_stampa_etichetta',
          entitaId: r.id,
          prima,
          dopo,
        });
        return dopo;
      });
    },
  );
}
