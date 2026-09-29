import { z } from 'zod';

const giorni = z.coerce.number().int().min(1);

const schemaEnv = z.object({
  // ESEMPIO – retention tecnica di sessioni e token scaduti (docs/10), configurabile.
  PULIZIA_AUTH_GIORNI: giorni.default(30),
  ANCORAGGIO_AUDIT_DIR: z.string().trim().min(1).optional(),
});

export interface ConfigWorker {
  /** Giorni dopo la scadenza oltre i quali sessioni e token di verifica vengono eliminati. */
  puliziaAuthGiorni: number;
  /** Cartella delle ancore della catena di audit (F-123), da includere nel backup off-site. */
  ancoraggioCartella?: string;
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
  const { PULIZIA_AUTH_GIORNI, ANCORAGGIO_AUDIT_DIR } = risultato.data;
  return {
    puliziaAuthGiorni: PULIZIA_AUTH_GIORNI,
    ...(ANCORAGGIO_AUDIT_DIR === undefined ? {} : { ancoraggioCartella: ANCORAGGIO_AUDIT_DIR }),
  };
}
