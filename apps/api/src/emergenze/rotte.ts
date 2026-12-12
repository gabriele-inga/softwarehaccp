/**
 * F-209: pulsante di emergenza (docs/06, docs/ricerche/F-209-emergenze.md).
 * - Tipi di emergenza dell'azienda: lettura con `registri`, scrittura con `config_registri`.
 * - Attivazione (due passaggi: `conferma: true` dopo la scelta) con `registri` in scrittura sulla
 *   sede: copia del tipo, NC aperta con la gravità del tipo, timeline, audit, notifica
 *   `emergenza.attivata` ai ruoli del tipo.
 * - Timeline (passi fatti, note, foto) con `registri` in scrittura; chiusura con l'esito con
 *   l'approvazione su `registri`. La verifica firmata si fa sulla NC (F-053).
 */
import {
  accodaNotifica,
  aggiungiEventoEmergenza,
  audit,
  chiudiEmergenza,
  collegaNcEmergenza,
  creaEmergenza,
  creaTipoEmergenza,
  elencoEmergenze,
  elencoTipiEmergenza,
  eventiEmergenze,
  leggiEmergenza,
  leggiFile,
  leggiSede,
  leggiTipoEmergenza,
  modificaTipoEmergenza,
  nomiUtenti,
  withTenant,
  type Db,
  type RigaEmergenza,
  type RigaEventoEmergenza,
  type RigaTipoEmergenza,
  type Tx,
} from '@haccp/db';
import {
  EVENTI_NOTIFICA,
  passiFatti,
  schemaAttivazioneEmergenza,
  schemaChiusuraEmergenza,
  schemaDatiTipoEmergenza,
  schemaDettaglioEmergenza,
  schemaElencoEmergenze,
  schemaElencoTipiEmergenza,
  schemaErrore,
  schemaNuovoEventoEmergenza,
  schemaParametriSede,
  schemaPassoEmergenza,
  schemaTipoEmergenza,
  type DettaglioEmergenza,
  type PassoEmergenza,
  type Ruolo,
  type TipoEmergenza,
  type TipoEventoEmergenza,
  type VoceEmergenza,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi, inviaErrore } from '../errori.js';
import { apriNc, controllaGravita } from '../nc/servizio.js';
import { Limitatore, type Limite } from '../sicurezza.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const nonTrovata = () => new ErroreApi(404, 'NON_TROVATO', 'Emergenza non trovata');
const passiDi = (v: unknown): PassoEmergenza[] => z.array(schemaPassoEmergenza).parse(v);

function tipoPubblico(r: RigaTipoEmergenza): TipoEmergenza {
  return {
    id: r.id,
    nome: r.nome,
    descrizione: r.descrizione,
    passi: passiDi(r.passi),
    contatti: r.contatti,
    gravitaId: r.gravitaId,
    ruoliAvviso: r.ruoliAvviso as Ruolo[],
    tracciabilita: r.tracciabilita,
    attivo: r.attivo,
  };
}

async function voci(
  tx: Tx,
  righe: { e: RigaEmergenza; ncCodice: string | null }[],
): Promise<{ voci: VoceEmergenza[]; eventi: RigaEventoEmergenza[]; nomi: Map<string, string> }> {
  const eventi = await eventiEmergenze(
    tx,
    righe.map((r) => r.e.id),
  );
  const nomi = await nomiUtenti(tx, [
    ...righe.flatMap((r) => [r.e.attivataDa, ...(r.e.chiusaDa ? [r.e.chiusaDa] : [])]),
    ...eventi.map((e) => e.utenteId),
  ]);
  const nome = (id: string) => nomi.get(id) ?? '';
  return {
    voci: righe.map(({ e, ncCodice }) => ({
      id: e.id,
      sedeId: e.sedeId,
      tipoId: e.tipoId,
      nomeTipo: e.nomeTipo,
      motivo: e.motivo,
      tracciabilita: e.tracciabilita,
      ncId: e.ncId,
      ncCodice,
      attivataDa: nome(e.attivataDa),
      attivataIl: e.attivataIl.toISOString(),
      chiusaDa: e.chiusaDa ? nome(e.chiusaDa) : null,
      chiusaIl: e.chiusaIl?.toISOString() ?? null,
      esito: e.esito,
      passiFatti: passiFatti(eventi.filter((x) => x.emergenzaId === e.id)),
      numeroPassi: passiDi(e.passi).length,
    })),
    eventi,
    nomi,
  };
}

