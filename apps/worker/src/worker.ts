export interface Worker {
  ferma(): Promise<void>;
}

type Log = (messaggio: string) => void;

/**
 * Avvia il worker. Per ora mantiene solo il processo attivo:
 * la coda pg-boss e lo scheduler arrivano con F-008.
 */
export function avviaWorker(log: Log = console.log): Worker {
  const timer = setInterval(() => undefined, 60_000);
  log('worker avviato');
  return {
    ferma() {
      clearInterval(timer);
      log('worker fermato');
      return Promise.resolve();
    },
  };
}
