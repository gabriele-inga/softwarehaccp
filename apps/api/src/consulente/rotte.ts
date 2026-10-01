/**
 * "I miei clienti" (F-023, docs/07 W-04): le aziende in cui l'utente è Consulente esterno, con
 * un semaforo di sintesi calcolato nel contesto di ciascuna (RLS del tenant e delle sedi della
 * membership). Nessun dato di un cliente passa nel contesto di un altro.
 */
import { fromNodeHeaders } from 'better-auth/node';
import {
  membershipAttive,
  membershipNelTenant,
  sintesiCliente,
  withTenant,
  type Db,
} from '@haccp/db';
import { schemaClienti, schemaErrore, statoCliente } from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { Auth } from '../auth/auth.js';
import { stato as statoDueFattori } from '../auth/due-fattori/servizio.js';
import { inviaErrore } from '../errori.js';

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
        response: { 200: schemaClienti, 401: schemaErrore, 403: schemaErrore },
      },
    },
    async (req, reply) => {
      const sessione = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
      if (!sessione) return inviaErrore(reply, 401, 'NON_AUTENTICATO', 'Accesso richiesto');
      const utenteId = sessione.user.id;
      const df = await statoDueFattori(db, utenteId);
      if (df.richiesta && !df.attiva) {
        return inviaErrore(
          reply,
          403,
          'DUE_FATTORI_DA_ATTIVARE',
          'Attiva la verifica in due passaggi per continuare',
        );
      }
      const clienti = [];
      for (const m of await membershipAttive(db, utenteId)) {
        if (m.ruolo !== 'consulente' || m.statoTenant === 'disdetto') continue;
        const ambito = await membershipNelTenant(db, utenteId, m.tenantId);
        if (!ambito) continue;
        const s = await withTenant(
          db,
          { tenantId: m.tenantId, userId: utenteId, sedi: ambito.sedi },
          (tx) => sintesiCliente(tx),
        );
        clienti.push({
          tenantId: m.tenantId,
          ragioneSociale: m.ragioneSociale,
          ...s,
          stato: statoCliente(s),
        });
      }
      return { clienti };
    },
  );
}
