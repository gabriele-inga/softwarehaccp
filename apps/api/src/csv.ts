/** CSV per i fogli di calcolo italiani: separatore `;`, BOM UTF-8 e righe CRLF. */

/** BOM UTF-8: i fogli di calcolo riconoscono la codifica degli accenti. */
const BOM = String.fromCharCode(0xfeff);

/**
 * Difesa dalla «formula injection» (CSV injection): un testo che inizia con `=`, `+`, `-`, `@`,
 * tabulazione o ritorno a capo verrebbe eseguito come formula dal foglio di calcolo, quindi riceve
 * un apostrofo davanti. Solo i testi: i numeri (anche negativi) restano numeri.
 */
const INIZIO_FORMULA = /^[=+\-@\t\r\n]/;

/**
 * F-405 (GASTRO-04): i numeri con la virgola decimale, come nelle schede delle materie prime:
 * Excel in italiano legge «1.2» come data (1 febbraio) o come 12.
 */
const numero = (n: number) => String(n).replace('.', ',');

function cella(v: unknown): string {
  const t =
    v === null || v === undefined
      ? ''
      : typeof v === 'number'
        ? numero(v)
        : typeof v === 'object'
          ? JSON.stringify(v)
          : String(v);
  const sicuro = typeof v === 'string' && INIZIO_FORMULA.test(t) ? `'${t}` : t;
  return /[;"\n\r]/.test(sicuro) ? `"${sicuro.replaceAll('"', '""')}"` : sicuro;
}

export function csv(intestazione: readonly string[], righe: readonly (readonly unknown[])[]) {
  return `${BOM}${[intestazione.join(';'), ...righe.map((r) => r.map(cella).join(';'))].join('\r\n')}\r\n`;
}
