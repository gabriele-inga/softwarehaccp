import { leggiConfigDb } from '@haccp/db';
import { leggiDsn, schemaSubResponsabile, type SubResponsabile } from '@haccp/shared';
import { z } from 'zod';
import type { ConfigS3 } from './file/archivio.js';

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
  /**
   * F-012: storage S3 compatibile (SeaweedFS in self-hosting). Obbligatorio in produzione; fuori
   * produzione, se S3_ENDPOINT manca, i file vanno su disco in FILE_CARTELLA (F-134).
   */
  S3_ENDPOINT: z.url().optional(),
  /** Endpoint raggiunto dal browser negli URL firmati, se diverso da S3_ENDPOINT. */
  S3_ENDPOINT_PUBBLICO: z.url().optional(),
  S3_REGIONE: z.string().min(1).default('us-east-1'),
  S3_BUCKET: z.string().min(3).optional(),
  S3_ACCESS_KEY: z.string().min(3).optional(),
  S3_SECRET_KEY: z.string().min(8).optional(),
  FILE_CARTELLA: z.string().trim().min(1).optional(),
  /** Dimensione massima di un file caricato, in MB (parametro tecnico). */
  FILE_DIMENSIONE_MAX_MB: z.coerce.number().int().min(1).max(1024).default(20),
  /** OpenAPI su `/api/docs`; se assente è attiva ovunque tranne con `NODE_ENV=production`. */
  API_DOCS: z.enum(['true', 'false']).optional(),
  // F-015: livello del log e invio degli errori a Sentry (UE) o GlitchTip (disattivato di default).
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  ERROR_TRACKING_DSN: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || leggiDsn(v) !== null,
      'DSN non valido (https://chiave@host/progetto)',
    )
    .optional(),
  ERROR_TRACKING_AMBIENTE: z.string().trim().min(1).optional(),
  // F-082: limiti sulle rotte di accesso (disattivabili solo fuori produzione, es. test E2E) e
  // fiducia nell'header X-Forwarded-For del reverse proxy (per l'IP dei limiti).
  LIMITI_ACCESSO: z.enum(['attivi', 'disattivati']).default('attivi'),
  TRUST_PROXY: z.enum(['true', 'false']).default('false'),
  // F-100: ClamAV (clamd) per la scansione dei file caricati, es. `tcp://clamav:3310`;
  // assente = antivirus non configurato (i file restano con scansione `n/d`).
  CLAMAV_URL: z
    .string()
    .trim()
    // Vuoto = non configurato (la compose di produzione passa la variabile anche vuota).
    .regex(/^(tcp:\/\/[^\s:/]+:\d+)?$/, { error: 'formato atteso tcp://host:porta' })
    .optional(),
  /** F-083: elenco JSON dei sub-responsabili mostrato nell'informativa privacy. */
  SUB_RESPONSABILI: z.string().trim().optional(),
  /**
   * F-094: chiave pubblica VAPID delle notifiche push (base64url, 65 byte); la privata la usa
   * solo il worker. Assente = push non configurate. Si genera con `pnpm --filter @haccp/worker
   * vapid`.
   */
  VAPID_PUBLIC_KEY: z
    .string()
    .trim()
    // Vuota = non configurata (la compose di produzione passa la variabile anche vuota).
    .refine(
      (v) =>
        v === '' || (/^[A-Za-z0-9_-]{87}$/.test(v) && Buffer.from(v, 'base64url').length === 65),
      {
        error: 'deve essere una chiave P-256 non compressa in base64url',
      },
    )
    .optional(),
});

/** Chiave di esempio di `.env.example`: accettata solo fuori produzione. */
export const CHIAVE_SVILUPPO = 'c3ZpbHVwcG8tc29sby1ub24tdXNhcmUtaW4tcHJvZC0=';

