/**
 * F-257: le date dei dati demo seguono il fuso dell'app (Europe/Rome), non UTC. Gli istanti sono
 * scelti alle 23:30 UTC, quando a Roma è già il giorno dopo, in inverno e con l'ora legale.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { dataDemo, giornoDemo, mezzanotteDemo, orarioDemo, oreFaOggi } from './base.js';

const INVERNO = new Date('2026-12-13T23:30:00Z'); // 00:30 del 14 a Roma (UTC+1)
const ESTATE = new Date('2026-07-13T22:30:00Z'); // 00:30 del 14 a Roma (UTC+2)
const POMERIGGIO = new Date('2026-12-13T15:00:00Z'); // 16:00 del 13 a Roma

test('oggi, ieri e tra n giorni sono giorni di Roma', () => {
  for (const adesso of [INVERNO, ESTATE]) {
    const mese = adesso === INVERNO ? '12' : '07';
    assert.equal(dataDemo(adesso), `2026-${mese}-14`);
    assert.equal(giornoDemo(0, adesso), `2026-${mese}-14`);
    assert.equal(giornoDemo(-1, adesso), `2026-${mese}-13`);
    assert.equal(giornoDemo(7, adesso), `2026-${mese}-21`);
  }
  assert.equal(giornoDemo(0, POMERIGGIO), '2026-12-13');
  assert.equal(giornoDemo(19, INVERNO), '2027-01-02');
  assert.equal(giornoDemo(-14, new Date('2026-03-01T10:00:00Z')), '2026-02-15');
});

test('F-268: un orario di Roma resta quello a cavallo del cambio dell’ora', () => {
  // L'ora solare torna il 25/10/2026, l'ora legale il 28/03/2027.
  const ottobre = new Date('2026-10-26T12:00:00Z');
  assert.equal(orarioDemo(-2, 8, 0, ottobre).toISOString(), '2026-10-24T06:00:00.000Z');
  assert.equal(orarioDemo(-1, 8, 0, ottobre).toISOString(), '2026-10-25T07:00:00.000Z');
  const marzo = new Date('2027-03-29T12:00:00Z');
  assert.equal(orarioDemo(-2, 16, 30, marzo).toISOString(), '2027-03-27T15:30:00.000Z');
  assert.equal(orarioDemo(-1, 8, 0, marzo).toISOString(), '2027-03-28T06:00:00.000Z');
});

test('la mezzanotte di Roma tiene conto dell’ora legale', () => {
  assert.equal(mezzanotteDemo(0, INVERNO).toISOString(), '2026-12-13T23:00:00.000Z');
  assert.equal(mezzanotteDemo(-1, INVERNO).toISOString(), '2026-12-12T23:00:00.000Z');
  assert.equal(mezzanotteDemo(0, ESTATE).toISOString(), '2026-07-13T22:00:00.000Z');
  // Giorni del cambio d'ora (29/3 e 25/10/2026): la mezzanotte precede il cambio.
  const marzo = new Date('2026-03-29T12:00:00Z');
  assert.equal(mezzanotteDemo(0, marzo).toISOString(), '2026-03-28T23:00:00.000Z');
  assert.equal(mezzanotteDemo(1, marzo).toISOString(), '2026-03-29T22:00:00.000Z');
  const ottobre = new Date('2026-10-25T12:00:00Z');
  assert.equal(mezzanotteDemo(0, ottobre).toISOString(), '2026-10-24T22:00:00.000Z');
  assert.equal(mezzanotteDemo(1, ottobre).toISOString(), '2026-10-25T23:00:00.000Z');
});

test('«ore fa» resta nel giorno di Roma subito dopo mezzanotte', () => {
  assert.equal(oreFaOggi(2, INVERNO), '2026-12-13T23:00:00.000Z');
  assert.equal(dataDemo(new Date(oreFaOggi(2, INVERNO))), '2026-12-14');
  assert.equal(oreFaOggi(2, ESTATE), '2026-07-13T22:00:00.000Z');
  assert.equal(oreFaOggi(2, POMERIGGIO), '2026-12-13T13:00:00.000Z');
});

test('nessun file dei dati demo calcola i giorni in UTC', () => {
  const vietati = [/toISOString\(\)\.slice\(0, ?10\)/, /\.setDate\(/, /toLocaleDateString\(/];
  const cartella = new URL('.', import.meta.url);
  const trovati = readdirSync(cartella)
    .filter((f) => f.endsWith('.ts') && f !== 'base.ts' && !f.endsWith('.test.ts'))
    .flatMap((f) =>
      readFileSync(new URL(f, cartella), 'utf8')
        .split('\n')
        .map((riga, i) => ({ f, i: i + 1, riga }))
        .filter(({ riga }) => vietati.some((r) => r.test(riga))),
    )
    .map(({ f, i, riga }) => `${f}:${String(i)}: ${riga.trim()}`);
  assert.deepEqual(trovati, [], 'usa giornoDemo/dataDemo/oreFaOggi di base.ts');
});
