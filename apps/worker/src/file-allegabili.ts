/**
 * F-211: un file entra in un PDF o in uno ZIP generato dal worker solo se è caricato e
 * l'antivirus non l'ha segnalato come infetto (stessa regola dei download dell'api,
 * `verificaNonInfetto`).
 */
export function fileAllegabile(
  f: { stato: string; statoScansione: string } | null | undefined,
): f is { stato: 'caricato'; statoScansione: string } {
  return f?.stato === 'caricato' && f.statoScansione !== 'infetto';
}
