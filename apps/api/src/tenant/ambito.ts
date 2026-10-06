/**
 * Ambito `/t/:tenantId` (docs/04 "Contesto richiesta", docs/08): ogni richiesta viene
 * autenticata e il tenant del path validato contro una membership attiva e non scaduta.
 * Il contesto risultante (`req.ctx`) serve ai service per `richiedi(...)` e a `withTenant`.
 */
import {
  chiudiSessione,
  leggiDispositivo,
  leggiSessioneDispositivo,
  membershipNelTenant,
  toccaSessione,
  withTenant,
  type ContestoTenant,
  type Db,
  type MembershipTenant,
} from '@haccp/db';
import {
  CAPACITA,
  CONFIG_PIANI,
  funzioniEffettive,
  haCapacita,
  haFunzione,
  pianoDi,
  schemaFeatureFlags,
  type Funzione,
  type Piano,
  permessiAziendali,
  schemaContesto,
  schemaErrore,
  schemaParametriTenant,
  schemaVoceOverride,
  verificaPermesso,
  type ContestoPermessi,
  type Funzionalita,
  type Requisito,
} from '@haccp/shared';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { Auth } from '../auth/auth.js';
import { stato as statoDueFattori } from '../auth/due-fattori/servizio.js';
import { copiaCookie } from '../auth/rotte.js';
import { metadatiRichiesta } from '../richiesta.js';
import { ErroreApi, inviaErrore } from '../errori.js';

export interface ContestoRichiesta extends ContestoPermessi {
  userId: string;
  tenantId: string;
  membershipId: string;
  /** Mai `disdetto` (⇒ 404); con `sospeso` passano solo le richieste di lettura. */
  statoTenant: MembershipTenant['statoTenant'];
  /** F-013: piano del tenant e funzioni incluse (piano ± eccezioni del tenant). */
  piano: Piano;
  funzioni: readonly Funzione[];
  /** F-022: dispositivo condiviso della sessione PIN (solo la sua sede), altrimenti `null`. */
  dispositivoId: string | null;
  ip: string;
  userAgent: string | null;
  requestId: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    /** Impostato solo sotto `/t/:tenantId`; fuori vale `null`. */
    ctx: ContestoRichiesta | null;
  }
}

export interface DipendenzeAmbito {
  db: Db;
  auth: Auth;
}

const MESSAGGIO_NON_TROVATO = 'Risorsa non trovata';
const METODI_LETTURA = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Contesto della richiesta; errore di programmazione se usato fuori da `/t/:tenantId`. */
export function contesto(req: FastifyRequest): ContestoRichiesta {
  if (!req.ctx) throw new Error('Contesto tenant assente: rotta fuori da /t/:tenantId');
  return req.ctx;
}

/** Contesto RLS per `withTenant` (sedi limitate all'ambito della membership). */
export function contestoDb(ctx: ContestoRichiesta): ContestoTenant {
  return { tenantId: ctx.tenantId, userId: ctx.userId, sedi: ctx.sedi };
}

/** Contesto per `audit()`: RLS + metadati della richiesta (ip, user agent, request id). */
export function contestoAudit(ctx: ContestoRichiesta) {
  return {
    ...contestoDb(ctx),
    ip: ctx.ip,
    userAgent: ctx.userAgent,
    requestId: ctx.requestId,
    // F-022: le operazioni fatte dal tablet condiviso portano il dispositivo nell'audit.
    dispositivoId: ctx.dispositivoId,
  };
}

/**
 * Da chiamare nel service prima di ogni operazione. Sede fuori ambito ⇒ 404 (come una risorsa
 * inesistente); permesso insufficiente ⇒ 403 `PERMESSO_NEGATO`.
 */
export function richiedi(
  ctx: ContestoRichiesta,
  funzionalita: Funzionalita,
  requisito: Requisito,
  sedeId?: string | null,
): void {
  const esito = verificaPermesso(ctx, funzionalita, requisito, sedeId);
  if (esito === 'fuori_ambito') throw new ErroreApi(404, 'NON_TROVATO', MESSAGGIO_NON_TROVATO);
  if (esito === 'negato') {
    throw new ErroreApi(403, 'PERMESSO_NEGATO', 'Non hai il permesso per questa operazione');
  }
}

/** F-013: funzione non inclusa nel piano dell'azienda ⇒ 403 `FUNZIONE_NON_INCLUSA`. */
export function richiediFunzione(ctx: ContestoRichiesta, funzione: Funzione): void {
  if (!haFunzione(ctx, funzione)) {
    throw new ErroreApi(
      403,
      'FUNZIONE_NON_INCLUSA',
      'Funzione non inclusa nel piano dell’azienda',
      {
        funzione,
      },
    );
  }
}

/**
 * Registra sotto `/t/:tenantId` le rotte di `rotte`, protette dalla risoluzione del contesto.
 * Tenant inesistente, di cui non si è membri o con membership non attiva ⇒ 404, mai 403.
 */
