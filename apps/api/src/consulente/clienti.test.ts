/** "I miei clienti" (F-023): aziende del consulente, sintesi nell'ambito, cambio di azienda. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda, utente } = scenario(appTest);
const { admin } = appTest;

interface Cliente {
  tenantId: string;
  sedi: number;
  punti: number;
  puntiDaConfigurare: number;
  ncAperte: number;
  mancati: number;
  scadenze: number;
  stato: string;
}

describe('i miei clienti', () => {
  it('solo le aziende da consulente, sintesi nell’ambito delle proprie sedi', async () => {
    const consulente = await utente('Anna');
    const membro = async (tenantId: string, ruolo: string, sedi: string[] | '*') => {
      const id = randomUUID();
      await admin`insert into membership (id, utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
        values (${id}, ${consulente.id}, ${tenantId}, ${ruolo}, 'attivo', ${sedi === '*'})`;
      if (sedi !== '*')
        for (const s of sedi)
          await admin`insert into membership_sede (tenant_id, membership_id, sede_id) values (${tenantId}, ${id}, ${s})`;
    };
    const a = await azienda();
    const b = await azienda();
    const c = await azienda();
    await membro(a.tenantId, 'consulente', [a.s1]);
    await membro(b.tenantId, 'consulente', '*');
    await membro(c.tenantId, 'dipendente', '*');
    // A: un punto da configurare nella sede 1, una NC nella sede 2 (fuori dall'ambito).
    await chiama('POST', `${a.t}/sedi/${a.s1}/punti-controllo/guidata`, a.amministratore, {
      template: 'temperatura',
      apparecchi: [{ nome: 'Frigo' }],
    });
    await chiama('POST', `${a.t}/sedi/${a.s2}/nc`, a.amministratore, {
      titolo: 'Muffa in cella',
      rilevataIl: new Date().toISOString(),
    });

    const res = await chiama('GET', '/consulente/clienti', consulente);
    expect(res.statusCode).toBe(200);
    const clienti = res.json<{ clienti: Cliente[] }>().clienti;
    expect(clienti.map((x) => x.tenantId).sort()).toEqual([a.tenantId, b.tenantId].sort());
    expect(clienti.find((x) => x.tenantId === a.tenantId)).toMatchObject({
      sedi: 1,
      punti: 1,
      puntiDaConfigurare: 1,
      ncAperte: 0,
      stato: 'da_configurare',
    });
    expect(clienti.find((x) => x.tenantId === b.tenantId)).toMatchObject({
      sedi: 2,
      punti: 0,
      stato: 'da_configurare',
    });
    expect((await chiama('GET', '/consulente/clienti', a.amministratore)).json()).toEqual({
      clienti: [],
    });
  });

  it('F-075: mancati e scadenze nell’ambito; semaforo attenzione o in ordine', async () => {
    const consulente = await utente('Bruno');
    const d = await azienda();
    const e = await azienda();
    for (const [x, sedi] of [
      [d, [d.s1]],
      [e, '*'],
    ] as const) {
      const id = randomUUID();
      await admin`insert into membership (id, utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
        values (${id}, ${consulente.id}, ${x.tenantId}, 'consulente', 'attivo', ${sedi === '*'})`;
      if (sedi !== '*')
        for (const s of sedi)
          await admin`insert into membership_sede (tenant_id, membership_id, sede_id) values (${x.tenantId}, ${id}, ${s})`;
    }
    const puntoConfigurato = async (x: typeof d, sedeId: string) => {
      const modelloId = (
        await chiama('POST', `${x.t}/modelli-registro/da-template`, x.amministratore, {
          codice: 'temperatura',
        })
      ).json<{ id: string }>().id;
      // ESEMPIO – da definire dal consulente HACCP: limite usato solo per la prova.
      return (
        await chiama('POST', `${x.t}/sedi/${sedeId}/punti-controllo`, x.amministratore, {
          nome: 'Frigo',
          modelloId,
          limiti: { temperatura: { max: 4 } },
          frequenza: { tipo: 'a_evento' },
        })
      ).json<{ id: string }>().id;
    };
    const p1 = await puntoConfigurato(d, d.s1);
    const p2 = await puntoConfigurato(d, d.s2);
    await puntoConfigurato(e, e.s1);
    const mancato = (x: typeof d, sedeId: string, punto: string) =>
      admin`insert into controllo_atteso (tenant_id, sede_id, punto_controllo_id, finestra_inizio, finestra_fine, stato)
        values (${x.tenantId}, ${sedeId}, ${punto}, now() - interval '2 days', now() - interval '47 hours', 'mancato')`;
    await mancato(d, d.s1, p1);
    await mancato(d, d.s2, p2);
    // Attestato aziendale scaduto; manutenzione scaduta nella sede 2 (fuori ambito).
    const addetto = randomUUID();
    await admin`insert into addetto (id, tenant_id, nome, cognome) values (${addetto}, ${d.tenantId}, 'Ahmed', 'Rossi')`;
    await admin`insert into attestato_formazione (tenant_id, addetto_id, tipo, rilasciato_il, scade_il)
      values (${d.tenantId}, ${addetto}, 'Alimentarista', '2020-01-01', '2021-01-01')`;
    const attrezzatura = randomUUID();
    await admin`insert into attrezzatura (id, tenant_id, sede_id, nome) values (${attrezzatura}, ${d.tenantId}, ${d.s2}, 'Forno')`;
    await admin`insert into manutenzione_piano (tenant_id, sede_id, attrezzatura_id, descrizione, frequenza, prossima_il)
      values (${d.tenantId}, ${d.s2}, ${attrezzatura}, 'Taratura', ${admin.json({ ogni: 1, unita: 'mesi' })}, '2021-01-01')`;

    const clienti = (await chiama('GET', '/consulente/clienti', consulente)).json<{
      clienti: Cliente[];
    }>().clienti;
    expect(clienti.find((x) => x.tenantId === d.tenantId)).toMatchObject({
      punti: 1,
      mancati: 1,
      scadenze: 1,
      ncAperte: 0,
      stato: 'attenzione',
    });
    expect(clienti.find((x) => x.tenantId === e.tenantId)).toMatchObject({
      mancati: 0,
      scadenze: 0,
      stato: 'in_ordine',
    });
  });

  it('cambio di azienda senza nuovo login: nessun dato del cliente A nel cliente B', async () => {
    const consulente = await utente('Anna');
    const a = await azienda();
    const b = await azienda();
    for (const x of [a, b])
      await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
        values (${consulente.id}, ${x.tenantId}, 'consulente', 'attivo', true)`;
    await chiama('POST', `${a.t}/fornitori`, a.amministratore, { ragioneSociale: 'Solo di A' });
    const nomi = async (t: string) =>
      (await chiama('GET', `${t}/fornitori`, consulente))
        .json<{ fornitori: { ragioneSociale: string }[] }>()
        .fornitori.map((f) => f.ragioneSociale);
    expect(await nomi(a.t)).toEqual(['Solo di A']);
    expect(await nomi(b.t)).toEqual([]);
    expect(await nomi(a.t)).toEqual(['Solo di A']);
  });
});
