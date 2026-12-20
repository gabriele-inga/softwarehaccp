import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  indirizzoCrm,
  offsetPorte,
  porteCrmDemo,
  porteCrmE2e,
  porteDemo,
  porteE2e,
} from './porte.js';

test('senza offset restano le porte e le cartelle di sempre', () => {
  assert.equal(offsetPorte({}), 0);
  assert.deepEqual(porteDemo(0), { api: 3000, web: 5173, cartella: '.demo' });
  assert.deepEqual(porteE2e(0), { api: 3100, web: 5174, pronto: 5175, cartellaStato: '.stato' });
});

test("l'offset sposta porte e cartelle", () => {
  assert.equal(offsetPorte({ HACCP_OFFSET_PORTE: '20' }), 20);
  assert.deepEqual(porteDemo(20), { api: 3020, web: 5193, cartella: '.demo-20' });
  assert.deepEqual(porteE2e(20), {
    api: 3120,
    web: 5194,
    pronto: 5195,
    cartellaStato: '.stato-20',
  });
});

test('offset non validi rifiutati', () => {
  for (const v of ['5', '-10', '100', 'abc', '10.5']) {
    assert.throws(() => offsetPorte({ HACCP_OFFSET_PORTE: v }), /multiplo di 10/);
  }
});

test('demo ed E2E con offset diversi non usano mai la stessa porta', () => {
  const usate = new Map<number, string>();
  for (let o = 0; o <= 90; o += 10) {
    const d = porteDemo(o);
    const e = porteE2e(o);
    const cd = porteCrmDemo(o);
    const ce = porteCrmE2e(o);
    for (const [nome, porta] of [
      [`demo api ${String(o)}`, d.api],
      [`demo web ${String(o)}`, d.web],
      [`e2e api ${String(o)}`, e.api],
      [`e2e web ${String(o)}`, e.web],
      [`e2e pronto ${String(o)}`, e.pronto],
      [`crm demo servizio ${String(o)}`, cd.servizio],
      [`crm demo web ${String(o)}`, cd.web],
      [`crm e2e servizio ${String(o)}`, ce.servizio],
      [`crm e2e web ${String(o)}`, ce.web],
    ] as const) {
      assert.equal(usate.get(porta), undefined, `${nome} usa la porta ${String(porta)}`);
      usate.set(porta, nome);
    }
  }
});

test('porte del CRM (docs/12-crm.md §7.5): 3200/5176 in demo, 3300/5177 negli E2E', () => {
  assert.deepEqual(porteCrmDemo(0), { servizio: 3200, web: 5176 });
  assert.deepEqual(porteCrmE2e(0), { servizio: 3300, web: 5177 });
  assert.deepEqual(porteCrmDemo(30), { servizio: 3230, web: 5206 });
  assert.deepEqual(porteCrmE2e(30), { servizio: 3330, web: 5207 });
  assert.equal(indirizzoCrm(3230), 'http://crm.localhost:3230');
});
