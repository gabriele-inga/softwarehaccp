/**
 * Cultura della sicurezza alimentare (F-233, sblocca F-107; docs/06). Fonte delle scelte:
 * docs/ricerche/F-233-cultura-sicurezza-alimentare.md.
 *
 * - Pagina della sede: riepilogo per punto del cap. XI bis (evidenze registrate + indicatori
 *   ricavati dai dati già presenti: formazione, NC, revisioni e riesame del piano, verifiche),
 *   evidenze, comunicazioni, segnalazioni, impostazioni. Lettura con `piano` in lettura.
 * - Evidenze, comunicazioni, impostazioni, gestione delle segnalazioni: `piano` in scrittura.
 * - Presa visione (facoltativa, se chiesta dalla comunicazione): chi ne è destinatario.
 * - Segnalazione del personale: `nc` in scrittura; trasformarla in NC: anche `piano` in
 *   scrittura (NC con origine `manuale`, collegata alla segnalazione).
 * - Sezione del piano: `POST /versioni/:id/sezione-cultura` aggiunge alla bozza la sezione con la
 *   chiave `CHIAVE_SEZIONE_CULTURA` e i soli titoli dei punti.
 * Nessuna frequenza, soglia o giudizio di adeguatezza; tutto nell'audit.
 */
import {
  accodaNotifica,
  audit,
  chiudiSegnalazione,
  conteggiCultura,
  creaComunicazione,
  creaEvidenzaCultura,
  creaSegnalazione,
  creaSezione,
  elencoComunicazioni,
  elencoEvidenzeCultura,
  elencoPiani,
  elencoSegnalazioni,
  leggiComunicazione,
  leggiEvidenzaCultura,
  leggiFile,
  leggiImpostazioniCultura,
  leggiSede,
  leggiSegnalazione,
  modificaEvidenzaCultura,
  nomiUtenti,
  preseVisione,
  registraPresaVisione,
  salvaImpostazioniCultura,
  sezioniVersione,
  versioniPiano,
  withTenant,
  type Db,
  type RigaComunicazione,
  type RigaEvidenzaCultura,
  type RigaSegnalazione,
  type Tx,
} from '@haccp/db';
import {
  CHIAVE_SEZIONE_CULTURA,
  RUOLI,
  TITOLO_SEZIONE_CULTURA,
  can,
  contenutoSezioneCultura,
  dataLocale,
  riepilogoCultura,
  schemaComunicazione,
  schemaDatiComunicazione,
  schemaDatiEvidenzaCultura,
  schemaDatiSegnalazione,
  schemaErrore,
  schemaEvidenzaCultura,
  schemaGestioneSegnalazione,
  schemaImpostazioniCultura,
  schemaMedieQuestionario,
  schemaModificaEvidenzaCultura,
  schemaPaginaCultura,
  schemaParametriSede,
  schemaSegnalazione,
  schemaSezionePiano,
  type Comunicazione,
  type ComponenteCultura,
  type DatiRiepilogoCultura,
  type EvidenzaCultura,
  type PuntoRiepilogoCultura,
  type Ruolo,
  type Segnalazione,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroreApi } from '../errori.js';
import { apriNc } from '../nc/servizio.js';
import { bozzaModificabile } from '../piano/rotte.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';

const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};

const parametriId = schemaParametriSede.extend({ id: z.uuid() });
const iso = (d: Date) => d.toISOString();

const gestisce = (ctx: ContestoRichiesta, sedeId: string) => can(ctx, 'piano', 'scrittura', sedeId);

/** Chi riceve una comunicazione: tutti (nessun ruolo indicato) o i ruoli indicati. */
const destinatario = (ctx: ContestoRichiesta, c: RigaComunicazione) =>
  c.destinatariRuoli.length === 0 || c.destinatariRuoli.includes(ctx.ruolo);

