/** F-431: scadenziario unico del consulente: aziende, sedi e moduli consentiti, filtri. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda, utente } = scenario(appTest);
const { admin } = appTest;

interface Voce {
  tenantId: string;
  tipo: string;
  nome: string;
  sedeId: string | null;
  scadenza: string;
  stato: string;
  percorso: string;
}

describe('scadenziario del consulente', () => {
  it('solo aziende da consulente, sedi consentite e moduli leggibili; filtri e percorsi', async () => {
    const consulente = await utente('Elena');
    const membro = async (tenantId: string, ruolo: string, sedi: string[] | '*') => {
      const id = randomUUID();
      await admin`insert into membership (id, utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
        values (${id}, ${consulente.id}, ${tenantId}, ${ruolo}, 'attivo', ${sedi === '*'})`;
      if (sedi !== '*')
        for (const s of sedi)
          await admin`insert into membership_sede (tenant_id, membership_id, sede_id) values (${tenantId}, ${id}, ${s})`;
      return id;
    };
    const a = await azienda();
    const b = await azienda();
    const c = await azienda();
    await membro(a.tenantId, 'consulente', [a.s1]);
    const mb = await membro(b.tenantId, 'consulente', '*');
    await membro(c.tenantId, 'dipendente', '*');

    const attestato = async (x: typeof a, tipo: string, scade: string) => {
      const addetto = randomUUID();
      await admin`insert into addetto (id, tenant_id, nome, cognome) values (${addetto}, ${x.tenantId}, 'Ahmed', 'Rossi')`;
      await admin`insert into attestato_formazione (tenant_id, addetto_id, tipo, rilasciato_il, scade_il)
        values (${x.tenantId}, ${addetto}, ${tipo}, '2020-01-01', ${scade})`;
    };
    const manutenzione = async (x: typeof a, sedeId: string, nome: string, il: string) => {
      const attrezzatura = randomUUID();
      await admin`insert into attrezzatura (id, tenant_id, sede_id, nome) values (${attrezzatura}, ${x.tenantId}, ${sedeId}, ${nome})`;
      await admin`insert into manutenzione_piano (tenant_id, sede_id, attrezzatura_id, descrizione, frequenza, prossima_il)
        values (${x.tenantId}, ${sedeId}, ${attrezzatura}, 'Taratura', ${admin.json({ ogni: 1, unita: 'mesi' })}, ${il})`;
      return attrezzatura;
    };
    const piano = async (x: typeof a, sedeId: string | null, titolo: string, il: string) => {
      const id = randomUUID();
      await admin`insert into piano (id, tenant_id, sede_id, titolo, riesame_prossimo_il)
        values (${id}, ${x.tenantId}, ${sedeId}, ${titolo}, ${il})`;
      return id;
    };
    // A: visibili l'attestato aziendale, la manutenzione della sede 1 e il piano aziendale;
    // non la manutenzione e il piano della sede 2.
    await attestato(a, 'Alimentarista A', '2021-01-01');
    const forno = await manutenzione(a, a.s1, 'Forno A', '2021-02-01');
    await manutenzione(a, a.s2, 'Abbattitore fuori ambito', '2021-02-01');
    const pianoA = await piano(a, null, 'Piano aziendale A', '2021-03-01');
    await piano(a, a.s2, 'Piano sede fuori ambito', '2021-03-01');
    // B: la formazione è tolta al consulente da un override: niente attestati.
    await admin`insert into permesso_override (tenant_id, membership_id, sede_id, funzionalita, livello)
      values (${b.tenantId}, ${mb}, null, 'formazione', 'nessuno')`;
    await attestato(b, 'Attestato nascosto', '2021-01-01');
    await manutenzione(b, b.s2, 'Forno B', '2021-04-01');
    // C: da dipendente, nulla.
    await attestato(c, 'Attestato di C', '2021-01-01');

    const leggi = async (query = '') => {
      const res = await chiama('GET', `/consulente/scadenze${query}`, consulente);
      expect(res.statusCode).toBe(200);
      return res.json<{ scadenze: Voce[] }>().scadenze;
    };
    const tutte = await leggi();
    expect(tutte.map((v) => v.nome)).toEqual([
      'Alimentarista A — Ahmed Rossi',
      'Forno A — Taratura',
      'Piano aziendale A',
      'Forno B — Taratura',
    ]);
    expect(tutte.every((v) => v.stato === 'scaduta')).toBe(true);
    expect(tutte.find((v) => v.tipo === 'manutenzione')?.percorso).toBe(
      `/t/${a.tenantId}/attrezzature/${a.s1}/${forno}`,
    );
    expect(tutte.find((v) => v.tipo === 'riesame')?.percorso).toBe(
      `/t/${a.tenantId}/piano/${pianoA}/riesame`,
    );
    expect(tutte.find((v) => v.tipo === 'attestato')?.percorso).toBe(`/t/${a.tenantId}/formazione`);

    // Filtro per azienda e per periodo.
    expect((await leggi(`?tenantId=${b.tenantId}`)).map((v) => v.nome)).toEqual([
      'Forno B — Taratura',
    ]);
    expect((await leggi(`?tenantId=${c.tenantId}`)).length).toBe(0);
    expect((await leggi('?da=2021-01-15&a=2021-03-15')).map((v) => v.nome)).toEqual([
      'Forno A — Taratura',
      'Piano aziendale A',
    ]);

    // Periodo non valido e accesso senza sessione.
    expect(
      (await chiama('GET', '/consulente/scadenze?da=2021-05-01&a=2021-01-01', consulente))
        .statusCode,
    ).toBe(400);
    expect((await chiama('GET', '/consulente/scadenze?a=2999-01-01', consulente)).statusCode).toBe(
      400,
    );
    expect(
      (await appTest.app.inject({ method: 'GET', url: '/api/v1/consulente/scadenze' })).statusCode,
    ).toBe(401);
    // Chi non è consulente da nessuna parte riceve un elenco vuoto.
    expect((await chiama('GET', '/consulente/scadenze', a.amministratore)).json()).toEqual({
      scadenze: [],
    });
  });
});
