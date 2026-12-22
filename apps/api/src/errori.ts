import type { CorpoErrore } from '@haccp/shared';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';

// F-400 (collaudo B-17): i messaggi predefiniti di Zod in italiano («Too small: expected…» arrivava
// fino all'utente, anche dalla coda offline). I messaggi scritti negli schemi restano quelli.
z.config(z.locales.it());

/** Input che non rispetta lo schema Zod della rotta (body, query, params). */
export class ErroreValidazione extends Error {
  constructor(readonly zod: z.ZodError) {
    super('Dati non validi');
    this.name = 'ErroreValidazione';
  }

  /**
   * Errori per campo, come in `dettagli` delle risposte 400 `VALIDAZIONE` (chiave = primo livello
   * del percorso). F-400 (collaudo B-17): di un'unione si riportano i messaggi scritti negli schemi
   * (es. «Il minimo non può superare il massimo») invece del generico «Input non valido».
   */
  get dettagli(): unknown {
    const campi: Record<string, string[]> = {};
    for (const issue of this.zod.issues) {
      const chiave = issue.path.length > 0 ? String(issue.path[0]) : '_';
      const messaggi =
        issue.code === 'invalid_union'
          ? issue.errors
              .flat()
              .filter((i) => i.code === 'custom')
              .map((i) => i.message)
          : [];
      const elenco = (campi[chiave] ??= []);
      for (const m of messaggi.length > 0 ? messaggi : [issue.message])
        if (!elenco.includes(m)) elenco.push(m);
    }
    return campi;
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

/**
 * Indirizzo dell'api inesistente: stesso formato di errore del resto dell'app (docs/06), senza
 * ripetere il percorso richiesto. Da registrare con `setNotFoundHandler` su tutta l'app, al posto
 * della risposta predefinita di Fastify (`{"message":"Route ... not found",...}`).
 */
export function gestoreNonTrovato(_req: FastifyRequest, reply: FastifyReply): FastifyReply {
  return inviaErrore(reply, 404, 'NON_TROVATO', 'Risorsa non trovata');
}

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
