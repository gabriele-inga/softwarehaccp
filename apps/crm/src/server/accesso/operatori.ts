/** F-343: lettura degli operatori e consumo dei codici (docs/12-crm.md §6.3). */
import { decifra } from '../cripto.js';
import type { Dipendenze, Sql } from '../contesto.js';
import { eCodiceRecupero, improntaCodiceRecupero, normalizzaCodiceRecupero } from '../recupero.js';
import { verificaCodice } from '../totp.js';

export interface Operatore {
  id: string;
  email: string;
  nome: string;
  password_hash: string | null;
  totp_segreto: string | null;
  totp_attivato_il: Date | null;
  disattivato_il: Date | null;
  password_cambiata_il: Date | null;
}

const COLONNE = `id, email, nome, password_hash, totp_segreto, totp_attivato_il, disattivato_il,
  password_cambiata_il`;

export async function operatorePerEmail(sql: Sql, email: string): Promise<Operatore | null> {
  const r = await sql.unsafe<Operatore[]>(`select ${COLONNE} from crm.operatore where email = $1`, [
    email,
  ]);
  return r[0] ?? null;
}

export async function operatorePerId(sql: Sql, id: string): Promise<Operatore | null> {
  const r = await sql.unsafe<Operatore[]>(`select ${COLONNE} from crm.operatore where id = $1`, [
    id,
  ]);
  return r[0] ?? null;
}

/**
 * Riserva l'operatore: sempre prima delle sue sessioni e delle sue sfide, nello stesso ordine
 * delle conferme (`profilo/conferma.ts`), così due transazioni non si aspettano a vicenda.
 */
export async function riservaOperatore(tx: Sql, id: string): Promise<Operatore | null> {
  await tx`select 1 from crm.operatore where id = ${id} for no key update`;
  return operatorePerId(tx, id);
}

/** Attivo = ha password e secondo fattore attivato, e non è disattivato. Non c'è altro stato. */
export function eAttivo(
  o: Operatore,
): o is Operatore & { password_hash: string; totp_segreto: string } {
  return (
    o.password_hash !== null &&
    o.totp_segreto !== null &&
    o.totp_attivato_il !== null &&
    o.disattivato_il === null
  );
}

/**
 * Verifica un codice a 6 cifre e lo consuma: lo stesso intervallo (e i precedenti) non vale una
 * seconda volta, nemmeno con due richieste insieme (S-07). Vale per l'accesso e per ogni
 * conferma (C-15). Da chiamare dentro la transazione dell'azione.
 */
export async function consumaCodice(
  tx: Sql,
  d: Pick<Dipendenze, 'config'>,
  operatore: { id: string; totp_segreto: string },
  codice: string,
  adesso: Date,
): Promise<boolean> {
  let segreto: string;
  try {
    segreto = decifra(d.config.chiaveSegreti, operatore.totp_segreto, operatore.id);
  } catch {
    return false;
  }
  const passo = verificaCodice(segreto, codice, adesso);
  if (passo === null) return false;
  const r = await tx`
    update crm.operatore set totp_ultimo_passo = ${passo}
    where id = ${operatore.id} and (totp_ultimo_passo is null or totp_ultimo_passo < ${passo})
    returning id`;
  return r.length === 1;
}

/** Consuma un codice di recupero: vale una volta sola, anche con due richieste insieme (S-09). */
export async function consumaCodiceRecupero(
  tx: Sql,
  d: Pick<Dipendenze, 'config'>,
  operatoreId: string,
  digitato: string,
  adesso: Date,
): Promise<boolean> {
  if (!eCodiceRecupero(normalizzaCodiceRecupero(digitato))) return false;
  const r = await tx`
    update crm.codice_recupero set usato_il = ${adesso}
    where operatore_id = ${operatoreId}
      and codice_hash = ${improntaCodiceRecupero(d.config.segreto, digitato)}
      and usato_il is null
    returning id`;
  return r.length === 1;
}

/** Sostituisce tutti i codici di recupero dell'operatore con quelli nuovi (solo impronte). */
export async function sostituisciCodiciRecupero(
  tx: Sql,
  d: Pick<Dipendenze, 'config'>,
  operatoreId: string,
  codici: string[],
  adesso: Date,
): Promise<void> {
  await tx`delete from crm.codice_recupero where operatore_id = ${operatoreId}`;
  for (const codice of codici) {
    await tx`
      insert into crm.codice_recupero (operatore_id, codice_hash, creato_il)
      values (${operatoreId}, ${improntaCodiceRecupero(d.config.segreto, codice)}, ${adesso})`;
  }
}
