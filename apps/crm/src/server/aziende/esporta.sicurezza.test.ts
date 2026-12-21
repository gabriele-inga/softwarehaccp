/**
 * crm-sicurezza, fase 3: esportazione (docs/security/threat-crm.md, S-11, S-37).
 *
 * Il codice a 6 cifre è l'unica conferma: chi ha in mano una sessione aperta non deve poter
 * provare più di 5 codici, nemmeno mandandoli tutti insieme.
 */
import { afterAll, beforeAll, expect, it } from 'vitest';
import {
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  registroDopo,
  ultimoProgressivo,
  type ServizioProva,
} from '../prova/aiuti.js';

let s: ServizioProva;
beforeAll(async () => {
  s = await creaServizioProva();
});
afterAll(async () => {
  await s.chiudi();
});

it.each([
  ['/api/aziende/esporta', false],
  ['/api/profilo/codici-recupero', true],
])(
  '%s: 40 codici sbagliati insieme, se ne provano 5; poi nemmeno quello giusto vale',
  async (url, conPassword) => {
    const op = await creaOperatoreAttivato(s);
    const cookie = await entra(s, op);
    await s.app.avvisi.finiti();
    const da = await ultimoProgressivo(s);
    const giusto = op.codice();
    const sbagliato = giusto === '000000' ? '111111' : '000000';
    const prova = (codice: string) =>
      s.chiedi('POST', url, {
        cookie,
        corpo: { codice, ...(conPassword ? { passwordAttuale: op.password } : {}) },
      });
    const insieme = await Promise.all(Array<string>(40).fill(sbagliato).map(prova));
    // 503: troppe verifiche della password insieme, la conferma non è stata provata.
    const stati = new Set(insieme.map((r) => r.statusCode));
    expect([...stati].filter((x) => ![401, 403, 503].includes(x))).toEqual([]);
    const errate = (await registroDopo(s, da)).filter(
      (r) => r.azione === 'profilo.conferma_errata',
    );
    expect(errate).toHaveLength(5);
    expect((await prova(giusto)).statusCode).toBe(401);
  },
);

it('il codice giusto in coda a 40 sbagliati, tutti insieme, non fa uscire il file', async () => {
  const op = await creaOperatoreAttivato(s);
  const cookie = await entra(s, op);
  const giusto = op.codice();
  const sbagliato = giusto === '000000' ? '111111' : '000000';
  const esiti = await Promise.all(
    [...Array<string>(40).fill(sbagliato), giusto].map((codice) =>
      s.chiedi('POST', '/api/aziende/esporta', { cookie, corpo: { codice } }),
    ),
  );
  expect(esiti.at(-1)?.statusCode).toBe(401);
});
