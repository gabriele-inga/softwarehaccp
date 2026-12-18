/**
 * Attrezzature di sede (F-047, docs/06): anagrafica con QR proprio, scheda con i punti di
 * controllo collegati, piani di manutenzione e interventi (F-048). Lettura con le
 * manutenzioni o la configurazione dei registri; modifiche con `config_registri` gestione.
 */
import {
  audit,
  creaAttrezzatura,
  elencoAttrezzature,
  elencoLocali,
  interventiAttrezzatura,
  leggiAttrezzatura,
  leggiSede,
  modificaAttrezzatura,
  pianiAttrezzatura,
  puntiDiAttrezzatura,
  withTenant,
  type Db,
  type RigaAttrezzatura,
} from '@haccp/db';
import {
  analizzaCsvTabella,
  can,
  chiaviCodiceNomeCsv,
  COLONNE_CSV_ATTREZZATURE,
  indiceCodiceNomeCsv,
  schemaAttrezzatura,
  schemaAttrezzaturaCsv,
  schemaEsitoImportCsv,
  schemaRichiestaImportCsv,
  siNoTesto,
  schemaDatiAttrezzatura,
  schemaElencoAttrezzature,
  schemaErrore,
  schemaModificaAttrezzatura,
  schemaParametriAttrezzatura,
  schemaParametriSede,
  schemaSchedaAttrezzatura,
  type Attrezzatura,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { csv } from '../csv.js';
import { ErroreApi } from '../errori.js';
import { applicaImportCsv, LIMITE_CORPO_IMPORT } from '../importa-csv.js';
import { proponiAggiornamento } from '../piano/proposte.js';
import { controllaLocale } from '../registri/punti.js';
import { interventoPubblico, pianoPubblico } from './manutenzioni.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';

const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };
const CAMPI = ['nome', 'localeId', 'tipo', 'marcaModello', 'matricola', 'attiva'] as const;

export const attrezzaturaPubblica = (a: RigaAttrezzatura): Attrezzatura => ({
  id: a.id,
  sedeId: a.sedeId,
  localeId: a.localeId,
  nome: a.nome,
  tipo: a.tipo,
  marcaModello: a.marcaModello,
  matricola: a.matricola,
  attiva: a.attiva,
});

/** Chi può vedere le attrezzature della sede: manutenzioni o configurazione dei registri. */
export function puoLeggereAttrezzature(ctx: ContestoRichiesta, sedeId: string): boolean {
  return (
    can(ctx, 'manutenzioni', 'lettura', sedeId) || can(ctx, 'config_registri', 'lettura', sedeId)
  );
}

function richiediLettura(ctx: ContestoRichiesta, sedeId: string) {
  if (!puoLeggereAttrezzature(ctx, sedeId)) richiedi(ctx, 'manutenzioni', 'lettura', sedeId);
}

