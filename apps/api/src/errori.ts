import type { CorpoErrore } from '@haccp/shared';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

/** Input che non rispetta lo schema Zod della rotta (body, query, params). */
export class ErroreValidazione extends Error {
  constructor(readonly zod: z.ZodError) {
    super('Dati non validi');
    this.name = 'ErroreValidazione';
  }

  /** Errori per campo, come in `dettagli` delle risposte 400 `VALIDAZIONE`. */
  get dettagli(): unknown {
    return z.flattenError(this.zod).fieldErrors;
  }
}

/** Errore previsto da lanciare nei service: l'error handler lo traduce nel formato di docs/06. */
export class ErroreApi extends Error {
  constructor(
    readonly stato: number,
    readonly codice: string,
    messaggio: string,
    readonly dettagli?: unknown,
  ) {
    super(messaggio);
    this.name = 'ErroreApi';
  }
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

/** Segnalazione di un errore imprevisto (F-015: Sentry/GlitchTip, se configurato). */
export type SegnalaErrore = (errore: unknown, req: FastifyRequest) => void;

/**
 * Error handler dell'app: `ErroreApi` → suo stato e codice; errori client di Fastify (es. JSON
 * malformato, corpo troppo grande) → loro stato 4xx; il resto → 500 generico, senza dettagli,
 * nel log e (F-015) segnalato con `segnala`.
 */
export function creaGestoreErrori(segnala?: SegnalaErrore) {
  return (errore: FastifyError, req: FastifyRequest, reply: FastifyReply): FastifyReply => {
    const r = rispondiErrore(errore, req, reply);
    if (r.statusCode >= 500) segnala?.(errore, req);
    return r;
  };
}

export const gestoreErrori = creaGestoreErrori();

function rispondiErrore(
  errore: FastifyError,
  req: FastifyRequest,
  reply: FastifyReply,
): FastifyReply {
  if (errore instanceof ErroreApi) {
    return inviaErrore(reply, errore.stato, errore.codice, errore.message, errore.dettagli);
  }
  if (errore instanceof ErroreValidazione) {
    return inviaErrore(reply, 400, 'VALIDAZIONE', errore.message, errore.dettagli);
  }
  if (errore.statusCode !== undefined && errore.statusCode >= 400 && errore.statusCode < 500) {
    return inviaErrore(reply, errore.statusCode, 'RICHIESTA_NON_VALIDA', 'Richiesta non valida');
  }
  req.log.error({ err: errore }, 'errore imprevisto');
  return inviaErrore(reply, 500, 'ERRORE_INTERNO', 'Si è verificato un errore imprevisto');
}
