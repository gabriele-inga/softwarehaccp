/**
 * F-343: ciò che fanno i comandi sul server (docs/12-crm.md §6.10, S-02, S-61, S-62). Girano con
 * il ruolo `crm_ops`, l'unico che può creare operatori e collegamenti di attivazione. Ogni
 * effetto e la sua riga di registro (`attore = comando`) stanno nella stessa transazione: se il
 * registro non si può scrivere, il comando non fa nulla. Non ricevono e non restituiscono
 * password: solo il collegamento, che chi lancia il comando legge sullo schermo.
 */
import { crm } from '@haccp/db';
import { userInfo } from 'node:os';
import type postgres from 'postgres';
import { normalizzaEmail } from '../accesso/blocco.js';
import { sha256, tokenCasuale } from '../cripto.js';
import { ORA_MS, piu } from '../orologio.js';
import { confrontaAncora, type EsitoConfronto } from '../registro/ancore.js';

export const DURATA_COLLEGAMENTO_MS = 24 * ORA_MS;
export const MASSIMO_OPERATORI_PREDEFINITO = 2;

export type ScopoCollegamento = 'attivazione' | 'nuova_password' | 'nuovo_secondo_fattore';

export interface ContestoComando {
  /** Connessione aperta come `crm_ops`. */
  sql: postgres.Sql;
  /** Origine del CRM: serve solo a comporre il collegamento. */
  origine: string;
  /**
   * Chi dice di aver lanciato il comando. Viene da `SUDO_USER`, una variabile d'ambiente che chi
   * lancia può impostare a mano: è un'indicazione, non una prova (vedi `utenteDelProcesso`).
   */
  lanciatoDa: string;
  adesso?: () => Date;
}

export class ErroreComando extends Error {
  constructor(messaggio: string) {
    super(messaggio);
    this.name = 'ErroreComando';
  }
}

type Tx = postgres.TransactionSql;

interface RigaOperatore {
  id: string;
  nome: string;
  email: string;
  password_hash: string | null;
  totp_attivato_il: Date | null;
  disattivato_il: Date | null;
}

const ora = (c: ContestoComando): Date => (c.adesso ? c.adesso() : new Date());

function controllaEmail(email: string): string {
  const e = normalizzaEmail(email);
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(e)) {
    throw new ErroreComando('Email non valida');
  }
  return e;
}

/**
 * Riserva l'operatore, sempre prima delle sue sessioni. `no key`: chi esce tiene la sessione e poi,
 * con la riga di registro, prende un blocco condiviso sull'operatore; con un `for update` pieno i
 * due si aspetterebbero a vicenda.
 */
async function trova(tx: Tx, email: string): Promise<RigaOperatore> {
  const [o] = await tx<RigaOperatore[]>`
    select id, nome, email, password_hash, totp_attivato_il, disattivato_il
    from crm.operatore where email = ${controllaEmail(email)}
    for no key update`;
  if (!o) throw new ErroreComando('Nessun operatore con questa email');
  return o;
}

/**
 * Utente con cui gira davvero il processo, chiesto al sistema operativo e non all'ambiente (L-9).
 * Limite: dice sotto quale utente gira il comando, non quale persona l'ha lanciato. Con `sudo` è
 * root e con `systemd-run` è l'utente dei comandi, uguale per tutti. Chi è stato si ricava dal
 * log di sudo del server, che sta fuori dal CRM.
 */
export function utenteDelProcesso(): { processoUid: number | null; processoUtente: string | null } {
  const processoUid = process.getuid?.() ?? null;
  try {
    return { processoUid, processoUtente: userInfo().username.slice(0, 64) };
  } catch {
    return { processoUid, processoUtente: null }; // uid senza un nome nel sistema
  }
}

function scrivi(
  tx: Tx | postgres.Sql,
  c: ContestoComando,
  azione: string,
  operatoreId: string | null,
  dettagli: Record<string, postgres.JSONValue> = {},
  esito: crm.EsitoRegistroCrm = 'ok',
): Promise<number> {
  return crm.scriviRegistroCrm(tx, {
    attore: 'comando',
    azione,
    esito,
    operatoreId,
    dettagli: { ...dettagli, lanciatoDa: c.lanciatoDa.slice(0, 64), ...utenteDelProcesso() },
  });
}

/**
 * Riga di un comando non riuscito dopo il collegamento (S-61, L-15): la transazione del comando è
 * già annullata, quindi sta da sola. Solo il nome del comando: né argomenti, né email, né motivo.
 */
export async function registraComandoFallito(c: ContestoComando, comando: string): Promise<void> {
  await scrivi(c.sql, c, 'comando.fallito', null, { comando }, 'errore');
}

async function chiudiSessioni(tx: Tx, operatoreId: string | null, adesso: Date): Promise<number> {
  const r = await tx`
    update crm.sessione set chiusa_il = ${adesso}, motivo_chiusura = 'comando'
    where chiusa_il is null and (${operatoreId}::uuid is null or operatore_id = ${operatoreId}::uuid)
    returning id`;
  return r.length;
}

