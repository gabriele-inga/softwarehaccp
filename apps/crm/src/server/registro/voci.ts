/**
 * F-348: che cosa si mostra del registro (docs/12-crm.md §4). Elenchi chiusi, usati anche dalle
 * prove delle pagine: un'azione nuova senza nome italiano deve far fallire una prova.
 *
 * Di ogni azione escono solo le chiavi di `dettagli` elencate qui. Restano fuori apposta
 * l'identificativo di sessione e le impronte di email e indirizzi (S-60); un'azione o una chiave
 * non prevista non mostra il dettaglio, ma la riga si vede lo stesso.
 */
import { crm } from '@haccp/db';

export const ATTORI = crm.ATTORI_REGISTRO_CRM;
export const ESITI = crm.ESITI_REGISTRO_CRM;
export const MOTIVI_CATENA = crm.MOTIVI_CATENA_ROTTA;
export const MODULI = crm.MODULI_CRM;
/** Esito del confronto con l'ultima ancora; `non_configurata`: manca `CRM_ANCORE_DIR`. */
export const CONFRONTI = [
  'torna',
  'non_torna',
  'assente',
  'scomparsa',
  'illeggibile',
  'non_configurata',
] as const;

export const GRUPPI = [
  'accessi',
  'sicurezza',
  'consultazioni',
  'modifiche',
  'esportazioni',
  'comandi',
  'sistema',
] as const;
export type GruppoRegistro = (typeof GRUPPI)[number];

interface VoceMostrata {
  gruppo: GruppoRegistro;
  dettagli: readonly string[];
}

const DA_COMANDO = ['lanciatoDa', 'processoUtente'];
const CAMBIO = ['prima', 'dopo', 'causale', 'motivo'];
/** Causali dei cambi, uguali a quelle di `crm_azioni.passaggi()`: una prova le confronta. */
export const CAUSALI = [
  'attivazione_dopo_prova',
  'sospensione',
  'riattivazione',
  'disdetta',
  'ripristino',
  'cambio_piano',
  'cambio_funzioni',
  'correzione',
] as const;

