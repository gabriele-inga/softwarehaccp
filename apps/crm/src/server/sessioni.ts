/**
 * F-343: sessioni del CRM, sul server (docs/12-crm.md §6.5, S-13…S-19). Il cookie contiene solo
 * 32 byte casuali; nel database c'è il loro SHA-256. Scadenze calcolate a ogni richiesta dalle
 * colonne della riga: 30 minuti senza attività, 12 ore dall'accesso. Nessuna copia in memoria.
 */
import type { FastifyReply, FastifyRequest } from 'fastify';
import { eToken, sha256, tokenCasuale, uguali } from './cripto.js';
import type { Dipendenze, Sql } from './contesto.js';
import { MINUTO_MS, ORA_MS, piu } from './orologio.js';
import { registra } from './registro.js';

export const COOKIE_SESSIONE = '__Host-crm_sessione';
export const COOKIE_SFIDA = '__Host-crm_sfida';
/** Senza `Domain` e senza scadenza: il cookie muore con il browser. */
export const OPZIONI_COOKIE = {
  path: '/',
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
} as const;

export const INATTIVITA_MS = 30 * MINUTO_MS;
export const DURATA_MASSIMA_MS = 12 * ORA_MS;
/** `ultima_attivita_il` si riscrive al massimo una volta al minuto. */
export const RINNOVO_OGNI_MS = MINUTO_MS;
export const CONFERME_SBAGLIATE_MASSIME = 5;

export type MotivoChiusura =
  | 'uscita'
  | 'uscita_ovunque'
  | 'chiusa_da_operatore'
  | 'inattivita'
  | 'scadenza'
  | 'user_agent'
  | 'conferme_fallite'
  | 'credenziali_cambiate';

export interface SessioneAttiva {
  id: string;
  operatoreId: string;
  nome: string;
  email: string;
  creatoIl: Date;
  ultimaAttivitaIl: Date;
  scadeIl: Date;
}

declare module 'fastify' {
  interface FastifyRequest {
    /** Presente su ogni rotta non pubblica: lo garantisce il controllo globale. */
    sessione: SessioneAttiva | null;
    /** Lettura rifatta dalla pagina da sola (F-358): lo decide solo il controllo globale. */
    automatica: boolean;
  }
}

const browserDi = (req: FastifyRequest): string => {
  const ua = req.headers['user-agent'];
  return typeof ua === 'string' ? ua : '';
};

/** Crea una sessione nuova: identificativo nuovo a ogni accesso (S-15). */
export async function creaSessione(
  tx: Sql,
  req: FastifyRequest,
  operatoreId: string,
  adesso: Date,
): Promise<{ id: string; token: string }> {
  const token = tokenCasuale();
  const ua = browserDi(req);
  const [r] = await tx<{ id: string }[]>`
    insert into crm.sessione
      (token_hash, operatore_id, creato_il, ultima_attivita_il, scade_il, ip, user_agent,
       user_agent_hash)
    values
      (${sha256(token)}, ${operatoreId}, ${adesso}, ${adesso}, ${piu(adesso, DURATA_MASSIMA_MS)},
       ${req.ip.slice(0, 64)}, ${ua.slice(0, 200)}, ${sha256(ua)})
    returning id`;
  if (!r) throw new Error('Sessione non creata');
  return { id: r.id, token };
}

export async function chiudiSessione(
  sql: Sql,
  id: string,
  motivo: MotivoChiusura,
  adesso: Date,
): Promise<boolean> {
  const r = await sql`
    update crm.sessione set chiusa_il = ${adesso}, motivo_chiusura = ${motivo}
    where id = ${id} and chiusa_il is null returning id`;
  return r.length === 1;
}

/**
 * Chiude tutte le sessioni aperte dell'operatore, tranne eventualmente una, e toglie gli accessi
 * lasciati a metà: chi aveva già passato il primo passo con la password vecchia non entra (L-21).
 * Restituisce quante sessioni ha chiuso.
 */
