/**
 * F-343: intestazioni di sicurezza su tutte le risposte: dati, pagina, file statici, errori
 * (docs/12-crm.md §6.7, S-27, S-29). Nessuna origine esterna, niente `unsafe-inline` né
 * `unsafe-eval`, nessuna intestazione `access-control-*`: il CRM non ha CORS.
 */
const CSP_BASE = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
/** Per la pagina e i suoi file: in più script, stili, immagini, caratteri e chiamate, solo propri. */
export const CSP_PAGINA = `${CSP_BASE}; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'`;
export const CSP_DATI = CSP_BASE;

const TUTTO_SPENTO = [
  'accelerometer',
  'autoplay',
  'camera',
  'display-capture',
  'encrypted-media',
  'fullscreen',
  'geolocation',
  'gyroscope',
  'magnetometer',
  'microphone',
  'midi',
  'payment',
  'picture-in-picture',
  'publickey-credentials-get',
  'screen-wake-lock',
  'usb',
  'xr-spatial-tracking',
]
  .map((f) => `${f}=()`)
  .join(', ');

export function intestazioniSicurezza(o: {
  https: boolean;
  pagina: boolean;
}): Record<string, string> {
  return {
    'content-security-policy': o.pagina ? CSP_PAGINA : CSP_DATI,
    'x-frame-options': 'DENY',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'x-robots-tag': 'noindex, nofollow',
    'permissions-policy': TUTTO_SPENTO,
    'cross-origin-opener-policy': 'same-origin',
    'cross-origin-resource-policy': 'same-origin',
    'cache-control': 'no-store',
    // Su HTTP locale (tunnel) non avrebbe effetto: si manda solo con origine HTTPS.
    ...(o.https ? { 'strict-transport-security': 'max-age=31536000; includeSubDomains' } : {}),
  };
}
