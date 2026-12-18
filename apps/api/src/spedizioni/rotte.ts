/**
 * Clienti delle spedizioni e spedizioni dei lotti di produzione (F-205, docs/06).
 * Clienti (anagrafica aziendale): lettura con `anagrafica` lettura o con `registri` scrittura su
 * una sede (chi spedisce deve poterli scegliere); creazione e modifica con `anagrafica` scrittura.
 * Spedizioni: `registri` sulla sede; eliminazione con l'approvazione su `registri`.
 * Ogni riga scala il residuo del lotto; lotti bloccati, richiamati o esauriti non si spediscono.
 */
import {
  arrotonda,
  audit,
  bloccaLottiDaConsumare,
  creaCliente,
  creaSpedizione,
  elencoClienti,
  elencoSpedizioni,
  eliminaSpedizione,
  leggiCliente,
  modificaCliente,
  nomiUtenti,
  righeDi,
  tuttiIClienti,
  withTenant,
  type RigaCliente,
  type RigaElencoClienti,
  type RigaElencoSpedizioni,
  type Db,
  type Tx,
} from '@haccp/db';
import {
  analizzaCsvTabella,
  can,
  chiaviClienteCsv,
  COLONNE_CSV_CLIENTI_SPEDIZIONI,
  indiceClientiCsv,
  lottoUtilizzabile,
  schemaClienteSpedizioni,
  schemaDatiClienteSpedizioni,
  schemaDatiSpedizione,
  schemaElencoClientiSpedizioni,
  schemaElencoSpedizioni,
  schemaErrore,
  schemaEsitoImportCsv,
  schemaFiltriClientiSpedizioni,
  schemaFiltriSpedizioni,
  schemaModificaClienteSpedizioni,
  schemaParametriSede,
  schemaRichiestaImportCsv,
  schemaSpedizione,
  type ClienteSpedizioni,
  type FiltriSpedizioni,
  type Spedizione,
  type StatoLottoProduzione,
  type UnitaLottoProduzione,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { csv } from '../csv.js';
import { ErroreApi } from '../errori.js';
import { applicaImportCsv, LIMITE_CORPO_IMPORT } from '../importa-csv.js';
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
const dataIt = (giorno: string | null) => (giorno ? giorno.split('-').reverse().join('/') : '');

/** Chi spedisce (registri scrittura su una sede) deve poter scegliere il cliente. */
function richiediLetturaClienti(ctx: ContestoRichiesta) {
  const sedi = ctx.sedi === '*' ? [undefined] : [undefined, ...ctx.sedi];
  const puo = sedi.some(
    (s) => can(ctx, 'anagrafica', 'lettura', s) || can(ctx, 'spedizioni', 'scrittura', s),
  );
  if (!puo) richiedi(ctx, 'anagrafica', 'lettura');
}

const voceCliente = (r: RigaElencoClienti): ClienteSpedizioni => ({
  id: r.cliente.id,
  ragioneSociale: r.cliente.ragioneSociale,
  partitaIva: r.cliente.partitaIva,
  indirizzo: r.cliente.indirizzo,
  cap: r.cliente.cap,
  citta: r.cliente.citta,
  provincia: r.cliente.provincia,
  nazione: r.cliente.nazione,
  email: r.cliente.email,
  telefono: r.cliente.telefono,
  referente: r.cliente.referente,
  note: r.cliente.note,
  attivo: r.cliente.attivo,
  spedizioni: r.spedizioni,
});

/** Campi del cliente scritti nell'audit (prima/dopo). */
const datiAudit = (c: RigaCliente) => ({
  ragioneSociale: c.ragioneSociale,
  partitaIva: c.partitaIva,
  indirizzo: c.indirizzo,
  cap: c.cap,
  citta: c.citta,
  provincia: c.provincia,
  nazione: c.nazione,
  email: c.email,
  telefono: c.telefono,
  referente: c.referente,
  note: c.note,
  attivo: c.attivo,
});

async function spedizioniCon(
  tx: Tx,
  righe: readonly RigaElencoSpedizioni[],
): Promise<Spedizione[]> {
  const dettagli = await righeDi(
    tx,
    righe.map((r) => r.spedizione.id),
  );
  const nomi = await nomiUtenti(
    tx,
    righe.map((r) => r.spedizione.creatoDa),
  );
  return righe.map((r) => ({
    id: r.spedizione.id,
    sedeId: r.spedizione.sedeId,
    clienteId: r.spedizione.clienteId,
    cliente: r.cliente,
    citta: r.citta,
    speditaIl: r.spedizione.speditaIl,
    documento: r.spedizione.documento,
    note: r.spedizione.note,
    operatore: nomi.get(r.spedizione.creatoDa) ?? '',
    righe: dettagli
      .filter((d) => d.spedizioneId === r.spedizione.id)
      .map((d) => ({
        lottoProduzioneId: d.lottoProduzioneId,
        codice: d.codice,
        prodotto: d.prodotto,
        scadenza: d.scadenza,
        quantita: d.quantita,
        unita: d.unita as UnitaLottoProduzione,
      })),
  }));
}

async function leggiSpedizione(tx: Tx, sedeId: string, id: string) {
  const [s] = await spedizioniCon(tx, await elencoSpedizioni(tx, sedeId, { id }));
  return s ?? null;
}

export function rotteSpedizioni(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriCliente = z.object({ tenantId: z.uuid(), clienteId: z.uuid() });
  const parametriSpedizione = schemaParametriSede.extend({ spedizioneId: z.uuid() });

  app.get(
    '/clienti-spedizioni',
    {
      schema: {
        tags: ['spedizioni'],
        summary: 'Clienti delle spedizioni (destinatari dei lotti spediti)',
        security: [{ sessione: [] }],
        querystring: schemaFiltriClientiSpedizioni,
        response: { 200: schemaElencoClientiSpedizioni, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiediLetturaClienti(ctx);
      return withTenant(db, contestoDb(ctx), async (tx) => ({
        clienti: (await elencoClienti(tx, req.query)).map(voceCliente),
      }));
    },
  );

  app.get(
    '/clienti-spedizioni.csv',
    {
      schema: {
        tags: ['spedizioni'],
        summary: 'Elenco CSV dei clienti delle spedizioni',
        security: [{ sessione: [] }],
        response: { 200: z.string(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'lettura');
      const clienti = await withTenant(db, contestoDb(ctx), async (tx) => {
        const righe = await elencoClienti(tx, { tutti: true });
        await audit(tx, contestoAudit(ctx), {
          azione: 'export',
          entitaTipo: 'cliente',
          dopo: { formato: 'csv', righe: righe.length },
        });
        return righe.map(voceCliente);
      });
      return reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header('content-disposition', 'attachment; filename="clienti-spedizioni.csv"')
        .send(
          csv(
            COLONNE_CSV_CLIENTI_SPEDIZIONI.map((c) => c.intestazione),
            clienti.map((c) => [
              c.ragioneSociale,
              c.partitaIva ?? '',
              c.indirizzo ?? '',
              c.cap ?? '',
              c.citta ?? '',
              c.provincia ?? '',
              c.nazione ?? '',
              c.email ?? '',
              c.telefono ?? '',
              c.referente ?? '',
              c.note ?? '',
              c.spedizioni,
              c.attivo ? 'sì' : 'no',
            ]),
          ),
        );
    },
  );

  app.post(
    '/clienti-spedizioni',
    {
      schema: {
        tags: ['spedizioni'],
        summary: 'Aggiunge un cliente delle spedizioni',
        security: [{ sessione: [] }],
        body: schemaDatiClienteSpedizioni,
        response: { 201: schemaClienteSpedizioni, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      const c = await withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await creaCliente(tx, {
          tenantId: ctx.tenantId,
          ragioneSociale: b.ragioneSociale,
          partitaIva: b.partitaIva ?? null,
          indirizzo: b.indirizzo ?? null,
          cap: b.cap ?? null,
          citta: b.citta ?? null,
          provincia: b.provincia ?? null,
          nazione: b.nazione ?? null,
          email: b.email ?? null,
          telefono: b.telefono ?? null,
          referente: b.referente ?? null,
          note: b.note ?? null,
          creatoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'cliente',
          entitaId: r.id,
          dopo: datiAudit(r),
        });
        return voceCliente({ cliente: r, spedizioni: 0 });
      });
      return reply.code(201).send(c);
    },
  );

  app.post(
    '/clienti-spedizioni/importa',
    {
      bodyLimit: LIMITE_CORPO_IMPORT,
      schema: {
        tags: ['spedizioni'],
        summary: 'Import CSV dei clienti: anteprima, poi conferma (tutto o niente)',
        security: [{ sessione: [] }],
        body: schemaRichiestaImportCsv,
        response: { 200: schemaEsitoImportCsv, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      // Come la creazione singola: importa solo chi può già aggiungere un cliente a mano.
      richiedi(ctx, 'anagrafica', 'scrittura');
      const b = req.body;
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const trova = indiceClientiCsv(await tuttiIClienti(tx));
        const analisi = analizzaCsvTabella(b.csv, {
          colonne: COLONNE_CSV_CLIENTI_SPEDIZIONI,
          obbligatori: ['ragioneSociale'],
          schema: schemaDatiClienteSpedizioni,
          campoNome: 'ragioneSociale',
          chiavi: chiaviClienteCsv,
          esistente: (d) => trova(d) !== undefined,
        });
        return applicaImportCsv(analisi, b, {
          trova,
          crea: async (d) => {
            const r = await creaCliente(tx, {
              tenantId: ctx.tenantId,
              ragioneSociale: d.ragioneSociale,
              partitaIva: d.partitaIva ?? null,
              indirizzo: d.indirizzo ?? null,
              cap: d.cap ?? null,
              citta: d.citta ?? null,
              provincia: d.provincia ?? null,
              nazione: d.nazione ?? null,
              email: d.email ?? null,
              telefono: d.telefono ?? null,
              referente: d.referente ?? null,
              note: d.note ?? null,
              creatoDa: ctx.userId,
            });
            await audit(tx, contestoAudit(ctx), {
              azione: 'crea',
              entitaTipo: 'cliente',
              entitaId: r.id,
              dopo: { ...datiAudit(r), origine: 'import CSV' },
            });
          },
          aggiorna: async (prima, d, presenti) => {
            // Solo le colonne del file: le altre restano com'erano. Lo stato attivo non cambia.
            const campi = Object.fromEntries(
              Object.entries(d).filter(([k, v]) => presenti.includes(k) && v !== undefined),
            );
            const dopo = await modificaCliente(tx, prima.id, campi);
            if (!dopo) throw nonTrovato();
            await audit(tx, contestoAudit(ctx), {
              azione: 'modifica',
              entitaTipo: 'cliente',
              entitaId: dopo.id,
              prima: datiAudit(prima),
              dopo: { ...datiAudit(dopo), origine: 'import CSV' },
            });
          },
        });
      });
    },
  );

  app.patch(
    '/clienti-spedizioni/:clienteId',
    {
      schema: {
        tags: ['spedizioni'],
        summary: 'Modifica, disattiva o riattiva un cliente delle spedizioni',
        security: [{ sessione: [] }],
        params: parametriCliente,
        body: schemaModificaClienteSpedizioni,
        response: { 200: schemaClienteSpedizioni, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'anagrafica', 'scrittura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiCliente(tx, req.params.clienteId);
        if (!prima) throw nonTrovato();
        const dopo = await modificaCliente(tx, prima.id, req.body);
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione:
            prima.attivo !== dopo.attivo ? (dopo.attivo ? 'riattiva' : 'disattiva') : 'modifica',
          entitaTipo: 'cliente',
          entitaId: dopo.id,
          prima: datiAudit(prima),
          dopo: datiAudit(dopo),
        });
        const [r] = await elencoClienti(tx, { id: dopo.id });
        if (!r) throw nonTrovato();
        return voceCliente(r);
      });
    },
  );

  app.get(
    '/sedi/:sedeId/spedizioni',
    {
      schema: {
        tags: ['spedizioni'],
        summary: 'Spedizioni della sede, dalla più recente',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriSpedizioni,
        response: { 200: schemaElencoSpedizioni, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'spedizioni', 'lettura', req.params.sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => ({
        spedizioni: await spedizioniCon(
          tx,
          await elencoSpedizioni(tx, req.params.sedeId, req.query),
        ),
      }));
    },
  );

  app.get(
    '/sedi/:sedeId/spedizioni.csv',
    {
      schema: {
        tags: ['spedizioni'],
        summary: 'Elenco CSV delle spedizioni della sede (una riga per lotto spedito)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        querystring: schemaFiltriSpedizioni,
        response: { 200: z.string(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'spedizioni', 'lettura', sedeId);
      const filtri: FiltriSpedizioni = req.query;
      const spedizioni = await withTenant(db, contestoDb(ctx), async (tx) => {
        const s = await spedizioniCon(tx, await elencoSpedizioni(tx, sedeId, filtri));
        await audit(tx, contestoAudit(ctx), {
          azione: 'export',
          entitaTipo: 'spedizione',
          sedeId,
          dopo: { formato: 'csv', righe: s.length, filtri },
        });
        return s;
      });
      return reply
        .header('content-type', 'text/csv; charset=utf-8')
        .header('content-disposition', 'attachment; filename="spedizioni.csv"')
        .send(
          csv(
            [
              'Data',
              'Cliente',
              'Città',
              'Documento',
              'Lotto',
              'Prodotto',
              'Scadenza',
              'Quantità',
              'Unità',
            ],
            spedizioni.flatMap((s) =>
              s.righe.map((r) => [
                dataIt(s.speditaIl),
                s.cliente,
                s.citta ?? '',
                s.documento ?? '',
                r.codice,
                r.prodotto,
                dataIt(r.scadenza),
                r.quantita,
                r.unita,
              ]),
            ),
          ),
        );
    },
  );

  app.post(
    '/sedi/:sedeId/spedizioni',
    {
      schema: {
        tags: ['spedizioni'],
        summary: 'Registra una spedizione di lotti di produzione a un cliente',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaDatiSpedizione,
        response: { 201: schemaSpedizione, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'spedizioni', 'scrittura', sedeId);
      const b = req.body;
      const creata = await withTenant(db, contestoDb(ctx), async (tx) => {
        const cliente = await leggiCliente(tx, b.clienteId);
        if (!cliente?.attivo)
          throw new ErroreApi(
            422,
            'CLIENTE_NON_VALIDO',
            'ClienteSpedizioni inesistente o disattivato',
          );
        const ids = b.righe.map((r) => r.lottoProduzioneId);
        if (new Set(ids).size !== ids.length)
          throw new ErroreApi(422, 'LOTTO_RIPETUTO', 'Ogni lotto si indica una volta sola');
        // Lotti bloccati fino alla fine della transazione: due spedizioni in parallelo non
        // superano il residuo.
        const { produzioni } = await bloccaLottiDaConsumare(tx, { lotti: [], produzioni: ids });
        for (const r of b.righe) {
          const p = produzioni.find((x) => x.id === r.lottoProduzioneId);
          if (
            p?.sedeId !== sedeId ||
            !lottoUtilizzabile(p.stato as StatoLottoProduzione, p.residuo)
          )
            throw new ErroreApi(
              422,
              'LOTTO_NON_SPEDIBILE',
              'Lotto bloccato, richiamato, esaurito o di un’altra sede',
              { lottoProduzioneId: r.lottoProduzioneId },
            );
          if (arrotonda(p.residuo) < r.quantita)
            throw new ErroreApi(422, 'GIACENZA_INSUFFICIENTE', 'Quantità oltre il residuo', {
              lottoProduzioneId: p.id,
              residuo: arrotonda(p.residuo),
            });
        }
        const id = await creaSpedizione(
          tx,
          {
            tenantId: ctx.tenantId,
            sedeId,
            clienteId: cliente.id,
            speditaIl: b.speditaIl,
            documento: b.documento ?? null,
            note: b.note ?? null,
            creatoDa: ctx.userId,
          },
          b.righe,
        );
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'spedizione',
          entitaId: id,
          sedeId,
          dopo: {
            clienteId: cliente.id,
            speditaIl: b.speditaIl,
            documento: b.documento ?? null,
            righe: b.righe,
          },
        });
        return leggiSpedizione(tx, sedeId, id);
      });
      if (!creata) throw nonTrovato();
      return reply.code(201).send(creata);
    },
  );

  app.delete(
    '/sedi/:sedeId/spedizioni/:spedizioneId',
    {
      schema: {
        tags: ['spedizioni'],
        summary: 'Elimina una spedizione registrata per errore (il residuo dei lotti torna)',
        security: [{ sessione: [] }],
        params: parametriSpedizione,
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, spedizioneId } = req.params;
      richiedi(ctx, 'spedizioni', 'approvazione', sedeId);
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const s = await leggiSpedizione(tx, sedeId, spedizioneId);
        if (!s) throw nonTrovato();
        await eliminaSpedizione(tx, spedizioneId);
        await audit(tx, contestoAudit(ctx), {
          azione: 'elimina',
          entitaTipo: 'spedizione',
          entitaId: spedizioneId,
          sedeId,
          prima: {
            clienteId: s.clienteId,
            speditaIl: s.speditaIl,
            documento: s.documento,
            righe: s.righe.map((r) => ({
              lottoProduzioneId: r.lottoProduzioneId,
              quantita: r.quantita,
            })),
          },
        });
      });
      return reply.code(204).send(null);
    },
  );
}
