/**
 * Eventi di accesso nell'audit (docs/09 "Accessi"): registrazione, login riuscito/fallito,
 * logout. Non appartengono a un tenant, quindi hanno una catena hash di piattaforma separata
 * (`audit_accessi`), calcolata dal trigger `audit_accessi_catena`. Mai password né token.
 */
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from './client.js';
import type { MetadatiAudit } from './audit.js';

export const AZIONI_ACCESSO = [
  'registrazione',
  'login',
  'login_fallito',
  'logout',
  // F-010: password reimpostata con il link di recupero.
  'reset_password',
  // F-011: 2FA TOTP attivata/disattivata e codice errato nella seconda fase del login.
  'due_fattori_attivata',
  'due_fattori_disattivata',
  'due_fattori_fallito',
  // F-130: nuovi codici di backup; reset assistito dall'operatore della piattaforma.
  'due_fattori_codici_rigenerati',
  'due_fattori_reset',
  // F-022: accesso con il PIN su un dispositivo condiviso e PIN errato (con l'utente scelto).
  'login_pin',
  'login_pin_fallito',
] as const;
export type AzioneAccesso = (typeof AZIONI_ACCESSO)[number];

export type EventoAccesso = Omit<MetadatiAudit, 'dispositivoId'> &
  (
    | { azione: Exclude<AzioneAccesso, 'login_fallito' | 'due_fattori_reset'>; utenteId: string }
    /** F-130: reset assistito, con chi l'ha eseguito (operatore della piattaforma). */
    | { azione: 'due_fattori_reset'; utenteId: string; operatore: string }
    /** Email così come digitata: l'unico modo di sapere quale account era preso di mira. */
    | { azione: 'login_fallito'; email: string | null }
  );

/** Lunghezza massima di un indirizzo email (RFC 5321): oltre, il valore è troncato. */
const EMAIL_MAX = 254;

const schemaMetadati = z.object({
  ip: z.string().max(64).nullish(),
  userAgent: z.string().max(512).nullish(),
  requestId: z.string().max(128).nullish(),
});

const schemaEvento = z.discriminatedUnion('azione', [
  z.object({
    azione: z.enum(AZIONI_ACCESSO).exclude(['login_fallito', 'due_fattori_reset']),
    utenteId: z.uuid(),
  }),
  z.object({
    azione: z.literal('due_fattori_reset'),
    utenteId: z.uuid(),
    operatore: z.string().trim().min(1).max(200),
  }),
  z.object({ azione: z.literal('login_fallito'), email: z.string().nullable() }),
]);

/**
 * Scrive un evento di accesso (connessione `app_user`, fuori da `withTenant`). Per i login
 * falliti registra l'email tentata e nessun utente; per gli altri eventi solo l'utente.
 */
export async function auditAccesso(db: Db, evento: EventoAccesso): Promise<void> {
  const e = schemaEvento.parse(evento);
  const m = schemaMetadati.parse(evento);
  const utenteId = e.azione === 'login_fallito' ? null : e.utenteId;
  const email =
    e.azione === 'login_fallito' && e.email ? e.email.trim().slice(0, EMAIL_MAX) || null : null;
  const operatore = e.azione === 'due_fattori_reset' ? e.operatore : null;
  // progressivo e hash sono segnaposto: li imposta il trigger audit_accessi_catena (anche `il`).
  await db.execute(sql`
    insert into audit_accessi (utente_id, azione, email, ip, user_agent, request_id, operatore, progressivo, hash)
    values (${utenteId}, ${e.azione}, ${email}, ${m.ip ?? null}, ${m.userAgent ?? null},
      ${m.requestId ?? null}, ${operatore}, 0, '')`);
}

export type EsitoVerificaAccessi =
  | { valida: true; righe: number }
  | {
      valida: false;
      righe: number;
      primoAnelloRotto: number;
      motivo: 'riga_alterata' | 'catena_interrotta' | 'coda_mancante';
    };

/** Ricalcola la catena degli accessi (funzione SQL `audit_accessi_verifica`). */
export async function verificaCatenaAccessi(db: Db): Promise<EsitoVerificaAccessi> {
  const [r] = await db.execute<{
    righe: string;
    primo_anello_rotto: string | null;
    motivo: 'riga_alterata' | 'catena_interrotta' | 'coda_mancante' | null;
  }>(sql`select righe, primo_anello_rotto, motivo from audit_accessi_verifica()`);
  const righe = Number(r?.righe ?? 0);
  if (!r?.motivo || r.primo_anello_rotto === null) return { valida: true, righe };
  return {
    valida: false,
    righe,
    primoAnelloRotto: Number(r.primo_anello_rotto),
    motivo: r.motivo,
  };
}
