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

/**
 * F-401 (collaudo B-07): la sessione è scaduta mentre si usava il software. La pagina di accesso
 * lo dice e, se qualcosa è stato tenuto da parte (registrazione in coda, bozza di un modulo), lo
 * dice anche. Segni su questa scheda, letti una volta.
 */
const CHIAVE_SCADUTA = 'haccp.sessioneScaduta';
const CHIAVE_TENUTI = 'haccp.datiTenuti';

function segna(chiave: string): void {
  try {
    sessionStorage.setItem(chiave, '1');
  } catch {
    // archiviazione non disponibile: la pagina di accesso resta quella normale
  }
}

/** Un dato compilato è stato messo da parte (es. nella coda del dispositivo) per dopo l'accesso. */
export function segnaDatiTenuti(): void {
  segna(CHIAVE_TENUTI);
}

/** Sessione scaduta? E con dati tenuti da parte? */
export function leggiSessioneScaduta(): { datiTenuti: boolean } | null {
  try {
    if (sessionStorage.getItem(CHIAVE_SCADUTA) !== '1') return null;
    return { datiTenuti: sessionStorage.getItem(CHIAVE_TENUTI) === '1' };
  } catch {
    return null;
  }
}

/** Toglie i segni: l'avviso vale per una sola apertura della pagina di accesso. */
export function dimenticaSessioneScaduta(): void {
  try {
    sessionStorage.removeItem(CHIAVE_SCADUTA);
    sessionStorage.removeItem(CHIAVE_TENUTI);
  } catch {
    // archiviazione non disponibile: niente da togliere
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
  segna(CHIAVE_SCADUTA);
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
