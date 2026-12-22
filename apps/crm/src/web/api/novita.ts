/**
 * Che cosa cambia in ciò che si vede quando un altro salva (F-358). Qui solo regole senza richieste
 * né tempi: chi chiede e quando sta in `aggiornamento.ts`.
 */
import type { QueryKey } from '@tanstack/react-query';
import type { ElencoAziende, Novita, SchedaAzienda } from './schemi.js';

type Parte = Novita['parti'][number]['parte'];

/** Dati che non si sono aggiornati da soli, con l'istante dell'ultima lettura voluta. */
export type InSospeso = readonly { chiave: QueryKey; lettiIl: number }[];

/** Che cosa si è aggiornato, da dire ai lettori di schermo. `giro` distingue due frasi uguali. */
export interface Annuncio {
  giro: number;
  parti: readonly ParteVista[];
}
export type ParteVista = 'elenco' | Parte;

const PARTE_VISTA: Record<string, ParteVista> = {
  aziende: 'elenco',
  scheda: 'scheda',
  note: 'note',
  promemoria: 'promemoria',
  etichette: 'etichette',
};

/** La parte che una lettura mostra; `undefined` se non si aggiorna mai da sola. */
export const parteDi = (chiave: QueryKey): ParteVista | undefined => {
  const [prima] = chiave;
  return typeof prima === 'string' && Object.hasOwn(PARTE_VISTA, prima)
    ? PARTE_VISTA[prima]
    : undefined;
};

/** L'azienda dei promemoria di una scheda; la pagina Promemoria li mostra di tutte. */
const aziendaDeiFiltri = (filtri: unknown): unknown =>
  typeof filtri === 'object' && filtri !== null && 'aziendaId' in filtri
    ? filtri.aziendaId
    : undefined;

/** Se una novità riguarda i dati di quella chiave. */
export function riguarda(chiave: QueryKey, { tutto, parti }: Pick<Novita, 'tutto' | 'parti'>) {
  const vista = parteDi(chiave);
  if (vista === undefined) return false;
  if (tutto) return true;
  const [, secondo] = chiave;
  return parti.some(({ parte, aziendaId }) => {
    const suaAzienda = (id: unknown) => aziendaId === null || id === aziendaId;
    switch (vista) {
      case 'elenco':
        return parte !== 'note';
      case 'scheda':
        return (parte === 'scheda' || parte === 'etichette') && suaAzienda(secondo);
      case 'note':
        return parte === 'note' && suaAzienda(secondo);
      case 'promemoria': {
        const azienda = aziendaDeiFiltri(secondo);
        return parte === 'promemoria' && (azienda === undefined || suaAzienda(azienda));
      }
      case 'etichette':
        return parte === 'etichette';
    }
  });
}

/**
 * Elenco dei clienti: nelle righe entra solo ciò che cambiano gli operatori, al suo posto. I numeri
 * di utilizzo restano dello stesso calcolo. Se cambierebbero ordine o righe presenti si chiede di
 * aggiornare: una riga che si sposta sotto il dito aprirebbe l'azienda sbagliata.
 */
export function unisciElenco(prima: unknown, dopo: unknown) {
  const vecchio = prima as ElencoAziende;
  const nuovo = dopo as ElencoAziende;
  const nuove = new Map(nuovo.aziende.map((a) => [a.id, a]));
  const stesse =
    vecchio.aziende.length === nuovo.aziende.length &&
    vecchio.aziende.every((a, n) => a.id === nuovo.aziende[n]?.id);
  const dati: ElencoAziende = {
    ...vecchio,
    conteggi: nuovo.conteggi,
    oggi: nuovo.oggi,
    aziende: vecchio.aziende.map((a) => {
      const n = nuove.get(a.id);
      if (n === undefined) return a;
      const { stato, piano, fineProva, statoCommerciale, etichette, prossimoPromemoria } = n;
      return { ...a, stato, piano, fineProva, statoCommerciale, etichette, prossimoPromemoria };
    }),
  };
  return { dati, daAggiornare: !stesse || vecchio.totale !== nuovo.totale };
}

/** Scheda: i numeri di utilizzo restano quelli che si vedono; dei nuovi avvisa già la sessione. */
export function unisciScheda(prima: unknown, dopo: unknown) {
  const { riepilogo, calcolatoIl, riepilogoVecchio } = prima as SchedaAzienda;
  const dati: SchedaAzienda = {
    ...(dopo as SchedaAzienda),
    riepilogo,
    calcolatoIl,
    riepilogoVecchio,
  };
  return { dati, daAggiornare: false };
}
