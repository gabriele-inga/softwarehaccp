/**
 * F-352: cambio di stato, piano e funzioni incluse di un'azienda dal CRM interno, solo attraverso
 * le funzioni di `crm_azioni` (docs/12-crm.md §5). Ogni cambio lascia, nella stessa transazione,
 * una riga nel registro dell'azienda (che il cliente legge) e una in quello del CRM.
 */
import type { SqlCrm } from './registro.js';

export type AzioneCrm = 'cambia_stato' | 'cambia_piano' | 'cambia_eccezioni';

/** Perché un cambio è stato rifiutato: in ogni caso non è cambiato niente. */
const RIFIUTI = {
  CRM01: 'sessione_non_valida',
  CRM02: 'non_ammesso',
  CRM03: 'motivo_non_valido',
  CRM04: 'azienda_inesistente',
  CRM05: 'cambiato_nel_frattempo',
} as const;
export type RifiutoAzioneCrm = (typeof RIFIUTI)[keyof typeof RIFIUTI];

export class ErroreAzioneCrm extends Error {
  constructor(readonly rifiuto: RifiutoAzioneCrm) {
    super(`Cambio rifiutato: ${rifiuto}`);
    this.name = 'ErroreAzioneCrm';
  }
}

export interface PassaggioCrm {
  azione: AzioneCrm;
  /** `null`: qualunque valore (piano ed eccezioni). */
  da: string | null;
  a: string | null;
  causale: string;
  /** Ciò che il cliente legge nel suo registro. */
  testo: string;
}

interface Cambio<T> {
  aziendaId: string;
  /** Il valore letto prima di decidere: se intanto è cambiato, il cambio è rifiutato. */
  atteso: T;
  causale: string;
  /** Testo libero dell'operatore: resta nel registro del CRM. */
  motivo: string;
  operatoreId: string;
  sessioneId: string;
  ip: string | null;
  userAgent: string | null;
  requestId: string | null;
}

/** `null` toglie l'eccezione: vale di nuovo ciò che prevede il piano. */
export type ModificheEccezioniCrm = Record<string, boolean | null>;

async function esegui(fai: () => Promise<unknown>): Promise<void> {
  try {
    await fai();
  } catch (e) {
    const codice = (e as { code?: unknown }).code;
    if (typeof codice === 'string' && Object.hasOwn(RIFIUTI, codice)) {
      throw new ErroreAzioneCrm(RIFIUTI[codice as keyof typeof RIFIUTI]);
    }
    throw e;
  }
}

export async function passaggiCrm(sql: SqlCrm): Promise<PassaggioCrm[]> {
  const righe = await sql<PassaggioCrm[]>`
    select azione, da, a, causale, testo from crm_azioni.passaggi() order by 1, 2, 3, 4`;
  return [...righe];
}

export const cambiaStatoCrm = (sql: SqlCrm, c: Cambio<string> & { nuovo: string }) =>
  esegui(
    () => sql`select crm_azioni.cambia_stato(${c.aziendaId}, ${c.atteso}, ${c.nuovo},
      ${c.causale}, ${c.motivo}, ${c.operatoreId}, ${c.sessioneId}, ${c.ip}, ${c.userAgent},
      ${c.requestId})`,
  );

export const cambiaPianoCrm = (sql: SqlCrm, c: Cambio<string> & { nuovo: string }) =>
  esegui(
    () => sql`select crm_azioni.cambia_piano(${c.aziendaId}, ${c.atteso}, ${c.nuovo},
      ${c.causale}, ${c.motivo}, ${c.operatoreId}, ${c.sessioneId}, ${c.ip}, ${c.userAgent},
      ${c.requestId})`,
  );

/**
 * `atteso` è l'intero `feature_flags` come sta nel database, comprese le chiavi che il CRM non
 * conosce; `modifiche` ha solo quelle da cambiare. Le altre non si toccano e non si mostrano.
 */
export const cambiaEccezioniCrm = (
  sql: SqlCrm,
  c: Cambio<Record<string, unknown>> & { modifiche: ModificheEccezioniCrm },
) =>
  esegui(
    () => sql`select crm_azioni.cambia_eccezioni(${c.aziendaId},
      ${JSON.stringify(c.atteso)}::text::jsonb, ${JSON.stringify(c.modifiche)}::text::jsonb,
      ${c.causale}, ${c.motivo}, ${c.operatoreId}, ${c.sessioneId}, ${c.ip}, ${c.userAgent},
      ${c.requestId})`,
  );
