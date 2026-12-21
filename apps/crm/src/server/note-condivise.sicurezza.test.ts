/**
 * crm-sicurezza, F-356: note condivise e modifiche in due (docs/security/threat-crm.md, S-76).
 *
 * Versioni e richieste insieme stanno in `lavoro/lavoro.test.ts` e `lavoro/insieme.test.ts`. Qui i
 * casi di chi cerca di aggirarle: firmare per un altro, e leggere ciò che ha scritto l'altro da una
 * risposta che non lascia righe nel registro.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  ultimoProgressivo,
  type OperatoreProva,
  type ServizioProva,
} from './prova/aiuti.js';

let s: ServizioProva;
let carla: OperatoreProva;
let dario: OperatoreProva;
let ckCarla: string;
let ckDario: string;
const azienda = randomUUID();

beforeAll(async () => {
  s = await creaServizioProva();
  carla = await creaOperatoreAttivato(s, { nome: 'Carla Prova' });
  dario = await creaOperatoreAttivato(s, { nome: 'Dario Prova' });
  ckCarla = await entra(s, carla);
  ckDario = await entra(s, dario);
  await s.admin`insert into tenant (id, ragione_sociale) values (${azienda}, 'Azienda di prova')`;
  await s.app.avvisi.finiti();
});
afterAll(async () => {
  await s.chiudi();
});

const sentinella = (che: string) => `Sentinella ${che} ${randomUUID().slice(0, 8)}`;
async function crea(parte: string, corpo: Record<string, unknown>): Promise<string> {
  const r = await s.chiedi('POST', `/api/aziende/${azienda}/${parte}`, { cookie: ckCarla, corpo });
  expect(r.statusCode, `${parte} ${r.body}`).toBe(201);
  return `/api/${parte}/${r.json<{ id: string }>().id}`;
}
const creaNota = (testo: string) => crea('note', { tipo: 'altro', testo, chiave: randomUUID() });
/** Le righe del registro scritte dopo `da`, per intero. */
const righeDopo = (da: number) =>
  s.admin<{ azione: string; operatore_id: string; dettagli: unknown; tutto: string }[]>`
    select azione, operatore_id, dettagli, to_jsonb(r)::text as tutto
    from crm.registro r where progressivo > ${da} order by progressivo`;

describe('S-76: chi ha scritto e chi ha cambiato', () => {
  it('nessuno firma per un altro: autore e ultima modifica vengono dalla sessione', async () => {
    const url = await creaNota('Prima');
    const id = url.split('/').at(-1) ?? '';
    const riga = async () => {
      const [r] = await s.admin`
        select testo, autore_id, modificata_da, versione from crm.nota where id = ${id}`;
      return r;
    };
    const prima = await riga();
    expect(prima).toEqual({
      testo: 'Prima',
      autore_id: carla.id,
      modificata_da: null,
      versione: 1,
    });
    const corpo = { tipo: 'altro', testo: 'Di Dario', versione: 1 };
    for (const inPiu of [
      { autoreId: dario.id },
      { autore: { id: dario.id } },
      { autore_id: dario.id },
      { modificataDa: carla.id },
      { modificata_da: carla.id },
      { modificataIl: '2020-01-01T00:00:00.000Z' },
      { eliminataIl: null },
    ]) {
      const r = await s.chiedi('PUT', url, { cookie: ckDario, corpo: { ...corpo, ...inPiu } });
      expect(r.statusCode, JSON.stringify(inPiu)).toBe(400);
      const via = await s.chiedi('DELETE', url, {
        cookie: ckDario,
        corpo: { versione: 1, ...inPiu },
      });
      expect(via.statusCode, JSON.stringify(inPiu)).toBe(400);
    }
    expect(await riga()).toEqual(prima);

    expect((await s.chiedi('PUT', url, { cookie: ckDario, corpo })).statusCode).toBe(200);
    expect(await riga()).toEqual({
      testo: 'Di Dario',
      autore_id: carla.id,
      modificata_da: dario.id,
      versione: 2,
    });
  });
});