/** Annulla i collegamenti aperti dell'operatore e ne crea uno nuovo. Restituisce il token. */
async function nuovoCollegamento(
  tx: Tx,
  operatoreId: string,
  scopo: ScopoCollegamento,
  adesso: Date,
): Promise<string> {
  await tx`
    update crm.attivazione
    set annullato_il = ${adesso}, password_hash_provvisorio = null, totp_segreto_provvisorio = null
    where operatore_id = ${operatoreId} and usato_il is null and annullato_il is null`;
  const token = tokenCasuale();
  await tx`
    insert into crm.attivazione (operatore_id, scopo, token_hash, scade_il, creato_il)
    values (${operatoreId}, ${scopo}, ${sha256(token)}, ${piu(adesso, DURATA_COLLEGAMENTO_MS)},
            ${adesso})`;
  return token;
}

/** Il token sta nel frammento: non arriva al servizio con la richiesta della pagina né nei log. */
const collegamento = (c: ContestoComando, token: string): string => `${c.origine}/attiva#${token}`;

export interface EsitoCollegamento {
  operatoreId: string;
  nome: string;
  scopo: ScopoCollegamento;
  collegamento: string;
  scadeIl: Date;
}

export async function creaOperatore(
  c: ContestoComando,
  dati: { nome: string; email: string; massimoOperatori?: number },
): Promise<EsitoCollegamento> {
  const email = controllaEmail(dati.email);
  const nome = dati.nome.trim();
  // Il nome finisce nel testo delle email: un a capo aggiungerebbe righe finte (L-16).
  if (nome.length < 1 || nome.length > 120 || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(nome)) {
    throw new ErroreComando('Nome non valido');
  }
  const massimo = dati.massimoOperatori ?? MASSIMO_OPERATORI_PREDEFINITO;
  const adesso = ora(c);
  return c.sql.begin(async (tx) => {
    // Un comando alla volta: il conteggio non può essere superato da due lanci insieme.
    await tx`select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('crm.operatore', 0))`;
    const [n] = await tx<{ attivi: number }[]>`
      select count(*)::int as attivi from crm.operatore where disattivato_il is null`;
    if ((n?.attivi ?? 0) >= massimo) {
      throw new ErroreComando(`Ci sono già ${String(massimo)} operatori non disattivati`);
    }
    const [gia] = await tx`select 1 from crm.operatore where email = ${email}`;
    if (gia) throw new ErroreComando('Esiste già un operatore con questa email');
    const [o] = await tx<{ id: string }[]>`
      insert into crm.operatore (email, nome, creato_il, aggiornato_il)
      values (${email}, ${nome}, ${adesso}, ${adesso}) returning id`;
    if (!o) throw new ErroreComando('Operatore non creato');
    const token = await nuovoCollegamento(tx, o.id, 'attivazione', adesso);
    await scrivi(tx, c, 'comando.operatore_creato', o.id);
    return {
      operatoreId: o.id,
      nome,
      scopo: 'attivazione',
      collegamento: collegamento(c, token),
      scadeIl: piu(adesso, DURATA_COLLEGAMENTO_MS),
    };
  });
}

export async function disattivaOperatore(
  c: ContestoComando,
  email: string,
): Promise<{ nome: string; sessioniChiuse: number }> {
  const adesso = ora(c);
  return c.sql.begin(async (tx) => {
    const o = await trova(tx, email);
    if (o.disattivato_il) throw new ErroreComando('Operatore già disattivato');
    await tx`
      update crm.operatore set disattivato_il = ${adesso}, aggiornato_il = ${adesso}
      where id = ${o.id}`;
    await tx`
      update crm.attivazione
      set annullato_il = ${adesso}, password_hash_provvisorio = null,
          totp_segreto_provvisorio = null
      where operatore_id = ${o.id} and usato_il is null and annullato_il is null`;
    const sessioniChiuse = await chiudiSessioni(tx, o.id, adesso);
    await scrivi(tx, c, 'comando.operatore_disattivato', o.id, { sessioniChiuse });
    return { nome: o.nome, sessioniChiuse };
  });
}

/** Toglie la password, chiude le sessioni e dà un collegamento per sceglierne una nuova. */
export async function azzeraPassword(
  c: ContestoComando,
  email: string,
): Promise<EsitoCollegamento> {
  const adesso = ora(c);
  return c.sql.begin(async (tx) => {
    const o = await trova(tx, email);
    if (o.disattivato_il) throw new ErroreComando('Operatore disattivato');
    await tx`
      update crm.operatore set password_hash = null, aggiornato_il = ${adesso} where id = ${o.id}`;
    // Senza secondo fattore non c'è niente con cui confermare: si rifà tutta l'attivazione.
    const scopo: ScopoCollegamento = o.totp_attivato_il ? 'nuova_password' : 'attivazione';
    const sessioniChiuse = await chiudiSessioni(tx, o.id, adesso);
    const token = await nuovoCollegamento(tx, o.id, scopo, adesso);
    await scrivi(tx, c, 'comando.password_azzerata', o.id, { sessioniChiuse, scopo });
    return {
      operatoreId: o.id,
      nome: o.nome,
      scopo,
      collegamento: collegamento(c, token),
      scadeIl: piu(adesso, DURATA_COLLEGAMENTO_MS),
    };
  });
}