function evidenzaPubblica(e: RigaEvidenzaCultura, nomi: Map<string, string>): EvidenzaCultura {
  const medie = schemaMedieQuestionario.safeParse(e.medie);
  return {
    id: e.id,
    sedeId: e.sedeId,
    data: e.data,
    componente: e.componente as ComponenteCultura,
    tipo: e.tipo,
    descrizione: e.descrizione,
    partecipanti: e.partecipanti,
    medie: e.medie === null || !medie.success ? null : medie.data,
    allegati: e.allegati,
    registratoDa: nomi.get(e.registratoDa) ?? null,
  };
}

function segnalazionePubblica(
  ctx: ContestoRichiesta,
  s: RigaSegnalazione,
  nomi: Map<string, string>,
): Segnalazione {
  return {
    id: s.id,
    sedeId: s.sedeId,
    testo: s.testo,
    autore: nomi.get(s.autoreId) ?? null,
    mia: s.autoreId === ctx.userId,
    stato: s.stato as Segnalazione['stato'],
    ncId: s.ncId,
    notaGestione: s.notaGestione,
    creataIl: iso(s.creatoIl),
    gestitaIl: s.gestitaIl ? iso(s.gestitaIl) : null,
  };
}

async function comunicazioniPubbliche(
  tx: Tx,
  ctx: ContestoRichiesta,
  righe: RigaComunicazione[],
  gestione: boolean,
): Promise<Comunicazione[]> {
  const ids = righe.map((c) => c.id);
  const letture = gestione ? await preseVisione(tx, ids) : await preseVisione(tx, ids, ctx.userId);
  const nomi = await nomiUtenti(tx, [
    ...righe.map((c) => c.pubblicataDa),
    ...letture.map((l) => l.utenteId),
  ]);
  return righe.map((c) => {
    const mie = letture.find((l) => l.comunicazioneId === c.id && l.utenteId === ctx.userId);
    return {
      id: c.id,
      sedeId: c.sedeId,
      titolo: c.titolo,
      testo: c.testo,
      componente: c.componente as ComponenteCultura,
      destinatariRuoli: c.destinatariRuoli as Ruolo[],
      presaVisione: c.presaVisione,
      notifica: c.notifica,
      allegati: c.allegati,
      pubblicataDa: nomi.get(c.pubblicataDa) ?? null,
      pubblicataIl: iso(c.pubblicataIl),
      lettaIl: mie ? iso(mie.lettaIl) : null,
      letture: gestione
        ? letture
            .filter((l) => l.comunicazioneId === c.id)
            .map((l) => ({ nome: nomi.get(l.utenteId) ?? '', lettaIl: iso(l.lettaIl) }))
        : [],
    };
  });
}

/** Gli allegati sono file della funzionalità `piano` caricati per la stessa sede. */
async function controllaAllegati(tx: Tx, allegati: readonly string[], sedeId: string) {
  for (const fileId of allegati) {
    const f = await leggiFile(tx, fileId);
    if (f?.stato !== 'caricato' || f.funzionalita !== 'piano' || f.sedeId !== sedeId) {
      throw new ErroreApi(422, 'ALLEGATO_NON_VALIDO', 'Allegato non caricato o di un’altra sede');
    }
  }
}

/** Il questionario (con le sue medie) si registra solo se la sede l'ha attivato. */
async function controllaMedie(tx: Tx, sedeId: string, medie: unknown) {
  if (medie === null || medie === undefined) return;
  if (!(await leggiImpostazioniCultura(tx, sedeId)).questionarioAttivo) {
    throw new ErroreApi(
      422,
      'QUESTIONARIO_NON_ATTIVO',
      'Il questionario al personale non è attivo per questa sede',
    );
  }
}

/** Riepilogo per punto della sezione, per le sedi e i piani indicati. */
export async function riepilogoCulturaDi(
  tx: Tx,
  ambito: { sedeIds: string[] | null; pianoIds: string[] },
): Promise<PuntoRiepilogoCultura[]> {
  const c = await conteggiCultura(tx, { ...ambito, oggi: dataLocale(new Date()) });
  return riepilogoCultura(c as DatiRiepilogoCultura);
}

