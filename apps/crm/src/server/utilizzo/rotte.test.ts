/** F-346: `POST /api/riepiloghi/ricalcola` con i controlli veri del servizio (docs/12-crm.md §4). */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it, vi, type MockInstance } from 'vitest';
import {
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  registroDopo,
  ultimoProgressivo,
  type ServizioProva,
} from '../prova/aiuti.js';
import { FILE_ANCORE } from '../registro/ancore.js';

let s: ServizioProva;
let esegui: MockInstance<() => Promise<void>>;
beforeAll(async () => {
  s = await creaServizioProva();
  esegui = vi.spyOn(s.app.pianificatore, 'esegui').mockResolvedValue();
}, 120_000);
afterAll(() => s.chiudi());

it('202 e un solo ricalcolo ogni 5 minuti in tutto, anche da un altro operatore', async () => {
  const uno = await entra(s, await creaOperatoreAttivato(s));
  const due = await entra(s, await creaOperatoreAttivato(s));
  const chiedi = (cookie: string, corpo: unknown = {}) =>
    s.chiedi('POST', '/api/riepiloghi/ricalcola', { cookie, corpo });
  const da = await ultimoProgressivo(s);

  expect((await chiedi('')).statusCode).toBe(401);
  expect((await chiedi(uno, { tutto: true })).statusCode).toBe(400);
  expect(esegui).not.toHaveBeenCalled();

  expect((await chiedi(uno)).statusCode).toBe(202);
  const troppo = await chiedi(due);
  expect(troppo.statusCode).toBe(429);
  expect(Number(troppo.headers['retry-after'])).toBeGreaterThan(0);
  expect(esegui).toHaveBeenCalledTimes(1);

  s.orologio.avanza(5 * 60_000);
  expect((await chiedi(due)).statusCode).toBe(202);
  expect(esegui).toHaveBeenCalledTimes(2);
  expect((await registroDopo(s, da)).map((r) => [r.azione, r.attore])).toEqual([
    ['riepiloghi.ricalcolo_chiesto', 'operatore'],
    ['riepiloghi.ricalcolo_chiesto', 'operatore'],
  ]);
});

it('allarme del registro: email con il solo motivo, anche se il registro non si scrive (S-59)', async () => {
  const cartella = await mkdtemp(join(tmpdir(), 'crm-allarme-'));
  const guasto = await creaServizioProva({ env: { CRM_ANCORE_DIR: cartella } });
  try {
    await writeFile(join(cartella, FILE_ANCORE), 'rovinato\n');
    await guasto.admin.unsafe(`alter table crm.registro
      add constraint prova_guasto check (azione not like 'registro.%') not valid`);
    await guasto.app.pianificatore.esegui();
    await guasto.app.avvisi.finiti();
  } finally {
    await guasto.admin.unsafe('alter table crm.registro drop constraint if exists prova_guasto');
    await guasto.chiudi();
    await rm(cartella, { recursive: true, force: true });
  }
  expect(guasto.email.map((m) => m.oggetto)).toEqual(['Il registro del CRM non torna']);
  expect(guasto.email[0]?.testo).toContain(
    'Che cosa: il file delle ancore del registro non si legge',
  );
  expect(guasto.email[0]?.testo).not.toMatch(/[0-9a-f]{16}|constraint|prova_guasto|crm-allarme/);
});

it('la chiusura del servizio aspetta il calcolo in corso', async () => {
  const altro = await creaServizioProva();
  await altro.admin`truncate crm.calcolo`;
  const giro = altro.app.pianificatore.esegui();
  await altro.app.close();
  // Chiuso il servizio, il calcolo è già finito e scritto.
  expect(await altro.admin`select esito from crm.calcolo`).toEqual([{ esito: 'ok' }]);
  await giro;
  await altro.admin`truncate crm.calcolo, crm.riepilogo_azienda, crm.utilizzo_giornaliero`;
  await altro.chiudi();
});
