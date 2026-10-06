/**
 * F-082: header di sicurezza della PWA, da applicare dove si servono i file statici (`vite
 * preview` qui; il reverse proxy in produzione, docs/04). Nessuno script inline nella build:
 * `script-src 'self'` basta. Le immagini e i caricamenti diretti verso lo storage S3 richiedono
 * la sua origine pubblica in `img-src`/`connect-src`. Senza import: lo usa anche `vite.config.ts`.
 */
export function intestazioniSicurezzaWeb(o: {
  /** Origine pubblica dello storage S3 (URL firmati), se diversa dall'app. */
  origineStorage?: string | null | undefined;
  /** HSTS solo quando l'app è servita in HTTPS. */
  hsts?: boolean;
}): Record<string, string> {
  const storage = o.origineStorage ? ` ${new URL(o.origineStorage).origin}` : '';
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    // Stili inline di alcuni componenti (attributi `style`): nessun rischio di esecuzione.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${storage}`,
    `connect-src 'self'${storage}`,
    "font-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
  return {
    'content-security-policy': csp,
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'strict-origin-when-cross-origin',
    // Fotocamera per la scansione dei QR (F-036); il resto spento.
    'permissions-policy': 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()',
    'cross-origin-opener-policy': 'same-origin',
    ...(o.hsts ? { 'strict-transport-security': 'max-age=31536000; includeSubDomains' } : {}),
  };
}
