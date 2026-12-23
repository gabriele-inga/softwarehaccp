/**
 * "I miei clienti" (F-023, docs/07 W-04): le aziende in cui l'utente è Consulente esterno, con
 * un semaforo di sintesi calcolato nel contesto di ciascuna (RLS del tenant e delle sedi della
 * membership). Nessun dato di un cliente passa nel contesto di un altro.
 * F-430: la sintesi delle aziende si calcola in parallelo (al massimo `PARALLELE` alla volta, per
 * lasciare connessioni libere alle altre richieste), ognuna nella propria transazione.
 */
import { fromNodeHeaders } from 'better-auth/node';
import {
  membershipAttive,
  membershipNelTenant,
  sintesiCliente,
  withTenant,
  type Db,
  type MembershipTenant,
} from '@haccp/db';
import { schemaClienti, schemaErrore, statoCliente } from '@haccp/shared';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { Auth } from '../auth/auth.js';
import { inviaErrore } from '../errori.js';

/** Aziende elaborate insieme: il pool del database ha 10 connessioni (`packages/db/src/client.ts`). */
const PARALLELE = 4;

/** `fn` su ogni voce, al massimo `limite` alla volta; i risultati nell'ordine delle voci. */
export async function inParallelo<V, R>(
  voci: readonly V[],
  limite: number,
  fn: (voce: V) => Promise<R>,
): Promise<R[]> {
  const esiti: R[] = [];
  let prossima = 0;
  const lavora = async () => {
    while (prossima < voci.length) {
      const i = prossima++;
      esiti[i] = await fn(voci[i] as V);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limite, voci.length) }, lavora));
  return esiti;
}

export interface AziendaConsulente {
  tenantId: string;
  ragioneSociale: string;
  ambito: MembershipTenant;
}

/**
 * Le aziende attive (non disdette) in cui l'utente è Consulente, con l'ambito della membership
 * (sedi e override dei permessi) letto come fa `/t/:tenantId`.
 */
export async function aziendeDaConsulente(db: Db, utenteId: string): Promise<AziendaConsulente[]> {
  const proprie = (await membershipAttive(db, utenteId)).filter(
    (m) => m.ruolo === 'consulente' && m.statoTenant !== 'disdetto',
  );
  const ambiti = await inParallelo(proprie, PARALLELE, (m) =>
    membershipNelTenant(db, utenteId, m.tenantId),
  );
  return proprie.flatMap((m, i) => {
    const ambito = ambiti[i];
    return ambito?.ruolo === 'consulente' && ambito.statoTenant !== 'disdetto'
      ? [{ tenantId: m.tenantId, ragioneSociale: m.ragioneSociale, ambito }]
      : [];
  });
}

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
      const aziende = await aziendeDaConsulente(db, utenteId);
      const clienti = await inParallelo(aziende, PARALLELE, async (a) => {
        const s = await withTenant(
          db,
          { tenantId: a.tenantId, userId: utenteId, sedi: a.ambito.sedi },
          (tx) => sintesiCliente(tx),
        );
        return {
          tenantId: a.tenantId,
          ragioneSociale: a.ragioneSociale,
          ...s,
          stato: statoCliente(s),
        };
      });
      return { clienti };
    },
  );
}
