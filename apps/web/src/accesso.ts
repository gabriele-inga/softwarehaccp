/** Ritorno alla pagina di accesso quando la sessione manca o è scaduta (401 dall'API). */
import type { creaRouter } from './router.js';

export const PERCORSO_ACCESSO = '/accedi';
/** F-011: attivazione e gestione della verifica in due passaggi. */
export const PERCORSO_DUE_FATTORI = '/due-fattori';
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

/** Porta all'accesso ricordando la pagina corrente; non fa nulla se si è già lì. */
export function vaiAllAccesso(router: ReturnType<typeof creaRouter>): void {
  const { pathname, href } = router.state.location;
  if (pathname === PERCORSO_ACCESSO) return;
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
];
