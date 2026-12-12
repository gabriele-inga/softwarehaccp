/**
 * F-314 (corsia B): regressione contro l'iniezione di HTML nei PDF di etichetta e matrice
 * allergeni. Ogni testo dell'utente arriva con un payload: nell'HTML stampato non deve mai
 * comparire un tag attivo. Il worker stampa comunque con JavaScript spento e senza rete.
 */
import { describe, expect, it } from 'vitest';
import { FORMATI_ETICHETTA_PDF, pdfEtichetta, pdfMatriceAllergeni } from './index.js';
import { svgCodice } from './etichetta.js';

const P = '<img src=x onerror=alert(1)><script>alert(2)</script>"\'&';
const ATTIVI = /<(img|script|iframe|svg onload|a |link|style>[^<]*@import)/i;

/** Tag dell'HTML tranne quelli del modello (nessun attributo evento, nessuno script). */
const tagUtente = (html: string) =>
  [...html.matchAll(/<(img|script|iframe|object|embed)\b/gi)].map((m) => m[0]);

describe('nessuna iniezione nei PDF della corsia B (F-314)', () => {
  it('etichetta: tutti i campi di testo, in ogni formato', () => {
    for (const formato of Object.keys(
      FORMATI_ETICHETTA_PDF,
    ) as (keyof typeof FORMATI_ETICHETTA_PDF)[]) {
      const html = pdfEtichetta(
        { azienda: P },
        {
          formato,
          denominazione: P,
          ingredienti: [
            { testo: P, evidenza: false },
            { testo: P, evidenza: true },
          ],
          contiene: P,
          prezzo: { perKg: P, totale: P },
          tracce: P,
          quantitaNetta: P,
          data: { dicitura: P, valore: P },
          lotto: P,
          conservazione: P,
          istruzioniUso: P,
          operatore: P,
          origine: P,
          nutrizione: { riferimento: P, righe: [{ nome: P, valore: P, diCui: true }] },
          codice: {
            tipo: 'digital_link',
            valore: 'https://id.gs1.org/01/09520123456788',
            testo: P,
          },
          mancanze: [P],
        },
        new Date(),
      ).html;
      expect(tagUtente(html), formato).toEqual([]);
      expect(html).not.toMatch(ATTIVI);
      expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    }
  });

  it('codice: dati rifiutati dal generatore non finiscono in chiaro nell’HTML', () => {
    // Valore non valido per l'EAN-13 con un payload: niente SVG, testo escapato.
    const html = pdfEtichetta(
      { azienda: 'C' },
      {
        denominazione: 'X',
        ingredienti: [],
        tracce: null,
        quantitaNetta: null,
        data: null,
        lotto: null,
        conservazione: null,
        istruzioniUso: null,
        operatore: null,
        origine: null,
        nutrizione: null,
        codice: { tipo: 'ean13', valore: P, testo: P },
        mancanze: [],
      },
      new Date(),
    ).html;
    expect(tagUtente(html)).toEqual([]);
    expect(html).toContain('Codice non generato:');
    // Lotto con i caratteri speciali ammessi dall'AI 10: il simbolo è solo grafica (path).
    const svg = svgCodice({
      tipo: 'gs1_128',
      valore: '(01)09520123456788(10)<&>"',
      testo: '',
    });
    expect(svg).not.toBeNull();
    expect(svg).not.toMatch(/<text|<&>|<script/);
  });

  it('matrice allergeni: nomi di ricette e allergeni', () => {
    const html = pdfMatriceAllergeni(
      { azienda: P },
      {
        allergeni: [{ codice: 'latte', nome: P }],
        righe: [{ nome: P, tipo: 'prodotto', contiene: ['latte'], tracce: [], completo: false }],
      },
      new Date(),
    ).html;
    expect(tagUtente(html)).toEqual([]);
    expect(html).not.toMatch(ATTIVI);
  });
});
