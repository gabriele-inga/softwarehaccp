/**
 * Dispositivo condiviso e PIN operatore (F-022, docs/06 e docs/10). L'Amministratore crea il
 * dispositivo per una sede e ottiene un codice monouso; il tablet si abbina con il codice e
 * riceve un token (cookie httpOnly, nel DB solo l'hash). Sul tablet si sceglie il proprio nome
 * e si digita il PIN: si apre una sessione breve legata al dispositivo, che vede solo la sua sede
 * e si chiude dopo un'inattività (vedi `tenant/ambito.ts`). PIN e codici: argon2id / SHA-256.
 */
import { createHash, randomBytes, randomInt } from 'node:crypto';
import {
  abbinaDispositivo,
  audit,
  auditAccesso,
  creaDispositivo,
  dispositivoPerToken,
  elencoDispositivi,
  esitoPin,
  impostaPin,
  leggiAzienda,
  leggiDispositivo,
  leggiMembro,
  leggiSede,
  operatoriSede,
  revocaDispositivo,
  sessioneSuDispositivo,
  toccaDispositivo,
  UTENTE_SISTEMA,
  withTenant,
  type Db,
  type RigaDispositivo,
} from '@haccp/db';
import {
  PIN,
  RUOLI_DUE_FATTORI,
  schemaAbbinamento,
  schemaDispositivo,
  schemaDispositivoAbbinato,
  schemaDispositivoCreato,
  schemaElencoDispositivi,
  schemaErrore,
  schemaEsitoLoginPin,
  schemaImpostaPin,
  schemaLoginPin,
  schemaNuovoDispositivo,
  schemaOperatori,
  schemaParametriSede,
  schemaParametriTenant,
  type Dispositivo,
} from '@haccp/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { Auth } from '../auth/auth.js';
import { hashPassword, verificaPassword } from '../auth/password.js';
import { aggiungiCookie } from '../auth/due-fattori/servizio.js';
import { ErroreApi, inviaErrore } from '../errori.js';
import { metadatiRichiesta } from '../richiesta.js';
import { contesto, contestoAudit, contestoDb, richiedi } from '../tenant/ambito.js';

const COOKIE = '__Secure-haccp.dispositivo';
const PERCORSO_COOKIE = '/api/v1/dispositivi';
/** Parametro tecnico: durata del cookie del dispositivo (un anno; si revoca dal server). */
const DURATA_COOKIE_SEC = 365 * 24 * 3600;
/** Alfabeto del codice di abbinamento senza caratteri ambigui (0/O, 1/I/L). */
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const sha = (v: string) => createHash('sha256').update(v).digest('hex');
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');
const errori = { 400: schemaErrore, 403: schemaErrore, 404: schemaErrore, 422: schemaErrore };

function nuovoCodice(): string {
  return Array.from({ length: 8 }, () => ALFABETO[randomInt(ALFABETO.length)]).join('');
}

function leggiTokenDispositivo(req: FastifyRequest): string | null {
  for (const parte of (req.headers.cookie ?? '').split(';')) {
    const [nome, ...valore] = parte.trim().split('=');
    if (nome === COOKIE) {
      const v = valore.join('=');
      return /^[A-Za-z0-9_-]{43}$/.test(v) ? v : null;
    }
  }
  return null;
}

const cookieDispositivo = (token: string) =>
  `${COOKIE}=${token}; Max-Age=${String(DURATA_COOKIE_SEC)}; Path=${PERCORSO_COOKIE}; HttpOnly; Secure; SameSite=Strict`;

function dispositivoPubblico(d: RigaDispositivo): Dispositivo {
  return {
    id: d.id,
    sedeId: d.sedeId,
    nome: d.nome,
    stato: d.revocatoIl ? 'revocato' : d.abbinatoIl ? 'abbinato' : 'da_abbinare',
    abbinatoIl: d.abbinatoIl?.toISOString() ?? null,
    ultimoAccessoIl: d.ultimoAccessoIl?.toISOString() ?? null,
  };
}

