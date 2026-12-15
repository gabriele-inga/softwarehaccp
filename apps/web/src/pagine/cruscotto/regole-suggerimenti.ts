/**
 * F-262: suggerimenti del cruscotto («Da sistemare») e guida «Per iniziare». Compaiono solo
 * quando un dato reale li giustifica e si possono chiudere con la X: la scelta è ricordata per
 * azienda su questo dispositivo, insieme alla «firma» del dato. Se il dato cambia (un punto
 * incompleto in più, un'altra data passata) il suggerimento torna.
 */
import type { Dashboard, Oggi, Scadenza } from '@haccp/shared';
import { useCallback, useMemo, useSyncExternalStore } from 'react';

export type IdSuggerimento = 'puntiIncompleti' | 'scadenzePassate' | 'mancati';
/** Ciò che si può chiudere: i suggerimenti e la guida della sede senza punti di controllo. */
export type IdChiudibile = IdSuggerimento | 'guida';

export interface Suggerimento {
  id: IdSuggerimento;
  /** Quante cose riguarda (il testo lo dice in chiaro). */
  quanti: number;
  /** Identità del dato che lo giustifica: chiuso con questa firma, resta chiuso finché non cambia. */
  firma: string;
}

/**
 * Suggerimenti giustificati dai dati già arrivati, nell'ordine in cui mostrarli. Un dato non
 * ancora arrivato, o che chi guarda non può leggere (`undefined`/`null`), non produce nulla.
 */
export function suggerimentiDaiDati({
  dashboard,
  scadenze,
  oggi,
}: {
  dashboard: Pick<Dashboard, 'puntiIncompleti'> | undefined;
  scadenze: readonly Pick<Scadenza, 'id' | 'stato'>[] | undefined;
  oggi: Pick<Oggi, 'mancati'> | undefined;
}): Suggerimento[] {
  const trovati: Suggerimento[] = [];
  const mancati = oggi?.mancati ?? [];
  if (mancati.length > 0) {
    trovati.push({
      id: 'mancati',
      quanti: mancati.length,
      firma: mancati
        .map((c) => c.controlloId)
        .sort()
        .join(','),
    });
  }
  const incompleti = dashboard?.puntiIncompleti ?? 0;
  if (incompleti > 0) {
    trovati.push({ id: 'puntiIncompleti', quanti: incompleti, firma: String(incompleti) });
  }
  const scadute = (scadenze ?? []).filter((s) => s.stato === 'scaduto');
  if (scadute.length > 0) {
    trovati.push({
      id: 'scadenzePassate',
      quanti: scadute.length,
      firma: scadute
        .map((s) => s.id)
        .sort()
        .join(','),
    });
  }
  return trovati;
}

const EVENTO = 'haccp:suggerimenti';
export const chiaveSuggerimenti = (tenantId: string) => `haccp.suggerimenti.${tenantId}`;

/** Solo se l'archiviazione del browser non è disponibile: la scelta vale finché la pagina resta aperta. */
const inMemoria = new Map<string, string>();

function leggi(tenantId: string): string | null {
  try {
    return localStorage.getItem(chiaveSuggerimenti(tenantId));
  } catch {
    return inMemoria.get(chiaveSuggerimenti(tenantId)) ?? null;
  }
}

function interpreta(testo: string | null): Partial<Record<IdChiudibile, string>> {
  if (!testo) return {};
  try {
    const valore: unknown = JSON.parse(testo);
    if (typeof valore !== 'object' || valore === null) return {};
    return Object.fromEntries(
      Object.entries(valore).filter(([, firma]) => typeof firma === 'string'),
    );
  } catch {
    return {};
  }
}

function iscrivi(avvisa: () => void): () => void {
  window.addEventListener(EVENTO, avvisa);
  window.addEventListener('storage', avvisa);
  return () => {
    window.removeEventListener(EVENTO, avvisa);
    window.removeEventListener('storage', avvisa);
  };
}

/** Suggerimenti chiusi nell'azienda `tenantId` su questo dispositivo. */
export function useSuggerimentiChiusi(tenantId: string) {
  const testo = useSyncExternalStore(iscrivi, () => leggi(tenantId));
  const chiusi = useMemo(() => interpreta(testo), [testo]);
  const chiuso = useCallback((id: IdChiudibile, firma: string) => chiusi[id] === firma, [chiusi]);
  const chiudi = useCallback(
    (id: IdChiudibile, firma: string) => {
      const chiave = chiaveSuggerimenti(tenantId);
      const nuovo = JSON.stringify({ ...interpreta(leggi(tenantId)), [id]: firma });
      try {
        localStorage.setItem(chiave, nuovo);
      } catch {
        inMemoria.set(chiave, nuovo);
      }
      window.dispatchEvent(new Event(EVENTO));
    },
    [tenantId],
  );
  return { chiuso, chiudi };
}
