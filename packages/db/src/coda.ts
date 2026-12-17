import { PgBoss } from 'pg-boss';

/** Schema PostgreSQL delle tabelle di pg-boss (coda dei job, F-008): separato da `public`. */
export const SCHEMA_CODA = 'pgboss';

export interface ProduttoreCoda {
  /** Accoda un job già validato dal chiamante; restituisce l'id (o `null` se già presente). */
  accoda(coda: string, dati: object): Promise<string | null>;
  ferma(): Promise<void>;
}

/**
 * Solo invio di job (api): nessun worker, nessuno scheduler, nessuna manutenzione. La coda viene
 * creata al primo uso se il worker non l'ha ancora fatto; la sua configurazione (ripetizioni,
 * dead-letter) la allinea il worker all'avvio (F-008).
 */
export async function creaProduttoreCoda(
  url: string,
  /** F-271: connessione alla coda caduta (database fermo o riavviato). Da scrivere nei log. */
  suErrore: (errore: unknown) => void = () => undefined,
): Promise<ProduttoreCoda> {
  const boss = new PgBoss({
    connectionString: url,
    schema: SCHEMA_CODA,
    application_name: 'haccp-api',
    max: 2,
    migrate: false,
    createSchema: false,
    supervise: false,
    schedule: false,
  });
  // Senza un ascoltatore Node chiude il processo: basterebbe un riavvio del database per spegnere
  // l'api. Le connessioni perse si riaprono da sole alla richiesta dopo.
  boss.on('error', suErrore);
  await boss.start();
  const create = new Map<string, Promise<void>>();
  return {
    async accoda(coda, dati) {
      let creata = create.get(coda);
      if (!creata) {
        creata = boss.createQueue(coda).then(
          () => undefined,
          (e: unknown) => {
            // Non riuscita (database fermo): la prossima richiesta riprova.
            create.delete(coda);
            throw e;
          },
        );
        create.set(coda, creata);
      }
      await creata;
      return boss.send(coda, dati);
    },
    ferma: () => boss.stop({ graceful: true, timeout: 10_000 }),
  };
}
