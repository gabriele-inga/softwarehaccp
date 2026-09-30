/** F-036: token del punto dal testo letto nel QR (URL `…/q/<token>` o token nudo). */
const TOKEN = /^[A-Za-z0-9]{16,100}$/;

export function tokenDaTesto(testo: string): string | null {
  const t = testo.trim();
  if (TOKEN.test(t)) return t;
  try {
    const url = new URL(t);
    const m = /^\/q\/([^/]+)\/?$/.exec(url.pathname);
    const token = m?.[1] ? decodeURIComponent(m[1]) : '';
    return TOKEN.test(token) ? token : null;
  } catch {
    return null;
  }
}
