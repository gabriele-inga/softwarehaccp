/**
 * F-343: errori del servizio del CRM. Corpo `{ errore: { codice, messaggio } }`, senza dettagli
 * interni: niente tracce, testo SQL, percorsi; il 404 non ripete il percorso (S-31).
 */
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { BLOCCO_NON_OTTENUTO, ISTRUZIONE_ANNULLATA } from './attesa.js';
import { ErroreOccupato } from './password.js';

/** Errore previsto: il gestore lo traduce nel formato comune. */
export class ErroreCrm extends Error {
  constructor(
    readonly stato: number,
    readonly codice: string,
    messaggio: string,
    /** Secondi da aspettare (`Retry-After`). */
    readonly riprovaTraSecondi?: number,
  ) {
    super(messaggio);
    this.name = 'ErroreCrm';
  }
}

/** Dati che non rispettano lo schema della rotta. */
export class ErroreValidazione extends Error {
  constructor() {
    super('Dati non validi');
    this.name = 'ErroreValidazione';
  }
}

export const nonAutenticato = () => new ErroreCrm(401, 'NON_AUTENTICATO', 'Accesso richiesto');
export const troppiTentativi = (secondi: number) =>
  new ErroreCrm(429, 'TROPPI_TENTATIVI', 'Troppi tentativi: riprova più tardi', secondi);

export function inviaErrore(
  reply: FastifyReply,
  stato: number,
  codice: string,
  messaggio: string,
): FastifyReply {
  return reply.code(stato).send({ errore: { codice, messaggio } });
}

export function gestoreNonTrovato(_req: FastifyRequest, reply: FastifyReply): FastifyReply {
  return inviaErrore(reply, 404, 'NON_TROVATO', 'Risorsa non trovata');
}

export function gestoreErrori(
  errore: FastifyError,
  req: FastifyRequest,
  reply: FastifyReply,
): FastifyReply {
  if (errore instanceof ErroreCrm) {
    if (errore.riprovaTraSecondi !== undefined) {
      reply.header('retry-after', String(errore.riprovaTraSecondi));
    }
    return inviaErrore(reply, errore.stato, errore.codice, errore.message);
  }
  if (errore instanceof ErroreValidazione) {
    return inviaErrore(reply, 400, 'VALIDAZIONE', errore.message);
  }
  const inAttesa = errore.code === BLOCCO_NON_OTTENUTO;
  // Non è normale: qualcuno tiene un blocco troppo a lungo. Nel log deve restare traccia.
  if (inAttesa) req.log.warn({ err: errore }, 'blocco del database non ottenuto in tempo');
  // La transazione è annullata per intero e si può riprovare. Nel log è un errore, distinto dal
  // precedente: può essere una query troppo lenta, e non deve passare per un'attesa.
  const annullata = errore.code === ISTRUZIONE_ANNULLATA;
  if (annullata) req.log.error({ err: errore }, 'istruzione del database annullata');
  if (inAttesa || annullata || errore instanceof ErroreOccupato) {
    reply.header('retry-after', '2');
    return inviaErrore(reply, 503, 'OCCUPATO', 'Servizio occupato: riprova tra poco');
  }
  if (errore.statusCode !== undefined && errore.statusCode >= 400 && errore.statusCode < 500) {
    return inviaErrore(reply, errore.statusCode, 'RICHIESTA_NON_VALIDA', 'Richiesta non valida');
  }
  req.log.error({ err: errore }, 'errore imprevisto');
  return inviaErrore(reply, 500, 'ERRORE_INTERNO', 'Si è verificato un errore imprevisto');
}
