import type { Cliente } from '@haccp/shared';
import { describe, expect, it } from 'vitest';
import { dividiPerGruppo, motiviCliente } from './motivi.js';

const adesso = new Date('2026-12-23T10:00:00Z');
const cliente = (ragioneSociale: string, extra: Partial<Cliente>): Cliente => ({
  tenantId: '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
  ragioneSociale,
  sedi: 1,
  punti: 3,
  puntiDaConfigurare: 0,
  ncAperte: 0,
  ncGravi: 0,
  mancati: 0,
  scadenze: 0,
  scadute: 0,
  valoriEsempio: 0,
  riesami: 0,
  daApprovare: 0,
  attesi: 0,
  ultimaRegistrazione: null,
  registrazioniFerme: false,
  ncGravePiuVecchia: null,
  ncPiuVecchia: null,
  scadutaPiuVecchia: null,
  stato: 'in_ordine',
  ...extra,
});

describe('motivi della prima pagina (F-434)', () => {
  it('ordine fisso, gruppo, da quanto tempo e «tocca a me»', () => {
    const m = motiviCliente(
      cliente('A', {
        ncAperte: 3,
        ncGravi: 1,
        ncGravePiuVecchia: '2026-12-14T09:00:00.000Z',
        ncPiuVecchia: '2026-12-22T09:00:00.000Z',
        scadenze: 2,
        scadute: 1,
        scadutaPiuVecchia: '2026-12-01',
        daApprovare: 1,
        valoriEsempio: 2,
      }),
      adesso,
    );
    expect(m.map((x) => [x.tipo, x.gruppo, x.count, x.giorni, x.toccaAMe])).toEqual([
      ['ncGravi', 'chiama', 1, 9, false],
      ['scadute', 'chiama', 1, 22, false],
      ['ncAperte', 'settimana', 2, 1, false],
      ['inArrivo', 'settimana', 1, null, false],
      ['daApprovare', 'settimana', 1, null, true],
      ['valoriEsempio', 'configura', 2, null, true],
    ]);
  });

  it('gruppi: prima i problemi più gravi, «in ordine» a parte, «tocca a me» filtra', () => {
    const clienti = [
      cliente('Zeta', {}),
      cliente('Ferma', { registrazioniFerme: true, ultimaRegistrazione: '2026-12-17T10:00:00Z' }),
      cliente('Grave', { ncAperte: 1, ncGravi: 1 }),
      cliente('Mancati', { mancati: 4 }),
      cliente('Nuova', { punti: 0 }),
      cliente('Approvare', { daApprovare: 2 }),
    ];
    const { gruppi, inOrdine } = dividiPerGruppo(clienti, { adesso });
    expect(gruppi.chiama.map((v) => v.cliente.ragioneSociale)).toEqual(['Grave', 'Ferma']);
    expect(gruppi.settimana.map((v) => v.cliente.ragioneSociale)).toEqual(['Mancati', 'Approvare']);
    expect(gruppi.configura.map((v) => v.cliente.ragioneSociale)).toEqual(['Nuova']);
    expect(inOrdine.map((c) => c.ragioneSociale)).toEqual(['Zeta']);

    const miei = dividiPerGruppo(clienti, { adesso, toccaAMe: true });
    expect(miei.gruppi.chiama).toEqual([]);
    expect(miei.gruppi.settimana.map((v) => v.cliente.ragioneSociale)).toEqual(['Approvare']);
    expect(miei.gruppi.configura.map((v) => v.cliente.ragioneSociale)).toEqual(['Nuova']);
    // Chi ha solo problemi del cliente non è «in ordine»: semplicemente non compare.
    expect(miei.inOrdine.map((c) => c.ragioneSociale)).toEqual(['Zeta']);
  });
});
