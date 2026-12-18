/**
 * Fornitori (F-038, docs/06): anagrafica aziendale, ricerca per nome, disattivazione al posto
 * dell'eliminazione (le registrazioni che li citano restano leggibili). Lettura con
 * `anagrafica`; il Dipendente li sceglie nei registri tramite la compilazione del punto.
 * F-232: anagrafica ampliata e stato di qualifica (in sola lettura qui: cambia solo con una
 * valutazione motivata, `qualifica-fornitori/rotte.ts`).
 */
import {
  audit,
  leggiConfigQualifica,
  creaFornitore,
  elencoFornitori,
  leggiFornitore,
  modificaFornitore,
  tuttiIFornitori,
  withTenant,
  type Db,
  type RigaFornitore,
} from '@haccp/db';
import {
  analizzaCsvTabella,
  CAMPI_CONTATTI_CSV,
  chiaviClienteCsv,
  COLONNE_CSV_FORNITORI,
  dataTesto,
  indiceClientiCsv,
  preparaFornitoreCsv,
  schemaEsitoImportCsv,
  schemaRichiestaImportCsv,
  siNoTesto,
  schemaDatiFornitore,
  schemaElencoFornitori,
  schemaErrore,
  schemaFiltriFornitori,
  schemaFornitore,
  schemaParametriTenant,
  statoQualificaPubblico,
  type ConfigurazioneQualifica,
  type Fornitore,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { csv } from '../csv.js';
import { ErroreApi } from '../errori.js';
import { applicaImportCsv, LIMITE_CORPO_IMPORT } from '../importa-csv.js';
import { proponiAggiornamento } from '../piano/proposte.js';
import { configurazioneQualifica } from '../qualifica-fornitori/configurazione.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore };
const parametriFornitore = z.object({ tenantId: z.uuid(), fornitoreId: z.uuid() });
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

export function fornitorePubblico(
  f: RigaFornitore,
  config: Pick<ConfigurazioneQualifica, 'attiva'>,
): Fornitore {
  const c = (f.contatti ?? {}) as Record<string, unknown>;
  const campo = (k: string) => (typeof c[k] === 'string' ? c[k] : null);
  return {
    id: f.id,
    ragioneSociale: f.ragioneSociale,
    partitaIva: f.partitaIva,
    categorie: f.categorie,
    contatti: {
      referente: campo('referente'),
      telefono: campo('telefono'),
      email: campo('email'),
    },
    note: f.note,
    attivo: f.attivo,
    tipo: f.tipo,
    indirizzo: f.indirizzo,
    stabilimento: f.stabilimento,
    numeroRegistrazione: f.numeroRegistrazione,
    numeroRiconoscimento: f.numeroRiconoscimento,
    numeroVerificatoIl: f.numeroVerificatoIl,
    numeroVerificatoDove: f.numeroVerificatoDove,
    origineAnimale: f.origineAnimale,
    trasporto: f.trasporto === 'proprio' || f.trasporto === 'vettore' ? f.trasporto : null,
    temperaturaControllata: f.temperaturaControllata,
    acquistoOccasionale: f.acquistoOccasionale,
    statoQualifica: statoQualificaPubblico(config, f.statoQualifica),
    prossimaRivalutazioneIl: config.attiva ? f.prossimaRivalutazioneIl : null,
  };
}

/** F-232: campi dell'anagrafica ampliata presenti nel corpo (PATCH parziale). */
function campiAmpliati(b: Partial<z.output<typeof schemaDatiFornitore>>) {
  const chiavi = [
    'tipo',
    'indirizzo',
    'stabilimento',
    'numeroRegistrazione',
    'numeroRiconoscimento',
    'numeroVerificatoIl',
    'numeroVerificatoDove',
    'origineAnimale',
    'trasporto',
    'temperaturaControllata',
    'acquistoOccasionale',
  ] as const;
  const r: Record<string, unknown> = {};
  for (const k of chiavi) if (b[k] !== undefined) r[k] = b[k];
  return r as Partial<Pick<RigaFornitore, (typeof chiavi)[number]>>;
}

export function rotteFornitori(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/fornitori',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Fornitori: ricerca per ragione sociale (solo attivi, salvo `tutti`)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        querystring: schemaFiltriFornitori,
        response: { 200: schemaElencoFornitori, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'lettura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const config = configurazioneQualifica(await leggiConfigQualifica(tx));
        const righe = await elencoFornitori(tx, { q: req.query.q, soloAttivi: !req.query.tutti });
        return { fornitori: righe.map((f) => fornitorePubblico(f, config)) };
      });
    },
  );

  app.post(
    '/fornitori',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Nuovo fornitore',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaDatiFornitore,
        response: { 201: schemaFornitore, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      const f = await withTenant(db, contestoDb(ctx), async (tx) => {
        const config = configurazioneQualifica(await leggiConfigQualifica(tx));
        const nuovo = await creaFornitore(tx, {
          tenantId: ctx.tenantId,
          ragioneSociale: b.ragioneSociale,
          partitaIva: b.partitaIva,
          categorie: b.categorie,
          contatti: b.contatti ?? {},
          note: b.note ?? null,
          attivo: b.attivo ?? true,
          ...campiAmpliati(b),
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'fornitore',
          entitaId: nuovo.id,
          dopo: fornitorePubblico(nuovo, config),
        });
        // F-152: un nuovo fornitore può richiedere di aggiornare il piano.
        await proponiAggiornamento(tx, ctx, {
          evento: 'fornitore',
          entitaId: nuovo.id,
          sedeId: null,
          descrizione: `Nuovo fornitore: ${nuovo.ragioneSociale}`,
        });
        return fornitorePubblico(nuovo, config);
      });
      return reply.code(201).send(f);
    },
  );

  app.get(
    '/fornitori.csv',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Elenco CSV dei fornitori (anche i disattivati), reimportabile',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: z.string(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'lettura');
      const righe = await withTenant(db, contestoDb(ctx), async (tx) => {
        const tutti = await tuttiIFornitori(tx);
        await audit(tx, contestoAudit(ctx), {
          azione: 'export',
          entitaTipo: 'fornitore',
          dopo: { formato: 'csv', righe: tutti.length },
        });
        return tutti.map((f) => fornitorePubblico(f, { attiva: false }));
      });
      return reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header('content-disposition', 'attachment; filename="fornitori.csv"')
        .send(
          csv(
            COLONNE_CSV_FORNITORI.map((c) => c.intestazione),
            righe.map((f) => [
              f.ragioneSociale,
              f.partitaIva ?? '',
              f.categorie.join(', '),
              f.contatti.referente ?? '',
              f.contatti.telefono ?? '',
              f.contatti.email ?? '',
              f.tipo ?? '',
              f.indirizzo ?? '',
              f.stabilimento ?? '',
              f.numeroRegistrazione ?? '',
              f.numeroRiconoscimento ?? '',
              dataTesto(f.numeroVerificatoIl),
              f.numeroVerificatoDove ?? '',
              siNoTesto(f.origineAnimale),
              f.trasporto ?? '',
              siNoTesto(f.temperaturaControllata),
              siNoTesto(f.acquistoOccasionale),
              f.note ?? '',
              siNoTesto(f.attivo),
            ]),
          ),
        );
    },
  );

  app.post(
    '/fornitori/importa',
    {
      bodyLimit: LIMITE_CORPO_IMPORT,
      schema: {
        tags: ['anagrafica'],
        summary: 'Import CSV dei fornitori: anteprima, poi conferma (tutto o niente)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaRichiestaImportCsv,
        response: { 200: schemaEsitoImportCsv, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      // Come la creazione singola: importa solo chi può già aggiungere un fornitore a mano.
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const config = configurazioneQualifica(await leggiConfigQualifica(tx));
        // Stessa regola dei clienti (F-279): partita IVA, altrimenti ragione sociale.
        const trova = indiceClientiCsv(await tuttiIFornitori(tx));
        const analisi = analizzaCsvTabella(b.csv, {
          colonne: COLONNE_CSV_FORNITORI,
          obbligatori: ['ragioneSociale'],
          schema: schemaDatiFornitore,
          campoNome: 'ragioneSociale',
          prepara: preparaFornitoreCsv,
          chiavi: chiaviClienteCsv,
          esistente: (d) => trova(d) !== undefined,
        });
        const creati: RigaFornitore[] = [];
        const esito = await applicaImportCsv(analisi, b, {
          trova,
          crea: async (d) => {
            const nuovo = await creaFornitore(tx, {
              tenantId: ctx.tenantId,
              ragioneSociale: d.ragioneSociale,
              partitaIva: d.partitaIva,
              categorie: d.categorie,
              contatti: d.contatti ?? {},
              note: d.note ?? null,
              attivo: true,
              ...campiAmpliati(d),
            });
            creati.push(nuovo);
            await audit(tx, contestoAudit(ctx), {
              azione: 'crea',
              entitaTipo: 'fornitore',
              entitaId: nuovo.id,
              dopo: { ...fornitorePubblico(nuovo, config), origine: 'import CSV' },
            });
          },
          aggiorna: async (prima, d, presenti) => {
            // Solo le colonne del file: le altre restano com'erano. Lo stato attivo non cambia.
            const c = (k: string) => presenti.includes(k);
            const contatti = CAMPI_CONTATTI_CSV.some(c)
              ? {
                  ...(prima.contatti as Record<string, unknown> | null),
                  ...Object.fromEntries(
                    CAMPI_CONTATTI_CSV.filter(c).map((k) => [k, d.contatti?.[k] ?? null]),
                  ),
                }
              : undefined;
            const dopo = await modificaFornitore(tx, prima.id, {
              ...(c('ragioneSociale') ? { ragioneSociale: d.ragioneSociale } : {}),
              ...(c('partitaIva') ? { partitaIva: d.partitaIva } : {}),
              ...(c('categorie') ? { categorie: d.categorie } : {}),
              ...(contatti ? { contatti } : {}),
              ...(c('note') ? { note: d.note ?? null } : {}),
              ...campiAmpliati(
                Object.fromEntries(Object.entries(d).filter(([k]) => c(k))) as Partial<typeof d>,
              ),
            });
            if (!dopo) throw nonTrovato();
            await audit(tx, contestoAudit(ctx), {
              azione: 'modifica',
              entitaTipo: 'fornitore',
              entitaId: prima.id,
              prima: fornitorePubblico(prima, config),
              dopo: { ...fornitorePubblico(dopo, config), origine: 'import CSV' },
            });
          },
        });
        // F-152: i nuovi fornitori possono richiedere di aggiornare il piano. Una sola proposta
        // per tutto il file, non una per riga, per non riempire l'elenco delle proposte.
        const primo = creati[0];
        if (primo)
          await proponiAggiornamento(tx, ctx, {
            evento: 'fornitore',
            entitaId: primo.id,
            sedeId: null,
            descrizione:
              creati.length === 1
                ? `Nuovo fornitore: ${primo.ragioneSociale}`
                : `Nuovi fornitori importati da CSV: ${String(creati.length)}`,
          });
        return esito;
      });
    },
  );

  app.get(
    '/fornitori/:fornitoreId',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Un fornitore',
        security: [{ sessione: [] }],
        params: parametriFornitore,
        response: { 200: schemaFornitore, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'lettura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const f = await leggiFornitore(tx, req.params.fornitoreId);
        if (!f) throw nonTrovato();
        return fornitorePubblico(f, configurazioneQualifica(await leggiConfigQualifica(tx)));
      });
    },
  );

  app.patch(
    '/fornitori/:fornitoreId',
    {
      schema: {
        tags: ['anagrafica'],
        summary: 'Modifica o disattiva un fornitore',
        security: [{ sessione: [] }],
        params: parametriFornitore,
        body: schemaDatiFornitore.partial(),
        response: { 200: schemaFornitore, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiFornitore(tx, req.params.fornitoreId);
        if (!prima) throw nonTrovato();
        const b = req.body;
        const dopo = await modificaFornitore(tx, prima.id, {
          ...(b.ragioneSociale !== undefined ? { ragioneSociale: b.ragioneSociale } : {}),
          ...('partitaIva' in b ? { partitaIva: b.partitaIva } : {}),
          ...(b.categorie !== undefined && 'categorie' in b ? { categorie: b.categorie } : {}),
          ...(b.contatti !== undefined ? { contatti: b.contatti } : {}),
          ...(b.note !== undefined ? { note: b.note } : {}),
          ...(b.attivo !== undefined ? { attivo: b.attivo } : {}),
          ...campiAmpliati(b),
        });
        if (!dopo) throw nonTrovato();
        const config = configurazioneQualifica(await leggiConfigQualifica(tx));
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'fornitore',
          entitaId: prima.id,
          prima: fornitorePubblico(prima, config),
          dopo: fornitorePubblico(dopo, config),
        });
        return fornitorePubblico(dopo, config);
      });
    },
  );
}
