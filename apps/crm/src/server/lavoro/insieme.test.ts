/**
 * F-350: richieste nello stesso istante su note, promemoria, referenti ed etichette. Il servizio
 * usa sei connessioni vere, come in produzione.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { crm } from '@haccp/db';
import { dataLocale } from '@haccp/shared';
import type postgres from 'postgres';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { OpzioniApp } from '../app.js';
import {
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  urlAdminDbProva,
  type OperatoreProva,
  type ServizioProva,
} from '../prova/aiuti.js';

const GIRI = 5;
let s: ServizioProva;
let gruppo: postgres.Sql;
let op: OperatoreProva;
let cookie: string;
const azienda = randomUUID();
const etichette: string[] = [];

beforeAll(async () => {
  const preparazione = await creaServizioProva();
  const credenziale = randomBytes(24).toString('hex');
  await preparazione.admin.unsafe(`alter role crm_app with login password '${credenziale}'`);
  await preparazione.chiudi();
  const u = new URL(urlAdminDbProva());
  u.username = 'crm_app';
  u.password = credenziale;
  gruppo = crm.creaConnessioneCrm(u.toString(), { max: 6 });
  const app: Partial<OpzioniApp> = { sql: gruppo };
  s = await creaServizioProva({ app });
  op = await creaOperatoreAttivato(s);
  cookie = await entra(s, op);
  await s.admin`insert into tenant (id, ragione_sociale, stato)
    values (${azienda}, 'Lavoro Insieme', 'attivo')`;
});
afterAll(async () => {
  await s.admin`delete from crm.etichetta where id = any(${etichette}::uuid[])`;
  await s.app.avvisi.finiti();
  await s.app.close();
  await gruppo.end({ timeout: 5 });
  await s.admin.unsafe('alter role crm_app with nologin password null');
  await s.chiudi();
});

const base = `/api/aziende/${azienda}`;
const chiama = (metodo: string, url: string, corpo: unknown) =>
  s.chiedi(metodo, url, { cookie, corpo });
const insieme = async (metodo: string, url: string, corpi: unknown[]) => {
  const r = await Promise.all(corpi.map((c) => chiama(metodo, url, c)));
  return { stati: r.map((x) => x.statusCode).sort(), risposte: r };
};
const righe = async (azione: string) => {
  const [r] = await s.admin<{ n: number }[]>`
    select count(*)::int as n from crm.registro where azione = ${azione} and azienda_id = ${azienda}`;
  return r?.n ?? 0;
};

it('stessa chiave cinque volte insieme: una nota, un promemoria, una riga ciascuno', async () => {
  for (let giro = 1; giro <= GIRI; giro++) {
    const casi: [string, string, Record<string, unknown>][] = [
      ['note', 'nota.creata', { tipo: 'altro', testo: 'Doppio clic', chiave: randomUUID() }],
      [
        'promemoria',
        'promemoria.creato',
        {
          titolo: 'Doppio clic',
          scadenza: dataLocale(s.orologio()),
          assegnatarioId: op.id,
          chiave: randomUUID(),
        },
      ],
    ];
    for (const [parte, azione, corpo] of casi) {
      const r = await insieme('POST', `${base}/${parte}`, Array<unknown>(5).fill(corpo));
      expect(r.stati).toEqual([200, 200, 200, 200, 201]);
      expect(new Set(r.risposte.map((x) => x.json<{ id: string }>().id)).size).toBe(1);
      expect(await righe(azione)).toBe(giro);
    }
  }
});

it('completare insieme: una sola nota, gli altri 409', async () => {
  for (let giro = 1; giro <= GIRI; giro++) {
    const p = (
      await chiama('POST', `${base}/promemoria`, {
        titolo: 'Da chiudere',
        scadenza: dataLocale(s.orologio()),
        assegnatarioId: op.id,
        chiave: randomUUID(),
      })
    ).json<{ id: string }>();
    const testo = `Esito ${p.id}`;
    const r = await insieme(
      'POST',
      `/api/promemoria/${p.id}/completa`,
      Array<unknown>(4).fill({ esito: { tipo: 'altro', testo } }),
    );
    expect(r.stati).toEqual([200, 409, 409, 409]);
    const note = await s.admin`select 1 from crm.nota where testo = ${testo}`;
    expect(note).toHaveLength(1);
    expect(await righe('promemoria.completato')).toBe(giro);
  }
});

it('referenti principali creati e cambiati insieme: mai un errore, ne resta uno', async () => {
  const principali = async () =>
    (
      await s.admin`select 1 from crm.referente
        where azienda_id = ${azienda} and principale and eliminato_il is null`
    ).length;
  const ids: string[] = [];
  for (let giro = 0; giro < GIRI; giro++) {
    const r = await insieme(
      'POST',
      `${base}/referenti`,
      [1, 2, 3, 4].map((n) => ({ nome: `R ${String(giro)}-${String(n)}`, principale: true })),
    );
    expect(r.stati).toEqual([201, 201, 201, 201]);
    ids.push(...r.risposte.map((x) => x.json<{ id: string }>().id));
    expect(await principali()).toBe(1);
  }
  const versioni = new Map(
    (
      await s.admin<{ id: string; versione: number }[]>`
        select id, versione from crm.referente where azienda_id = ${azienda}`
    ).map((r) => [r.id, r.versione]),
  );
  const cambi = await Promise.all(
    ids
      .slice(0, 6)
      .map((id) =>
        chiama('PUT', `/api/referenti/${id}`, { principale: true, versione: versioni.get(id) }),
      ),
  );
  expect(cambi.map((x) => x.statusCode)).toEqual([200, 200, 200, 200, 200, 200]);
  expect(await principali()).toBe(1);
});

it('stessa nota cambiata ed eliminata insieme con la stessa versione: vince una sola (T-18)', async () => {
  for (let giro = 0; giro < GIRI; giro++) {
    const nota = (
      await chiama('POST', `${base}/note`, { tipo: 'altro', testo: 'Prima', chiave: randomUUID() })
    ).json<{ id: string }>();
    const url = `/api/note/${nota.id}`;
    const r = await insieme(
      'PUT',
      url,
      [1, 2, 3, 4].map((n) => ({ tipo: 'altro', testo: `Versione ${String(n)}`, versione: 1 })),
    );
    expect(r.stati).toEqual([200, 409, 409, 409]);
    const voci = await s.admin`
      select 1 from crm.registro
      where azione = 'nota.modificata' and dettagli->>'nota' = ${nota.id}`;
    expect(voci).toHaveLength(1);
    const [salva, elimina] = await Promise.all([
      chiama('PUT', url, { tipo: 'altro', testo: 'Ultima', versione: 2 }),
      chiama('DELETE', url, { versione: 2 }),
    ]);
    // Se vince il salvataggio l'eliminazione trova un'altra versione; altrimenti la nota non c'è più.
    expect([
      [200, 409],
      [404, 204],
    ]).toContainEqual([salva.statusCode, elimina.statusCode]);
    if (salva.statusCode === 200) {
      expect((await chiama('DELETE', url, { versione: 3 })).statusCode).toBe(204);
    }
  }
});

it('promemoria passato a un altro mentre lo si cambia: 409, mai «non trovato»', async () => {
  const altro = await creaOperatoreAttivato(s);
  for (let giro = 0; giro < GIRI; giro++) {
    const p = (
      await chiama('POST', `${base}/promemoria`, {
        titolo: 'Da passare',
        scadenza: dataLocale(s.orologio()),
        assegnatarioId: op.id,
        chiave: randomUUID(),
      })
    ).json<{ id: string }>();
    const r = await insieme('PUT', `/api/promemoria/${p.id}`, [
      { assegnatarioId: altro.id, versione: 1 },
      { titolo: 'Uno', versione: 1 },
      { titolo: 'Due', versione: 1 },
      { titolo: 'Tre', versione: 1 },
    ]);
    expect(r.stati).toEqual([200, 409, 409, 409]);
  }
});

it('etichette con lo stesso nome insieme: una nasce, le altre 409; eliminare mentre si assegna', async () => {
  for (let giro = 0; giro < GIRI; giro++) {
    const nome = `Insieme ${randomUUID().slice(0, 8)}`;
    const r = await insieme(
      'POST',
      '/api/etichette',
      [nome, nome.toUpperCase(), ` ${nome}`, nome].map((n) => ({ nome: n, colore: 'info' })),
    );
    expect(r.stati).toEqual([201, 409, 409, 409]);
    const id = r.risposte.find((x) => x.statusCode === 201)?.json<{ id: string }>().id ?? '';
    etichette.push(id);
    const [assegna, elimina] = await Promise.all([
      chiama('PUT', `${base}/etichette`, { aggiungi: [id] }),
      chiama('DELETE', `/api/etichette/${id}`, {}),
    ]);
    expect([200, 404]).toContain(assegna.statusCode);
    expect(elimina.statusCode).toBe(204);
  }
});

it('due modifiche dei dati commerciali insieme: nel registro ogni «prima» è il «dopo» di prima', async () => {
  const stati = ['contattato', 'in_trattativa', 'cliente', 'da_richiamare', 'perso'];
  const r = await insieme(
    'PUT',
    `${base}/commerciale`,
    stati.map((statoCommerciale) => ({ statoCommerciale })),
  );
  expect(r.stati).toEqual([200, 200, 200, 200, 200]);
  const voci = await s.admin<{ prima: string; dopo: string }[]>`
    select dettagli->'prima'->>'statoCommerciale' as prima,
      dettagli->'dopo'->>'statoCommerciale' as dopo
    from crm.registro where azione = 'azienda.commerciale_modificata' and azienda_id = ${azienda}
    order by progressivo`;
  expect(voci).toHaveLength(5);
  let attuale = 'nuovo';
  for (const v of voci) {
    expect(v.prima).toBe(attuale);
    attuale = v.dopo;
  }
});
