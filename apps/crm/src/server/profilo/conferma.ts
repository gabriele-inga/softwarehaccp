/**
 * F-343, F-346: parti comuni a ogni azione che chiede una conferma (docs/12-crm.md §4, S-11):
 * chi è l'operatore, che cosa succede se la conferma è sbagliata.
 */
import type { FastifyRequest } from 'fastify';
import { eAttivo, operatorePerId, type Operatore } from '../accesso/operatori.js';
import { limitaAttesa } from '../attesa.js';
import type { Dipendenze, Sql } from '../contesto.js';
import { ErroreCrm, nonAutenticato } from '../errori.js';
import { registra } from '../registro.js';
import { CONFERME_SBAGLIATE_MASSIME, chiudiSessione, type SessioneAttiva } from '../sessioni.js';

export type OperatoreAttivo = Operatore & { password_hash: string; totp_segreto: string };

export const confermaErrata = () => new ErroreCrm(403, 'CONFERMA_ERRATA', 'Conferma non valida');

export async function operatoreDellaSessione(
  d: Pick<Dipendenze, 'sql'>,
  s: SessioneAttiva,
): Promise<OperatoreAttivo> {
  const o = await operatorePerId(d.sql, s.operatoreId);
  if (!o || !eAttivo(o)) throw nonAutenticato();
  return o;
}

/**
 * Prima istruzione della transazione di ogni conferma (L-19): mette in fila le conferme dello stesso
 * operatore e rilegge la sessione, perché quella letta all'arrivo della richiesta può essere già
 * stata chiusa da un'altra. Così i tentativi sono davvero cinque anche con richieste insieme.
 *
 * Sempre operatore e poi sessione. `no key`: ogni riga di registro prende un blocco condiviso
 * sull'operatore per la sua chiave esterna, e chi chiude una sessione la scrive dopo averla
 * bloccata; con un `for update` pieno le due transazioni si aspetterebbero a vicenda.
 *
 * `letto` è l'operatore con cui si verificano password e codice, preso prima di mettersi in fila: se
 * intanto la password o il secondo fattore sono cambiati, la conferma non vale (L-26).
 */
export async function bloccaPerConferma(
  tx: Sql,
  s: SessioneAttiva,
  letto?: OperatoreAttivo,
): Promise<void> {
  await limitaAttesa(tx);
  await tx`select 1 from crm.operatore where id = ${s.operatoreId} for no key update`;
  const r = await tx`
    select 1 from crm.sessione
    where id = ${s.id} and chiusa_il is null and conferme_fallite < ${CONFERME_SBAGLIATE_MASSIME}
    for no key update`;
  if (r.length !== 1) throw nonAutenticato();
  if (!letto) return;
  const adesso = await operatorePerId(tx, s.operatoreId);
  if (
    !adesso ||
    !eAttivo(adesso) ||
    adesso.password_hash !== letto.password_hash ||
    adesso.totp_segreto !== letto.totp_segreto
  ) {
    throw nonAutenticato();
  }
}

/**
 * Conta una conferma sbagliata e la registra; alla quinta chiude la sessione. Restituisce `true` se
 * la sessione è stata chiusa.
 */
export async function contaConfermaErrata(
  tx: Sql,
  d: Pick<Dipendenze, 'orologio'>,
  req: FastifyRequest,
  s: SessioneAttiva,
  azione: string,
  /** Se la conferma riguarda un'azienda: la riga si trova anche filtrando per azienda. */
  aziendaId?: string,
): Promise<boolean> {
  const [r] = await tx<{ conferme_fallite: number }[]>`
    update crm.sessione set conferme_fallite = conferme_fallite + 1
    where id = ${s.id} returning conferme_fallite`;
  const chiudi = (r?.conferme_fallite ?? 0) >= CONFERME_SBAGLIATE_MASSIME;
  if (chiudi) await chiudiSessione(tx, s.id, 'conferme_fallite', d.orologio());
  await registra(tx, req, {
    azione: 'profilo.conferma_errata',
    esito: 'negato',
    operatoreId: s.operatoreId,
    aziendaId: aziendaId ?? null,
    dettagli: { azione, sessioneChiusa: chiudi },
  });
  return chiudi;
}