async function dettaglio(tx: Tx, sedeId: string, id: string): Promise<DettaglioEmergenza> {
  const r = await leggiEmergenza(tx, sedeId, id);
  if (!r) throw nonTrovata();
  const {
    voci: [v],
    eventi,
    nomi,
  } = await voci(tx, [r]);
  if (!v) throw nonTrovata();
  return {
    ...v,
    passi: passiDi(r.e.passi),
    contatti: r.e.contatti,
    eventi: eventi.map((e) => ({
      id: e.id,
      il: e.il.toISOString(),
      utente: nomi.get(e.utenteId) ?? '',
      tipo: e.tipo as TipoEventoEmergenza,
      passo: e.passo,
      testo: e.testo,
      fileId: e.fileId,
    })),
  };
}

/**
 * F-211: parametri tecnici di sicurezza (non HACCP). Attivazioni per utente e sede in una
 * finestra (contro raffiche di avvisi e NC da un dispositivo o un account fuori controllo) ed
 * eventi massimi della timeline di un'emergenza.
 */
export const LIMITI_EMERGENZE = {
  attivazioni: { massimo: 5, finestraSecondi: 10 * 60 } satisfies Limite,
  eventiPerEmergenza: 500,
};

/** Testo fisso dell'avviso: il motivo (anche dati sulla salute) resta nell'app, non sul telefono. */
export const CORPO_AVVISO_EMERGENZA = 'Apri l’app per i dettagli e i passi da seguire.';

