import type { FastifyReply } from 'fastify';

/** Corpo degli errori dell'API (docs/06). */
export interface CorpoErrore {
  errore: { codice: string; messaggio: string; dettagli?: unknown };
}

export function inviaErrore(
  reply: FastifyReply,
  stato: number,
  codice: string,
  messaggio: string,
  dettagli?: unknown,
): FastifyReply {
  const corpo: CorpoErrore = {
    errore: { codice, messaggio, ...(dettagli === undefined ? {} : { dettagli }) },
  };
  return reply.code(stato).send(corpo);
}
