import { leggiConfigDb } from '@haccp/db';
import { z } from 'zod';

const schemaEnv = z.object({
  API_HOST: z.string().default('127.0.0.1'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  /** Firma dei cookie di sessione: stringa casuale di almeno 32 caratteri, mai versionata. */
  AUTH_SECRET: z.string().min(32, { error: 'deve avere almeno 32 caratteri' }),
  /** F-011: chiave AES-256-GCM dei segreti TOTP, 32 byte in base64. */
  DUE_FATTORI_CHIAVE: z
    .string()
    .refine((v) => /^[A-Za-z0-9+/]{43}=$/.test(v) && Buffer.from(v, 'base64').length === 32, {
      error: 'deve essere di 32 byte in base64',
    }),
  /** Origine pubblica della web app (con il proxy `/api`), usata per link e controllo Origin. */
  AUTH_BASE_URL: z.url(),
  NODE_ENV: z.string().optional(),
  /** OpenAPI su `/api/docs`; se assente è attiva ovunque tranne con `NODE_ENV=production`. */
  API_DOCS: z.enum(['true', 'false']).optional(),
});

/** Chiave di esempio di `.env.example`: accettata solo fuori produzione. */
export const CHIAVE_SVILUPPO = 'c3ZpbHVwcG8tc29sby1ub24tdXNhcmUtaW4tcHJvZC0=';

export interface ConfigApi {
  host: string;
  porta: number;
  dbUrl: string;
  auth: { segreto: string; baseUrl: string };
  chiaveDueFattori: Buffer;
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
  if (e.NODE_ENV === 'production' && e.DUE_FATTORI_CHIAVE === CHIAVE_SVILUPPO) {
    throw new Error(
      'Configurazione api non valida — DUE_FATTORI_CHIAVE: in produzione serve una chiave propria',
    );
  }
  return {
    host: e.API_HOST,
    porta: e.API_PORT,
    dbUrl: leggiConfigDb(env).url,
    auth: { segreto: e.AUTH_SECRET, baseUrl: e.AUTH_BASE_URL },
    chiaveDueFattori: Buffer.from(e.DUE_FATTORI_CHIAVE, 'base64'),
    documentazione: e.API_DOCS ? e.API_DOCS === 'true' : e.NODE_ENV !== 'production',
  };
}
