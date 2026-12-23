/**
 * "I miei clienti" (F-023, docs/07 W-04): le aziende in cui l'utente è Consulente esterno, con
 * un semaforo di sintesi calcolato nel contesto di ciascuna (RLS del tenant e delle sedi della
 * membership). Nessun dato di un cliente passa nel contesto di un altro.
 * F-430: la sintesi delle aziende si calcola in parallelo (al massimo `PARALLELE` alla volta, per
 * lasciare connessioni libere alle altre richieste), ognuna nella propria transazione.
 */
import { fromNodeHeaders } from 'better-auth/node';
import { sintesiCliente, withTenant, type Db } from '@haccp/db';
import {
  dataLocale,
  GIORNI_REGISTRAZIONI_FERME,
  ORIZZONTE_SCADENZIARIO_GIORNI,
  registrazioniFerme,
  schemaClienti,
  schemaErrore,
  schemaFiltroClienti,
  schemaFiltroScadenzeConsulente,
  schemaScadenzeConsulente,
  statoCliente,
} from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { Auth } from '../auth/auth.js';
import { inviaErrore } from '../errori.js';
import { aziendeDaConsulente, inParallelo, PARALLELE } from './aziende.js';
import { scadenzeConsulente } from './scadenze.js';

export function rotteConsulente(
  istanza: FastifyInstance,
  { db, auth }: { db: Db; auth: Auth },
): void {
  const app = istanza.withTypeProvider<ZodTypeProvider>();

  app.get(
    '/consulente/clienti',
    {
      schema: {
        tags: ['consulente'],
        summary: 'Aziende in cui si è Consulente, con semaforo di sintesi',
        security: [{ sessione: [] }],
        querystring: schemaFiltroClienti,
        response: { 200: schemaClienti, 400: schemaErrore, 401: schemaErrore, 403: schemaErrore },
      },
    },
    async (req, reply) => {
      const sessione = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
      if (!sessione) return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
      const utenteId = sessione.user.id;
      // F-433: soglia dei giorni senza registrazioni scelta dal consulente (salvata nel browser).
      const giorniFermo = req.query.giorniFermo ?? GIORNI_REGISTRAZIONI_FERME;
      const adesso = Date.now();
      const aziende = await aziendeDaConsulente(db, utenteId);
      const clienti = await inParallelo(aziende, PARALLELE, async (a) => {
        const { attesiNelPeriodo, ...s } = await withTenant(
          db,
          { tenantId: a.tenantId, userId: utenteId, sedi: a.ambito.sedi },
          (tx) => sintesiCliente(tx, giorniFermo),
        );
        const ferme = registrazioniFerme(
          { ultimaRegistrazione: s.ultimaRegistrazione, attesiNelPeriodo },
          giorniFermo,
          adesso,
        );
        return {
          tenantId: a.tenantId,
          ragioneSociale: a.ragioneSociale,
          ...s,
          registrazioniFerme: ferme,
          stato: statoCliente({ ...s, registrazioniFerme: ferme }),
        };
      });
      return { clienti };
    },
  );

  // F-431: scadenziario unico di tutte le aziende in cui si è Consulente.
  app.get(
    '/consulente/scadenze',
    {
      schema: {
        tags: ['consulente'],
        summary: 'Scadenze di tutte le aziende in cui si è Consulente, nelle sedi consentite',
        security: [{ sessione: [] }],
        querystring: schemaFiltroScadenzeConsulente,
        response: {
          200: schemaScadenzeConsulente,
          400: schemaErrore,
          401: schemaErrore,
        },
      },
    },
    async (req, reply) => {
      const sessione = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
      if (!sessione) return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
      const ora = Date.now();
      const oggi = dataLocale(new Date(ora));
      const massimo = dataLocale(new Date(ora + ORIZZONTE_SCADENZIARIO_GIORNI * 86_400_000));
      // ESEMPIO – valore dimostrativo: senza un periodo, i prossimi 90 giorni (e tutto lo scaduto).
      const a = req.query.a ?? dataLocale(new Date(ora + 90 * 86_400_000));
      if (a > massimo || (req.query.da && req.query.da > a))
        return inviaErrore(reply, 400, 'PERIODO_NON_VALIDO', 'Periodo non valido');
      const scadenze = await scadenzeConsulente(db, sessione.user.id, {
        da: req.query.da,
        a,
        tenantId: req.query.tenantId,
        oggi,
      });
      return { scadenze };
    },
  );
}
