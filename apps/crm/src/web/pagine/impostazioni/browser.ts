/**
 * Il servizio manda l'intestazione `User-Agent` così com'è (al massimo 200 caratteri): qui se ne
 * ricava una descrizione corta, «Chrome su Windows». Serve solo a riconoscere i propri
 * dispositivi, non a fidarsi: l'intestazione la scrive il browser e si può falsificare.
 */
import { it } from '../../i18n/it.js';

/** Nome del browser: l'ordine conta (Edge e Opera dicono anche «Chrome», Chrome dice «Safari»). */
const BROWSER: readonly (readonly [RegExp, string])[] = [
  [/\bEdg(e|A|iOS)?\//, 'Edge'],
  [/\b(OPR|Opera)\//, 'Opera'],
  [/\bSamsungBrowser\//, 'Samsung Internet'],
  [/\b(Firefox|FxiOS)\//, 'Firefox'],
  [/\b(HeadlessChrome|Chrome|CriOS|Chromium)\//, 'Chrome'],
  [/\bVersion\/[\d.]+.*\bSafari\//, 'Safari'],
];

/** Sistema: prima i telefoni, perché iPhone dice «Mac OS X» e Android dice «Linux». */
const SISTEMA: readonly (readonly [RegExp, string])[] = [
  [/\b(iPhone|iPad|iPod)\b/, 'iOS'],
  [/\bAndroid\b/, 'Android'],
  [/\bWindows\b/, 'Windows'],
  [/\bCrOS\b/, 'ChromeOS'],
  [/\b(Macintosh|Mac OS X)\b/, 'macOS'],
  [/\bLinux\b/, 'Linux'],
];

const trova = (elenco: typeof BROWSER, testo: string) =>
  elenco.find(([regola]) => regola.test(testo))?.[1];

/** «Chrome su Windows», solo uno dei due, oppure «Browser non riconosciuto». */
export function descriviBrowser(userAgent: string | null): string {
  if (userAgent === null) return it.impostazioni.sessioni.browserSconosciuto;
  const browser = trova(BROWSER, userAgent);
  const sistema = trova(SISTEMA, userAgent);
  if (browser && sistema) return it.impostazioni.sessioni.browserSu(browser, sistema);
  return browser ?? sistema ?? it.impostazioni.sessioni.browserSconosciuto;
}
