/**
 * F-247: tema chiaro o scuro. La scelta è di questo dispositivo (come la sede corrente): `sistema`
 * segue l'impostazione del telefono o del computer e cambia con essa. Il tema si applica con
 * `data-tema` sulla radice; i colori sono i token di `packages/ui/src/tema.css`.
 * `public/tema.js` applica la stessa logica prima del primo disegno.
 */
import { useSyncExternalStore } from 'react';

export const PREFERENZE_TEMA = ['sistema', 'chiaro', 'scuro'] as const;
export type PreferenzaTema = (typeof PREFERENZE_TEMA)[number];
export type Tema = 'chiaro' | 'scuro';

export const CHIAVE_TEMA = 'haccp.tema';
const EVENTO = 'haccp:tema';
const QUERY_SCURO = '(prefers-color-scheme: dark)';

export function leggiPreferenza(): PreferenzaTema {
  try {
    const v = localStorage.getItem(CHIAVE_TEMA);
    return v === 'chiaro' || v === 'scuro' ? v : 'sistema';
  } catch {
    return 'sistema';
  }
}

function sistemaScuro(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(QUERY_SCURO).matches;
}

/** Tema effettivo per una preferenza. */
export function temaDi(preferenza: PreferenzaTema): Tema {
  if (preferenza === 'sistema') return sistemaScuro() ? 'scuro' : 'chiaro';
  return preferenza;
}

export function applicaTema(): void {
  document.documentElement.setAttribute('data-tema', temaDi(leggiPreferenza()));
}

export function scegliTema(preferenza: PreferenzaTema): void {
  try {
    if (preferenza === 'sistema') localStorage.removeItem(CHIAVE_TEMA);
    else localStorage.setItem(CHIAVE_TEMA, preferenza);
  } catch {
    // archiviazione non disponibile: la scelta vale finché la pagina resta aperta
  }
  document.documentElement.setAttribute('data-tema', temaDi(preferenza));
  window.dispatchEvent(new Event(EVENTO));
}

/**
 * Applica il tema e lo mantiene: cambio dell'impostazione di sistema (con `sistema`) e scelta
 * fatta in un'altra scheda. Restituisce la funzione per smettere.
 */
export function avviaTema(): () => void {
  applicaTema();
  const media = typeof window.matchMedia === 'function' ? window.matchMedia(QUERY_SCURO) : null;
  const suCambio = () => applicaTema();
  const suArchivio = (e: StorageEvent) => {
    if (e.key === CHIAVE_TEMA || e.key === null) {
      applicaTema();
      window.dispatchEvent(new Event(EVENTO));
    }
  };
  media?.addEventListener('change', suCambio);
  window.addEventListener('storage', suArchivio);
  return () => {
    media?.removeEventListener('change', suCambio);
    window.removeEventListener('storage', suArchivio);
  };
}

function iscrivi(avvisa: () => void): () => void {
  window.addEventListener(EVENTO, avvisa);
  return () => window.removeEventListener(EVENTO, avvisa);
}

/** Preferenza corrente, aggiornata quando cambia. */
export function usePreferenzaTema(): PreferenzaTema {
  return useSyncExternalStore(iscrivi, leggiPreferenza);
}