export interface ConfigApi {
  host: string;
  porta: number;
  dbUrl: string;
  auth: { segreto: string; baseUrl: string };
  chiaveDueFattori: Buffer;
  /** F-134: `locale` solo fuori produzione, quando S3 non è configurato. */
  storage: ({ tipo: 's3' } & ConfigS3) | { tipo: 'locale'; cartella?: string };
  dimensioneMaxFile: number;
  documentazione: boolean;
  /** F-100: antivirus configurato (la scansione la fa il worker con lo stesso `CLAMAV_URL`). */
  antivirus: boolean;
  /** F-082: limiti di accesso, HSTS (in produzione) e proxy fidato. */
  sicurezza: { limitiAccesso: boolean; hsts: boolean; trustProxy: boolean };
  /** F-015: livello del log; DSN degli errori remoti (assente = disattivato) e ambiente. */
  log: { livello: string; dsnErrori?: string; ambiente: string };
  /** F-083: sub-responsabili del trattamento (vuoto se non configurato). */
  subResponsabili: SubResponsabile[];
  /** F-094: chiave pubblica VAPID (assente = notifiche push non configurate). */
  chiavePubblicaPush?: string;
}

function leggiSubResponsabili(valore: string | undefined): SubResponsabile[] {
  if (!valore) return [];
  let dati: unknown;
  try {
    dati = JSON.parse(valore);
  } catch {
    throw new Error('Configurazione api non valida — SUB_RESPONSABILI: JSON non valido');
  }
  const letto = z.array(schemaSubResponsabile).max(100).safeParse(dati);
  if (!letto.success)
    throw new Error(
      'Configurazione api non valida — SUB_RESPONSABILI: serve un elenco di {nome, servizio, paese}',
    );
  return letto.data;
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
  const produzione = e.NODE_ENV === 'production';
  const s3 = [e.S3_ENDPOINT, e.S3_BUCKET, e.S3_ACCESS_KEY, e.S3_SECRET_KEY];
  if ((produzione || e.S3_ENDPOINT) && s3.some((v) => v === undefined)) {
    throw new Error(
      `Configurazione api non valida — S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY: ${
        produzione ? 'obbligatorie in produzione' : 'vanno impostate insieme'
      }`,
    );
  }
  if (produzione && e.LIMITI_ACCESSO === 'disattivati') {
    throw new Error('Configurazione api non valida — LIMITI_ACCESSO: in produzione restano attivi');
  }
  if (produzione && e.DUE_FATTORI_CHIAVE === CHIAVE_SVILUPPO) {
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
    storage:
      e.S3_ENDPOINT && e.S3_BUCKET && e.S3_ACCESS_KEY && e.S3_SECRET_KEY
        ? {
            tipo: 's3',
            endpoint: e.S3_ENDPOINT,
            endpointPubblico: e.S3_ENDPOINT_PUBBLICO,
            regione: e.S3_REGIONE,
            bucket: e.S3_BUCKET,
            accessKey: e.S3_ACCESS_KEY,
            secretKey: e.S3_SECRET_KEY,
          }
        : { tipo: 'locale', ...(e.FILE_CARTELLA ? { cartella: e.FILE_CARTELLA } : {}) },
    dimensioneMaxFile: e.FILE_DIMENSIONE_MAX_MB * 1024 * 1024,
    documentazione: e.API_DOCS ? e.API_DOCS === 'true' : e.NODE_ENV !== 'production',
    subResponsabili: leggiSubResponsabili(e.SUB_RESPONSABILI),
    ...(e.VAPID_PUBLIC_KEY ? { chiavePubblicaPush: e.VAPID_PUBLIC_KEY } : {}),
    antivirus: Boolean(e.CLAMAV_URL),
    sicurezza: {
      limitiAccesso: e.LIMITI_ACCESSO === 'attivi',
      hsts: produzione,
      trustProxy: e.TRUST_PROXY === 'true',
    },
    log: {
      livello: e.LOG_LEVEL,
      ...(e.ERROR_TRACKING_DSN ? { dsnErrori: e.ERROR_TRACKING_DSN } : {}),
      ambiente: e.ERROR_TRACKING_AMBIENTE ?? e.NODE_ENV ?? 'development',
    },
  };
}
