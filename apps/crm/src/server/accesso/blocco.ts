/**
 * F-343: blocco per account, nel database (docs/12-crm.md §6.4, S-21). Cinque errori in 15
 * minuti (password o codice, sommati) ⇒ 15 minuti di blocco, anche per le credenziali giuste e
 * anche per email che non esistono. La chiave è un'impronta dell'email digitata, mai il testo.
 * Le soglie sono fisse: nessuna configurazione le cambia.
 */
import { impronta } from '../cripto.js';
import { limitaAttesa } from '../attesa.js';
import type { Sql } from '../contesto.js';
import { MINUTO_MS, piu } from '../orologio.js';

export const ERRORI_PRIMA_DEL_BLOCCO = 5;
export const FINESTRA_ERRORI_MS = 15 * MINUTO_MS;
export const DURATA_BLOCCO_MS = 15 * MINUTO_MS;

export const normalizzaEmail = (email: string): string => email.trim().toLowerCase().slice(0, 254);

export function chiaveBlocco(segreto: string, email: string): string {
  return impronta(segreto, 'bloccoAccesso', normalizzaEmail(email));
}

/** Fino a quando l'account è bloccato, oppure `null`. */
export async function bloccatoFino(sql: Sql, chiave: string, adesso: Date): Promise<Date | null> {
  const [r] = await sql<{ bloccato_fino: Date }[]>`
    select bloccato_fino from crm.blocco_accesso
    where chiave = ${chiave} and bloccato_fino > ${adesso}`;
  return r?.bloccato_fino ?? null;
}

/**
 * Prima istruzione della transazione di ogni passo dell'accesso (L-19): mette in fila i tentativi
 * sullo stesso account e rilegge il blocco. Il controllo all'arrivo della richiesta non basta: con
 * più richieste insieme la vedono tutte libera. È un blocco sulla chiave e non sulla riga, che al
 * primo errore non c'è ancora.
 */
export async function riservaAccount(tx: Sql, chiave: string, adesso: Date): Promise<Date | null> {
  await limitaAttesa(tx);
  await tx`select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(${chiave}, 0))`;
  return bloccatoFino(tx, chiave, adesso);
}

export interface EsitoErrore {
  /** Questo errore ha fatto scattare il blocco. */
  bloccatoOra: boolean;
  /** Il blocco è scattato e in questa finestra l'avviso non è ancora partito. */
  daAvvisare: boolean;
}

/** Conta un errore dell'account; al quinto nella finestra scatta il blocco. */
export async function contaErrore(tx: Sql, chiave: string, adesso: Date): Promise<EsitoErrore> {
  const inizioFinestra = piu(adesso, -FINESTRA_ERRORI_MS);
  const fine = piu(adesso, DURATA_BLOCCO_MS);
  const [r] = await tx<{ falliti: number; bloccato_fino: Date | null }[]>`
    insert into crm.blocco_accesso as b (chiave, falliti, finestra_dal)
    values (${chiave}, 1, ${adesso})
    on conflict (chiave) do update set
      falliti = case when b.finestra_dal <= ${inizioFinestra} then 1 else b.falliti + 1 end,
      finestra_dal = case when b.finestra_dal <= ${inizioFinestra} then ${adesso}
                          else b.finestra_dal end,
      bloccato_fino = case
        when b.finestra_dal <= ${inizioFinestra} then null
        when b.falliti + 1 >= ${ERRORI_PRIMA_DEL_BLOCCO}
             and (b.bloccato_fino is null or b.bloccato_fino <= ${adesso}) then ${fine}
        else b.bloccato_fino end,
      avvisato_il = case when b.finestra_dal <= ${inizioFinestra} then null else b.avvisato_il end
    returning falliti, bloccato_fino`;
  const bloccatoOra =
    r !== undefined &&
    r.falliti === ERRORI_PRIMA_DEL_BLOCCO &&
    r.bloccato_fino !== null &&
    r.bloccato_fino.getTime() > adesso.getTime();
  if (!bloccatoOra) return { bloccatoOra: false, daAvvisare: false };
  // Un avviso per account e per finestra.
  const avvisati = await tx`
    update crm.blocco_accesso set avvisato_il = ${adesso}
    where chiave = ${chiave} and avvisato_il is null returning chiave`;
  return { bloccatoOra: true, daAvvisare: avvisati.length === 1 };
}

/** Accesso riuscito: gli errori dell'account ripartono da zero. */
export async function azzeraErrori(tx: Sql, chiave: string): Promise<void> {
  await tx`delete from crm.blocco_accesso where chiave = ${chiave}`;
}
