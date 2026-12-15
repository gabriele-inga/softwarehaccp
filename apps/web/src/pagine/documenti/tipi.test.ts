/** F-263: conti per tipo, icona dalle parole del nome, filtri dell'elenco e stato nell'URL. */
import type { Documento } from '@haccp/shared';
import { describe, expect, it } from 'vitest';
import { conFiltri, ricercaDocumenti, TIPO_TUTTI } from './ricerca.js';
import {
  aspettoTipo,
  ASPETTO_TUTTI,
  contaPerTipo,
  filtraDocumenti,
  schedeTipi,
  ultimiCaricati,
} from './tipi.js';

const C1 = 'c10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const C2 = 'c20c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const C3 = 'c30c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const S = '5a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';

let n = 0;
function doc(
  titolo: string,
  categoria: { id: string; nome: string },
  altro: Partial<Documento> & { caricataIl?: string | null } = {},
): Documento {
  n += 1;
  const { caricataIl = '2026-09-30T10:00:00.000Z', ...resto } = altro;
  return {
    id: `d${String(n).padStart(7, '0')}-4b5a-4c6d-8e7f-9a0b1c2d3e4f`,
    sedeId: null,
    categoria,
    titolo,
    descrizione: null,
    scadenza: null,
    statoScadenza: 'nessuna',
    stato: 'attivo',
    versioneCorrente:
      caricataIl === null
        ? null
        : {
            id: 'e10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
            numero: 1,
            fileId: 'f10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
            nomeFile: 'file.pdf',
            note: null,
            caricataDa: { id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f', nome: 'Marco' },
            caricataIl,
            stato: 'approvata',
            corrente: true,
            approvataDa: null,
            approvataIl: null,
            notaRifiuto: null,
            firmaId: null,
          },
    modificabile: true,
    ...resto,
  };
}

const contratti = { id: C1, nome: 'Contratti' };
const procedure = { id: C2, nome: 'Procedure' };
const documenti = [
  doc('Contratto disinfestazione', contratti, {
    scadenza: '2026-10-10',
    statoScadenza: 'in_scadenza',
    caricataIl: '2026-09-01T10:00:00.000Z',
  }),
  doc('Contratto analisi acqua', contratti, {
    scadenza: '2026-09-01',
    statoScadenza: 'scaduto',
    caricataIl: '2026-09-03T10:00:00.000+02:00',
  }),
  doc('Contratto frigoriferi', contratti, {
    sedeId: S,
    scadenza: '2027-09-01',
    statoScadenza: 'valido',
    caricataIl: '2026-09-02T10:00:00.000Z',
  }),
  doc('Pulizia del banco: più passaggi', procedure, { sedeId: S, caricataIl: null }),
];

describe('conti per tipo', () => {
  it('conta documenti, scaduti e in scadenza in tutto e per categoria', () => {
    const { tutti, perTipo } = contaPerTipo(documenti);
    expect(tutti).toEqual({ totale: 4, scaduti: 1, inScadenza: 1 });
    expect(perTipo.get(C1)).toEqual({ totale: 3, scaduti: 1, inScadenza: 1 });
    expect(perTipo.get(C2)).toEqual({ totale: 1, scaduti: 0, inScadenza: 0 });
    expect(contaPerTipo([]).tutti).toEqual({ totale: 0, scaduti: 0, inScadenza: 0 });
  });

  it('una card per categoria attiva, per quelle disattivate con documenti e per quelle fuori elenco', () => {
    const schede = schedeTipi(
      [
        { id: C3, nome: 'Analisi', attiva: true },
        { id: C1, nome: 'Contratti', attiva: false },
        { id: 'c40c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f', nome: 'Vecchie carte', attiva: false },
      ],
      documenti,
    );
    // Ordine dell'elenco delle categorie; in coda quella che esiste solo nei documenti.
    expect(schede.map((s) => [s.nome, s.conteggio.totale])).toEqual([
      ['Analisi', 0],
      ['Contratti', 3],
      ['Procedure', 1],
    ]);
  });
});

describe('icona dalle parole del nome', () => {
  it.each([
    ['Manuale HACCP', 'haccp'],
    ['Manuale e piani di autocontrollo', 'manuale'],
    ['Piani di autocontrollo', 'piano'],
    ['Procedure', 'procedura'],
    ['Contratti e servizi', 'contratto'],
    ['Analisi di laboratorio', 'analisi'],
    ['Formazione del personale', 'formazione'],
    ['Attestati e idoneità', 'attestato'],
    ['Certificati dei materiali', 'attestato'],
    ['SCIA e notifica sanitaria', 'autorizzazione'],
    ['Autorizzazioni', 'autorizzazione'],
    ['Visura camerale', 'visura'],
    ['Schede tecniche', 'scheda'],
    ['Schede tecniche fornitori (demo)', 'fornitori'],
    ['Manutenzione degli impianti', 'manutenzione'],
    ['Disinfestazione', 'pulizia'],
    ['Verbali di ispezione', 'verbale'],
  ])('%s ⇒ %s', (nome, atteso) => {
    expect(aspettoTipo(nome).id).toBe(atteso);
  });

  it('un nome non riconosciuto ha l’icona generica, diversa da quella di «Tutti i documenti»', () => {
    const generico = aspettoTipo('Varie');
    expect(generico.id).toBe('generico');
    expect(aspettoTipo('').id).toBe('generico');
    // «Pianoforte» non è un piano: le parole intere restano intere.
    expect(aspettoTipo('Pianoforte').id).toBe('generico');
    expect(generico.Icona).not.toBe(ASPETTO_TUTTI.Icona);
    // I riquadri dei tipi non usano i colori delle scadenze e delle non conformità.
    for (const nome of ['Varie', 'Contratti', 'Manuale HACCP', 'Analisi'])
      expect(['azzurro', 'acciaio']).toContain(aspettoTipo(nome).colore);
  });
});

describe('filtri dell’elenco', () => {
  const titoli = (f: Parameters<typeof filtraDocumenti>[1]) =>
    filtraDocumenti(documenti, f).map((d) => d.titolo);

  it('per tipo, titolo, scadenza e ambito', () => {
    expect(titoli({})).toHaveLength(4);
    expect(titoli({ tipo: TIPO_TUTTI })).toHaveLength(4);
    expect(titoli({ tipo: C2 })).toEqual(['Pulizia del banco: più passaggi']);
    expect(titoli({ tipo: C1, scadenza: 'scaduto' })).toEqual(['Contratto analisi acqua']);
    expect(titoli({ tipo: C1, aziendali: true })).toEqual([
      'Contratto disinfestazione',
      'Contratto analisi acqua',
    ]);
    expect(titoli({ tipo: C3 })).toEqual([]);
  });

  it('il titolo si cerca senza badare a maiuscole e accenti', () => {
    expect(titoli({ q: 'FRIGO' })).toEqual(['Contratto frigoriferi']);
    expect(titoli({ q: 'piu passaggi' })).toEqual(['Pulizia del banco: più passaggi']);
    expect(titoli({ q: '  ' })).toHaveLength(4);
    expect(titoli({ q: 'zzz' })).toEqual([]);
  });

  it('ultimi caricati: per istante della versione in vigore, senza chi è in approvazione', () => {
    // Si confrontano gli istanti, non i testi: le 10:00 del 3 a Roma (+02:00) sono le 08:00 UTC.
    expect(ultimiCaricati(documenti, 5).map((d) => d.titolo)).toEqual([
      'Contratto analisi acqua',
      'Contratto frigoriferi',
      'Contratto disinfestazione',
    ]);
    expect(ultimiCaricati(documenti, 1)).toHaveLength(1);
    // L'elenco di partenza non viene riordinato.
    expect(documenti[0]?.titolo).toBe('Contratto disinfestazione');
  });
});

describe('stato nell’URL', () => {
  it('tiene solo i valori riconosciuti', () => {
    expect(ricercaDocumenti({})).toEqual({});
    expect(ricercaDocumenti({ tipo: 'tutti' })).toEqual({ tipo: 'tutti' });
    expect(ricercaDocumenti({ tipo: C1, q: ' acqua ', scadenza: 'scaduto' })).toEqual({
      tipo: C1,
      q: 'acqua',
      scadenza: 'scaduto',
    });
    expect(ricercaDocumenti({ tipo: 'altro', scadenza: 'nessuna', aziendali: 'no' })).toEqual({});
    expect(ricercaDocumenti({ tipo: 12, q: { a: 1 } })).toEqual({});
    expect(ricercaDocumenti({ tipo: C1, aziendali: true })).toEqual({ tipo: C1, aziendali: true });
    expect(ricercaDocumenti({ tipo: C1, aziendali: 'true' })).toEqual({
      tipo: C1,
      aziendali: true,
    });
  });

  it('un filtro senza tipo apre l’elenco di tutti; il numero cercato resta un testo', () => {
    expect(ricercaDocumenti({ scadenza: 'in_scadenza' })).toEqual({
      tipo: 'tutti',
      scadenza: 'in_scadenza',
    });
    expect(ricercaDocumenti({ q: 2026 })).toEqual({ tipo: 'tutti', q: '2026' });
    expect(ricercaDocumenti({ tipo: 'tutti', q: 'x'.repeat(150) }).q).toHaveLength(100);
  });

  it('un cambio dei filtri tiene il tipo e toglie i valori vuoti', () => {
    const prima = { tipo: C1, q: 'acqua', scadenza: 'scaduto' as const };
    expect(conFiltri(prima, { q: ' ' })).toEqual({ tipo: C1, scadenza: 'scaduto' });
    expect(conFiltri(prima, { scadenza: '' })).toEqual({ tipo: C1, q: 'acqua' });
    expect(conFiltri(prima, { aziendali: true })).toEqual({ ...prima, aziendali: true });
    expect(conFiltri({ ...prima, aziendali: true }, { aziendali: false })).toEqual(prima);
    expect(conFiltri(prima, { tipo: C2 })).toEqual({ ...prima, tipo: C2 });
    expect(conFiltri({}, { q: 'manuale' })).toEqual({ tipo: 'tutti', q: 'manuale' });
  });
});