/** Toglie segreto e codici di recupero, chiude le sessioni e dà un collegamento per il nuovo QR. */
export async function azzeraSecondoFattore(
  c: ContestoComando,
  email: string,
): Promise<EsitoCollegamento> {
  const adesso = ora(c);
  return c.sql.begin(async (tx) => {
    const o = await trova(tx, email);
    if (o.disattivato_il) throw new ErroreComando('Operatore disattivato');
    await tx`
      update crm.operatore
      set totp_attivato_il = null, totp_segreto = null, totp_ultimo_passo = null,
          aggiornato_il = ${adesso}
      where id = ${o.id}`;
    await tx`delete from crm.codice_recupero where operatore_id = ${o.id}`;
    const scopo: ScopoCollegamento = o.password_hash ? 'nuovo_secondo_fattore' : 'attivazione';
    const sessioniChiuse = await chiudiSessioni(tx, o.id, adesso);
    const token = await nuovoCollegamento(tx, o.id, scopo, adesso);
    await scrivi(tx, c, 'comando.secondo_fattore_azzerato', o.id, { sessioniChiuse, scopo });
    return {
      operatoreId: o.id,
      nome: o.nome,
      scopo,
      collegamento: collegamento(c, token),
      scadeIl: piu(adesso, DURATA_COLLEGAMENTO_MS),
    };
  });
}

/** Chiude le sessioni aperte di un operatore, oppure di tutti (`email` vuota). */
export async function chiudiSessioniDaComando(
  c: ContestoComando,
  email: string | null,
): Promise<{ chiuse: number; nome: string | null }> {
  const adesso = ora(c);
  return c.sql.begin(async (tx) => {
    const o = email === null ? null : await trova(tx, email);
    const chiuse = await chiudiSessioni(tx, o?.id ?? null, adesso);
    await scrivi(tx, c, 'comando.sessioni_chiuse', o?.id ?? null, { chiuse, tutte: o === null });
    return { chiuse, nome: o?.nome ?? null };
  });
}

/**
 * Toglie il blocco per troppi errori. La chiave del blocco è un HMAC fatto con il segreto del
 * servizio, che i comandi non hanno: si tolgono tutti i blocchi in corso (sono al più pochi).
 */
export async function sblocca(c: ContestoComando): Promise<{ tolti: number }> {
  return c.sql.begin(async (tx) => {
    const r = await tx`delete from crm.blocco_accesso returning chiave`;
    await scrivi(tx, c, 'comando.blocchi_tolti', null, { tolti: r.length });
    return { tolti: r.length };
  });
}

export interface RigaAccesso {
  il: Date;
  azione: string;
  esito: string;
  operatore: string | null;
  indirizzo: string | null;
}

/** Ultimi accessi riusciti, falliti, bloccati e uscite, dal registro. Anche la lettura è registrata. */
export async function ultimiAccessi(c: ContestoComando, limite = 100): Promise<RigaAccesso[]> {
  const quante = Math.min(Math.max(Math.trunc(limite) || 100, 1), 1000);
  return c.sql.begin(async (tx) => {
    const righe = await tx<RigaAccesso[]>`
      select r.il, r.azione, r.esito, o.nome as operatore, r.ip as indirizzo
      from crm.registro r left join crm.operatore o on o.id = r.operatore_id
      where r.azione like 'accesso.%'
      order by r.il desc, r.id desc limit ${quante}`;
    await scrivi(tx, c, 'comando.accessi_consultati', null, { righe: righe.length });
    return [...righe];
  });
}

export interface EsitoVerificaRegistro extends crm.EsitoVerificaRegistroCrm {
  /** Confronto con l'ultima ancora salvata dal servizio; `null` se la cartella non è indicata. */
  confronto: EsitoConfronto | null;
}

/**
 * Ricalcola la catena del registro e la confronta con l'ultima ancora, che i comandi leggono e non
 * scrivono. Anche la verifica lascia la sua riga (dopo il controllo).
 */
export async function verificaRegistro(
  c: ContestoComando,
  cartellaAncore: string | null = null,
): Promise<EsitoVerificaRegistro> {
  return c.sql.begin(async (tx) => {
    const esito = await crm.verificaRegistroCrm(tx);
    const confronto = cartellaAncore === null ? null : await confrontaAncora(tx, cartellaAncore);
    await scrivi(tx, c, 'comando.registro_verificato', null, {
      integra: esito.integra,
      righe: esito.righe,
      ancora: confronto?.stato ?? 'non_configurata',
    });
    return { ...esito, confronto };
  });
}
