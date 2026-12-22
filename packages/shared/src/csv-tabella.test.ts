import { describe, expect, it } from 'vitest';
import { analizzaCsvTabella, modelloCsv } from './csv-tabella.js';
import {
  chiaviClienteCsv,
  COLONNE_CSV_CLIENTI_SPEDIZIONI,
  indiceClientiCsv,
  schemaDatiClienteSpedizioni,
} from './spedizioni.js';

const esistenti = [
  { ragioneSociale: 'Bar Centrale', partitaIva: '01234567890' },
  { ragioneSociale: 'Trattoria Sole', partitaIva: null },
];
const analizza = (testo: string) => {
  const trova = indiceClientiCsv(esistenti);
  return analizzaCsvTabella(testo, {
    colonne: COLONNE_CSV_CLIENTI_SPEDIZIONI,
    obbligatori: ['ragioneSociale'],
    schema: schemaDatiClienteSpedizioni,
    campoNome: 'ragioneSociale',
    chiavi: chiaviClienteCsv,
    esistente: (d) => trova(d) !== undefined,
  });
};

describe('analizzaCsvTabella (F-279)', () => {
  it('legge il file esportato: BOM, punto e virgola, colonne calcolate ignorate', () => {
    const testo =
      '\uFEFFRagione sociale;Partita IVA / codice fiscale;Città;Email;Spedizioni;Attivo\r\n' +
      'Nuovo Cliente;09876543210;Torino;a@b.example;7;sì\r\n' +
      '"Bar; Centrale";IT 0123-4567.890;;;0;no\r\n';
    const { errori, righe } = analizza(testo);
    expect(errori).toEqual([]);
    expect(righe.map((r) => [r.riga, r.nome, r.stato, r.errori])).toEqual([
      [2, 'Nuovo Cliente', 'nuova', []],
      [3, 'Bar; Centrale', 'nuova', []],
    ]);
    expect(righe[0]?.dati).toMatchObject({ citta: 'Torino', email: 'a@b.example' });
    expect(righe[0]?.dati).not.toHaveProperty('spedizioni');
    // Cella vuota = campo svuotato; colonna assente = campo non toccato.
    expect(righe[1]?.dati).toMatchObject({ citta: null });
    expect(righe[0]?.presenti).toEqual(['ragioneSociale', 'partitaIva', 'citta', 'email']);
  });

  it('F-405: l\u2019a capo dentro la cella del nome diventa uno spazio anche nei dati', () => {
    const { righe } = analizza('Ragione sociale;Città\r\n"Bar\r\nCentrale  Due ";Roma\r\n');
    expect(righe[0]?.nome).toBe('Bar Centrale Due');
    expect(righe[0]?.dati).toMatchObject({ ragioneSociale: 'Bar Centrale Due', citta: 'Roma' });
  });

  it('accetta la virgola e la tabulazione come separatore e le intestazioni in minuscolo', () => {
    expect(analizza('ragione sociale,città\nRossi srl,Roma\n').righe[0]?.dati).toMatchObject({
      ragioneSociale: 'Rossi srl',
      citta: 'Roma',
    });
    expect(analizza('RAGIONE SOCIALE\tCAP\nRossi srl\t00100\n').righe[0]?.dati).toMatchObject({
      cap: '00100',
    });
  });

  it('riconosce i clienti esistenti per partita IVA, poi per ragione sociale', () => {
    const { righe } = analizza(
      'Ragione sociale;Partita IVA / codice fiscale\n' +
        'Altro nome;0123 4567 890\n' + // stessa partita IVA
        'trattoria  SOLE;\n' + // stesso nome, senza partita IVA
        'Trattoria Sole;11111111111\n' + // completa la partita IVA mancante
        'Bar Centrale;22222222222\n', // stesso nome, altra partita IVA: cliente diverso
    );
    expect(righe.map((r) => r.stato)).toEqual(['esistente', 'esistente', 'esistente', 'nuova']);
  });

  it('segnala gli errori riga per riga e i doppioni nel file', () => {
    const { righe } = analizza(
      'Ragione sociale;Partita IVA / codice fiscale;Email;CAP\n' +
        ';999;;\n' +
        'Uno;;non-email;\n' +
        'Due;;;1234567890123\n' +
        'Tre;333;;\n' +
        'Tre bis;333;;\n' +
        '=SOMMA(A1);;;\n',
    );
    expect(righe.map((r) => r.errori)).toEqual([
      ['Ragione sociale: Campo obbligatorio'],
      ['Email: Email non valida'],
      ['CAP: testo troppo lungo (massimo 12)'],
      [],
      ['riga ripetuta nel file'],
      [],
    ]);
    expect(righe[1]?.dati).toBeNull();
  });

  it('rifiuta il file vuoto, senza colonna obbligatoria, non UTF-8 o troppo lungo', () => {
    expect(analizza('').errori).toEqual(['File vuoto']);
    expect(analizza('Città;CAP\nRoma;00100\n').errori).toEqual([
      'Manca la colonna «Ragione sociale»',
    ]);
    expect(analizza('Ragione sociale\nCaff\uFFFD\n').errori[0]).toMatch(/UTF-8/);
    expect(analizza(`Ragione sociale\n${'x\n'.repeat(5001)}`).errori).toEqual([
      'Troppe righe (massimo 5000)',
    ]);
  });

  it('il modello vuoto ha solo le colonne importabili', () => {
    const modello = modelloCsv(COLONNE_CSV_CLIENTI_SPEDIZIONI);
    expect(modello).toContain('Ragione sociale;Partita IVA / codice fiscale;');
    expect(modello).toContain(';Note');
    expect(modello).not.toContain('Spedizioni');
    expect(analizza(modello)).toEqual({ errori: [], righe: [] });
  });
});
