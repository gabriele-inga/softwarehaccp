/** F-346: `POST /api/riepiloghi/ricalcola` (docs/12-crm.md §4): parte in sottofondo, 202 subito. */
import type { FastifyInstance } from 'fastify';
import type { Dipendenze } from '../contesto.js';
import { troppiTentativi } from '../errori.js';
import type { Limite } from '../limiti.js';
import { registra } from '../registro.js';
import { leggi, schemaVuoto } from '../schemi.js';
import { sessioneDi } from '../sessione/rotte.js';
import type { Pianificatore } from './pianificatore.js';

/** Uno ogni 5 minuti in tutto, chiunque lo chieda: legge i dati di tutte le aziende (S-38). */
export const LIMITE_RICALCOLO: Limite = { massimo: 1, finestraSecondi: 5 * 60 };

export function rotteRiepiloghi(
  app: FastifyInstance,
  d: Dipendenze,
  pianificatore: Pick<Pianificatore, 'esegui'>,
): void {
  app.post('/api/riepiloghi/ricalcola', async (req, reply) => {
    const s = sessioneDi(req);
    leggi(schemaVuoto, req.body);
    const attesa = d.limitatore.consuma('riepiloghi:ricalcola', LIMITE_RICALCOLO);
    if (attesa !== null) throw troppiTentativi(attesa);
    await registra(d.sql, req, {
      azione: 'riepiloghi.ricalcolo_chiesto',
      operatoreId: s.operatoreId,
    });
    void pianificatore.esegui();
    return reply.code(202).send();
  });
}
