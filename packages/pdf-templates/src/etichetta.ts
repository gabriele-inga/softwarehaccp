/**
 * PDF dell'etichetta UE di prodotto (F-304, corsia B), formato completo: etichetta A6
 * (105 × 148 mm, bordo tratteggiato da ritagliare) su foglio A4, con le note di controllo fuori
 * dall'area dell'etichetta. Caratteri a 8 pt: altezza della x sopra 1,2 mm (art. 13 par. 2
 * Reg. UE 1169/2011). Calcolo automatico da verificare: mai «conforme».
 * Fonte: docs/ricerche/F-304-etichetta-ue.md
 */
import { documentoPdf, escapa, type Intestazione } from './documento.js';

export interface DatiEtichettaPdf {
  denominazione: string;
  ingredienti: { testo: string; evidenza: boolean }[];
  tracce: string | null;
  quantitaNetta: string | null;
  data: { dicitura: string; valore: string } | null;
  lotto: string | null;
  conservazione: string | null;
  istruzioniUso: string | null;
  operatore: string | null;
  origine: string | null;
  nutrizione: {
    riferimento: string;
    righe: { nome: string; valore: string; diCui: boolean }[];
  } | null;
  /** Indicazioni mancanti, già in italiano, da elencare fuori dall'etichetta. */
  mancanze: string[];
}

const riga = (etichetta: string | null, valore: string | null) =>
  valore
    ? `<p>${etichetta ? `<span class="voce">${escapa(etichetta)}</span> ` : ''}${escapa(valore)}</p>`
    : '';

export function pdfEtichetta(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiEtichettaPdf,
  generatoIl: Date,
) {
  const titolo = `Etichetta – ${d.denominazione}`;
  const ingredienti = d.ingredienti
    .map((s) => (s.evidenza ? `<strong>${escapa(s.testo)}</strong>` : escapa(s.testo)))
    .join('');
  const nutrizione = d.nutrizione
    ? `<table class="nutr"><thead><tr><th>Dichiarazione nutrizionale</th><th>per ${escapa(d.nutrizione.riferimento)}</th></tr></thead><tbody>${d.nutrizione.righe
        .map(
          (r) =>
            `<tr><td${r.diCui ? ' class="dicui"' : ''}>${r.diCui ? 'di cui ' : ''}${escapa(r.nome)}</td><td>${escapa(r.valore)}</td></tr>`,
        )
        .join('')}</tbody></table>`
    : '';
  const data = d.data
    ? `<p><span class="voce">${escapa(d.data.dicitura)}</span> ${escapa(d.data.valore)}</p>`
    : '';
  const mancanze =
    d.mancanze.length > 0
      ? `<p><strong>Da completare prima dell’uso:</strong> ${d.mancanze.map(escapa).join('; ')}.</p>`
      : '';
  const corpo = `<style>
  .etichetta { width: 105mm; min-height: 148mm; box-sizing: border-box; border: 0.3mm dashed #5c574f; padding: 4mm; font-family: Arial, sans-serif; font-size: 8pt; line-height: 1.25; color: #000; }
  .etichetta h1 { font-size: 13pt; margin: 0 0 2mm; }
  .etichetta p { margin: 0 0 1.5mm; }
  .etichetta .voce { font-weight: bold; }
  .etichetta table.nutr { width: 100%; border-collapse: collapse; margin: 1.5mm 0; font-size: 8pt; }
  .etichetta table.nutr th, .etichetta table.nutr td { border: 0.2mm solid #000; padding: 0.6mm 1mm; text-align: left; }
  .etichetta table.nutr td.dicui { padding-left: 4mm; }
  .controllo { margin-top: 6mm; font-size: 8pt; color: #5c574f; }
</style>
<div class="etichetta">
<h1>${escapa(d.denominazione)}</h1>
<p><span class="voce">Ingredienti:</span> ${ingredienti}.</p>
${riga(null, d.tracce)}
${nutrizione}
${riga(null, d.quantitaNetta)}
${data}
${riga(null, d.conservazione)}
${riga(null, d.istruzioniUso)}
${riga(null, d.lotto)}
${riga('Origine:', d.origine)}
${riga(null, d.operatore)}
</div>
<div class="controllo">
<p>Calcolo automatico, da verificare: elenco degli ingredienti in ordine di peso dalla ricetta, allergeni dalle schede delle materie prime, valori nutrizionali calcolati e arrotondati. La responsabilità delle informazioni resta dell’operatore del settore alimentare.</p>
${mancanze}
</div>`;
  return documentoPdf({ intestazione: { ...intestazione, titolo }, corpo, dati: d, generatoIl });
}
