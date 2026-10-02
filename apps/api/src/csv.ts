/** CSV per i fogli di calcolo italiani: separatore `;`, BOM UTF-8 e righe CRLF. */

/** BOM UTF-8: i fogli di calcolo riconoscono la codifica degli accenti. */
const BOM = String.fromCharCode(0xfeff);

function cella(v: unknown): string {
  const t =
    v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[;"\n\r]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
}

export function csv(intestazione: readonly string[], righe: readonly (readonly unknown[])[]) {
  return `${BOM}${[intestazione.join(';'), ...righe.map((r) => r.map(cella).join(';'))].join('\r\n')}\r\n`;
}
