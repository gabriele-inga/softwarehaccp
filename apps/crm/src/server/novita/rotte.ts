/**
 * F-358: segnale delle novità. La pagina lo chiede da sola ogni pochi secondi: non rinnova la
 * sessione (`ROTTE_AUTOMATICHE`) e non lascia una riga nel registro, perché non dà dati. Dice solo
 * quali parti rileggere; i dati escono dalle rotte normali, che la riga la scrivono.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Dipendenze } from '../contesto.js';
import { troppiTentativi } from '../errori.js';
import { LIMITE_NOVITA } from '../limiti.js';
import { leggi } from '../schemi.js';
import { sessioneDi } from '../sessione/rotte.js';
import { novitaDopo, ultimoNumero, type Novita } from './novita.js';

export const schemaNovita = z.strictObject({
  dopo: z
    .string()
    .regex(/^(0|[1-9][0-9]{0,14})$/)
    .transform(Number)
    .optional(),
});

export function rotteNovita(app: FastifyInstance, d: Dipendenze): void {
  app.get('/api/novita', async (req): Promise<Novita> => {
    const s = sessioneDi(req);
    const { dopo } = leggi(schemaNovita, req.query);
    const attesa = d.limitatore.consuma(`novita:${s.id}`, LIMITE_NOVITA);
    if (attesa !== null) throw troppiTentativi(attesa);
    if (dopo === undefined) return { numero: await ultimoNumero(d.sql), tutto: true, parti: [] };
    return novitaDopo(d.sql, dopo);
  });
}
