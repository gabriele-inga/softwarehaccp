import { leggiConfigDb } from '@haccp/db';
import { z } from 'zod';

const schemaEnv = z.object({
  API_HOST: z.string().default('127.0.0.1'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  /** Firma dei cookie di sessione: stringa casuale di almeno 32 caratteri, mai versionata. */
  AUTH_SECRET: z.string().min(32, { error: 'deve avere almeno 32 caratteri' }),
  /** Origine pubblica della web app (con il proxy `/api`), usata per link e controllo Origin. */
  AUTH_BASE_URL: z.url(),
  NODE_ENV: z.string().optional(),
  /** OpenAPI su `/api/docs`; se assente è attiva ovunque tranne con `NODE_ENV=production`. */
  API_DOCS: z.enum(['true', 'false']).optional(),
});

export interface ConfigApi {
  host: string;
  porta: number;
  dbUrl: string;
  auth: { segreto: string; baseUrl: string };
  documentazione: boolean;
}

/** Legge e valida la configurazione dell'api dalle variabili d'ambiente. */
export function leggiConfigApi(env: Record<string, string | undefined> = process.env): ConfigApi {
  const risultato = schemaEnv.safeParse(env);
  if (!risultato.success) {
    const dettagli = risultato.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Configurazione api non valida — ${dettagli}`);
  }
  const e = risultato.data;
  return {
    host: e.API_HOST,
    porta: e.API_PORT,
    dbUrl: leggiConfigDb(env).url,
    auth: { segreto: e.AUTH_SECRET, baseUrl: e.AUTH_BASE_URL },
    documentazione: e.API_DOCS ? e.API_DOCS === 'true' : e.NODE_ENV !== 'production',
  };
}
