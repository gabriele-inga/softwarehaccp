import { describe, expect, it } from 'vitest';
import {
  pdfAnalisiIspezione,
  pdfProcedura,
  pdfRiesami,
  pdfStrumentiIspezione,
} from './autocontrollo-ispezione.js';
import { DISCLAIMER_EXPORT } from './disclaimer.js';

const int = { azienda: 'Trattoria' };
const adesso = new Date(0);

describe('PDF del sistema di autocontrollo per il pacchetto ispezione (F-252)', () => {
  it('procedura: sezioni in markdown con escape, versione e collegamenti', () => {
    const d = pdfProcedura(
      int,
      {
        titolo: 'Pulizia <b>',
        aziendale: true,
        versione: 2,
        approvataIl: '2026-09-10',
        approvataDa: 'Giulia',
        sezioni: [
          { titolo: 'Scopo', testo: 'Tenere **pulita** <script>x</script>' },
          { titolo: 'Verifica', testo: '' },
        ],
        sezioniPiano: ['Pulizia'],
        modelliRegistro: [],
        puntiControllo: ['Cella 1'],
      },
      adesso,
    );
    expect(d.html).toContain('<h1>Procedura — Pulizia &lt;b&gt;</h1>');
    expect(d.html).toContain('Versione 2 in vigore, approvata il 10/09/2026 da Giulia');
    expect(d.html).toContain('<strong>pulita</strong>');
    expect(d.html).not.toContain('<script>x');
    expect(d.html).toContain('<strong>Punti di controllo:</strong> Cella 1');
    expect(d.html).not.toContain('Registri:');
    expect(d.piede).toContain(DISCLAIMER_EXPORT);
  });

  it('strumenti, analisi e riesami: tabelle o «nessuno», senza giudizi di conformità', () => {
    const s = pdfStrumentiIspezione(
      int,
      {
        dal: '2026-10-01',
        al: '2026-10-31',
        strumenti: [],
        verifiche: [
          {
            strumento: 'Sonda',
            codice: 'T-01',
            unitaMisura: '°C',
            tipo: 'taratura',
            eseguitaIl: '2026-10-05',
            eseguitaDa: 'Lab',
            valoreRiferimento: 0,
            valoreLetto: 0.3,
            tolleranza: 0.5,
            esito: 'entro_tolleranza',
            note: null,
            certificati: ['Rapporto.pdf'],
          },
        ],
      },
      adesso,
    );
    expect(s.html).toContain('Nessuno strumento attivo.');
    expect(s.html).toContain('<td>0,3 °C</td>');
    expect(s.html).toContain('<td>± 0,5 °C</td>');
    expect(s.html).toContain('Entro tolleranza');
    expect(s.html).toContain('Periodo: dal 01/10/2026 al 31/10/2026.');

    const a = pdfAnalisiIspezione(
      int,
      { dal: '2026-10-01', al: '2026-10-31', voci: [], esiti: [] },
      adesso,
    );
    expect(a.html).toContain('Nessun esito registrato nel periodo.');

    const r = pdfRiesami(
      int,
      {
        piani: [
          {
            titolo: 'Piano HACCP',
            aziendale: true,
            riesami: [
              {
                eseguitoIl: '2026-09-20',
                esito: 'modifiche_necessarie',
                eseguitoDa: 'Marco',
                modifiche: 'Nuovo CCP',
                note: null,
                firmatoIl: '2026-09-20',
              },
            ],
          },
        ],
      },
      adesso,
    );
    expect(r.html).toContain('<h2>Piano HACCP (piano aziendale)</h2>');
    expect(r.html).toContain('Modifiche necessarie');
    for (const html of [s.html, a.html, r.html])
      expect(html.toLowerCase()).not.toMatch(/certificat|a norma|conforme|garantisc/);
  });
});
