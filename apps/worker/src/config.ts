import { leggiDsn } from '@haccp/shared';
import { z } from 'zod';
import type { ChiaviVapid } from './push/web-push.js';
import type { ConfigStorage } from './storage.js';

const giorni = z.coerce.number().int().min(1);

/** F-133: niente invio, le email si stampano nel terminale del worker (solo fuori produzione). */
export const SMTP_CONSOLE = 'console://';

const schemaEnv = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    // ESEMPIO – retention tecnica di sessioni e token scaduti (docs/10), configurabile.
    PULIZIA_AUTH_GIORNI: giorni.default(30),
    ANCORAGGIO_AUDIT_DIR: z.string().trim().min(1).optional(),
    // Email (F-009). In sviluppo `console://` (F-133, default: email stampate nel terminale)
    // oppure un server SMTP di prova (per esempio Mailpit su `smtp://127.0.0.1:1025`).
    SMTP_URL: z
      .string()
      .refine(
        (u) => u === SMTP_CONSOLE || /^smtps?:\/\/[^\s]+$/.test(u),
        'deve iniziare con smtp:// o smtps:// (console:// solo fuori produzione)',
      )
      .optional(),
    EMAIL_MITTENTE: z.string().trim().min(3).optional(),
    AUTH_BASE_URL: z.url().optional(),
    // Operatore piattaforma: riceve gli allarmi di integrità dell'audit (F-128).
    OPERATORE_EMAIL: z.email().optional(),
    // F-131: storage dei file, come l'api (S3 se configurato, altrimenti cartella locale).
    S3_ENDPOINT: z.url().optional(),
    S3_REGIONE: z.string().min(1).default('us-east-1'),
    S3_BUCKET: z.string().min(3).optional(),
    S3_ACCESS_KEY: z.string().min(3).optional(),
    S3_SECRET_KEY: z.string().min(8).optional(),
    FILE_CARTELLA: z.string().trim().min(1).optional(),
    // Parametro tecnico (non HACCP): ore dopo le quali un caricamento non confermato si elimina.
    CARICAMENTI_IN_ATTESA_ORE: z.coerce.number().int().min(1).default(24),
    // F-076: eseguibile di Chromium per i PDF (vuoto: quello installato da Playwright).
    CHROMIUM_PATH: z.string().trim().min(1).optional(),
    // F-015: file del battito per il controllo di salute del container; errori a Sentry/GlitchTip.
    WORKER_BATTITO_FILE: z.string().trim().min(1).optional(),
    ERROR_TRACKING_DSN: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || leggiDsn(v) !== null,
        'DSN non valido (https://chiave@host/progetto)',
      )
      .optional(),
    ERROR_TRACKING_AMBIENTE: z.string().trim().min(1).optional(),
    // F-091: cartella con gli esiti dei backup (sul VPS /var/lib/haccp/stato-backup, scritti da root).
    BACKUP_STATO_DIR: z.string().trim().min(1).optional(),
    // F-092: cartelle di cui controllare lo spazio su disco (separate da virgole, percorsi
    // assoluti; sul VPS `/,/var/lib/haccp`) e soglia di occupazione dell'allarme (parametro
    // tecnico, non un valore HACCP).
    DISCO_CARTELLE: z
      .string()
      .trim()
      .regex(/^(\/[^,\s]*)(,\/[^,\s]*)*$/, { error: 'percorsi assoluti separati da virgole' })
      .optional()
      .or(z.literal('')),
    DISCO_SOGLIA_PERCENTO: z.coerce.number().int().min(1).max(99).default(85),
    // F-100: ClamAV (clamd) per la scansione dei file caricati, come nell'api.
    CLAMAV_URL: z
      .string()
      .trim()
      // Vuoto = non configurato (l'esempio di configurazione del VPS la lascia vuota).
      .regex(/^(tcp:\/\/[^\s:/]+:\d+)?$/, { error: 'formato atteso tcp://host:porta' })
      .optional(),
    // F-094: chiavi VAPID delle notifiche push (base64url), insieme o nessuna. Vuote = push
    // non configurate. Contatto dell'operatore per i servizi push (mailto: o https:).
    VAPID_PUBLIC_KEY: z
      .string()
      .trim()
      .regex(/^([A-Za-z0-9_-]{87})?$/, { error: 'chiave P-256 non compressa in base64url' })
      .optional(),
    VAPID_PRIVATE_KEY: z
      .string()
      .trim()
      .regex(/^([A-Za-z0-9_-]{43})?$/, { error: 'chiave privata P-256 in base64url' })
      .optional(),
    VAPID_CONTATTO: z
      .string()
      .trim()
      .regex(/^(mailto:\S+|https:\/\/\S+)?$/, { error: 'mailto:… o https://…' })
      .optional(),
  })
  .superRefine((env, c) => {
    if (Boolean(env.VAPID_PUBLIC_KEY) !== Boolean(env.VAPID_PRIVATE_KEY)) {
      c.addIssue({
        code: 'custom',
        path: ['VAPID_PRIVATE_KEY'],
        message: 'VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY vanno impostate insieme',
      });
    }
    if (env.NODE_ENV !== 'production') return;
    if (env.SMTP_URL === SMTP_CONSOLE) {
      c.addIssue({
        code: 'custom',
        path: ['SMTP_URL'],
        message: 'console:// non ammesso in produzione',
      });
    }
    for (const k of ['SMTP_URL', 'EMAIL_MITTENTE', 'AUTH_BASE_URL', 'OPERATORE_EMAIL'] as const) {
      if (env[k] === undefined)
        c.addIssue({ code: 'custom', path: [k], message: 'obbligatoria in produzione' });
    }
    // F-333: file su disco in produzione solo in una cartella esplicita, come nell'api.
    if (!env.S3_ENDPOINT && !env.FILE_CARTELLA?.startsWith('/')) {
      c.addIssue({
        code: 'custom',
        path: ['FILE_CARTELLA'],
        message: 'in produzione serve un percorso assoluto (oppure S3)',
      });
    }
  });

