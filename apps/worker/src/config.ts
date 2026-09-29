import { z } from 'zod';

const giorni = z.coerce.number().int().min(1);

const schemaEnv = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    // ESEMPIO – retention tecnica di sessioni e token scaduti (docs/10), configurabile.
    PULIZIA_AUTH_GIORNI: giorni.default(30),
    ANCORAGGIO_AUDIT_DIR: z.string().trim().min(1).optional(),
    // Email (F-009). In sviluppo: Mailpit di infra/docker-compose.dev.yml.
    SMTP_URL: z
      .url()
      .refine((u) => /^smtps?:\/\//.test(u), 'deve iniziare con smtp:// o smtps://')
      .optional(),
    EMAIL_MITTENTE: z.string().trim().min(3).optional(),
    AUTH_BASE_URL: z.url().optional(),
    // Operatore piattaforma: riceve gli allarmi di integrità dell'audit (F-128).
    OPERATORE_EMAIL: z.email().optional(),
  })
  .superRefine((env, c) => {
    if (env.NODE_ENV !== 'production') return;
    for (const k of ['SMTP_URL', 'EMAIL_MITTENTE', 'AUTH_BASE_URL', 'OPERATORE_EMAIL'] as const) {
      if (env[k] === undefined)
        c.addIssue({ code: 'custom', path: [k], message: 'obbligatoria in produzione' });
    }
  });

export interface ConfigWorker {
  /** Giorni dopo la scadenza oltre i quali sessioni e token di verifica vengono eliminati. */
  puliziaAuthGiorni: number;
  /** Cartella delle ancore della catena di audit (F-123), da includere nel backup off-site. */
  ancoraggioCartella?: string;
  email: { smtpUrl: string; mittente: string; urlBase: string; operatore?: string };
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
      smtpUrl: e.SMTP_URL ?? 'smtp://127.0.0.1:1025',
      mittente: e.EMAIL_MITTENTE ?? 'Registri HACCP <noreply@localhost>',
      urlBase: e.AUTH_BASE_URL ?? 'http://localhost:5173',
      ...(e.OPERATORE_EMAIL === undefined ? {} : { operatore: e.OPERATORE_EMAIL }),
    },
  };
}
