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
  id: string;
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

  // F-435: campionamenti del piano delle analisi e rivalutazioni dei fornitori.
  it('campionamenti e fornitori, con sedi e permessi come le rotte delle analisi e dei fornitori', async () => {
    const consulente = await utente('Paola');
    const a = await azienda();
    const b = await azienda();
    const membro = async (x: typeof a, sedi: string[] | '*') => {
      const id = randomUUID();
      await admin`insert into membership (id, utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
        values (${id}, ${consulente.id}, ${x.tenantId}, 'consulente', 'attivo', ${sedi === '*'})`;
      if (sedi !== '*')
        for (const s of sedi)
          await admin`insert into membership_sede (tenant_id, membership_id, sede_id) values (${x.tenantId}, ${id}, ${s})`;
      return id;
    };
    await membro(a, [a.s1]);
    const mb = await membro(b, '*');
    const campionamento = async (x: typeof a, sedeId: string, nome: string, il: string) => {
      const id = randomUUID();
      await admin`insert into voce_campionamento (id, tenant_id, sede_id, nome, matrice, oggetto, pericolo_testo, prossimo_il)
        values (${id}, ${x.tenantId}, ${sedeId}, ${nome}, 'superficie', 'Tagliere', 'Listeria', ${il})`;
      return id;
    };
    const fornitore = async (x: typeof a, nome: string, il: string, attiva = true) => {
      const id = randomUUID();
      await admin`insert into qualifica_fornitori_config (tenant_id, attiva) values (${x.tenantId}, ${attiva})
        on conflict (tenant_id) do update set attiva = ${attiva}`;
      await admin`insert into fornitore (id, tenant_id, ragione_sociale, prossima_rivalutazione_il)
        values (${id}, ${x.tenantId}, ${nome}, ${il})`;
      return id;
    };
    const tampone = await campionamento(a, a.s1, 'Tampone A', '2021-01-10');
    await campionamento(a, a.s2, 'Tampone fuori ambito', '2021-01-10');
    const latte = await fornitore(a, 'Latteria A', '2021-01-20');
    // B: niente lettura di piano e registri ⇒ niente campionamenti; niente anagrafica ⇒ niente
    // fornitori. Solo `piano` tolto non basta: le analisi si leggono anche con `registri`.
    await campionamento(b, b.s1, 'Tampone B', '2021-01-05');
    await fornitore(b, 'Fornitore B nascosto', '2021-01-05');
    const vieta = async (funzionalita: string) => {
      await admin`insert into permesso_override (tenant_id, membership_id, sede_id, funzionalita, livello)
        values (${b.tenantId}, ${mb}, null, ${funzionalita}, 'nessuno')`;
    };
    await vieta('piano');
    await vieta('anagrafica');

    const leggi = async () => {
      const res = await chiama('GET', '/consulente/scadenze', consulente);
      expect(res.statusCode).toBe(200);
      return res.json<{ scadenze: Voce[] }>().scadenze;
    };
    expect((await leggi()).map((v) => [v.tipo, v.nome])).toEqual([
      ['campionamento', 'Tampone B'],
      ['campionamento', 'Tampone A'],
      ['fornitore', 'Latteria A'],
    ]);
    const voci = await leggi();
    expect(voci.find((v) => v.nome === 'Tampone A')?.percorso).toBe(
      `/t/${a.tenantId}/analisi/${a.s1}/${tampone}`,
    );
    expect(voci.find((v) => v.tipo === 'fornitore')?.percorso).toBe(
      `/t/${a.tenantId}/fornitori/${latte}`,
    );
    expect(voci.find((v) => v.tipo === 'fornitore')?.sedeId).toBeNull();

    await vieta('registri');
    expect((await leggi()).map((v) => v.nome)).toEqual(['Tampone A', 'Latteria A']);
    // Qualifica dei fornitori spenta: nessuna rivalutazione, come negli avvisi del worker.
    await admin`update qualifica_fornitori_config set attiva = false where tenant_id = ${a.tenantId}`;
    expect((await leggi()).map((v) => v.nome)).toEqual(['Tampone A']);
  });

  // F-436: azioni concordate nei verbali di visita chiusi e non ancora fatte.
  it('azioni dei verbali: solo verbali chiusi, azioni non fatte, sedi consentite', async () => {
    const consulente = await utente('Sara');
    const a = await azienda();
    const id = randomUUID();
    await admin`insert into membership (id, utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
      values (${id}, ${consulente.id}, ${a.tenantId}, 'consulente', 'attivo', false)`;
    await admin`insert into membership_sede (tenant_id, membership_id, sede_id) values (${a.tenantId}, ${id}, ${a.s1})`;
    const verbale = async (sedeId: string, chiuso: boolean, azioni: object[]) => {
      const v = randomUUID();
      await admin`insert into verbale_visita (id, tenant_id, sede_id, data_visita, azioni, redatto_da, stato, chiuso_il, chiuso_da)
        values (${v}, ${a.tenantId}, ${sedeId}, '2021-01-02', ${admin.json(azioni as never)}, ${consulente.id},
          ${chiuso ? 'chiuso' : 'bozza'}, ${chiuso ? new Date() : null}, ${chiuso ? consulente.id : null})`;
      return v;
    };
    const azione = (descrizione: string, scadenza: string, fattaIl?: string) => ({
      id: randomUUID(),
      descrizione,
      responsabile: 'Titolare',
      scadenza,
      rilievoId: null,
      ...(fattaIl ? { fattaIl } : {}),
    });
    const cappa = azione('Pulire la cappa', '2021-01-10');
    const v1 = await verbale(a.s1, true, [cappa, azione('Già fatta', '2021-01-10', '2021-01-05')]);
    await verbale(a.s1, false, [azione('In bozza', '2021-01-10')]);
    await verbale(a.s2, true, [azione('Altra sede', '2021-01-10')]);

    const res = await chiama('GET', '/consulente/scadenze', consulente);
    const voci = res.json<{ scadenze: Voce[] }>().scadenze;
    expect(voci.map((v) => [v.tipo, v.nome])).toEqual([
      ['azione_verbale', 'Pulire la cappa — Titolare'],
    ]);
    expect(voci[0]?.id).toBe(cappa.id);
    expect(voci[0]?.stato).toBe('scaduta');
    expect(voci[0]?.percorso).toBe(`/t/${a.tenantId}/verbali/${a.s1}/${v1}`);
  });
});
