/**
 * Persone dell'azienda e inviti (F-020, docs/08 "Regole di sicurezza"): invito via email con
 * ruolo e sedi (token monouso a scadenza, nel DB solo lo SHA-256), accettazione da utente
 * autenticato con la stessa email, modifica di ruolo/sedi e revoca con le regole: niente
 * auto-modifica, mai senza un Amministratore attivo, solo un Amministratore gestisce Amministratori.
 */
import { createHash, randomBytes } from 'node:crypto';
import {
  accettaInvito,
  audit,
  bloccaChiave,
  contaAdminAttivi,
  creaInvito,
  elencoMembri,
  impostaSedi,
  invitiInAttesa,
  invitoPerToken,
  leggiAzienda,
  leggiInvito,
  leggiMembro,
  leggiSede,
  membroAttivoConEmail,
  modificaMembership,
  overrideMembership,
  revocaInvito,
  sostituisciOverride,
  withTenant,
  type Db,
  type Membro,
  type RigaInvito,
  type RigaOverride,
  type Tx,
} from '@haccp/db';
import {
  FUNZIONALITA,
  livelloAlmeno,
  permessoEffettivo,
  schemaErrore,
  schemaInvitoAccettato,
  schemaInvitoInAttesa,
  schemaInvitoRicevuto,
  schemaModificaMembro,
  schemaNuovoInvito,
  schemaParametriTenant,
  schemaPermessiMembro,
  schemaPersone,
  schemaSalvaPermessi,
  schemaTokenInvito,
  schemaVoceOverride,
  TETTI,
  VALIDITA_LINK_ORE,
  type Funzionalita,
  type Permesso,
  type PermessiMembro,
  type Ruolo,
} from '@haccp/shared';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { AccodaEmail, Auth } from '../auth/auth.js';
import { ErroreApi, inviaErrore } from '../errori.js';
import { metadatiRichiesta } from '../richiesta.js';
import {
  contesto,
  contestoAudit,
  contestoDb,
  richiedi,
  type ContestoRichiesta,
} from '../tenant/ambito.js';

const NOMI_RUOLO: Record<Ruolo, string> = {
  admin: 'Amministratore',
  responsabile_haccp: 'Responsabile HACCP',
  dipendente: 'Dipendente',
  consulente: 'Consulente',
  auditor: 'Auditor',
};
const errori = {
  400: schemaErrore,
  403: schemaErrore,
  404: schemaErrore,
  409: schemaErrore,
  422: schemaErrore,
};
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const nonTrovato = () => new ErroreApi(404, 'NON_TROVATO', 'Risorsa non trovata');

function invitoPubblico(i: RigaInvito, adesso = new Date()) {
  return {
    id: i.id,
    email: i.email,
    ruolo: i.ruolo,
    tutteLeSedi: i.tutteLeSedi,
    sedi: i.sedi,
    scadeIl: i.scadeIl.toISOString(),
    scaduto: i.scadeIl <= adesso,
  };
}

function membroPubblico(m: Membro, io: string) {
  return {
    id: m.id,
    utenteId: m.utenteId,
    nome: [m.nome, m.cognome].filter(Boolean).join(' ') || m.email,
    email: m.email,
    ruolo: m.ruolo,
    stato: m.stato,
    tutteLeSedi: m.tutteLeSedi,
    sedi: m.sedi,
    validoAl: m.validoAl?.toISOString() ?? null,
    io: m.utenteId === io,
  };
}

/** Le sedi indicate esistono nel tenant (RLS); altrimenti 422. */
async function controllaSedi(tx: Tx, sedi: readonly string[]) {
  for (const s of sedi) {
    if (!(await leggiSede(tx, s))) {
      throw new ErroreApi(422, 'SEDE_NON_VALIDA', 'Una delle sedi non esiste');
    }
  }
}

/** Solo un Amministratore assegna o tocca il ruolo di Amministratore (docs/08, regola 1). */
function soloAdminPerAdmin(ctx: ContestoRichiesta, ...ruoli: (string | undefined)[]) {
  if (ruoli.includes('admin') && ctx.ruolo !== 'admin') {
    throw new ErroreApi(403, 'SOLO_ADMIN', 'Solo un Amministratore gestisce gli Amministratori');
  }
}

