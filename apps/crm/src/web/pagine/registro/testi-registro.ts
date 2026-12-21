/** Le frasi di una riga del registro. Il servizio manda codici: qui diventano italiano. */
import type { RigaRegistro } from '../../api/schemi.js';
import { it } from '../../i18n/it.js';
import { giorno } from '../clienti/testi-riga.js';

const t = it.registro;

const testo = (nomi: Record<string, string>, chiave: unknown): string | undefined =>
  typeof chiave === 'string' && Object.hasOwn(nomi, chiave) ? nomi[chiave] : undefined;

export const nomeAzione = (azione: string): string => testo(t.azioni, azione) ?? t.altraAzione;

/** Chi ha fatto l'azione: un operatore, un comando sul server o il servizio stesso. */
export function chi(riga: Pick<RigaRegistro, 'attore' | 'operatore' | 'azione'>): string {
  // Chi prova a entrare con un'email sconosciuta: la scrive il servizio, ma non è lui a provarci.
  if (riga.operatore === null && /^(accesso|attivazione)\./.test(riga.azione)) {
    return t.senzaOperatore;
  }
  return testo(t.attori, riga.attore) ?? riga.operatore?.nome ?? t.senzaOperatore;
}

const seTesto = (v: unknown, frase: (x: string) => string) =>
  typeof v === 'string' && v !== '' ? frase(v) : undefined;

const seNumero = (v: unknown, frase: (n: number) => string) =>
  typeof v === 'number' && Number.isFinite(v) ? frase(v) : undefined;

/**
 * Esito del confronto con la copia di controllo: la pagina lo registra come `confronto`, il comando
 * sul server come `ancora` (nell'allarme `ancora` è un numero di riga e non si mostra). Un registro
 * diverso o una copia sparita si dicono chiaramente: la riga ha comunque esito «Riuscito».
 */
function confronto(esito: unknown): string | undefined {
  if (typeof esito !== 'string' || esito === 'torna') return undefined;
  const { non_torna, scomparsa } = t.dettagli.motivo;
  return testo({ non_torna, scomparsa }, esito) ?? t.dettagli.senzaConferma;
}

/**
 * I dettagli che aiutano a capire la riga. Si leggono solo le chiavi conosciute e della forma
 * attesa: una nuova o strana non si mostra, ma la riga sì.
 */
export function dettagli(d: RigaRegistro['dettagli']): string[] {
  if (d === null) return [];
  const f = t.dettagli;
  const filtri: Record<string, unknown> =
    typeof d.filtri === 'object' && d.filtri !== null ? { ...d.filtri } : {};
  const { ricerca, ...altriFiltri } = filtri;
  return [
    testo(f.tipo, d.tipo),
    seTesto(d.comando, f.comando),
    testo(f.scopo, d.scopo),
    testo(f.passo, d.passo),
    testo(f.motivo, d.motivo),
    d.esiste === false ? f.emailSconosciuta : undefined,
    d.conRecupero === true ? f.conRecupero : undefined,
    typeof d.modulo === 'string' ? testo(it.azienda.moduli, d.modulo) : undefined,
    typeof d.periodo === 'string' || typeof d.periodo === 'number'
      ? f.periodo(String(d.periodo))
      : undefined,
    testo(t.gruppi, d.gruppo),
    typeof d.dal === 'string' && typeof d.al === 'string'
      ? f.dalAl(giorno(d.dal), giorno(d.al))
      : undefined,
    seNumero(d.aziende, f.aziende),
    seNumero(d.righe, f.righe),
    Object.keys(altriFiltri).length > 0 ? f.conFiltri : undefined,
    ricerca === true ? f.conRicerca : undefined,
    seNumero(d.altreSessioniChiuse ?? d.sessioniChiuse ?? d.chiuse, f.sessioniChiuse),
    d.tutte === true ? f.diTutti : undefined,
    seNumero(d.tolti, f.blocchiTolti),
    d.integra === false ? f.nonIntegro : undefined,
    confronto(d.confronto ?? d.ancora),
    seNumero(d.primoAnelloRotto, f.dallaRiga),
    seNumero(d.tentativi, f.tentativi),
    d.origine === 'comando' ? f.daComando : undefined,
    seTesto(d.codice, f.codice),
    d.sessioneChiusa === true ? f.sessioneChiusa : undefined,
    seTesto(d.sha256, f.impronta),
    seTesto(d.lanciatoDa, f.lanciatoDa),
  ].filter((x) => x !== undefined);
}
