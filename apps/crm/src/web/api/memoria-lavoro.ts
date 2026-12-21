/**
 * Dopo un salvataggio: la risposta del servizio entra subito in ciò che si vede, il resto si
 * rilegge. Tutto parte da un gesto di chi usa il CRM (C-1).
 */
import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import { chiaviLavoro, queryNote, type Nota, type PezzoNote } from './lavoro.js';
import { chiaviQuery, queryScheda } from './query.js';
import type { Referente, SchedaAzienda } from './schemi.js';

type NoteInMemoria = InfiniteData<PezzoNote>;

/** Nuova: in cima. Già presente: al suo posto. */
export function mettiNota(client: QueryClient, aziendaId: string, nota: Nota): void {
  client.setQueryData(queryNote(aziendaId).queryKey, (prima: NoteInMemoria | undefined) => {
    if (prima === undefined) return prima;
    const presente = prima.pages.some((p) => p.note.some((n) => n.id === nota.id));
    return {
      ...prima,
      pages: prima.pages.map((p, i) => ({
        ...p,
        note: presente
          ? p.note.map((n) => (n.id === nota.id ? nota : n))
          : i === 0
            ? [nota, ...p.note]
            : p.note,
      })),
    };
  });
}

export function togliNota(client: QueryClient, aziendaId: string, id: string): void {
  client.setQueryData(
    queryNote(aziendaId).queryKey,
    (prima: NoteInMemoria | undefined) =>
      prima && {
        ...prima,
        pages: prima.pages.map((p) => ({ ...p, note: p.note.filter((n) => n.id !== id) })),
      },
  );
}

export function rileggiNote(client: QueryClient, aziendaId: string): void {
  void client.invalidateQueries({ queryKey: chiaviLavoro.note(aziendaId) });
}

/** L'elenco dei clienti mostra il promemoria più vicino: si rilegge al ritorno. */
export function rileggiPromemoria(client: QueryClient): void {
  for (const queryKey of [chiaviLavoro.promemoria, chiaviQuery.aziende]) {
    void client.invalidateQueries({ queryKey });
  }
}

/** Cambia la scheda già letta. L'elenco dei clienti mostra gli stessi dati: si rilegge al ritorno. */
export function cambiaScheda(
  client: QueryClient,
  aziendaId: string,
  cambia: (s: SchedaAzienda) => Partial<SchedaAzienda>,
): void {
  client.setQueryData(queryScheda(aziendaId).queryKey, (s) => s && { ...s, ...cambia(s) });
  void client.invalidateQueries({ queryKey: chiaviQuery.aziende });
}

/** Un referente che diventa il principale cambia anche quello di prima: la scheda si rilegge. */
export function rileggiScheda(client: QueryClient, aziendaId: string): void {
  for (const queryKey of [chiaviQuery.scheda(aziendaId), chiaviQuery.aziende]) {
    void client.invalidateQueries({ queryKey });
  }
}

/** Il principale è uno solo e sta per primo, come nelle risposte del servizio. */
export function conReferente(elenco: readonly Referente[], r: Referente): Referente[] {
  const altri = elenco.map((x) =>
    x.id === r.id ? r : r.principale ? { ...x, principale: false } : x,
  );
  const tutti = altri.some((x) => x.id === r.id) ? altri : [...altri, r];
  return tutti.toSorted((a, b) => Number(b.principale) - Number(a.principale));
}

/** Nomi e colori delle etichette compaiono in schede, elenco e filtro. */
export function rileggiEtichette(client: QueryClient): void {
  for (const queryKey of [chiaviQuery.etichette, chiaviQuery.aziende, ['scheda']]) {
    void client.invalidateQueries({ queryKey });
  }
}