/** Rotte aziendali: gestione dei dispositivi e dei PIN (`utenti`). */
export function rotteDispositiviTenant(istanza: FastifyInstance, { db }: { db: Db }): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriDispositivo = z.object({ tenantId: z.uuid(), dispositivoId: z.uuid() });

  app.get(
    '/dispositivi',
    {
      schema: {
        tags: ['dispositivi'],
        summary: 'Dispositivi condivisi delle sedi visibili',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaElencoDispositivi, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'utenti', 'lettura');
      const righe = await withTenant(db, contestoDb(ctx), (tx) => elencoDispositivi(tx));
      return { dispositivi: righe.map(dispositivoPubblico) };
    },
  );

  app.post(
    '/sedi/:sedeId/dispositivi',
    {
      schema: {
        tags: ['dispositivi'],
        summary: 'Nuovo dispositivo della sede: restituisce il codice di abbinamento monouso',
        security: [{ sessione: [] }],
        params: schemaParametriSede,
        body: schemaNuovoDispositivo,
        response: { 201: schemaDispositivoCreato, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const { sedeId } = req.params;
      richiedi(ctx, 'utenti', 'gestione', sedeId);
      const codice = nuovoCodice();
      const scade = new Date(Date.now() + PIN.validitaCodiceMinuti * 60_000);
      const d = await withTenant(db, contestoDb(ctx), async (tx) => {
        if (!(await leggiSede(tx, sedeId))) throw nonTrovato();
        const nuovo = await creaDispositivo(tx, {
          tenantId: ctx.tenantId,
          sedeId,
          nome: req.body.nome,
          codiceHash: sha(codice),
          codiceScadeIl: scade,
          creatoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'crea',
          entitaTipo: 'dispositivo',
          entitaId: nuovo.id,
          sedeId,
          dopo: { nome: nuovo.nome },
        });
        return nuovo;
      });
      return reply.code(201).send({
        dispositivo: dispositivoPubblico(d),
        codice,
        codiceScadeIl: scade.toISOString(),
      });
    },
  );

  app.post(
    '/dispositivi/:dispositivoId/revoca',
    {
      schema: {
        tags: ['dispositivi'],
        summary: 'Revoca il dispositivo e chiude le sessioni aperte su di esso',
        security: [{ sessione: [] }],
        params: parametriDispositivo,
        response: { 200: schemaDispositivo, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const d = await leggiDispositivo(tx, req.params.dispositivoId);
        if (!d) throw nonTrovato();
        richiedi(ctx, 'utenti', 'gestione', d.sedeId);
        if (await revocaDispositivo(tx, db, d.id)) {
          await audit(tx, contestoAudit(ctx), {
            azione: 'revoca',
            entitaTipo: 'dispositivo',
            entitaId: d.id,
            sedeId: d.sedeId,
          });
        }
        const dopo = await leggiDispositivo(tx, d.id);
        if (!dopo) throw nonTrovato();
        return dispositivoPubblico(dopo);
      });
    },
  );

  app.put(
    '/membri/:membroId/pin',
    {
      schema: {
        tags: ['dispositivi'],
        summary: 'Imposta o reimposta il PIN operatore (chi gestisce le persone, o sé stessi)',
        security: [{ sessione: [] }],
        params: z.object({ tenantId: z.uuid(), membroId: z.uuid() }),
        body: schemaImpostaPin,
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const proprio = req.params.membroId === ctx.membershipId;
      if (!proprio) richiedi(ctx, 'utenti', 'gestione');
      const hash = await hashPassword(req.body.pin);
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const m = await leggiMembro(tx, ctx.tenantId, req.params.membroId);
        if (!m || m.stato !== 'attivo') throw nonTrovato();
        if (RUOLI_DUE_FATTORI.includes(m.ruolo)) {
          throw new ErroreApi(
            422,
            'PIN_NON_AMMESSO',
            'Chi ha la verifica in due passaggi obbligatoria accede con email, password e codice',
          );
        }
        await impostaPin(tx, m.id, hash);
        await audit(tx, contestoAudit(ctx), {
          azione: 'imposta_pin',
          entitaTipo: 'membership',
          entitaId: m.id,
        });
      });
      return reply.code(204).send(null);
    },
  );
}