/** Il permesso chiesto non supera `massimo` (livello e flag A). */
const entro = (chiesto: Permesso, massimo: Permesso) =>
  livelloAlmeno(massimo.livello, chiesto.livello) &&
  (!chiesto.approvazione || massimo.approvazione);

function permessiPubblici(ruolo: Ruolo, righe: RigaOverride[]): PermessiMembro {
  const perFunz = (f: (x: Funzionalita) => Permesso) =>
    Object.fromEntries(FUNZIONALITA.map((x) => [x, f(x)])) as Record<Funzionalita, Permesso>;
  return {
    ruolo,
    predefiniti: perFunz((x) => permessoEffettivo(ruolo, x, null)),
    tetti: perFunz((x) => TETTI[ruolo][x]),
    override: righe.flatMap((r) => {
      const v = schemaVoceOverride.safeParse(r);
      return v.success ? [v.data] : [];
    }),
  };
}

export function rottePersone(
  istanza: FastifyInstance,
  { db, accodaEmail }: { db: Db; accodaEmail: AccodaEmail },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();
  const parametriMembro = z.object({ tenantId: z.uuid(), membroId: z.uuid() });
  const parametriInvito = z.object({ tenantId: z.uuid(), invitoId: z.uuid() });

  app.get(
    '/persone',
    {
      schema: {
        tags: ['persone'],
        summary: 'Membri dell’azienda e inviti in attesa',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        response: { 200: schemaPersone, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'utenti', 'lettura');
      return withTenant(db, contestoDb(ctx), async (tx) => ({
        membri: (await elencoMembri(tx, ctx.tenantId))
          .filter((m) => m.stato !== 'revocato')
          .map((m) => membroPubblico(m, ctx.userId)),
        inviti: (await invitiInAttesa(tx)).map((i) => invitoPubblico(i)),
      }));
    },
  );

  app.post(
    '/inviti',
    {
      schema: {
        tags: ['persone'],
        summary: 'Invita una persona con ruolo e sedi (email con link monouso)',
        security: [{ sessione: [] }],
        params: schemaParametriTenant,
        body: schemaNuovoInvito,
        response: { 201: schemaInvitoInAttesa, ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      const b = req.body;
      richiedi(ctx, 'utenti', 'gestione');
      soloAdminPerAdmin(ctx, b.ruolo);
      // F-024: solo l'Auditor ha l'accesso a scadenza, sempre nel futuro e oltre la validità del link.
      const validoAl = b.ruolo === 'auditor' && b.validoAl ? new Date(b.validoAl) : null;
      if (validoAl && validoAl.getTime() <= Date.now() + VALIDITA_LINK_ORE.invito * 3_600_000) {
        throw new ErroreApi(
          422,
          'SCADENZA_NON_VALIDA',
          'La fine dell’accesso deve venire dopo la scadenza del link d’invito (7 giorni)',
        );
      }
      const token = randomBytes(32).toString('base64url');
      const { inv, azienda } = await withTenant(db, contestoDb(ctx), async (tx) => {
        // F-401: stesso id = stesso invio ripetuto ⇒ l'invito già creato, senza un'altra email.
        if (b.id) {
          await bloccaChiave(tx, `invito:${b.id}`);
          const gia = await leggiInvito(tx, b.id);
          if (gia) {
            if (gia.invitatoDa !== ctx.userId || gia.email !== b.email) {
              throw new ErroreApi(409, 'ID_GIA_USATO', 'Identificativo già usato');
            }
            return { inv: gia, azienda: null };
          }
        }
        if (!b.tutteLeSedi) await controllaSedi(tx, b.sedi);
        if (await membroAttivoConEmail(tx, ctx.tenantId, b.email)) {
          throw new ErroreApi(409, 'GIA_MEMBRO', 'Questa persona fa già parte dell’azienda');
        }
        const nuovo = await creaInvito(tx, {
          ...(b.id ? { id: b.id } : {}),
          tenantId: ctx.tenantId,
          email: b.email,
          ruolo: b.ruolo,
          tutteLeSedi: b.tutteLeSedi,
          sedi: b.tutteLeSedi ? [] : b.sedi,
          validoAl,
          tokenHash: hashToken(token),
          scadeIl: new Date(Date.now() + VALIDITA_LINK_ORE.invito * 3_600_000),
          invitatoDa: ctx.userId,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'invita',
          entitaTipo: 'invito',
          entitaId: nuovo.id,
          dopo: {
            email: b.email,
            ruolo: b.ruolo,
            tutteLeSedi: b.tutteLeSedi,
            sedi: nuovo.sedi,
          },
        });
        return {
          inv: nuovo,
          azienda: (await leggiAzienda(tx, ctx.tenantId))?.ragioneSociale ?? '',
        };
      });
      if (azienda === null) return reply.code(201).send(invitoPubblico(inv));
      await accodaEmail({
        modello: 'invito',
        destinatario: { tipo: 'invito', tenantId: ctx.tenantId, invitoId: inv.id },
        parametri: { token, azienda, ruolo: NOMI_RUOLO[b.ruolo] },
      });
      return reply.code(201).send(invitoPubblico(inv));
    },
  );

  app.post(
    '/inviti/:invitoId/revoca',
    {
      schema: {
        tags: ['persone'],
        summary: 'Revoca un invito in attesa',
        security: [{ sessione: [] }],
        params: parametriInvito,
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'utenti', 'gestione');
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const inv = await leggiInvito(tx, req.params.invitoId);
        if (!inv) throw nonTrovato();
        soloAdminPerAdmin(ctx, inv.ruolo);
        if (!(await revocaInvito(tx, inv.id))) {
          throw new ErroreApi(409, 'INVITO_CHIUSO', 'L’invito è già stato accettato o revocato');
        }
        await audit(tx, contestoAudit(ctx), {
          azione: 'revoca',
          entitaTipo: 'invito',
          entitaId: inv.id,
          prima: { email: inv.email, ruolo: inv.ruolo },
        });
      });
      return reply.code(204).send(null);
    },
  );

  /** Membro modificabile da chi chiede (regole 1–3 di docs/08). */
  async function membroModificabile(tx: Tx, ctx: ContestoRichiesta, id: string) {
    const m = await leggiMembro(tx, ctx.tenantId, id);
    if (!m || m.stato === 'revocato') throw nonTrovato();
    if (m.utenteId === ctx.userId) {
      throw new ErroreApi(403, 'AUTO_MODIFICA', 'Non puoi modificare la tua partecipazione');
    }
    soloAdminPerAdmin(ctx, m.ruolo);
    return m;
  }

  /** Dopo la modifica resta almeno un Amministratore attivo (regola 2). */
  async function restaUnAdmin(tx: Tx, ctx: ContestoRichiesta, m: Membro) {
    if (
      m.ruolo === 'admin' &&
      m.stato === 'attivo' &&
      (await contaAdminAttivi(tx, ctx.tenantId)) <= 1
    ) {
      throw new ErroreApi(422, 'ULTIMO_ADMIN', 'Serve almeno un Amministratore attivo');
    }
  }

  app.patch(
    '/membri/:membroId',
    {
      schema: {
        tags: ['persone'],
        summary: 'Cambia ruolo o sedi di un membro',
        security: [{ sessione: [] }],
        params: parametriMembro,
        body: schemaModificaMembro,
        response: { 200: schemaPersone.shape.membri.element, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      const b = req.body;
      richiedi(ctx, 'utenti', 'gestione');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const prima = await membroModificabile(tx, ctx, req.params.membroId);
        soloAdminPerAdmin(ctx, b.ruolo);
        if (b.ruolo && b.ruolo !== prima.ruolo) await restaUnAdmin(tx, ctx, prima);
        const tutte = b.tutteLeSedi ?? prima.tutteLeSedi;
        const sedi = tutte ? [] : (b.sedi ?? prima.sedi);
        if (!tutte && sedi.length === 0) {
          throw new ErroreApi(400, 'VALIDAZIONE', 'Scegli almeno una sede', {
            sedi: ['Scegli almeno una sede'],
          });
        }
        await controllaSedi(tx, sedi);
        await modificaMembership(tx, prima.id, {
          ...(b.ruolo ? { ruolo: b.ruolo } : {}),
          // Un Auditor che cambia ruolo perde la scadenza dell'accesso.
          ...(b.ruolo && prima.ruolo === 'auditor' ? { validoAl: null } : {}),
          tutteLeSedi: tutte,
        });
        await impostaSedi(tx, ctx.tenantId, prima.id, sedi);
        const dopo = await leggiMembro(tx, ctx.tenantId, prima.id);
        if (!dopo) throw nonTrovato();
        await audit(tx, contestoAudit(ctx), {
          azione: 'modifica',
          entitaTipo: 'membership',
          entitaId: prima.id,
          prima: { ruolo: prima.ruolo, tutteLeSedi: prima.tutteLeSedi, sedi: prima.sedi },
          dopo: { ruolo: dopo.ruolo, tutteLeSedi: dopo.tutteLeSedi, sedi: dopo.sedi },
        });
        return membroPubblico(dopo, ctx.userId);
      });
    },
  );

  // F-021: permessi per sede × funzionalità (override del default del ruolo, entro il tetto;
  // chi concede non dà più di quanto ha).
  app.get(
    '/membri/:membroId/permessi',
    {
      schema: {
        tags: ['persone'],
        summary: 'Default del ruolo, tetti e override dei permessi di un membro',
        security: [{ sessione: [] }],
        params: parametriMembro,
        response: { 200: schemaPermessiMembro, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'utenti', 'lettura');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const m = await leggiMembro(tx, ctx.tenantId, req.params.membroId);
        if (!m || m.stato === 'revocato') throw nonTrovato();
        return permessiPubblici(m.ruolo, await overrideMembership(tx, m.id));
      });
    },
  );

  app.put(
    '/membri/:membroId/permessi',
    {
      schema: {
        tags: ['persone'],
        summary: 'Sostituisce gli override dei permessi di un membro',
        security: [{ sessione: [] }],
        params: parametriMembro,
        body: schemaSalvaPermessi,
        response: { 200: schemaPermessiMembro, ...errori },
      },
    },
    async (req) => {
      const ctx = contesto(req);
      richiedi(ctx, 'utenti', 'gestione');
      return withTenant(db, contestoDb(ctx), async (tx) => {
        const m = await membroModificabile(tx, ctx, req.params.membroId);
        const voci = req.body.override;
        await controllaSedi(
          tx,
          voci.flatMap((v) => (v.sedeId ? [v.sedeId] : [])),
        );
        for (const v of voci) {
          const chiesto = { livello: v.livello, approvazione: v.approvazione };
          const tetto = TETTI[m.ruolo][v.funzionalita];
          if (!entro(chiesto, tetto)) {
            throw new ErroreApi(
              422,
              'OLTRE_TETTO',
              'Il permesso supera quanto consentito al ruolo',
              { funzionalita: v.funzionalita, tetto },
            );
          }
          const proprio = permessoEffettivo(ctx.ruolo, v.funzionalita, v.sedeId, ctx.override);
          if (!entro(chiesto, proprio)) {
            throw new ErroreApi(
              422,
              'OLTRE_PROPRI_PERMESSI',
              'Non puoi concedere più di quanto possiedi',
              { funzionalita: v.funzionalita },
            );
          }
        }
        const prima = await overrideMembership(tx, m.id);
        const dopo = await sostituisciOverride(tx, ctx.tenantId, m.id, voci);
        const breve = (r: {
          sedeId: string | null;
          funzionalita: string;
          livello: string;
          approvazione: boolean;
        }) => ({
          sedeId: r.sedeId,
          funzionalita: r.funzionalita,
          livello: r.livello,
          approvazione: r.approvazione,
        });
        await audit(tx, contestoAudit(ctx), {
          azione: 'permessi',
          entitaTipo: 'membership',
          entitaId: m.id,
          prima: { override: prima.map(breve) },
          dopo: { override: dopo.map(breve) },
        });
        return permessiPubblici(m.ruolo, dopo);
      });
    },
  );

  app.post(
    '/membri/:membroId/revoca',
    {
      schema: {
        tags: ['persone'],
        summary: 'Revoca l’accesso di un membro all’azienda',
        security: [{ sessione: [] }],
        params: parametriMembro,
        response: { 204: z.null(), ...errori },
      },
    },
    async (req, reply) => {
      const ctx = contesto(req);
      richiedi(ctx, 'utenti', 'gestione');
      await withTenant(db, contestoDb(ctx), async (tx) => {
        const m = await membroModificabile(tx, ctx, req.params.membroId);
        await restaUnAdmin(tx, ctx, m);
        // L'accesso cessa dalla richiesta successiva: il contesto si risolve a ogni richiesta
        // solo sulle membership attive (docs/08, regola 5).
        await modificaMembership(tx, m.id, { stato: 'revocato' });
        await audit(tx, contestoAudit(ctx), {
          azione: 'revoca',
          entitaTipo: 'membership',
          entitaId: m.id,
          prima: { stato: m.stato, ruolo: m.ruolo },
          dopo: { stato: 'revocato' },
        });
      });
      return reply.code(204).send(null);
    },
  );
}

