import { describe, expect, it } from 'vitest';
import { COLONNE_CSV_FORNITORI, preparaFornitoreCsv } from './csv-fornitori.js';
import { analizzaCsvTabella, dataCsv, dataTesto, elencoCsv, siNoCsv } from './csv-tabella.js';
import { schemaDatiFornitore } from './fornitori.js';

describe('celle del CSV (F-280)', () => {
  it('sì/no, date ed elenchi', () => {
    expect(['Sì', 'si', 'S', 'x', '1'].map(siNoCsv)).toEqual([true, true, true, true, true]);
    expect(['No', 'n', '0', ''].map(siNoCsv)).toEqual([false, false, false, null]);
    expect(siNoCsv('forse')).toBeUndefined();
    expect(dataCsv('3/11/2026')).toBe('2026-11-03');
    expect(dataCsv('2026-11-03')).toBe('2026-11-03');
    expect(dataCsv('')).toBeNull();
    expect(dataCsv('31/02/2026')).toBeUndefined();
    expect(dataCsv('novembre')).toBeUndefined();
    expect(dataTesto('2026-11-03')).toBe('03/11/2026');
    expect(elencoCsv(' Latticini, Surgelati |  ; Carni ')).toEqual([
      'Latticini',
      'Surgelati',
      'Carni',
    ]);
  });

  it('fornitori: contatti raccolti, colonne assenti non toccate, errori con il titolo', () => {
    const analizza = (testo: string) =>
      analizzaCsvTabella(testo, {
        colonne: COLONNE_CSV_FORNITORI,
        obbligatori: ['ragioneSociale'],
        schema: schemaDatiFornitore,
        campoNome: 'ragioneSociale',
        prepara: preparaFornitoreCsv,
        chiavi: (d) => [d.ragioneSociale],
        esistente: () => false,
      });
    const [riga] = analizza(
      'Ragione sociale;Categorie;Telefono;Temperatura controllata;Acquisto occasionale\n' +
        'Latteria;Latticini, Formaggi;051 1;;\n',
    ).righe;
    expect(riga?.errori).toEqual([]);
    expect(riga?.dati).toMatchObject({
      categorie: ['Latticini', 'Formaggi'],
      contatti: { telefono: '051 1' },
      temperaturaControllata: null,
    });
    expect(riga?.dati?.acquistoOccasionale).toBeUndefined();
    expect(riga?.dati?.note).toBeUndefined();
    expect(analizza('Ragione sociale;Email\nX;no\n').righe[0]?.errori).toEqual([
      'Email: Email non valida',
    ]);
  });
});
