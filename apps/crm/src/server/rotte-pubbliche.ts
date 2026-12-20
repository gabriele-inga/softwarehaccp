/**
 * F-343: le sole rotte raggiungibili senza sessione (S-01). Elenco fisso: ogni altra rotta,
 * presente o futura, risponde 401 senza una sessione valida. Non c'è una rotta di salute.
 * I file della pagina sono pubblici solo fuori da `/api` (lo controlla `ePubblica`).
 */
export const ROTTA_STATICI = '/*';

export const ROTTE_PUBBLICHE: readonly string[] = [
  'POST /api/accesso/password',
  'POST /api/accesso/codice',
  'POST /api/attivazione/verifica',
  'POST /api/attivazione/prepara',
  'POST /api/attivazione/completa',
  `GET ${ROTTA_STATICI}`,
  `HEAD ${ROTTA_STATICI}`,
];

const PUBBLICHE = new Set(ROTTE_PUBBLICHE);

export const eSottoApi = (percorso: string): boolean =>
  percorso === '/api' || percorso.startsWith('/api/');

/** `rotta` è il percorso dichiarato (non quello richiesto); `percorso` quello richiesto, senza `?`. */
export function ePubblica(metodo: string, rotta: string | undefined, percorso: string): boolean {
  if (!rotta || !PUBBLICHE.has(`${metodo} ${rotta}`)) return false;
  return rotta !== ROTTA_STATICI || !eSottoApi(percorso);
}

/** Richieste che la pagina fa da sola: non rinnovano l'inattività della sessione (C-1). */
export const ROTTE_AUTOMATICHE: readonly string[] = ['GET /api/sessione', 'HEAD /api/sessione'];