export function rotteAttrezzature(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/sedi/:sedeId/attrezzature',
    {
      schema: {
        tags: ['attrezzature'],
        summary: 'Attrezzature della sede',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaElencoAttrezzature, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiediLettura(ctx, sedeId);
      const righe = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        return elencoAttrezzature(tx, sedeId);
      });
      return { attrezzature: righe.map(attrezzaturaPubblica) };
    },
  );

  app.get(
    '/sedi/:sedeId/attrezzature.csv',
    {
      schema: {
        tags: ['attrezzature'],
        summary: 'Elenco CSV delle attrezzature della sede, reimportabile',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: z.string(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiediLettura(ctx, sedeId);
      const righe = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const locali = new Map((await elencoLocali(tx, sedeId, true)).map((l) => [l.id, l.nome]));
        const tutte = await elencoAttrezzature(tx, sedeId);
        await audit(tx, contestoAudit(ctx), {
          azione: 'export',
          entitaTipo: 'attrezzatura',
          sedeId,
          dopo: { formato: 'csv', righe: tutte.length },
        });
        return tutte.map((a) => [
          a.nome,
          (a.localeId ? locali.get(a.localeId) : null) ?? '',
          a.tipo ?? '',
          a.marcaModello ?? '',
          a.matricola ?? '',
          siNoTesto(a.attiva),
        ]);
      });
      return reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header('content-disposition', 'attachment; filename="attrezzature.csv"')
        .send(
          csv(
            COLONNE_CSV_ATTREZZATURE.map((c) => c.intestazione),
            righe,
          ),
        );
    },
  );

  app.post(
    '/sedi/:sedeId/attrezzature/importa',
    {
      bodyLimit: LIMITE_CORPO_IMPORT,
      schema: {
        tags: ['attrezzature'],
        summary: 'Import CSV delle attrezzature: anteprima, poi conferma (tutto o niente)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaRichiestaImportCsv,
        response: { 200: schemaEsitoImportCsv, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      // Come la creazione singola: importa solo chi può già aggiungere un'attrezzatura a mano.
      richiedi(ctx, 'config_registri', 'gestione', sedeId);
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const locali = new Map(
          (await elencoLocali(tx, sedeId)).map((l) => [
            l.nome.trim().toLocaleLowerCase('it'),
            l.id,
          ]),
        );
        const localeDi = (nome: string | null | undefined) =>
          nome ? locali.get(nome.toLocaleLowerCase('it')) : undefined;
        // Già presente: stessa matricola; se manca, stesso nome (nella sede).
        const trova = indiceCodiceNomeCsv(await elencoAttrezzature(tx, sedeId), (a) => ({
          codice: a.matricola,
          nome: a.nome,
        }));
        const identita = (d: { nome: string; matricola?: string | null | undefined }) => ({
          codice: d.matricola,
          nome: d.nome,
        });
        const analisi = analizzaCsvTabella(b.csv, {
          colonne: COLONNE_CSV_ATTREZZATURE,
          obbligatori: ['nome'],
          schema: schemaAttrezzaturaCsv,
          campoNome: 'nome',
          prepara: (celle, problemi) => {
            const locale = celle['locale']?.trim();
            if (locale && !localeDi(locale))
              problemi.push(`Locale: «${locale}» non c'è tra i locali di questa sede`);
            return celle;
          },
          chiavi: (d) => chiaviCodiceNomeCsv(identita(d)),
          esistente: (d) => trova(identita(d)) !== undefined,
        });
        const campiAudit = (a: RigaAttrezzatura) => {
          const pubblica = attrezzaturaPubblica(a);
          return Object.fromEntries(CAMPI.map((k) => [k, pubblica[k]]));
        };
        const create: RigaAttrezzatura[] = [];
        const esito = await applicaImportCsv(analisi, b, {
          trova: (d) => trova(identita(d)),
          crea: async (d) => {
            const nuova = await creaAttrezzatura(tx, {
              tenantId: ctx.tenantId,
              sedeId,
              localeId: localeDi(d.locale) ?? null,
              nome: d.nome,
              tipo: d.tipo ?? null,
              marcaModello: d.marcaModello ?? null,
              matricola: d.matricola ?? null,
            });
            create.push(nuova);
            await audit(tx, contestoAudit(ctx), {
              azione: 'crea',
              entitaTipo: 'attrezzatura',
              entitaId: nuova.id,
              sedeId,
              dopo: { ...campiAudit(nuova), origine: 'import CSV' },
            });
          },
          aggiorna: async (prima, d, presenti) => {
            // Solo le colonne del file: le altre restano com'erano. «Attiva» non cambia.
            const c = (k: string) => presenti.includes(k);
            const dopo = await modificaAttrezzatura(tx, prima.id, sedeId, {
              ...(c('nome') ? { nome: d.nome } : {}),
              ...(c('locale') ? { localeId: localeDi(d.locale) ?? null } : {}),
              ...(c('tipo') ? { tipo: d.tipo ?? null } : {}),
              ...(c('marcaModello') ? { marcaModello: d.marcaModello ?? null } : {}),
              ...(c('matricola') ? { matricola: d.matricola ?? null } : {}),
            });
            if (!dopo) throw nonTrovato();
            await audit(tx, contestoAudit(ctx), {
              azione: 'modifica',
              entitaTipo: 'attrezzatura',
              entitaId: prima.id,
              sedeId,
              prima: campiAudit(prima),
              dopo: { ...campiAudit(dopo), origine: 'import CSV' },
            });
          },
        });
        // F-152: una sola proposta di aggiornamento del piano per tutto il file.
        const prima = create[0];
        if (prima)
          await proponiAggiornamento(tx, ctx, {
            evento: 'attrezzatura',
            entitaId: prima.id,
            sedeId,
            descrizione:
              create.length === 1
                ? `Nuova attrezzatura: ${prima.nome}`
                : `Nuove attrezzature importate da CSV: ${String(create.length)}`,
          });
        return esito;
      });
    },
  );

  app.post(
    '/sedi/:sedeId/attrezzature',
    {
      schema: {
        tags: ['attrezzature'],
        summary: 'Nuova attrezzatura (con QR proprio)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaDatiAttrezzatura,
        response: { 201: schemaAttrezzatura, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'config_registri', 'gestione', sedeId);
      const b = req.body;
      const a = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        await controllaLocale(tx, b.localeId, sedeId);
        const nuova = await creaAttrezzatura(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          localeId: b.localeId ?? null,
          nome: b.nome,
          tipo: b.tipo ?? null,
          marcaModello: b.marcaModello ?? null,
          matricola: b.matricola ?? null,
        });
        const pubblica = attrezzaturaPubblica(nuova);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'attrezzatura',
          entitaId: nuova.id,
          sedeId,
          dopo: Object.fromEntries(CAMPI.map((k) => [k, pubblica[k]])),
        });
        // F-152: una nuova attrezzatura può richiedere di aggiornare il piano.
        await proponiAggiornamento(tx, ctx, {
          evento: 'attrezzatura',
          entitaId: nuova.id,
          sedeId,
          descrizione: `Nuova attrezzatura: ${nuova.nome}`,
        });
        return pubblica;
      });
      return reply.code(201).send(a);
    },
  );

  app.get(
    '/sedi/:sedeId/attrezzature/:attrezzaturaId',
    {
      schema: {
        tags: ['attrezzature'],
        summary: 'Scheda dell’attrezzatura: dati e punti di controllo collegati',
        security: [{ sessione: [] }],
        params: schemaParametriAttrezzatura,
        response: { 200: schemaSchedaAttrezzatura, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, attrezzaturaId } = req.params;
      richiediLettura(ctx, sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const a = await leggiAttrezzatura(tx, attrezzaturaId, sedeId);
        if (!a) throw nonTrovato();
        return {
          ...attrezzaturaPubblica(a),
          punti: await puntiDiAttrezzatura(tx, a.id),
          piani: (await pianiAttrezzatura(tx, a.id)).map(pianoPubblico),
          interventi: (await interventiAttrezzatura(tx, a.id)).map(interventoPubblico),
        };
      });
    },
  );

  app.patch(
    '/sedi/:sedeId/attrezzature/:attrezzaturaId',
    {
      schema: {
        tags: ['attrezzature'],
        summary: 'Modifica o disattiva l’attrezzatura',
        security: [{ sessione: [] }],
        params: schemaParametriAttrezzatura,
        body: schemaModificaAttrezzatura,
        response: { 200: schemaAttrezzatura, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, attrezzaturaId } = req.params;
      richiedi(ctx, 'config_registri', 'gestione', sedeId);
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiAttrezzatura(tx, attrezzaturaId, sedeId);
        if (!prima) throw nonTrovato();
        await controllaLocale(tx, b.localeId, sedeId);
        const campi = Object.fromEntries(
          CAMPI.flatMap((k) => (b[k] === undefined ? [] : [[k, b[k]]])),
        );
        const dopo = await modificaAttrezzatura(tx, attrezzaturaId, sedeId, campi);
        if (!dopo) throw nonTrovato();
        const [p, d] = [attrezzaturaPubblica(prima), attrezzaturaPubblica(dopo)];
        const cambiati = CAMPI.filter((k) => p[k] !== d[k]);
        if (cambiati.length > 0) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'attrezzatura',
            entitaId: attrezzaturaId,
            sedeId,
            prima: Object.fromEntries(cambiati.map((k) => [k, p[k]])),
            dopo: Object.fromEntries(cambiati.map((k) => [k, d[k]])),
          });
        }
        return d;
      });
    },
  );
}
