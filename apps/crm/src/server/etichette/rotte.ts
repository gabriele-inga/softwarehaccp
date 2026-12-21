/**
 * F-346: elenco delle etichette, per il filtro dell'elenco (docs/12-crm.md §4). Crearle,
 * modificarle ed eliminarle è F-350.
 */
import type { FastifyInstance } from 'fastify';
import type { Dipendenze } from '../contesto.js';
import { LettureRecenti, registra } from '../registro.js';
import { sessioneDi } from '../sessione/rotte.js';

export function rotteEtichette(app: FastifyInstance, d: Dipendenze): void {
  const letture = new LettureRecenti();

  app.get('/api/etichette', async (req) => {
    const s = sessioneDi(req);
    const righe = await d.sql<{ id: string; nome: string; colore: string }[]>`
      select id, nome, colore from crm.etichetta order by pg_catalog.lower(nome), id`;
    await letture.registra(
      { sessioneId: s.id, rotta: 'GET /api/etichette', adesso: d.orologio() },
      () =>
        registra(d.sql, req, {
          azione: 'etichette.consultate',
          operatoreId: s.operatoreId,
          dettagli: { righe: righe.length },
        }),
    );
    return { etichette: righe.map((e) => ({ id: e.id, nome: e.nome, colore: e.colore })) };
  });
}
