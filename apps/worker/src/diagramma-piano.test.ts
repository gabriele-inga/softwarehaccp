/** F-096: diagramma delle fasi del PDF del piano, dallo snapshot (relazioni per nome). */
import { describe, expect, it } from 'vitest';
import { diagrammaDaSnapshot } from './export-piano.js';

const snapshot = {
  pianoId: '00000000-0000-4000-8000-000000000001',
  titolo: 'Piano',
  sedeId: null,
  numero: 1,
  sezioni: [],
  fasi: [
    { codice: 'F1', nome: 'Ricevimento', descrizione: null, precedenti: [], posizione: null },
    { codice: null, nome: 'Cottura', descrizione: null, precedenti: ['Ricevimento'] },
    {
      codice: null,
      nome: 'Servizio',
      descrizione: null,
      precedenti: ['Cottura'],
      posizione: { x: 600, y: 30 },
    },
  ],
  pericoli: [],
  puntiCritici: [
    {
      codice: 'CCP1',
      tipo: 'CCP',
      fase: 'Cottura',
      pericolo: null,
      limitiCritici: null,
      monitoraggio: null,
      azioniCorrettive: null,
      verifiche: null,
      responsabile: null,
    },
  ],
  diagrammaFileId: null,
};

describe('diagramma del piano', () => {
  it('nodi con codice ed evidenza CCP, posizioni salvate, frecce dai predecessori', () => {
    const d = diagrammaDaSnapshot(snapshot);
    expect(d?.nodi.map((n) => [n.etichetta, n.tipo])).toEqual([
      ['F1 · Ricevimento', null],
      ['Cottura', 'CCP'],
      ['Servizio', null],
    ]);
    expect(d?.nodi[2]).toMatchObject({ x: 600, y: 30 });
    expect(d?.archi).toHaveLength(2);
    expect(diagrammaDaSnapshot({ ...snapshot, fasi: [] })).toBeNull();
  });
});