export function rotteEmergenze(
  istanza: FastifyInstance,
  { db, limitatore = new Limitatore() }: { db: Db; limitatore?: Limitatore },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriEmergenza = schemaParametriSede.extend({ emergenzaId: z.uuid() });

  app.get(
    '/emergenze/tipi',
    {
      schema: {
        tags: ['emergenze'],
        summary: 'Tipi di emergenza dell’azienda',
        security: [{ sessione: [] }],
        response: { 200: schemaElencoTipiEmergenza, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'registri', 'lettura');
      const tipi = await withTenant(db, contestoDb(ctx), (tx) => elencoTipiEmergenza(tx));
      return { tipi: tipi.map(tipoPubblico) };
    },
  );

  app.post(
    '/emergenze/tipi',
    {
      schema: {
        tags: ['emergenze'],
        summary: 'Nuovo tipo di emergenza',
        security: [{ sessione: [] }],
        body: schemaDatiTipoEmergenza,
        response: { 201: schemaTipoEmergenza, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      const tipo = await withTenant(db, contestoDb(ctx), async (tx) => {
        await controllaGravita(tx, req.body.gravitaId);
        const r = await creaTipoEmergenza(tx, { tenantId: ctx.tenantId, ...req.body });
        const t = tipoPubblico(r);
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'emergenza_tipo',
          entitaId: r.id,
          dopo: t,
        });
        return t;
      });
      return reply.code(201).send(tipo);
    },
  );

  app.put(
    '/emergenze/tipi/:tipoId',
    {
      schema: {
        tags: ['emergenze'],
        summary: 'Modifica un tipo di emergenza (le emergenze già attivate restano come erano)',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid(), tipoId: z.uuid() }),
        body: schemaDatiTipoEmergenza,
        response: { 200: schemaTipoEmergenza, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'config_registri', 'scrittura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await leggiTipoEmergenza(tx, req.params.tipoId);
        if (!prima) throw new ErroreApi(404, 'NON_TROVATO', 'Tipo di emergenza non trovato');
        await controllaGravita(tx, req.body.gravitaId);
        const r = await modificaTipoEmergenza(tx, prima.id, req.body);
        if (!r) throw new ErroreApi(404, 'NON_TROVATO', 'Tipo di emergenza non trovato');
        const t = tipoPubblico(r);
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'emergenza_tipo',
          entitaId: r.id,
          prima: tipoPubblico(prima),
          dopo: t,
        });
        return t;
      });
    },
  );

  app.get(
    '/sedi/:sedeId/emergenze',
    {
      schema: {
        tags: ['emergenze'],
        summary: 'Emergenze della sede, le più recenti prima',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaElencoEmergenze, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'lettura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => ({
        emergenze: (await voci(tx, await elencoEmergenze(tx, sedeId))).voci,
      }));
    },
  );

  app.get(
    '/sedi/:sedeId/emergenze/:emergenzaId',
    {
      schema: {
        tags: ['emergenze'],
        summary: 'Emergenza con passi, contatti e timeline',
        security: [{ sessione: [] }],
        params: parametriEmergenza,
        response: { 200: schemaDettaglioEmergenza, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, emergenzaId } = req.params;
      richiedi(ctx, 'registri', 'lettura', sedeId);
      return withTenant(db, contestoDb(ctx), (tx) => dettaglio(tx, sedeId, emergenzaId));
    },
  );

  app.post(
    '/sedi/:sedeId/emergenze',
    {
      schema: {
        tags: ['emergenze'],
        summary: 'Attiva un’emergenza (apre la NC, avvisa i ruoli del tipo)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaAttivazioneEmergenza,
        response: { 201: schemaDettaglioEmergenza, 429: schemaErrore, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      const attesa = limitatore.consuma(
        `emergenza:${ctx.tenantId}:${sedeId}:${ctx.userId}`,
        LIMITI_EMERGENZE.attivazioni,
      );
      if (attesa !== null) {
        reply.header('retry-after', String(attesa));
        return inviaErrore(
          reply,
          429,
          'TROPPI_TENTATIVI',
          'Troppe emergenze attivate in poco tempo: usa quella già aperta',
          { riprovaTraSecondi: attesa },
        );
      }
      const d = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovata();
        const tipo = await leggiTipoEmergenza(tx, req.body.tipoId);
        if (!tipo?.attivo) {
          throw new ErroreApi(422, 'TIPO_NON_VALIDO', 'Tipo di emergenza non valido');
        }
        const e = await creaEmergenza(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          tipoId: tipo.id,
          nomeTipo: tipo.nome,
          passi: passiDi(tipo.passi),
          contatti: tipo.contatti,
          tracciabilita: tipo.tracciabilita,
          motivo: req.body.motivo,
          attivataDa: ctx.userId,
        });
        const nc = await apriNc(tx, ctx, {
          sedeId,
          origine: 'manuale',
          titolo: `Emergenza: ${tipo.nome}`.slice(0, 200),
          descrizione: req.body.motivo,
          gravitaId: tipo.gravitaId,
          rilevataIl: e.attivataIl,
        });
        if (nc) await collegaNcEmergenza(tx, e.id, nc.id);
        await aggiungiEventoEmergenza(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          emergenzaId: e.id,
          utenteId: ctx.userId,
          tipo: 'attivazione',
          passo: null,
          testo: req.body.motivo,
          fileId: null,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'emergenza',
          entitaId: e.id,
          sedeId,
          dopo: { tipo: tipo.nome, motivo: req.body.motivo, ncId: nc?.id ?? null },
        });
        const predefiniti = EVENTI_NOTIFICA.find((x) => x.evento === 'emergenza.attivata');
        await accodaNotifica(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          evento: 'emergenza.attivata',
          chiave: `emergenza:${e.id}:attivata`,
          titolo: `Emergenza: ${tipo.nome}`,
          corpo: CORPO_AVVISO_EMERGENZA,
          link: `/t/${ctx.tenantId}/emergenze/${e.id}`,
          ruoli:
            tipo.ruoliAvviso.length > 0 ? tipo.ruoliAvviso : [...(predefiniti?.predefiniti ?? [])],
          escludi: [ctx.userId],
        });
        return dettaglio(tx, sedeId, e.id);
      });
      return reply.code(201).send(d);
    },
  );

  app.post(
    '/sedi/:sedeId/emergenze/:emergenzaId/eventi',
    {
      schema: {
        tags: ['emergenze'],
        summary: 'Aggiunge alla timeline un passo fatto, una nota o una foto',
        security: [{ sessione: [] }],
        params: parametriEmergenza,
        body: schemaNuovoEventoEmergenza,
        response: { 201: schemaDettaglioEmergenza, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, emergenzaId } = req.params;
      richiedi(ctx, 'registri', 'scrittura', sedeId);
      const b = req.body;
      const d = await withTenant(db, contestoDb(ctx), async (tx) => {
        const r = await leggiEmergenza(tx, sedeId, emergenzaId);
        if (!r) throw nonTrovata();
        if (r.e.chiusaIl) throw new ErroreApi(409, 'EMERGENZA_CHIUSA', 'L’emergenza è chiusa');
        if (
          (await eventiEmergenze(tx, [emergenzaId])).length >= LIMITI_EMERGENZE.eventiPerEmergenza
        )
          throw new ErroreApi(
            409,
            'TROPPI_EVENTI',
            'Troppe voci nella timeline: chiudi l’emergenza o aprine una nuova',
          );
        if (b.tipo === 'passo' && b.passo >= passiDi(r.e.passi).length) {
          throw new ErroreApi(422, 'PASSO_NON_VALIDO', 'Passo non valido');
        }
        if (b.tipo === 'foto') {
          const f = await leggiFile(tx, b.fileId);
          if (f?.stato !== 'caricato' || f.funzionalita !== 'registri' || f.sedeId !== sedeId) {
            throw new ErroreApi(422, 'FILE_NON_VALIDO', 'File non caricato o di un’altra sede');
          }
        }
        const ev = await aggiungiEventoEmergenza(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          emergenzaId,
          utenteId: ctx.userId,
          tipo: b.tipo,
          passo: b.tipo === 'passo' ? b.passo : null,
          testo: b.testo,
          fileId: b.tipo === 'foto' ? b.fileId : null,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'aggiorna',
          entitaTipo: 'emergenza',
          entitaId: emergenzaId,
          sedeId,
          dopo: { evento: ev.tipo, passo: ev.passo, testo: ev.testo, fileId: ev.fileId },
        });
        return dettaglio(tx, sedeId, emergenzaId);
      });
      return reply.code(201).send(d);
    },
  );

  app.post(
    '/sedi/:sedeId/emergenze/:emergenzaId/chiusura',
    {
      schema: {
        tags: ['emergenze'],
        summary: 'Chiude l’emergenza con l’esito',
        security: [{ sessione: [] }],
        params: parametriEmergenza,
        body: schemaChiusuraEmergenza,
        response: { 200: schemaDettaglioEmergenza, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, emergenzaId } = req.params;
      richiedi(ctx, 'registri', 'approvazione', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiEmergenza(tx, sedeId, emergenzaId))) throw nonTrovata();
        const r = await chiudiEmergenza(tx, sedeId, emergenzaId, {
          chiusaDa: ctx.userId,
          esito: req.body.esito,
        });
        if (!r) throw new ErroreApi(409, 'EMERGENZA_CHIUSA', 'L’emergenza è già chiusa');
        await aggiungiEventoEmergenza(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          emergenzaId,
          utenteId: ctx.userId,
          tipo: 'chiusura',
          passo: null,
          testo: req.body.esito,
          fileId: null,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'chiude',
          entitaTipo: 'emergenza',
          entitaId: emergenzaId,
          sedeId,
          prima: { chiusa: false },
          dopo: { chiusa: true, esito: req.body.esito },
        });
        return dettaglio(tx, sedeId, emergenzaId);
      });
    },
  );
}