export async function chiudiSessioniOperatore(
  sql: Sql,
  operatoreId: string,
  motivo: MotivoChiusura,
  adesso: Date,
  tranne: string | null = null,
): Promise<number> {
  // Prima l'operatore, poi sessioni e sfide: lo stesso ordine di accesso, conferme e comandi.
  await sql`select 1 from crm.operatore where id = ${operatoreId} for no key update`;
  const r = await sql`
    update crm.sessione set chiusa_il = ${adesso}, motivo_chiusura = ${motivo}
    where operatore_id = ${operatoreId} and chiusa_il is null
      and (${tranne}::uuid is null or id <> ${tranne}::uuid)
    returning id`;
  await sql`delete from crm.sfida where operatore_id = ${operatoreId}`;
  return r.length;
}

interface RigaSessione {
  id: string;
  token_hash: string;
  operatore_id: string;
  creato_il: Date;
  ultima_attivita_il: Date;
  scade_il: Date;
  user_agent_hash: string;
  nome: string;
  email: string;
  attivo: boolean;
}

/**
 * Legge il cookie e restituisce la sessione, se vale ancora. Una sessione scaduta, ferma da
 * troppo o presentata da un altro browser viene chiusa qui. `rinnova: false` per le richieste
 * che la pagina fa da sola: non contano come attività (C-1, S-16).
 */
export async function caricaSessione(
  d: Dipendenze,
  req: FastifyRequest,
  o: { rinnova: boolean },
): Promise<SessioneAttiva | null> {
  const token = req.cookies[COOKIE_SESSIONE];
  if (typeof token !== 'string' || !eToken(token)) return null;
  const hash = sha256(token);
  const [s] = await d.sql<RigaSessione[]>`
    select s.id, s.token_hash, s.operatore_id, s.creato_il, s.ultima_attivita_il, s.scade_il,
           s.user_agent_hash, o.nome, o.email,
           (o.disattivato_il is null and o.password_hash is not null
            and o.totp_attivato_il is not null) as attivo
    from crm.sessione s join crm.operatore o on o.id = s.operatore_id
    where s.token_hash = ${hash} and s.chiusa_il is null`;
  if (!s || !uguali(s.token_hash, hash) || !s.attivo) return null;
  const adesso = d.orologio();
  if (s.scade_il.getTime() <= adesso.getTime()) {
    await chiudiSessione(d.sql, s.id, 'scadenza', adesso);
    return null;
  }
  if (s.ultima_attivita_il.getTime() + INATTIVITA_MS <= adesso.getTime()) {
    await chiudiSessione(d.sql, s.id, 'inattivita', adesso);
    return null;
  }
  if (!uguali(s.user_agent_hash, sha256(browserDi(req)))) {
    // Stesso cookie da un altro programma di navigazione: sessione chiusa e traccia (S-19).
    await d.sql.begin(async (tx) => {
      await chiudiSessione(tx, s.id, 'user_agent', adesso);
      await registra(tx, req, {
        azione: 'sessione.chiusa_altro_browser',
        esito: 'negato',
        operatoreId: s.operatore_id,
        dettagli: { sessione: s.id },
      });
    });
    return null;
  }
  let ultima = s.ultima_attivita_il;
  if (o.rinnova && adesso.getTime() - ultima.getTime() >= RINNOVO_OGNI_MS) {
    await rinnovaSessione(d.sql, s.id, adesso);
    ultima = adesso;
  }
  return {
    id: s.id,
    operatoreId: s.operatore_id,
    nome: s.nome,
    email: s.email,
    creatoIl: s.creato_il,
    ultimaAttivitaIl: ultima,
    scadeIl: s.scade_il,
  };
}

export async function rinnovaSessione(sql: Sql, id: string, adesso: Date): Promise<void> {
  await sql`
    update crm.sessione set ultima_attivita_il = ${adesso}
    where id = ${id} and chiusa_il is null and ultima_attivita_il < ${adesso}`;
}

export function mettiCookieSessione(reply: FastifyReply, token: string): void {
  void reply.setCookie(COOKIE_SESSIONE, token, OPZIONI_COOKIE);
}

export function togliCookieSessione(reply: FastifyReply): void {
  void reply.clearCookie(COOKIE_SESSIONE, OPZIONI_COOKIE);
}
