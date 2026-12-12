/** Funzioni del browser per le notifiche Web Push (F-094, corsia B), separate per i test. */

/** Chiave VAPID base64url → byte per `applicationServerKey`. */
export function base64urlInByte(testo: string): Uint8Array<ArrayBuffer> {
  const b64 = testo.replace(/-/g, '+').replace(/_/g, '/');
  const binario = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const byte = new Uint8Array(new ArrayBuffer(binario.length));
  for (let i = 0; i < binario.length; i++) byte[i] = binario.charCodeAt(i);
  return byte;
}

/** Etichetta breve del dispositivo (es. «Android · Chrome»), solo per riconoscerlo nell'elenco. */
export function descriviDispositivo(ua: string): string {
  const sistema = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Mac OS X|Macintosh/.test(ua)
            ? 'Mac'
            : /Linux/.test(ua)
              ? 'Linux'
              : null;
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /SamsungBrowser/.test(ua)
      ? 'Samsung Internet'
      : /OPR\//.test(ua)
        ? 'Opera'
        : /Firefox\/|FxiOS/.test(ua)
          ? 'Firefox'
          : /Chrome\/|CriOS/.test(ua)
            ? 'Chrome'
            : /Safari\//.test(ua)
              ? 'Safari'
              : null;
  return [sistema, browser].filter(Boolean).join(' · ');
}

export type SupportoPush =
  /** Il browser può ricevere push. */
  | 'si'
  /** iPhone/iPad: solo con l'app aggiunta alla schermata Home (iOS/iPadOS 16.4+). */
  | 'installa_ios'
  | 'no';

export function supportoPush(finestra: {
  navigator: Navigator;
  matchMedia?: (q: string) => { matches: boolean };
  PushManager?: unknown;
  Notification?: unknown;
}): SupportoPush {
  const nav = finestra.navigator;
  const ios =
    /iPhone|iPad|iPod/.test(nav.userAgent) ||
    (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1);
  const installata = finestra.matchMedia?.('(display-mode: standalone)').matches === true;
  const api =
    'serviceWorker' in nav &&
    finestra.PushManager !== undefined &&
    finestra.Notification !== undefined;
  if (ios && !installata) return 'installa_ios';
  return api ? 'si' : 'no';
}

/** Registrazione del service worker dell'app (assente in sviluppo e nella demo). */
export async function registrazioneServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}