export function rotteCultura(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/sedi/:sedeId/cultura',
    {
      schema: {
        tags: ['cultura'],
        summary:
          'Cultura della sicurezza alimentare della sede: riepilogo per punto, evidenze, comunicazioni, segnalazioni',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        response: { 200: schemaPaginaCultura, 403: schemaErrore, 404: schemaErrore },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'piano', 'lettura', sedeId);
      const gestione = gestisce(ctx, sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const piani = (await elencoPiani(tx)).filter(
          (p) =>
            (p.sedeId === null || p.sedeId === sedeId) &&
            can(ctx, 'piano', 'lettura', p.sedeId ?? undefined),
        );
        const pianiPubblici = [];
        for (const p of piani) {
          const [ultima] = await versioniPiano(tx, p.id);
          const sezioni = ultima ? await sezioniVersione(tx, ultima.id) : [];
          pianiPubblici.push({
            id: p.id,
            titolo: p.titolo,
            conSezione: sezioni.some((s) => s.chiave === CHIAVE_SEZIONE_CULTURA),
            bozzaId: ultima?.stato === 'bozza' ? ultima.id : null,
          });
        }
        const evidenze = await elencoEvidenzeCultura(tx, sedeId);
        const comunicazioni = (await elencoComunicazioni(tx, sedeId)).filter(
          (c) => gestione || destinatario(ctx, c),
        );
        const segnalazioni = await elencoSegnalazioni(
          tx,
          sedeId,
          gestione ? undefined : ctx.userId,
        );
        const nomi = await nomiUtenti(tx, [
          ...evidenze.map((e) => e.registratoDa),
          ...segnalazioni.map((s) => s.autoreId),
        ]);
        return {
          sedeId,
          riepilogo: await riepilogoCulturaDi(tx, {
            sedeIds: [sedeId],
            pianoIds: piani.map((p) => p.id),
          }),
          evidenze: evidenze.map((e) => evidenzaPubblica(e, nomi)),
          comunicazioni: await comunicazioniPubbliche(tx, ctx, comunicazioni, gestione),
          segnalazioni: segnalazioni.map((s) => segnalazionePubblica(ctx, s, nomi)),
          impostazioni: await leggiImpostazioniCultura(tx, sedeId),
          piani: pianiPubblici,
          gestione,
          segnala: can(ctx, 'nc', 'scrittura', sedeId),
        };
      });
    },
  );

  app.put(
    '/sedi/:sedeId/cultura/impostazioni',
    {
      schema: {
        tags: ['cultura'],
        summary: 'Impostazioni della sede (questionario facoltativo, spento di default)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaImpostazioniCultura,
        response: { 200: schemaImpostazioniCultura, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'piano', 'scrittura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const prima = await leggiImpostazioniCultura(tx, sedeId);
        await salvaImpostazioniCultura(tx, { tenantId: ctx.tenantId, sedeId, ...req.body });
        if (prima.questionarioAttivo !== req.body.questionarioAttivo) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'cultura_impostazioni',
            entitaId: sedeId,
            sedeId,
            prima,
            dopo: req.body,
          });
        }
        return req.body;
      });
    },
  );

  app.post(
    '/sedi/:sedeId/cultura/evidenze',
    {
      schema: {
        tags: ['cultura'],
        summary: 'Registra un’evidenza della cultura della sicurezza alimentare',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaDatiEvidenzaCultura,
        response: { 201: schemaEvidenzaCultura, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'piano', 'scrittura', sedeId);
      const b = req.body;
      if (b.data > dataLocale(new Date())) {
        throw new ErroreApi(422, 'DATA_NEL_FUTURO', 'La data dell’evidenza è nel futuro');
      }
      const e = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        await controllaMedie(tx, sedeId, b.medie);
        const allegati = [...new Set(b.allegati ?? [])];
        await controllaAllegati(tx, allegati, sedeId);
        const riga = await creaEvidenzaCultura(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          data: b.data,
          componente: b.componente,
          tipo: b.tipo,
          descrizione: b.descrizione,
          partecipanti: b.partecipanti ?? null,
          medie: b.medie ?? null,
          allegati,
          registratoDa: ctx.userId,
        });
        const pubblica = evidenzaPubblica(riga, await nomiUtenti(tx, [ctx.userId]));
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'evidenza_cultura',
          entitaId: riga.id,
          sedeId,
          dopo: { ...pubblica, registratoDa: ctx.userId },
        });
        return pubblica;
      });
      return reply.code(201).send(e);
    },
  );

  app.patch(
    '/sedi/:sedeId/cultura/evidenze/:id',
    {
      schema: {
        tags: ['cultura'],
        summary: 'Modifica un’evidenza',
        security: [{ sessione: [] }],
        params: parametriId,
        body: schemaModificaEvidenzaCultura,
        response: { 200: schemaEvidenzaCultura, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, id } = req.params;
      richiedi(ctx, 'piano', 'scrittura', sedeId);
      const b = req.body;
      if (b.data && b.data > dataLocale(new Date())) {
        throw new ErroreApi(422, 'DATA_NEL_FUTURO', 'La data dell’evidenza è nel futuro');
      }
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const attuale = await leggiEvidenzaCultura(tx, id);
        if (attuale?.sedeId !== sedeId) throw nonTrovato();
        await controllaMedie(tx, sedeId, b.medie);
        if (b.allegati) await controllaAllegati(tx, b.allegati, sedeId);
        const campi = Object.fromEntries(
          Object.entries({
            ...b,
            allegati: b.allegati ? [...new Set(b.allegati)] : undefined,
          }).filter(([, v]) => v !== undefined),
        );
        const riga = await modificaEvidenzaCultura(tx, id, campi);
        if (!riga) throw nonTrovato();
        const nomi = await nomiUtenti(tx, [riga.registratoDa]);
        const [prima, dopo] = [evidenzaPubblica(attuale, nomi), evidenzaPubblica(riga, nomi)];
        const cambiati = (Object.keys(dopo) as (keyof EvidenzaCultura)[]).filter(
          (k) => JSON.stringify(prima[k]) !== JSON.stringify(dopo[k]),
        );
        if (cambiati.length > 0) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'modifica',
            entitaTipo: 'evidenza_cultura',
            entitaId: id,
            sedeId,
            prima: Object.fromEntries(cambiati.map((k) => [k, prima[k]])),
            dopo: Object.fromEntries(cambiati.map((k) => [k, dopo[k]])),
          });
        }
        return dopo;
      });
    },
  );

  app.delete(
    '/sedi/:sedeId/cultura/evidenze/:id',
    {
      schema: {
        tags: ['cultura'],
        summary: 'Elimina un’evidenza (eliminazione logica, resta nell’audit)',
        security: [{ sessione: [] }],
        params: parametriId,
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId, id } = req.params;
      richiedi(ctx, 'piano', 'scrittura', sedeId);
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const attuale = await leggiEvidenzaCultura(tx, id);
        if (attuale?.sedeId !== sedeId) throw nonTrovato();
        await modificaEvidenzaCultura(tx, id, { eliminataIl: new Date() });
        await audit(tx, contestoAudit(ctx), {
          azione: 'elimina',
          entitaTipo: 'evidenza_cultura',
          entitaId: id,
          sedeId,
          prima: { ...evidenzaPubblica(attuale, new Map()) },
        });
      });
      return reply.code(204).send(null);
    },
  );

  app.post(
    '/sedi/:sedeId/cultura/comunicazioni',
    {
      schema: {
        tags: ['cultura'],
        summary:
          'Pubblica una comunicazione al personale (presa visione e notifica facoltative, spente di default)',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaDatiComunicazione,
        response: { 201: schemaComunicazione, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'piano', 'scrittura', sedeId);
      const b = req.body;
      const c = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const allegati = [...new Set(b.allegati ?? [])];
        await controllaAllegati(tx, allegati, sedeId);
        const riga = await creaComunicazione(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          titolo: b.titolo,
          testo: b.testo,
          componente: b.componente ?? 'comunicazione',
          destinatariRuoli: b.destinatariRuoli ?? [],
          presaVisione: b.presaVisione ?? false,
          notifica: b.notifica ?? false,
          allegati,
          pubblicataDa: ctx.userId,
        });
        const [pubblica] = await comunicazioniPubbliche(tx, ctx, [riga], true);
        if (!pubblica) throw new Error('comunicazione non letta');
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'comunicazione_personale',
          entitaId: riga.id,
          sedeId,
          dopo: {
            titolo: riga.titolo,
            componente: riga.componente,
            destinatariRuoli: riga.destinatariRuoli,
            presaVisione: riga.presaVisione,
            notifica: riga.notifica,
            allegati: riga.allegati,
          },
        });
        if (riga.notifica) {
          await accodaNotifica(tx, {
            tenantId: ctx.tenantId,
            sedeId,
            evento: 'cultura.comunicazione',
            chiave: `comunicazione:${riga.id}`,
            titolo: riga.titolo,
            corpo: riga.presaVisione ? 'Ti è chiesta la presa visione' : null,
            link: `/t/${ctx.tenantId}/cultura`,
            ruoli: riga.destinatariRuoli.length > 0 ? riga.destinatariRuoli : [...RUOLI],
            escludi: [ctx.userId],
          });
        }
        return pubblica;
      });
      return reply.code(201).send(c);
    },
  );

  app.post(
    '/sedi/:sedeId/cultura/comunicazioni/:id/presa-visione',
    {
      schema: {
        tags: ['cultura'],
        summary: 'Conferma la presa visione di una comunicazione (se la comunicazione la chiede)',
        security: [{ sessione: [] }],
        params: parametriId,
        response: { 200: schemaComunicazione, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, id } = req.params;
      richiedi(ctx, 'piano', 'lettura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const c = await leggiComunicazione(tx, id);
        if (c?.sedeId !== sedeId || !destinatario(ctx, c)) throw nonTrovato();
        if (!c.presaVisione) {
          throw new ErroreApi(
            422,
            'PRESA_VISIONE_NON_RICHIESTA',
            'Questa comunicazione non chiede la presa visione',
          );
        }
        const nuova = await registraPresaVisione(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          comunicazioneId: id,
          utenteId: ctx.userId,
        });
        if (nuova) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'crea',
            entitaTipo: 'presa_visione_comunicazione',
            entitaId: id,
            sedeId,
            dopo: { comunicazioneId: id, utenteId: ctx.userId },
          });
        }
        const [pubblica] = await comunicazioniPubbliche(tx, ctx, [c], gestisce(ctx, sedeId));
        if (!pubblica) throw nonTrovato();
        return pubblica;
      });
    },
  );

  app.post(
    '/sedi/:sedeId/cultura/segnalazioni',
    {
      schema: {
        tags: ['cultura'],
        summary: 'Segnalazione di una deviazione o di un problema da parte del personale',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaDatiSegnalazione,
        response: { 201: schemaSegnalazione, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'nc', 'scrittura', sedeId);
      const s = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const riga = await creaSegnalazione(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          testo: req.body.testo,
          autoreId: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'segnalazione_personale',
          entitaId: riga.id,
          sedeId,
          dopo: { testo: riga.testo },
        });
        await accodaNotifica(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          evento: 'cultura.segnalazione',
          chiave: `segnalazione:${riga.id}`,
          titolo: 'Nuova segnalazione dal personale',
          corpo: riga.testo.slice(0, 200),
          link: `/t/${ctx.tenantId}/cultura`,
          ruoli: ['responsabile_haccp'],
          escludi: [ctx.userId],
        });
        return segnalazionePubblica(ctx, riga, await nomiUtenti(tx, [ctx.userId]));
      });
      return reply.code(201).send(s);
    },
  );

  app.post(
    '/sedi/:sedeId/cultura/segnalazioni/:id/gestione',
    {
      schema: {
        tags: ['cultura'],
        summary: 'Segna la segnalazione come gestita oppure la trasforma in non conformità',
        security: [{ sessione: [] }],
        params: parametriId,
        body: schemaGestioneSegnalazione,
        response: { 200: schemaSegnalazione, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const { sedeId, id } = req.params;
      richiedi(ctx, 'piano', 'scrittura', sedeId);
      const b = req.body;
      if (b.azione === 'nc') richiedi(ctx, 'nc', 'scrittura', sedeId);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const s = await leggiSegnalazione(tx, id);
        if (s?.sedeId !== sedeId) throw nonTrovato();
        if (s.stato !== 'aperta') {
          throw new ErroreApi(409, 'SEGNALAZIONE_GESTITA', 'La segnalazione è già stata gestita');
        }
        const nc =
          b.azione === 'nc'
            ? await apriNc(tx, ctx, {
                sedeId,
                origine: 'manuale',
                titolo: b.titolo ?? 'Segnalazione del personale',
                descrizione: `Da segnalazione del personale: ${s.testo}`,
                rilevataIl: s.creatoIl,
              })
            : null;
        if (b.azione === 'nc' && !nc) throw new Error('NC non aperta');
        const riga = await chiudiSegnalazione(tx, id, {
          stato: b.azione,
          ncId: nc?.id ?? null,
          notaGestione: b.azione === 'gestita' ? (b.nota ?? null) : null,
          da: ctx.userId,
        });
        if (!riga) {
          throw new ErroreApi(409, 'SEGNALAZIONE_GESTITA', 'La segnalazione è già stata gestita');
        }
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'segnalazione_personale',
          entitaId: id,
          sedeId,
          prima: { stato: s.stato },
          dopo: { stato: riga.stato, ncId: riga.ncId, notaGestione: riga.notaGestione },
        });
        return segnalazionePubblica(ctx, riga, await nomiUtenti(tx, [riga.autoreId]));
      });
    },
  );

  app.post(
    '/versioni/:versioneId/sezione-cultura',
    {
      schema: {
        tags: ['cultura', 'piano'],
        summary:
          'Aggiunge alla bozza del piano la sezione «Cultura della sicurezza alimentare» (solo titoli dei punti)',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid(), versioneId: z.uuid() }),
        response: { 201: schemaSezionePiano, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const s = await withTenant(db, contestoDb(ctx), async (tx) => {
        const { v, p } = await bozzaModificabile(tx, ctx, req.params.versioneId);
        const esistenti = await sezioniVersione(tx, v.id);
        if (esistenti.some((x) => x.chiave === CHIAVE_SEZIONE_CULTURA)) {
          throw new ErroreApi(409, 'SEZIONE_PRESENTE', 'La sezione è già presente nel piano');
        }
        const nuova = await creaSezione(tx, {
          tenantId: ctx.tenantId,
          versioneId: v.id,
          chiave: CHIAVE_SEZIONE_CULTURA,
          titolo: TITOLO_SEZIONE_CULTURA,
          contenuto: contenutoSezioneCultura(),
          ordine: Math.max(-1, ...esistenti.map((x) => x.ordine)) + 1,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'piano_sezione',
          entitaId: nuova.id,
          sedeId: p.sedeId,
          dopo: { pianoId: p.id, versione: v.numero, titolo: nuova.titolo, chiave: nuova.chiave },
        });
        return {
          id: nuova.id,
          chiave: nuova.chiave,
          titolo: nuova.titolo,
          contenuto: nuova.contenuto,
          ordine: nuova.ordine,
        };
      });
      return reply.code(201).send(s);
    },
  );
}