export function ambitoTenant(
  app: FastifyInstance,
  { db, auth }: DipendenzeAmbito,
  rotte: (t: FastifyInstance) => void,
): void {
  app.register(
    (t, _opts, fatto) => {
      t.decorateRequest('ctx', null);
      t.addHook('onRequest', async (req, reply) => {
        const { headers, response } = await auth.api.getSession({
          headers: fromNodeHeaders(req.headers),
          returnHeaders: true,
        });
        if (!response) return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
        copiaCookie(reply, headers);

        // F-011: Admin/Consulente senza 2FA attiva entrano solo per attivarla (attivazione
        // forzata al primo accesso): nessuna rotta aziendale, in nessun tenant.
        const dueFattori = await statoDueFattori(db, response.user.id);
        if (dueFattori.richiesta && !dueFattori.attiva) {
          return inviaErrore(
            reply,
            403,
            'DUE_FATTORI_DA_ATTIVARE',
            'Attiva la verifica in due passaggi per continuare',
          );
        }

        // Validati qui (non dallo schema della rotta): un tenant non valido è un 404, non un 400.
        const parametri = schemaParametriTenant.safeParse(req.params);
        if (!parametri.success) {
          return inviaErrore(reply, 404, 'NON_TROVATO', MESSAGGIO_NON_TROVATO);
        }
        const { tenantId } = parametri.data;
        const m = await membershipNelTenant(db, response.user.id, tenantId);
        // Un tenant disdetto non esiste più per l'applicazione, anche con membership attiva.
        if (!m || m.statoTenant === 'disdetto') {
          return inviaErrore(reply, 404, 'NON_TROVATO', MESSAGGIO_NON_TROVATO);
        }
        // Sospeso ⇒ sola lettura: si consulta e si esporta, non si modifica nulla.
        if (m.statoTenant === 'sospeso' && !METODI_LETTURA.has(req.method)) {
          return inviaErrore(
            reply,
            403,
            'TENANT_SOSPESO',
            "L'account dell'azienda è sospeso: i dati sono consultabili in sola lettura",
          );
        }

        // F-022: sessione aperta con il PIN su un dispositivo condiviso: solo l'azienda e la sede
        // del dispositivo, chiusa dopo l'inattività configurata sul dispositivo.
        let sedi = m.sedi;
        let dispositivoId: string | null = null;
        const sd = await leggiSessioneDispositivo(db, response.session.id);
        if (sd?.dispositivoId) {
          const d = await withTenant(db, { tenantId, userId: response.user.id, sedi: '*' }, (tx) =>
            leggiDispositivo(tx, sd.dispositivoId ?? ''),
          );
          if (!d || d.revocatoIl) {
            await chiudiSessione(db, response.session.id);
            return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
          }
          const inattivo =
            sd.ultimaAttivitaIl &&
            Date.now() - sd.ultimaAttivitaIl.getTime() > d.timeoutInattivitaSec * 1000;
          if (inattivo) {
            await chiudiSessione(db, response.session.id);
            return inviaErrore(reply, 401, 'SESSIONE_SCADUTA', 'Sessione scaduta per inattività');
          }
          if (m.sedi !== '*' && !m.sedi.includes(d.sedeId)) {
            return inviaErrore(reply, 404, 'NON_TROVATO', MESSAGGIO_NON_TROVATO);
          }
          await toccaSessione(db, response.session.id);
          sedi = [d.sedeId];
          dispositivoId = d.id;
        }

        const piano = pianoDi(m.piano);
        req.ctx = {
          piano,
          funzioni: funzioniEffettive(piano, schemaFeatureFlags.parse(m.featureFlags)),
          userId: response.user.id,
          tenantId,
          membershipId: m.id,
          statoTenant: m.statoTenant,
          ruolo: m.ruolo,
          sedi,
          dispositivoId,
          // F-021: override per sede × funzionalità (righe non valide ignorate).
          override: m.override.flatMap((o) => {
            const v = schemaVoceOverride.safeParse(o);
            return v.success
              ? [
                  {
                    sedeId: v.data.sedeId,
                    funzionalita: v.data.funzionalita,
                    permesso: { livello: v.data.livello, approvazione: v.data.approvazione },
                  },
                ]
              : [];
          }),
          ...metadatiRichiesta(req),
        };
        // F-015: nel log di questa richiesta (compresa la riga finale) azienda e utente, solo id.
        const log = req.log.child({ tenantId, userId: response.user.id });
        req.log = log;
        reply.log = log;
      });

      // Ruolo, ambito e permessi effettivi: la UI li usa solo per nascondere ciò che non serve.
      t.withTypeProvider<ZodTypeProvider>().get(
        '/contesto',
        {
          schema: {
            tags: ['tenant'],
            summary: "Ruolo, sedi e permessi effettivi dell'utente nell'azienda",
            security: [{ sessione: [] }],
            params: schemaParametriTenant,
            response: { 200: schemaContesto, 401: schemaErrore, 404: schemaErrore },
          },
        },
        (req) => {
          const ctx = contesto(req);
          return {
            membershipId: ctx.membershipId,
            statoTenant: ctx.statoTenant,
            soloLettura: ctx.statoTenant === 'sospeso',
            ruolo: ctx.ruolo,
            sedi: ctx.sedi === '*' ? ('*' as const) : [...ctx.sedi],
            permessi: permessiAziendali(ctx),
            capacita: CAPACITA.filter((c) => haCapacita(ctx, c)),
            piano: ctx.piano,
            funzioni: [...ctx.funzioni],
            limiti: CONFIG_PIANI[ctx.piano].limiti,
          };
        },
      );

      rotte(t);
      fatto();
    },
    { prefix: '/t/:tenantId' },
  );
}
