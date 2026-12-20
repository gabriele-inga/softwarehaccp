import { useSyncExternalStore } from 'react';

/**
 * F-294: menu laterale compresso (solo icone) o aperto, su computer. La scelta è di questo
 * dispositivo: resta nel browser, come il tema (`tema.ts`), e vale per tutte le aziende.
 * Senza archiviazione (navigazione privata, test) vale per la sola pagina aperta.
 */
export const CHIAVE_MENU_COMPRESSO = 'haccp.menu-compresso';

let inMemoria = false;
const ascoltatori = new Set<() => void>();

export function leggiMenuCompresso(): boolean {
  try {
    return localStorage.getItem(CHIAVE_MENU_COMPRESSO) === '1';
  } catch {
    return inMemoria;
  }
}

export function salvaMenuCompresso(compresso: boolean): void {
  inMemoria = compresso;
  try {
    if (compresso) localStorage.setItem(CHIAVE_MENU_COMPRESSO, '1');
    else localStorage.removeItem(CHIAVE_MENU_COMPRESSO);
  } catch {
    // Senza archiviazione la scelta vale solo per questa pagina.
  }
  for (const avvisa of ascoltatori) avvisa();
}

function iscrivi(avvisa: () => void): () => void {
  ascoltatori.add(avvisa);
  // Un'altra scheda dello stesso browser ha cambiato la scelta.
  const daAltraScheda = (e: StorageEvent) => {
    if (e.key === CHIAVE_MENU_COMPRESSO || e.key === null) avvisa();
  };
  window.addEventListener('storage', daAltraScheda);
  return () => {
    ascoltatori.delete(avvisa);
    window.removeEventListener('storage', daAltraScheda);
  };
}

/** Se il menu laterale è compresso, aggiornato quando la scelta cambia. */
export function useMenuCompresso(): boolean {
  return useSyncExternalStore(iscrivi, leggiMenuCompresso, () => false);
}
