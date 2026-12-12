/** Ritorno alla pagina di accesso quando la sessione manca o è scaduta (401 dall'API). */
import type { creaRouter } from './router.js';

export const PERCORSO_ACCESSO = '/accedi';
/** F-017: prima azienda di chi non ne ha. */
export const PERCORSO_CREA_AZIENDA = '/crea-azienda';

/**
 * Percorso interno a cui tornare dopo l'accesso. Solo percorsi relativi alla stessa origine:
 * `//altro.sito` o `https://…` diventerebbero un open redirect.
 */
export function percorsoSicuro(valore: unknown): string | undefined {
  if (typeof valore !== 'string' || !valore.startsWith('/')) return undefined;
  if (valore.startsWith('//') || valore.startsWith('/\\')) return undefined;
  if (valore === PERCORSO_ACCESSO || valore.startsWith(`${PERCORSO_ACCESSO}?`)) return undefined;
  return valore;
}

/** F-022: tablet condiviso abbinato (ricordato su questo dispositivo): si torna a "Chi sei?". */
export const PERCORSO_DISPOSITIVO = '/dispositivo';
const CHIAVE_DISPOSITIVO = 'haccp.dispositivo';

export function eDispositivoCondiviso(): boolean {
  try {
    return localStorage.getItem(CHIAVE_DISPOSITIVO) === '1';
  } catch {
    return false;
  }
}

export function ricordaDispositivo(abbinato: boolean): void {
  try {
    if (abbinato) localStorage.setItem(CHIAVE_DISPOSITIVO, '1');
    else localStorage.removeItem(CHIAVE_DISPOSITIVO);
  } catch {
    // archiviazione non disponibile: dopo la sessione si torna all'accesso normale
  }
}

/** Porta all'accesso ricordando la pagina corrente; non fa nulla se si è già lì. */
export function vaiAllAccesso(router: ReturnType<typeof creaRouter>): void {
  const { pathname, href } = router.state.location;
  if (pathname === PERCORSO_ACCESSO || pathname === PERCORSO_DISPOSITIVO) return;
  // F-172: la vista dell'organo di controllo non usa la sessione.
  if (pathname === '/ispettore') return;
  if (eDispositivoCondiviso()) {
    void router.navigate({ to: PERCORSO_DISPOSITIVO });
    return;
  }
  void router.navigate({ to: PERCORSO_ACCESSO, search: { ritorno: percorsoSicuro(href) } });
}

/** Pagine di accesso e dei link ricevuti via email: aperte senza sessione, fuori dagli avvisi. */
export const PERCORSI_ACCESSO: readonly string[] = [
  PERCORSO_ACCESSO,
  '/registrati',
  '/recupero-password',
  '/nuova-password',
  '/verifica-email',
  '/invito',
  '/disiscrizione-digest',
  PERCORSO_DISPOSITIVO,
  // F-083: pagine informative pubbliche.
  '/privacy',
  '/termini',
  // F-172: vista senza account dell'organo di controllo.
  '/ispettore',
  // F-309 (corsia B): pagina pubblica dell'etichetta (e-label).
  '/e',
];
