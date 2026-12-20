/** Errore uniforme di ogni chiamata al servizio del CRM. */
export class ErroreApi extends Error {
  constructor(
    /** Stato HTTP; 0 se la richiesta non è arrivata (rete assente). */
    readonly stato: number,
    /** Codice del servizio (`errore.codice`), `RETE`, `SCONOSCIUTO` o `RISPOSTA_INATTESA`. */
    readonly codice: string,
    /** Secondi da aspettare, dall'intestazione `Retry-After` (429 e 503 `OCCUPATO`). */
    readonly riprovaTraSecondi?: number,
  ) {
    super(`${String(stato)} ${codice}`);
    this.name = 'ErroreApi';
  }
}

/**
 * I codici del servizio (`apps/crm/src/server/`, corpo `{ errore: { codice, messaggio } }`) che
 * la pagina distingue. Il `messaggio` del servizio non si mostra mai: le frasi stanno in `it.ts`.
 */
export const CODICI_ERRORE = {
  /** 401 su una rotta protetta: sessione assente, scaduta o chiusa. */
  nonAutenticato: 'NON_AUTENTICATO',
  /** 401 del secondo passo dell'accesso, sempre uguale. */
  credenzialiNonValide: 'CREDENZIALI_NON_VALIDE',
  /** 429 con `Retry-After`. */
  troppiTentativi: 'TROPPI_TENTATIVI',
  /** 404: collegamento di attivazione scaduto, usato, sostituito o inventato (stesso rifiuto). */
  collegamentoNonValido: 'COLLEGAMENTO_NON_VALIDO',
  /** 400: password troppo corta, comune o con nome o email dentro. */
  passwordNonAccettata: 'PASSWORD_NON_ACCETTATA',
  /** 403: password attuale o codice sbagliati; alla quinta la sessione si chiude. */
  confermaErrata: 'CONFERMA_ERRATA',
  /** 409: il nuovo secondo fattore da confermare non c'è più (10 minuti passati). */
  nienteDaConfermare: 'NIENTE_DA_CONFERMARE',
  /** 503 con `Retry-After`: troppe verifiche di password nello stesso momento. */
  occupato: 'OCCUPATO',
  /** 400: la pagina non è aperta dall'indirizzo del CRM. */
  hostNonAmmesso: 'HOST_NON_AMMESSO',
  /** 403: modifica senza `Origin` del CRM, intestazione anti-CSRF o corpo JSON. */
  richiestaNonAmmessa: 'RICHIESTA_NON_AMMESSA',
  /** 400: dati che non rispettano lo schema della rotta. */
  validazione: 'VALIDAZIONE',
  nonTrovato: 'NON_TROVATO',
} as const;

export const eErroreApi = (e: unknown): e is ErroreApi => e instanceof ErroreApi;

/** L'errore del servizio con quel codice. */
export const conCodice = (e: unknown, codice: string): e is ErroreApi =>
  eErroreApi(e) && e.codice === codice;

/** La sessione non c'è o è finita: si torna alla pagina di accesso. */
export const eNonAutenticato = (e: unknown): boolean => eErroreApi(e) && e.stato === 401;

/** Troppi tentativi: l'accesso (o l'azione) è bloccato per un po'. */
export const eBloccato = (e: unknown): boolean => eErroreApi(e) && e.stato === 429;

/** Vale la pena riprovare da soli: rete assente o errore del servizio (anche `OCCUPATO`). */
export const ritentabile = (e: unknown): boolean =>
  eErroreApi(e) && (e.stato === 0 || e.stato >= 500);
