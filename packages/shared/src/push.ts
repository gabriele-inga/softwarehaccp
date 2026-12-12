/**
 * Notifiche Web Push (F-094, corsia B; docs/09): iscrizione del browser dal profilo (chiave
 * pubblica VAPID dell'operatore), messaggio mostrato dal service worker. Funzione
 * `notifiche_push` (piano Pro, docs/11).
 */
import { z } from 'zod';

/**
 * Servizi push dei browser (host o suffisso con il punto iniziale). Il worker invia solo a
 * questi: un endpoint arbitrario farebbe chiamare al server indirizzi interni (SSRF).
 */
export const SERVIZI_PUSH = [
  'fcm.googleapis.com', // Chrome, Edge su Android, Samsung Internet, Opera
  'updates.push.services.mozilla.com', // Firefox
  'web.push.apple.com', // Safari (macOS 13+, iOS/iPadOS 16.4+ con la PWA installata)
  '.notify.windows.com', // Edge su Windows
] as const;

export function endpointPushAmmesso(endpoint: string): boolean {
  let u: URL;
  try {
    u = new URL(endpoint);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' || u.port !== '' || u.username || u.password) return false;
  return SERVIZI_PUSH.some((h) =>
    h.startsWith('.') ? u.hostname.endsWith(h) && u.hostname.length > h.length : u.hostname === h,
  );
}

const base64url = (min: number, max: number) =>
  z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/)
    .min(min)
    .max(max);

export const schemaIscrizionePush = z.object({
  endpoint: z
    .string()
    .max(1000)
    .refine(endpointPushAmmesso, { error: 'Servizio push non riconosciuto' }),
  keys: z.object({
    /** Chiave pubblica P-256 non compressa del browser (65 byte). */
    p256dh: base64url(86, 88),
    /** Segreto di autenticazione (16 byte). */
    auth: base64url(22, 24),
  }),
  dispositivo: z.string().trim().max(120).optional(),
});
export type IscrizionePush = z.input<typeof schemaIscrizionePush>;

export const schemaDisiscrizionePush = z.object({ endpoint: z.string().max(1000) });

export const schemaDispositivoPush = z.object({
  id: z.uuid(),
  endpoint: z.string(),
  dispositivo: z.string().nullable(),
  creataIl: z.iso.datetime({ offset: true }),
  ultimoInvioIl: z.iso.datetime({ offset: true }).nullable(),
});

export const schemaStatoPush = z
  .object({
    /** Chiave pubblica VAPID (base64url); `null` = push non configurate sul server. */
    chiavePubblica: z.string().nullable(),
    dispositivi: z.array(schemaDispositivoPush),
  })
  .meta({ id: 'StatoPush' });
export type StatoPush = z.infer<typeof schemaStatoPush>;

/** Contenuto cifrato del messaggio push, letto dal service worker. */
export const schemaMessaggioPush = z.object({
  titolo: z.string(),
  corpo: z.string().nullable(),
  /** Percorso interno dell'app da aprire al tocco. */
  link: z.string(),
});
export type MessaggioPush = z.infer<typeof schemaMessaggioPush>;