/** Accettazione degli inviti: fuori da `/t/:tenantId` (chi accetta non è ancora membro). */
export function rotteAccettazioneInviti(
  istanza: FastifyInstance,
  { db, auth }: { db: Db; auth: Auth },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/inviti/:token',
    {
      schema: {
        tags: ['persone'],
        summary: 'Dati dell’invito dal link dell’email (azienda, ruolo, stato)',
        params: schemaTokenInvito,
        response: { 200: schemaInvitoRicevuto, 404: schemaErrore },
      },
    },
    async (req) => {
      const inv = await invitoPerToken(db, hashToken(req.params.token));
      if (!inv || inv.revocatoIl) throw nonTrovato();
      return {
        azienda: inv.ragioneSociale,
        ruolo: inv.ruolo as Ruolo,
        email: inv.email,
        stato: inv.accettatoIl ? 'usato' : inv.scadeIl <= new Date() ? 'scaduto' : 'valido',
      } as const;
    },
  );

  app.post(
    '/inviti/:token/accetta',
    {
      schema: {
        tags: ['persone'],
        summary: 'Accetta l’invito con l’account della stessa email',
        security: [{ sessione: [] }],
        params: schemaTokenInvito,
        response: { 200: schemaInvitoAccettato, 401: schemaErrore, ...errori },
      },
    },
    async (req, reply) => {
      const sessione = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
      if (!sessione) return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
      const info = await invitoPerToken(db, hashToken(req.params.token));
      if (!info || info.revocatoIl) throw nonTrovato();
      if (info.accettatoIl) throw new ErroreApi(422, 'INVITO_USATO', 'Invito già usato');
      if (info.scadeIl <= new Date()) throw new ErroreApi(422, 'INVITO_SCADUTO', 'Invito scaduto');
      if (info.email.toLowerCase() !== sessione.user.email.toLowerCase()) {
        throw new ErroreApi(403, 'EMAIL_DIVERSA', 'L’invito è per un altro indirizzo email');
      }
      const ctx = { tenantId: info.tenantId, userId: sessione.user.id, sedi: '*' as const };
      await withTenant(db, ctx, async (tx) => {
        const inv = await leggiInvito(tx, info.id);
        const accettato = inv ? await accettaInvito(tx, inv, sessione.user.id) : null;
        if (!inv || !accettato) throw new ErroreApi(422, 'INVITO_USATO', 'Invito già usato');
        await audit(
          tx,
          { ...ctx, ...metadatiRichiesta(req) },
          {
            azione: 'accetta',
            entitaTipo: 'invito',
            entitaId: inv.id,
            dopo: { membershipId: accettato.membershipId, ruolo: inv.ruolo, sedi: inv.sedi },
          },
        );
      });
      // F-402 (B-30): il link dell'invito è arrivato a questa email e l'indirizzo coincide:
      // l'indirizzo è confermato, l'avviso «conferma l'indirizzo email» non serve più.
      if (!sessione.user.emailVerified) {
        await (
          await auth.$context
        ).internalAdapter.updateUser(sessione.user.id, {
          emailVerified: true,
        });
      }
      return { tenantId: info.tenantId };
    },
  );
}