describe('S-76: una risposta senza riga nel registro non contiene ciò che ha scritto l’altro', () => {
  /** Valori validi e diversi, per i campi che non accettano un testo qualunque. */
  const ALTRI: Record<string, string> = {
    tipo: 'altro',
    telefono: '+39 000 999',
    scadenza: '2027-03-31',
  };
  /** Che cosa cambia Dario, e i campi che Carla manda uguali senza aver letto il resto. */
  const casi: [string, () => Promise<string>, () => Record<string, string>, string[]][] = [
    [
      'nota',
      () => creaNota('Prima'),
      () => ({ tipo: 'demo', testo: sentinella('nota') }),
      ['tipo', 'testo'],
    ],
    [
      'referente',
      () => crea('referenti', { nome: 'Prima' }),
      () => ({
        nome: sentinella('nome'),
        telefono: `+39 055 ${String(Date.now()).slice(-7)}`,
        email: `${randomUUID().slice(0, 8)}@example.test`,
        ruolo: 'Titolare',
      }),
      ['ruolo'],
    ],
    [
      'promemoria',
      () =>
        crea('promemoria', {
          titolo: 'Prima',
          scadenza: '2027-01-31',
          assegnatarioId: carla.id,
          chiave: randomUUID(),
        }),
      () => ({ titolo: sentinella('titolo'), scadenza: '2027-02-28' }),
      ['scadenza'],
    ],
  ];

  it.each(casi)('%s: né il 409, né il 204, né il registro', async (_, nuovo, valori, uguali) => {
    const url = await nuovo();
    const daDario = valori();
    const riservati = Object.entries(daDario)
      .filter(([campo]) => !['tipo', 'ruolo', 'scadenza'].includes(campo))
      .map(([, v]) => v);
    const da = await ultimoProgressivo(s);
    const cambio = await s.chiedi('PUT', url, {
      cookie: ckDario,
      corpo: { ...daDario, versione: 1 },
    });
    expect(cambio.statusCode, cambio.body).toBe(200);

    // Carla ha in mano la versione di prima. Cambiare: 409. Mandare ciò che è già così: 204.
    const stessi = Object.fromEntries(uguali.map((c) => [c, daDario[c]]));
    const diversi = Object.fromEntries(
      Object.entries(daDario).map(([c, v]) => [c, ALTRI[c] ?? `x${v}`]),
    );
    for (const [corpo, stato] of [
      [{ ...diversi, versione: 1 }, 409],
      [{ ...stessi, versione: 1 }, 204],
      // Versioni provate una a una, compresa quella vera: chi le indovina non legge niente.
      [{ ...stessi, versione: 2 }, 204],
      [{ ...stessi, versione: 3 }, 204],
    ] as const) {
      const r = await s.chiedi('PUT', url, { cookie: ckCarla, corpo });
      expect(r.statusCode, JSON.stringify(corpo)).toBe(stato);
      if (stato === 204) expect(r.body).toBe('');
      else expect(Object.keys(r.json<object>())).toEqual(['errore']);
      for (const v of riservati) expect(r.body + JSON.stringify(r.headers)).not.toContain(v);
    }

    // Solo la modifica di Dario ha lasciato una riga, e senza i testi.
    const righe = await righeDopo(da);
    expect(righe.map((r) => r.operatore_id)).toEqual([dario.id]);
    for (const v of riservati) expect(righe[0]?.tutto).not.toContain(v);
  });

  it('nota eliminata dall’altro: 404 senza testo; il registro dice chi, quale e di chi', async () => {
    const testo = sentinella('eliminata');
    const url = await creaNota(testo);
    const da = await ultimoProgressivo(s);
    const via = await s.chiedi('DELETE', url, { cookie: ckDario, corpo: { versione: 1 } });
    expect([via.statusCode, via.body]).toEqual([204, '']);
    for (const [metodo, corpo] of [
      ['PUT', { tipo: 'altro', testo: 'Ancora', versione: 1 }],
      ['DELETE', { versione: 1 }],
    ] as const) {
      const r = await s.chiedi(metodo, url, { cookie: ckCarla, corpo });
      expect(r.statusCode).toBe(404);
      expect(r.body).not.toContain(testo);
    }
    const righe = await righeDopo(da);
    expect(righe).toHaveLength(1);
    expect(righe[0]).toMatchObject({
      azione: 'nota.eliminata',
      operatore_id: dario.id,
      dettagli: { nota: url.split('/').at(-1), tipo: 'altro', autoreId: carla.id },
    });
    expect(righe[0]?.tutto).not.toContain(testo);
  });
});
