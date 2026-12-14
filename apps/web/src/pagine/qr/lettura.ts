/**
 * F-036: token del punto dal testo letto nel QR: URL `…/qr/<token>` (F-170), quello delle
 * etichette già stampate `…/q/<token>` o il token nudo.
 */
const TOKEN = /^[A-Za-z0-9]{16,100}$/;

export function tokenDaTesto(testo: string): string | null {
  const t = testo.trim();
  if (TOKEN.test(t)) return t;
  try {
    const url = new URL(t);
    const m = /^\/qr?\/([^/]+)\/?$/.exec(url.pathname);
    const token = m?.[1] ? decodeURIComponent(m[1]) : '';
    return TOKEN.test(token) ? token : null;
  } catch {
    return null;
  }
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const PERCORSO_LOTTO = new RegExp(`^/t/(${UUID})/lotti/(${UUID})/(${UUID})/?$`, 'i');

/**
 * F-242: QR dell'etichetta del lotto di materia prima (`…/t/<azienda>/lotti/<sede>/<lotto>`).
 * Solo il percorso interno: i dati li mostra l'api a chi ha accesso.
 */
export function lottoDaTesto(
  testo: string,
): { tenantId: string; sedeId: string; lottoId: string } | null {
  try {
    const m = PERCORSO_LOTTO.exec(new URL(testo.trim()).pathname);
    if (!m?.[1] || !m[2] || !m[3]) return null;
    return { tenantId: m[1], sedeId: m[2], lottoId: m[3] };
  } catch {
    return null;
  }
}