export interface ConfigWorker {
  /** Giorni dopo la scadenza oltre i quali sessioni e token di verifica vengono eliminati. */
  puliziaAuthGiorni: number;
  /** Cartella delle ancore della catena di audit (F-123), da includere nel backup off-site. */
  ancoraggioCartella?: string;
  email: { smtpUrl: string; mittente: string; urlBase: string; operatore?: string };
  /** F-131: storage dei file e ore dopo cui un caricamento non confermato si elimina. */
  storage: ConfigStorage;
  caricamentiInAttesaOre: number;
  /** F-076: eseguibile di Chromium per i PDF (assente: quello di Playwright). */
  chromium?: string;
  /** F-015: file del battito (assente: solo il controllo del DB) ed errori remoti. */
  battitoFile?: string;
  errori: { dsn?: string; ambiente: string };
  /** F-091: esiti del servizio di backup (assente: nessun controllo dei backup). */
  backupStatoDir?: string;
  /** F-100: indirizzo di clamd (assente: antivirus non configurato). */
  clamavUrl?: string;
  /** F-092: cartelle e soglia del controllo dello spazio su disco (assente: nessun controllo). */
  disco?: { cartelle: string[]; sogliaPercento: number };
  /** F-094: chiavi VAPID e contatto (assenti: notifiche push non configurate). */
  vapid?: ChiaviVapid;
}

/** Legge e valida la configurazione del worker dalle variabili d'ambiente. */
export function leggiConfigWorker(
  env: Record<string, string | undefined> = process.env,
): ConfigWorker {
  const risultato = schemaEnv.safeParse(env);
  if (!risultato.success) {
    const dettagli = risultato.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Configurazione worker non valida — ${dettagli}`);
  }
  const e = risultato.data;
  return {
    puliziaAuthGiorni: e.PULIZIA_AUTH_GIORNI,
    ...(e.ANCORAGGIO_AUDIT_DIR === undefined ? {} : { ancoraggioCartella: e.ANCORAGGIO_AUDIT_DIR }),
    email: {
      smtpUrl: e.SMTP_URL ?? SMTP_CONSOLE,
      mittente: e.EMAIL_MITTENTE ?? 'Registri HACCP <noreply@localhost>',
      urlBase: e.AUTH_BASE_URL ?? 'http://localhost:5173',
      ...(e.OPERATORE_EMAIL === undefined ? {} : { operatore: e.OPERATORE_EMAIL }),
    },
    storage:
      e.S3_ENDPOINT && e.S3_BUCKET && e.S3_ACCESS_KEY && e.S3_SECRET_KEY
        ? {
            tipo: 's3',
            endpoint: e.S3_ENDPOINT,
            regione: e.S3_REGIONE,
            bucket: e.S3_BUCKET,
            accessKey: e.S3_ACCESS_KEY,
            secretKey: e.S3_SECRET_KEY,
          }
        : { tipo: 'locale', cartella: e.FILE_CARTELLA },
    caricamentiInAttesaOre: e.CARICAMENTI_IN_ATTESA_ORE,
    ...(e.CHROMIUM_PATH === undefined ? {} : { chromium: e.CHROMIUM_PATH }),
    ...(e.WORKER_BATTITO_FILE === undefined ? {} : { battitoFile: e.WORKER_BATTITO_FILE }),
    ...(e.CLAMAV_URL ? { clamavUrl: e.CLAMAV_URL } : {}),
    ...(e.VAPID_PUBLIC_KEY && e.VAPID_PRIVATE_KEY
      ? {
          vapid: {
            pubblica: e.VAPID_PUBLIC_KEY,
            privata: e.VAPID_PRIVATE_KEY,
            // Senza un contatto esplicito, l'indirizzo https dell'app (RFC 8292 §2.1).
            contatto:
              e.VAPID_CONTATTO ||
              (e.AUTH_BASE_URL?.startsWith('https://')
                ? e.AUTH_BASE_URL
                : 'mailto:noreply@localhost'),
          },
        }
      : {}),
    ...(e.BACKUP_STATO_DIR ? { backupStatoDir: e.BACKUP_STATO_DIR } : {}),
    ...(e.DISCO_CARTELLE
      ? {
          disco: { cartelle: e.DISCO_CARTELLE.split(','), sogliaPercento: e.DISCO_SOGLIA_PERCENTO },
        }
      : {}),
    errori: {
      ...(e.ERROR_TRACKING_DSN ? { dsn: e.ERROR_TRACKING_DSN } : {}),
      ambiente: e.ERROR_TRACKING_AMBIENTE ?? e.NODE_ENV,
    },
  };
}
