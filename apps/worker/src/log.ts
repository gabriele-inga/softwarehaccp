export type Livello = 'info' | 'avviso' | 'errore';

/** Log strutturato del worker. I `dati` contengono solo identificativi, mai dati personali. */
export type Log = (livello: Livello, messaggio: string, dati?: Record<string, unknown>) => void;

/** Una riga JSON per evento: `errore` su stderr, il resto su stdout. */
export const logConsole: Log = (livello, messaggio, dati) => {
  const riga = JSON.stringify({ il: new Date().toISOString(), livello, messaggio, ...dati });
  if (livello === 'errore') console.error(riga);
  else console.log(riga);
};

/** Riduce un errore a campi serializzabili per il log. */
export function descriviErrore(e: unknown): { errore: string; stack?: string } {
  if (e instanceof Error) {
    return { errore: String(e), ...(e.stack === undefined ? {} : { stack: e.stack }) };
  }
  return { errore: String(e) };
}
