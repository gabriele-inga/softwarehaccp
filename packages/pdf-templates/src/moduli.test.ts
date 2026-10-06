/** Moduli vuoti e compilati (F-165/F-166) e foglio vuoto di un registro. */
import { describe, expect, it } from 'vitest';
import { pdfModulo, pdfRegistroVuoto, type DatiModuloPdf } from './index.js';

const modello: Omit<DatiModuloPdf, 'valori'> = {
  titolo: 'Scheda <tecnica>',
  descrizione: 'Struttura di esempio.',
  sezioni: [
    {
      titolo: 'Prodotto',
      testo: 'Primo paragrafo.\n\nSecondo paragrafo.',
      campi: [
        { id: 'nome', etichetta: 'Denominazione', tipo: 'testo', obbligatorio: true },
        { id: 'sds', etichetta: 'Scheda di sicurezza', tipo: 'si_no', obbligatorio: false },
        {
          id: 'tipo',
          etichetta: 'Tipo',
          tipo: 'scelta',
          obbligatorio: false,
          opzioni: ['Detergente', 'Sanificante'],
        },
        {
          id: 'righe',
          etichetta: 'Fornitori',
          tipo: 'tabella',
          obbligatorio: false,
          colonne: ['Nome', 'Contatti'],
        },
        { id: 'data', etichetta: 'Data', tipo: 'data', obbligatorio: false },
      ],
    },
  ],
};

describe('moduli in PDF', () => {
  it('vuoto: spazi da compilare, caselle, tabella con righe vuote, firma', () => {
    const d = pdfModulo({ azienda: 'Trattoria' }, { ...modello, valori: null }, new Date());
    expect(d.html).toContain('Scheda &lt;tecnica&gt;');
    expect(d.html).toContain('Denominazione *');
    expect(d.html).toContain('☐ Detergente');
    expect(d.html).toContain('<p>Primo paragrafo.</p>');
    expect(d.html.match(/<td class="vuota"><\/td><td class="vuota"><\/td><\/tr>/g)?.length).toBe(8);
    expect(d.html).toContain('Firma');
  });

  it('compilato: valori, sì/no, data italiana, righe della tabella', () => {
    const d = pdfModulo(
      { azienda: 'Trattoria' },
      {
        ...modello,
        valori: {
          nome: 'Ragù <casa>',
          sds: true,
          tipo: 'Sanificante',
          righe: [['Latteria', '0123']],
          data: '2026-10-06',
        },
        compilatoDa: 'Anna Rossi',
        compilatoIl: '2026-10-06T10:00:00.000Z',
      },
      new Date(),
    );
    expect(d.html).toContain('Ragù &lt;casa&gt;');
    expect(d.html).toContain('<div class="valore">Sì</div>');
    expect(d.html).toContain('06/10/2026');
    expect(d.html).toContain('<td>Latteria</td><td>0123</td>');
    expect(d.html).toContain('Compilato da Anna Rossi il 06/10/2026.');
    expect(d.html).not.toContain('☐');
  });

  it('foglio vuoto di un registro: orizzontale, colonne dei campi e righe richieste', () => {
    const d = pdfRegistroVuoto(
      { azienda: 'Trattoria' },
      {
        nome: 'Temperature',
        destinazione: 'Frigo 1 · Cucina',
        campi: [
          { etichetta: 'Temperatura', tipo: 'numero', unita: '°C' },
          { etichetta: 'Porta chiusa', tipo: 'si_no' },
          { etichetta: 'Foto', tipo: 'foto' },
        ],
        righe: 20,
      },
      new Date(),
    );
    expect(d.html).toContain('size: A4 landscape');
    expect(d.html).toContain('Temperatura<br><span class="nota">°C</span>');
    expect(d.html).toContain('Sì / No');
    expect(d.html).not.toContain('>Foto<');
    expect(d.html.match(/<tr>(<td class="vuota"><\/td>){5}<\/tr>/g)?.length).toBe(20);
  });
});
