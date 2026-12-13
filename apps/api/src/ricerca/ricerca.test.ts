/** F-246: ricerca globale su PostgreSQL reale: fonti, permessi per ruolo, sedi, aziende, limiti. */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Risultato {
  tipo: string;
  id: string;
  titolo: string;
  dettaglio: string | null;
  sedeId: string | null;
}

const MARCA = `Zafferano${randomUUID().slice(0, 6)}`;
let A: Awaited<ReturnType<typeof azienda>>;
let B: Awaited<ReturnType<typeof azienda>>;
const id: Record<string, string> = {};

/** Dati con la marca in ogni fonte: lotti e preparazioni in S1 e S2, documenti visibili e no. */
async function semina(az: typeof A, marca: string) {
  const { tenantId, s1, s2, amministratore: u } = az;
  const forn = await chiama('POST', `${az.t}/fornitori`, u, {
    ragioneSociale: `Fornitore ${marca}`,
  });
  expect(forn.statusCode).toBe(201);
  const mat = await chiama('POST', `${az.t}/materie-prime`, u, { nome: `Farina ${marca}` });
  expect(mat.statusCode).toBe(201);
  const materiaId = mat.json<{ id: string }>().id;
  const lotto = async (sedeId: string, codice: string) => {
    const [r] = await admin<{ id: string }[]>`insert into lotto
      (tenant_id, sede_id, materia_prima_id, codice, ricevuto_il, creato_da)
      values (${tenantId}, ${sedeId}, ${materiaId}, ${codice}, now(), ${u.id}) returning id`;
    return r?.id ?? '';
  };
  const prep = async (sedeId: string, lottoInterno: string) => {
    const [r] = await admin<{ id: string }[]>`insert into preparazione
      (tenant_id, sede_id, nome, lotto_interno, preparata_il, creato_da)
      values (${tenantId}, ${sedeId}, ${`Sugo ${marca}`}, ${lottoInterno}, now(), ${u.id}) returning id`;
    return r?.id ?? '';
  };
  const [ric] = await admin<{ id: string }[]>`insert into ricetta (tenant_id, nome)
    values (${tenantId}, ${`Torta ${marca}`}) returning id`;
  const categoria = async (visibile: boolean) => {
    const [c] = await admin<{ id: string }[]>`insert into categoria_documento
      (tenant_id, nome, visibile_dipendenti) values (${tenantId}, ${`Cat ${visibile}`}, ${visibile})
      returning id`;
    return c?.id ?? '';
  };
  const visibile = await categoria(true);
  const riservata = await categoria(false);
  const doc = async (titolo: string, categoriaId: string, sedeId: string | null) => {
    const [d] = await admin<{ id: string }[]>`insert into documento
      (tenant_id, sede_id, categoria_id, titolo, creato_da)
      values (${tenantId}, ${sedeId}, ${categoriaId}, ${titolo}, ${u.id}) returning id`;
    return d?.id ?? '';
  };
  return {
    fornitore: forn.json<{ id: string }>().id,
    materia: materiaId,
    lottoS1: await lotto(s1, `L-${marca}-1`),
    lottoS2: await lotto(s2, `L-${marca}-2`),
    prepS1: await prep(s1, `P-${marca}-1`),
    prepS2: await prep(s2, `P-${marca}-2`),
    ricetta: ric?.id ?? '',
    docAziendale: await doc(`Manuale ${marca}`, visibile, null),
    docRiservato: await doc(`Contratto ${marca}`, riservata, null),
    docS2: await doc(`Planimetria ${marca}`, visibile, s2),
  };
}

beforeAll(async () => {
  A = await azienda();
  B = await azienda();
  Object.assign(id, await semina(A, MARCA));
  await semina(B, MARCA);
}, 60_000);

const cerca = async (u: { cookie: string; id: string }, q = MARCA, tenant = A) => {
  const res = await chiama('GET', `${tenant.t}/ricerca?q=${encodeURIComponent(q)}`, u);
  return res;
};
const risultati = async (u: { cookie: string; id: string }, q = MARCA) => {
  const res = await cerca(u, q);
  expect(res.statusCode).toBe(200);
  return res.json<{ risultati: Risultato[] }>().risultati;
};
const ids = (r: Risultato[]) => new Set(r.map((x) => x.id));

