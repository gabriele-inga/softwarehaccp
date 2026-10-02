import { describe, expect, it } from 'vitest';
import { confrontaSnapshot, type SnapshotPiano } from './revisioni-piano.js';

const base: SnapshotPiano = {
  pianoId: '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
  titolo: 'Piano',
  sedeId: null,
  numero: 1,
  sezioni: [
    { chiave: 'attivita', titolo: 'Attività', contenuto: 'A', riferimenti: [] },
    { chiave: 'gruppo', titolo: 'Gruppo', contenuto: '', riferimenti: [] },
  ],
  fasi: [{ codice: null, nome: 'Cottura', descrizione: null, precedenti: [] }],
  pericoli: [],
  puntiCritici: [
    {
      codice: 'CCP1',
      tipo: 'CCP',
      fase: 'Cottura',
      pericolo: null,
      limitiCritici: 'x',
      monitoraggio: null,
      azioniCorrettive: null,
      verifiche: null,
      responsabile: null,
    },
  ],
  diagrammaFileId: null,
};

describe('confronto tra versioni del piano (F-064)', () => {
  it('voci aggiunte, modificate e rimosse per sezioni, fasi, pericoli e punti critici', () => {
    const dopo: SnapshotPiano = {
      ...base,
      numero: 2,
      sezioni: [
        { chiave: 'attivita', titolo: 'Attività', contenuto: 'B', riferimenti: [] },
        { chiave: 'allergeni', titolo: 'Allergeni', contenuto: '', riferimenti: [] },
      ],
      fasi: [
        ...base.fasi,
        { codice: null, nome: 'Servizio', descrizione: null, precedenti: ['Cottura'] },
      ],
      pericoli: [
        {
          fase: 'Cottura',
          categoria: 'biologico',
          descrizione: 'P',
          valutazione: {},
          significativo: false,
          misureControllo: null,
        },
      ],
      puntiCritici: [],
    };
    expect(confrontaSnapshot(base, dopo)).toEqual({
      sezioni: { aggiunte: ['Allergeni'], modificate: ['Attività'], rimosse: ['Gruppo'] },
      fasi: { aggiunte: ['Servizio'], modificate: [], rimosse: [] },
      pericoli: { aggiunte: ['Cottura: P'], modificate: [], rimosse: [] },
      puntiCritici: { aggiunte: [], modificate: [], rimosse: ['CCP1'] },
    });
    const nulla = confrontaSnapshot(base, { ...base, numero: 3 });
    expect(
      Object.values(nulla).every(
        (d) => d.aggiunte.length + d.modificate.length + d.rimosse.length === 0,
      ),
    ).toBe(true);
  });
});
