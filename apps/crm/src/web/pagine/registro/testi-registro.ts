/** Le frasi di una riga del registro. Il servizio manda codici: qui diventano italiano. */
import type { RigaRegistro } from '../../api/schemi.js';
import { it } from '../../i18n/it.js';
import { giorno } from '../clienti/testi-riga.js';
import { leggiGiorno } from './filtri-registro.js';

const t = it.registro;

const testo = (nomi: Record<string, string>, chiave: unknown): string | undefined =>
  typeof chiave === 'string' && Object.hasOwn(nomi, chiave) ? nomi[chiave] : undefined;

/** Una lettura che la pagina ha rifatto da sola non è un gesto di chi era dentro: lo si dice. */
export const nomeAzione = (azione: string, d: RigaRegistro['dettagli'] = null): string =>
  d?.automatica === true
    ? t.daSola(testo(t.riletture, azione))
    : (testo(t.azioni, azione) ?? t.altraAzione);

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

/** Dall'identificativo al nome di un operatore; `undefined` se non è nell'elenco. */
export type NomeOperatore = (id: string) => string | undefined;

const nomeDi = (id: unknown, nome: NomeOperatore) =>
  typeof id === 'string' ? nome(id) : undefined;

const seElenco = (v: unknown, frase: (n: number) => string) =>
  Array.isArray(v) && v.length > 0 ? frase(v.length) : undefined;

const oggetto = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null ? { ...v } : {};

/** Il valore di un campo in italiano; `undefined` se non è della forma attesa. */
function valore(campo: string, v: unknown, nome: NomeOperatore): string | undefined {
  const f = t.dettagli;
  switch (campo) {
    case 'statoCommerciale':
      return testo(it.azienda.statiCommerciali, v)?.toLowerCase();
    case 'stato':
      return testo(f.statiPromemoria, v);
    case 'scadenza':
    case 'fineProva': {
      if (v === null) return f.nessunaData;
      const data = leggiGiorno(v);
      return data === undefined ? undefined : giorno(data);
    }
    case 'assegnatarioId':
      return v === null ? f.nessuno : nomeDi(v, nome);
    default:
      return undefined;
  }
}

/**
 * Prima → dopo di stati, date e assegnatario; degli altri campi (titoli, testi, recapiti) solo il
 * nome. Mai un identificativo né un valore che la pagina non sa leggere.
 */
function cambiamenti(d: Record<string, unknown>, nome: NomeOperatore): string[] {
  if (!Array.isArray(d.campi)) return [];
  const f = t.dettagli;
  const [prima, dopo] = [oggetto(d.prima), oggetto(d.dopo)];
  const frasi: string[] = [];
  const soloNomi = new Set<string>();
  for (const campo of d.campi as unknown[]) {
    const etichetta = testo(f.campi, campo);
    if (typeof campo !== 'string' || etichetta === undefined) {
      soloNomi.add(f.altriDati);
      continue;
    }
    const [da, a] = [prima, dopo].map((o) =>
      Object.hasOwn(o, campo) ? valore(campo, o[campo], nome) : undefined,
    );
    if (da !== undefined && a !== undefined) frasi.push(f.primaDopo(etichetta, da, a));
    else if (campo === 'assegnatarioId') frasi.push(f.assegnatarioCambiato);
    else soloNomi.add(etichetta.toLowerCase());
  }
  return soloNomi.size > 0 ? [...frasi, f.cambiato([...soloNomi].join(', '))] : frasi;
}

const CAMBI = ['azienda.stato_cambiato', 'azienda.piano_cambiato', 'azienda.eccezioni_cambiate'];

/** Prima → dopo dei cambi di stato, piano e funzioni (F-353); solo valori conosciuti. */
function cambiAzienda(azione: string, d: Record<string, unknown>): string[] {
  const f = t.dettagli;
  const [prima, dopo] = [oggetto(d.prima), oggetto(d.dopo)];
  const frase = (nome: string, leggi: (v: unknown) => string | undefined, campo: string) => {
    const [da, a] = [leggi(prima[campo]), leggi(dopo[campo])];
    return da !== undefined && a !== undefined ? [f.primaDopo(nome, da, a)] : [];
  };
  if (azione === 'azienda.stato_cambiato') {
    return frase(f.cambi.stato, (v) => testo(it.azienda.stati, v)?.toLowerCase(), 'stato');
  }
  if (azione === 'azienda.piano_cambiato') {
    return frase(f.cambi.piano, (v) => testo(it.azienda.piani, v), 'piano');
  }
  const funzione = (v: unknown) =>
    v === null
      ? f.funzione.daPiano
      : v === true
        ? f.funzione.inclusa
        : v === false
          ? f.funzione.tolta
          : undefined;
  return Object.entries(it.azienda.funzioni).flatMap(([chiave, nome]) =>
    Object.hasOwn(dopo, chiave) ? frase(nome, funzione, chiave) : [],
  );
}

/**
 * Il motivo scritto da un operatore: testo libero, quindi solo per i tre cambi e sempre in un
 * elemento suo. Per ogni altra azione `motivo` è un codice di un elenco chiuso.
 */
export const motivoScritto = ({
  azione,
  dettagli: d,
}: Pick<RigaRegistro, 'azione' | 'dettagli'>): string | undefined =>
  CAMBI.includes(azione) && typeof d?.motivo === 'string' && d.motivo.trim() !== ''
    ? d.motivo
    : undefined;

/**
 * I dettagli che aiutano a capire la riga. Si leggono solo le chiavi conosciute e della forma
 * attesa: una nuova o strana non si mostra, ma la riga sì.
 */
export function dettagli(
  d: RigaRegistro['dettagli'],
  nome: NomeOperatore = () => undefined,
  azione = '',
): string[] {
  if (d === null) return [];
  const f = t.dettagli;
  const cambio = CAMBI.includes(azione);
  const { ricerca, ...altriFiltri } = oggetto(d.filtri);
  return [
    // `tipo` è di un avviso o di una nota: i due elenchi non hanno voci in comune.
    testo(f.tipo, d.tipo) ?? testo(f.tipoNota, d.tipo),
    ...(cambio ? cambiAzienda(azione, d) : cambiamenti(d, nome)),
    testo(f.causali, d.causale),
    testo(f.confermaPer, d.azione),
    leggiGiorno(d.scadenza) === undefined ? undefined : f.scadenza(giorno(String(d.scadenza))),
    d.assegnatarioId === undefined
      ? undefined
      : f.affidatoA(nomeDi(d.assegnatarioId, nome) ?? f.unOperatore),
    d.autoreId === undefined ? undefined : f.scrittaDa(nomeDi(d.autoreId, nome) ?? f.unOperatore),
    d.conEsito === true ? f.conEsito : undefined,
    seElenco(d.aggiunte, f.etichetteAggiunte),
    seElenco(d.tolte, f.etichetteTolte),
    testo(f.colore, d.colore),
    testo(f.vista, d.vista),
    seNumero(d.note, f.noteCancellate),
    seNumero(d.referenti, f.referentiCancellati),
    seTesto(d.comando, f.comando),
    testo(f.scopo, d.scopo),
    testo(f.passo, d.passo),
    cambio ? undefined : testo(f.motivo, d.motivo),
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
    d.automatiche === 'nascondi' ? f.senzaAutomatiche : undefined,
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
