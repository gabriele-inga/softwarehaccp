/**
 * F-342: lettura dei dati del programma per il CRM interno, solo attraverso le funzioni dello
 * schema `crm_lettura` (docs/12-crm.md §2, §3.3). La connessione è quella del servizio
 * (`crm_app`), che non ha alcun permesso sulle tabelle del programma.
 * I giorni sono stringhe `AAAA-MM-GG` nel fuso di Roma: l'attività dei clienti non ha ora.
 */
import type { SqlCrm } from './registro.js';

export interface AziendaCrm {
  aziendaId: string;
  ragioneSociale: string;
  piva: string | null;
  tipologiaAttivita: string | null;
  piano: string;
  featureFlags: Record<string, boolean>;
  stato: 'prova' | 'attivo' | 'sospeso' | 'disdetto';
  iscrittaIl: string;
  sediAttive: number;
  comuni: string[];
}

interface RigaAzienda {
  azienda_id: string;
  ragione_sociale: string;
  piva: string | null;
  tipologia_attivita: string | null;
  piano: string;
  feature_flags: Record<string, boolean>;
  stato: AziendaCrm['stato'];
  iscritta_il: string;
  sedi_attive: number;
  comuni: string[];
}

const aAzienda = (r: RigaAzienda): AziendaCrm => ({
  aziendaId: r.azienda_id,
  ragioneSociale: r.ragione_sociale,
  piva: r.piva,
  tipologiaAttivita: r.tipologia_attivita,
  piano: r.piano,
  featureFlags: r.feature_flags,
  stato: r.stato,
  iscrittaIl: r.iscritta_il,
  sediAttive: r.sedi_attive,
  comuni: r.comuni,
});

const COLONNE_AZIENDA = `azienda_id, ragione_sociale, piva, tipologia_attivita, piano,
  feature_flags, stato, iscritta_il::text as iscritta_il, sedi_attive, comuni`;

/** Anagrafica di tutte le aziende. */
export async function aziendeCrm(sql: SqlCrm): Promise<AziendaCrm[]> {
  const righe = await sql.unsafe<RigaAzienda[]>(
    `select ${COLONNE_AZIENDA} from crm_lettura.aziende()`,
  );
  return righe.map(aAzienda);
}

/** Anagrafica di un'azienda, `null` se non esiste. */
export async function aziendaCrm(sql: SqlCrm, aziendaId: string): Promise<AziendaCrm | null> {
  const righe = await sql.unsafe<RigaAzienda[]>(
    `select ${COLONNE_AZIENDA} from crm_lettura.aziende($1)`,
    [aziendaId],
  );
  return righe[0] ? aAzienda(righe[0]) : null;
}

export interface SedeCrm {
  nome: string;
  comune: string | null;
  provincia: string | null;
  archiviata: boolean;
}

export async function sediCrm(sql: SqlCrm, aziendaId: string): Promise<SedeCrm[]> {
  return sql<SedeCrm[]>`
    select nome, comune, provincia, archiviata from crm_lettura.sedi(${aziendaId})`;
}

export interface UtilizzoAziendaCrm {
  aziendaId: string;
  /** L'istante del calcolo: va salvato come `calcolato_il`. */
  adesso: Date;
  ultimoAccesso: string | null;
  ultimaOperazione: string | null;
  utentiAttivi7: number;
  utentiAttivi30: number;
  utentiTotali: number;
  primoInvitoAccettato: string | null;
  giroFinito: string | null;
  primaRegistrazione: string | null;
  sediAttive: number;
  primaSede: string | null;
  spazioByte: number;
}

/** Misure di utilizzo, una riga per azienda. Nessun dato di singole persone. */
export async function utilizzoAziendeCrm(sql: SqlCrm): Promise<UtilizzoAziendaCrm[]> {
  const righe = await sql<
    {
      azienda_id: string;
      adesso: Date;
      ultimo_accesso: string | null;
      ultima_operazione: string | null;
      utenti_attivi_7: number;
      utenti_attivi_30: number;
      utenti_totali: number;
      primo_invito_accettato: string | null;
      giro_finito: string | null;
      prima_registrazione: string | null;
      sedi_attive: number;
      prima_sede: string | null;
      spazio_byte: string;
    }[]
  >`
    select azienda_id, adesso, ultimo_accesso::text as ultimo_accesso,
           ultima_operazione::text as ultima_operazione, utenti_attivi_7, utenti_attivi_30,
           utenti_totali, primo_invito_accettato::text as primo_invito_accettato,
           giro_finito::text as giro_finito, prima_registrazione::text as prima_registrazione,
           sedi_attive, prima_sede::text as prima_sede, spazio_byte
    from crm_lettura.utilizzo_aziende()`;
  return righe.map((r) => ({
    aziendaId: r.azienda_id,
    adesso: r.adesso,
    ultimoAccesso: r.ultimo_accesso,
    ultimaOperazione: r.ultima_operazione,
    utentiAttivi7: r.utenti_attivi_7,
    utentiAttivi30: r.utenti_attivi_30,
    utentiTotali: r.utenti_totali,
    primoInvitoAccettato: r.primo_invito_accettato,
    giroFinito: r.giro_finito,
    primaRegistrazione: r.prima_registrazione,
    sediAttive: r.sedi_attive,
    primaSede: r.prima_sede,
    spazioByte: Number(r.spazio_byte),
  }));
}

export interface OperazioniGiornoCrm {
  aziendaId: string;
  giorno: string;
  entitaTipo: string;
  azione: string;
  operazioni: number;
}

/** Operazioni degli utenti per giorno, tipo e azione; `dal` e `al` compresi, al massimo 400 giorni. */
export async function operazioniGiornaliereCrm(
  sql: SqlCrm,
  filtro: { dal: string; al: string; aziendaId?: string },
): Promise<OperazioniGiornoCrm[]> {
  const righe = await sql<
    {
      azienda_id: string;
      giorno: string;
      entita_tipo: string;
      azione: string;
      operazioni: number;
    }[]
  >`
    select azienda_id, giorno::text as giorno, entita_tipo, azione, operazioni
    from crm_lettura.operazioni_giornaliere(
      ${filtro.dal}::date, ${filtro.al}::date, ${filtro.aziendaId ?? null}::uuid)
    order by azienda_id, giorno, entita_tipo, azione`;
  return righe.map((r) => ({
    aziendaId: r.azienda_id,
    giorno: r.giorno,
    entitaTipo: r.entita_tipo,
    azione: r.azione,
    operazioni: r.operazioni,
  }));
}

/** Utenti attivi per settimana (il giorno è il lunedì), dalle più vecchie alla corrente. */
export async function utentiAttiviSettimanaliCrm(
  sql: SqlCrm,
  aziendaId: string,
  settimane: number,
): Promise<{ settimana: string; utentiAttivi: number }[]> {
  const righe = await sql<{ settimana: string; utenti_attivi: number }[]>`
    select settimana::text as settimana, utenti_attivi
    from crm_lettura.utenti_attivi_settimanali(${aziendaId}::uuid, ${settimane}::integer)
    order by settimana`;
  return righe.map((r) => ({ settimana: r.settimana, utentiAttivi: r.utenti_attivi }));
}