export const AZIONI: Readonly<Record<string, VoceMostrata>> = {
  'accesso.riuscito': { gruppo: 'accessi', dettagli: ['conRecupero'] },
  'accesso.fallito': { gruppo: 'accessi', dettagli: ['passo', 'motivo', 'esiste', 'conRecupero'] },
  'accesso.bloccato': { gruppo: 'accessi', dettagli: ['passo', 'esiste'] },
  'accesso.codice_recupero_usato': { gruppo: 'accessi', dettagli: [] },
  'accesso.uscita': { gruppo: 'accessi', dettagli: [] },
  'sessione.rinnovata': { gruppo: 'accessi', dettagli: [] },
  'sessione.chiusa': { gruppo: 'accessi', dettagli: [] },
  'sessione.chiusa_altro_browser': { gruppo: 'accessi', dettagli: [] },
  'sessioni.chiuse_tutte': { gruppo: 'accessi', dettagli: ['chiuse'] },

  'attivazione.aperta': { gruppo: 'sicurezza', dettagli: ['scopo'] },
  'attivazione.rifiutata': { gruppo: 'sicurezza', dettagli: ['passo'] },
  'attivazione.preparata': { gruppo: 'sicurezza', dettagli: ['scopo'] },
  'attivazione.conferma_errata': { gruppo: 'sicurezza', dettagli: ['scopo'] },
  'attivazione.completata': { gruppo: 'sicurezza', dettagli: ['scopo'] },
  'profilo.password_cambiata': { gruppo: 'sicurezza', dettagli: ['altreSessioniChiuse'] },
  'profilo.secondo_fattore_preparato': { gruppo: 'sicurezza', dettagli: ['conRecupero'] },
  'profilo.secondo_fattore_cambiato': { gruppo: 'sicurezza', dettagli: ['altreSessioniChiuse'] },
  'profilo.codici_rigenerati': { gruppo: 'sicurezza', dettagli: ['altreSessioniChiuse'] },
  'profilo.conferma_errata': { gruppo: 'sicurezza', dettagli: ['azione', 'sessioneChiusa'] },

  'elenco.consultato': { gruppo: 'consultazioni', dettagli: ['filtri', 'pagina', 'righe'] },
  'azienda.aperta': { gruppo: 'consultazioni', dettagli: [] },
  'azienda.utilizzo_consultato': { gruppo: 'consultazioni', dettagli: ['periodo'] },
  'azienda.attivita_consultata': {
    gruppo: 'consultazioni',
    dettagli: ['dal', 'al', 'modulo', 'giorni'],
  },
  'note.consultate': { gruppo: 'consultazioni', dettagli: ['righe'] },
  'promemoria.consultati': { gruppo: 'consultazioni', dettagli: ['vista', 'righe'] },
  'etichette.consultate': { gruppo: 'consultazioni', dettagli: ['righe'] },
  'operatori.consultati': { gruppo: 'consultazioni', dettagli: ['righe'] },
  'sessioni.consultate': { gruppo: 'consultazioni', dettagli: ['righe'] },
  'registro.consultato': {
    gruppo: 'consultazioni',
    dettagli: ['dal', 'al', 'gruppo', 'righe'],
  },
  'registro.verificato': {
    gruppo: 'consultazioni',
    dettagli: ['integra', 'righe', 'confronto'],
  },

  'riepiloghi.ricalcolo_chiesto': { gruppo: 'modifiche', dettagli: [] },
  'azienda.commerciale_modificata': {
    gruppo: 'modifiche',
    dettagli: ['campi', 'prima', 'dopo'],
  },
  // Il motivo lo ha scritto un operatore, ed è solo per noi (F-353).
  'azienda.stato_cambiato': { gruppo: 'modifiche', dettagli: CAMBIO },
  'azienda.piano_cambiato': { gruppo: 'modifiche', dettagli: CAMBIO },
  'azienda.eccezioni_cambiate': { gruppo: 'modifiche', dettagli: CAMBIO },
  'azienda.etichette_modificate': { gruppo: 'modifiche', dettagli: ['aggiunte', 'tolte'] },
  'referente.creato': { gruppo: 'modifiche', dettagli: [] },
  'referente.modificato': { gruppo: 'modifiche', dettagli: ['campi'] },
  'referente.eliminato': { gruppo: 'modifiche', dettagli: [] },
  'nota.creata': { gruppo: 'modifiche', dettagli: ['tipo'] },
  'nota.modificata': { gruppo: 'modifiche', dettagli: ['campi', 'autoreId'] },
  'nota.eliminata': { gruppo: 'modifiche', dettagli: ['tipo', 'autoreId'] },
  'promemoria.creato': { gruppo: 'modifiche', dettagli: ['scadenza', 'assegnatarioId'] },
  'promemoria.modificato': { gruppo: 'modifiche', dettagli: ['campi', 'prima', 'dopo'] },
  'promemoria.completato': { gruppo: 'modifiche', dettagli: ['conEsito'] },
  'promemoria.riaperto': { gruppo: 'modifiche', dettagli: [] },
  'etichetta.creata': { gruppo: 'modifiche', dettagli: ['colore'] },
  'etichetta.modificata': { gruppo: 'modifiche', dettagli: ['campi'] },
  'etichetta.eliminata': { gruppo: 'modifiche', dettagli: ['aziende'] },

  'elenco.esportato': {
    gruppo: 'esportazioni',
    dettagli: ['filtri', 'righe', 'colonne', 'sha256'],
  },

  'comando.operatore_creato': { gruppo: 'comandi', dettagli: DA_COMANDO },
  'comando.operatore_disattivato': {
    gruppo: 'comandi',
    dettagli: ['sessioniChiuse', ...DA_COMANDO],
  },
  'comando.password_azzerata': {
    gruppo: 'comandi',
    dettagli: ['sessioniChiuse', 'scopo', ...DA_COMANDO],
  },
  'comando.secondo_fattore_azzerato': {
    gruppo: 'comandi',
    dettagli: ['sessioniChiuse', 'scopo', ...DA_COMANDO],
  },
  'comando.sessioni_chiuse': { gruppo: 'comandi', dettagli: ['chiuse', 'tutte', ...DA_COMANDO] },
  'comando.blocchi_tolti': { gruppo: 'comandi', dettagli: ['tolti', ...DA_COMANDO] },
  'comando.accessi_consultati': { gruppo: 'comandi', dettagli: ['righe', ...DA_COMANDO] },
  'comando.registro_verificato': {
    gruppo: 'comandi',
    dettagli: ['integra', 'righe', 'ancora', ...DA_COMANDO],
  },
  'comando.fallito': { gruppo: 'comandi', dettagli: ['comando', ...DA_COMANDO] },

  'avviso.inviato': { gruppo: 'sistema', dettagli: ['tipo', 'destinatari', 'tentativi'] },
  'avviso.fallito': { gruppo: 'sistema', dettagli: ['tipo', 'destinatari', 'tentativi'] },
  'riepiloghi.calcolati': {
    gruppo: 'sistema',
    dettagli: ['origine', 'aziende', 'operazioniDal', 'codice'],
  },
  'pulizia.eseguita': {
    gruppo: 'sistema',
    dettagli: ['provvisori', 'sessioni', 'sfide', 'attivazioni', 'note', 'referenti'],
  },
  'registro.ancorato': { gruppo: 'sistema', dettagli: ['progressivo', 'righe'] },
  'registro.allarme': {
    gruppo: 'sistema',
    dettagli: ['motivo', 'primoAnelloRotto', 'ancora'],
  },
};

export function dettagliMostrabili(
  azione: string,
  dettagli: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const chiavi = Object.hasOwn(AZIONI, azione) ? (AZIONI[azione]?.dettagli ?? []) : [];
  return Object.fromEntries(
    chiavi.filter((k) => Object.hasOwn(dettagli, k)).map((k) => [k, dettagli[k]]),
  );
}

export const azioniDelGruppo = (gruppo: GruppoRegistro): string[] =>
  Object.keys(AZIONI).filter((a) => AZIONI[a]?.gruppo === gruppo);
