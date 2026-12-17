/** PDF dei registri (F-077): correzione accanto all'originale, segnalazioni, escape. */
import { describe, expect, it } from 'vitest';
import { pdfRegistri, type VersioneRegistro } from './index.js';

const versione = (o: Partial<VersioneRegistro>): VersioneRegistro => ({
  versione: 1,
  corrente: true,
  eseguitaIl: '2026-10-01T06:00:00.000Z',
  ricevutaIl: '2026-10-01T06:00:00.000Z',
  autore: 'Ahmed',
  esito: 'conforme',
  valori: [{ etichetta: 'Temperatura', valore: '3 °C', fuoriLimite: false }],
  azioneCorrettiva: null,
  note: null,
  tardiva: false,
  motivoRitardo: null,
  offline: false,
  motivoCorrezione: null,
  ...o,
});

describe('pdf dei registri', () => {
  it('versioni della catena insieme, la sostituita barrata, segnalazioni', () => {
    const d = pdfRegistri(
      { azienda: 'Trattoria' },
      {
        dal: '2026-10-01',
        al: '2026-10-02',
        registri: [
          {
            nome: 'Temperature',
            punti: [
              {
                nome: 'Frigo <carni>',
                locale: 'Cucina',
                controlli: [
                  [
                    versione({ corrente: false }),
                    versione({
                      versione: 2,
                      esito: 'non_conforme',
                      valori: [{ etichetta: 'Temperatura', valore: '9 °C', fuoriLimite: true }],
                      azioneCorrettiva: 'Spostato',
                      motivoCorrezione: 'Lettura sbagliata',
                      ricevutaIl: '2026-10-01T09:00:00.000Z',
                    }),
                  ],
                  [versione({ tardiva: true, motivoRitardo: 'Rete assente', offline: true })],
                  [versione({ esito: 'senza_limite' })],
                ],
              },
            ],
          },
        ],
      },
      new Date('2026-10-02T10:00:00Z'),
    );
    expect(d.intestazione).toContain('Registri dal 01/10/2026 al 02/10/2026');
    expect(d.html).toContain('Frigo &lt;carni&gt; · Cucina');
    expect(d.html).toContain('<tr class="sostituita">');
    expect(d.html).toContain('Versione 1 (sostituita)');
    expect(d.html).toContain('Versione 2 (in vigore)');
    expect(d.html).toContain('Correzione: Lettura sbagliata');
    expect(d.html).toContain('<strong>9 °C</strong> (fuori limite)');
    expect(d.html).toContain('Azione correttiva: Spostato');
    // Stesse diciture dell'app per l'esito (#193): mai «Conforme».
    expect(d.html).toContain('Nei limiti');
    expect(d.html).toContain('Fuori limite');
    expect(d.html).toContain('<td>Senza limite</td>');
    expect(d.html).not.toMatch(/conforme/i);
    expect(d.html).toContain('ricevuta 01/10/26, 11:00');
    expect(d.html).toContain('Inserita in ritardo: Rete assente');
    expect(d.html).toContain('Registrata senza connessione');
    // Un controllo senza correzioni non ha l'etichetta della versione.
    expect(d.html.match(/Versione \d/g)).toHaveLength(2);
  });

  it('periodo vuoto', () => {
    const d = pdfRegistri(
      { azienda: 'T' },
      { dal: '2026-10-01', al: '2026-10-01', registri: [] },
      new Date(),
    );
    expect(d.html).toContain('Nessuna registrazione nel periodo.');
  });
  it('F-173: sezione delle pulizie e sanificazioni per addetto, con escape e segnalazioni', () => {
    const d = pdfRegistri(
      { azienda: 'Trattoria' },
      {
        dal: '2026-10-01',
        al: '2026-10-02',
        registri: [],
        pulizie: [
          {
            addetto: 'Ahmed <K>',
            esecuzioni: [
              {
                eseguitaIl: '2026-10-01T18:00:00.000Z',
                attivita: 'sanificazione',
                superficie: 'Taglieri',
                locale: 'Cucina',
                tardiva: true,
                motivoRitardo: 'Rete assente',
                corretta: true,
              },
            ],
          },
        ],
      },
      new Date('2026-10-02T10:00:00Z'),
    );
    expect(d.html).toContain('Pulizie e sanificazioni per addetto');
    expect(d.html).toContain('<h3>Ahmed &lt;K&gt;</h3>');
    expect(d.html).toContain('Sanificazione');
    expect(d.html).toContain('Taglieri · Cucina');
    expect(d.html).toContain('Inserita in ritardo: Rete assente');
    expect(d.html).toContain('Corretta');
    // Senza pulizie la sezione non c'è.
    const vuoto = pdfRegistri(
      { azienda: 'T' },
      { dal: '2026-10-01', al: '2026-10-01', registri: [] },
      new Date(),
    );
    expect(vuoto.html).not.toContain('per addetto');
  });
});
