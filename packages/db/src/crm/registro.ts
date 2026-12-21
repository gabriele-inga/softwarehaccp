/**
 * F-340: registro del CRM interno (`crm.registro`), solo in aggiunta e con catena di hash.
 * Progressivo, ora e hash li mette il database; l'attore ammesso dipende dal ruolo con cui è
 * aperta la connessione (`crm_app`: operatore e sistema; `crm_ops`: comando).
 */
import type postgres from 'postgres';

/** Connessione o transazione `postgres` aperta con un ruolo del CRM. */
export type SqlCrm = postgres.Sql | postgres.TransactionSql;

export const ATTORI_REGISTRO_CRM = ['operatore', 'comando', 'sistema'] as const;
export type AttoreRegistroCrm = (typeof ATTORI_REGISTRO_CRM)[number];
export const ESITI_REGISTRO_CRM = ['ok', 'negato', 'errore'] as const;
export type EsitoRegistroCrm = (typeof ESITI_REGISTRO_CRM)[number];

export interface VoceRegistroCrm {
  attore: AttoreRegistroCrm;
  /** `^[a-z][a-z0-9_.]{0,63}$`, es. `accesso.riuscito`. */
  azione: string;
  esito?: EsitoRegistroCrm;
  operatoreId?: string | null;
  aziendaId?: string | null;
  /** Mai segreti, mai testo libero dei clienti (docs/12-crm.md §3.4, S-60). */
  dettagli?: Record<string, postgres.JSONValue>;
  ip?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

/**
 * Aggiunge una riga al registro. Va chiamata nella stessa transazione dell'azione registrata:
 * se la riga non si può scrivere, l'azione non deve avere effetto.
 */
export async function scriviRegistroCrm(sql: SqlCrm, voce: VoceRegistroCrm): Promise<number> {
  const [riga] = await sql<{ progressivo: string }[]>`
    insert into crm.registro
      (attore, operatore_id, azione, esito, azienda_id, dettagli, ip, user_agent, request_id)
    values
      (${voce.attore}, ${voce.operatoreId ?? null}, ${voce.azione}, ${voce.esito ?? 'ok'},
       ${voce.aziendaId ?? null}, ${sql.json(voce.dettagli ?? {})}, ${voce.ip ?? null},
       ${voce.userAgent?.slice(0, 200) ?? null}, ${voce.requestId ?? null})
    returning progressivo`;
  if (!riga) throw new Error('crm.registro: riga non scritta');
  return Number(riga.progressivo);
}

export const MOTIVI_CATENA_ROTTA = ['riga_alterata', 'catena_interrotta', 'coda_mancante'] as const;
export type MotivoCatenaRotta = (typeof MOTIVI_CATENA_ROTTA)[number];

export interface EsitoVerificaRegistroCrm {
  integra: boolean;
  righe: number;
  primoAnelloRotto: number | null;
  motivo: MotivoCatenaRotta | null;
}

/** Ricalcola tutta la catena del registro: primo anello rotto oppure coda mancante. */
export async function verificaRegistroCrm(sql: SqlCrm): Promise<EsitoVerificaRegistroCrm> {
  const [r] = await sql<
    { righe: string; primo_anello_rotto: string | null; motivo: string | null }[]
  >`
    select righe, primo_anello_rotto, motivo from crm.registro_verifica()`;
  if (!r) throw new Error('crm.registro_verifica: nessun esito');
  return {
    integra: r.primo_anello_rotto === null,
    righe: Number(r.righe),
    primoAnelloRotto: r.primo_anello_rotto === null ? null : Number(r.primo_anello_rotto),
    motivo: r.motivo as MotivoCatenaRotta | null,
  };
}