describe('ricerca globale', () => {
  it('l’amministratore trova ogni fonte della sua azienda e nulla di un’altra', async () => {
    const r = await risultati(A.amministratore);
    expect(new Set(r.map((x) => x.tipo))).toEqual(
      new Set(['lotto', 'preparazione', 'ricetta', 'materia_prima', 'fornitore', 'documento']),
    );
    expect(ids(r)).toEqual(new Set(Object.values(id)));
    const lotto = r.find((x) => x.id === id['lottoS1']);
    expect(lotto).toMatchObject({ tipo: 'lotto', sedeId: A.s1, titolo: `Farina ${MARCA}` });
    expect(lotto?.dettaglio).toBe(`L-${MARCA}-1 · S1`);
  });

  it('cerca anche per codice del lotto, senza distinguere maiuscole', async () => {
    const r = await risultati(A.amministratore, `l-${MARCA}-2`.toUpperCase());
    expect(r.map((x) => x.id)).toEqual([id['lottoS2']]);
  });

  it('il dipendente di S1: lotti e preparazioni di S1, niente fornitori né documenti riservati', async () => {
    const dip = await A.membro('dipendente', [A.s1]);
    const trovati = ids(await risultati(dip));
    expect(trovati).toEqual(
      new Set([id['lottoS1'], id['prepS1'], id['materia'], id['ricetta'], id['docAziendale']]),
    );
  });

  it('chi è limitato a S1 non vede i dati di S2', async () => {
    const resp = await A.membro('responsabile_haccp', [A.s1]);
    const trovati = ids(await risultati(resp));
    for (const k of ['lottoS2', 'prepS2', 'docS2']) expect(trovati.has(id[k] ?? '')).toBe(false);
    expect(trovati.has(id['lottoS1'] ?? '')).toBe(true);
  });

  it('un permesso tolto con un override toglie la fonte', async () => {
    const resp = await A.membro('responsabile_haccp', '*');
    const [m] = await admin<{ id: string }[]>`select id from membership
      where utente_id = ${resp.id} and tenant_id = ${A.tenantId}`;
    await admin`insert into permesso_override (tenant_id, membership_id, sede_id, funzionalita, livello, approvazione)
      values (${A.tenantId}, ${m?.id ?? ''}, null, 'anagrafica', 'nessuno', false)`;
    const tipi = new Set((await risultati(resp)).map((x) => x.tipo));
    expect(tipi.has('fornitore')).toBe(false);
    expect(tipi.has('lotto')).toBe(true);
  });

  it('utente di un’altra azienda: 404; testo troppo corto: 400', async () => {
    const res = await cerca(B.amministratore);
    expect(res.statusCode).toBe(404);
    expect(codiceErrore(res)).toBe('NON_TROVATO');
    const corto = await cerca(A.amministratore, 'a');
    expect(corto.statusCode).toBe(400);
    expect(codiceErrore(corto)).toBe('VALIDAZIONE');
    // I caratteri jolly valgono come lettere.
    expect(await risultati(A.amministratore, '%%')).toEqual([]);
  });

  it('al massimo 5 risultati per tipo', async () => {
    const nomi = Array.from({ length: 7 }, (_, i) => `Basilico${MARCA}${i}`);
    for (const nome of nomi)
      await chiama('POST', `${A.t}/fornitori`, A.amministratore, { ragioneSociale: nome });
    const r = await risultati(A.amministratore, `Basilico${MARCA}`);
    expect(r.filter((x) => x.tipo === 'fornitore')).toHaveLength(5);
  });

  it('limite di frequenza per utente: 429 con retry-after', async () => {
    const u = await A.membro('admin', '*');
    let ultimo = 0;
    for (let i = 0; i < 61; i++) ultimo = (await cerca(u, 'zz')).statusCode;
    expect(ultimo).toBe(429);
    const res = await cerca(u, 'zz');
    expect(codiceErrore(res)).toBe('TROPPE_RICHIESTE');
    expect(res.headers['retry-after']).toBeDefined();
    // Gli altri utenti non ne risentono.
    expect((await cerca(A.amministratore, 'zz')).statusCode).toBe(200);
  });
});