/** Rotte del tablet (fuori dall'azienda): abbinamento, "Chi sei?", login con PIN. */
export function rotteDispositivo(
  istanza: FastifyInstance,
  { db, auth }: { db: Db; auth: Auth },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  async function dispositivoDellaRichiesta(req: FastifyRequest, reply: FastifyReply) {
    const token = leggiTokenDispositivo(req);
    const d = token ? await dispositivoPerToken(db, sha(token)) : null;
    if (!d) {
      await inviaErrore(reply, 401, 'DISPOSITIVO_NON_ABBINATO', 'Dispositivo non abbinato');
      return null;
    }
    return d;
  }

  app.post(
    '/dispositivi/abbina',
    {
      schema: {
        tags: ['dispositivi'],
        summary: 'Abbina il tablet con il codice monouso (cookie del dispositivo)',
        body: schemaAbbinamento,
        response: { 200: schemaDispositivoAbbinato, ...errori },
      },
    },
    async (req, reply) => {
      const token = randomBytes(32).toString('base64url');
      const d = await abbinaDispositivo(db, sha(req.body.codice), sha(token));
      if (!d) {
        return inviaErrore(reply, 422, 'CODICE_NON_VALIDO', 'Codice non valido o scaduto');
      }
      const info = await withTenant(
        db,
        { tenantId: d.tenantId, userId: UTENTE_SISTEMA, sedi: [d.sedeId] },
        async (tx) => ({
          azienda: await leggiAzienda(tx, d.tenantId),
          sede: await leggiSede(tx, d.sedeId),
        }),
      );
      aggiungiCookie(reply, cookieDispositivo(token));
      return reply.send({
        azienda: info.azienda?.ragioneSociale ?? '',
        sede: info.sede?.nome ?? '',
        nome: d.nome,
      });
    },
  );

  app.get(
    '/dispositivi/utenti',
    {
      schema: {
        tags: ['dispositivi'],
        summary: '"Chi sei?": operatori della sede del dispositivo con un PIN (solo nomi)',
        response: { 200: schemaOperatori, 401: schemaErrore },
      },
    },
    async (req, reply) => {
      const d = await dispositivoDellaRichiesta(req, reply);
      if (!d) return reply;
      return withTenant(
        db,
        { tenantId: d.tenantId, userId: UTENTE_SISTEMA, sedi: [d.sedeId] },
        async (tx) => {
          const azienda = await leggiAzienda(tx, d.tenantId);
          const sede = await leggiSede(tx, d.sedeId);
          const operatori = (await operatoriSede(tx, d.sedeId)).filter(
            (o) => o.pinHash && !RUOLI_DUE_FATTORI.includes(o.ruolo),
          );
          return {
            dispositivo: {
              azienda: azienda?.ragioneSociale ?? '',
              sede: sede?.nome ?? '',
              nome: d.nome,
            },
            operatori: operatori.map((o) => ({
              utenteId: o.utenteId,
              nome: [o.nome, o.cognome].filter(Boolean).join(' '),
            })),
          };
        },
      );
    },
  );

  app.post(
    '/dispositivi/login-pin',
    {
      schema: {
        tags: ['dispositivi'],
        summary: 'Accesso con il PIN sul dispositivo: sessione breve limitata alla sua sede',
        body: schemaLoginPin,
        response: { 200: schemaEsitoLoginPin, 401: schemaErrore, 429: schemaErrore },
      },
    },
    async (req, reply) => {
      const d = await dispositivoDellaRichiesta(req, reply);
      if (!d) return reply;
      const { utenteId, pin } = req.body;
      const ctxDb = { tenantId: d.tenantId, userId: utenteId, sedi: [d.sedeId] };
      const op = await withTenant(db, ctxDb, async (tx) =>
        (await operatoriSede(tx, d.sedeId)).find((o) => o.utenteId === utenteId),
      );
      const generico = () => inviaErrore(reply, 401, 'PIN_NON_VALIDO', 'Nome o PIN non validi');
      if (!op?.pinHash || RUOLI_DUE_FATTORI.includes(op.ruolo)) return generico();
      if (op.pinBloccatoFino && op.pinBloccatoFino.getTime() > Date.now()) {
        return inviaErrore(reply, 429, 'PIN_BLOCCATO', 'Troppi tentativi: riprova più tardi');
      }
      const valido = await verificaPassword({ hash: op.pinHash, password: pin });
      const { bloccato } = await withTenant(db, ctxDb, (tx) =>
        esitoPin(tx, op.membershipId, valido, {
          massimo: PIN.tentativiMassimi,
          bloccoMinuti: PIN.bloccoMinuti,
        }),
      );
      if (!valido) {
        await auditAccesso(db, {
          azione: 'login_pin_fallito',
          utenteId,
          ...metadatiRichiesta(req),
        });
        return bloccato
          ? inviaErrore(reply, 429, 'PIN_BLOCCATO', 'Troppi tentativi: riprova più tardi')
          : generico();
      }
      const { headers, response } = await auth.api.apriSessioneDueFattori({
        body: { utenteId },
        returnHeaders: true,
      });
      await sessioneSuDispositivo(
        db,
        response.token,
        d.id,
        new Date(Date.now() + PIN.durataSessioneOre * 3_600_000),
      );
      await withTenant(db, ctxDb, (tx) => toccaDispositivo(tx, d.id));
      await auditAccesso(db, { azione: 'login_pin', utenteId, ...metadatiRichiesta(req) });
      for (const c of headers.getSetCookie()) aggiungiCookie(reply, c);
      return reply.send({
        tenantId: d.tenantId,
        nome: [op.nome, op.cognome].filter(Boolean).join(' '),
      });
    },
  );
}
