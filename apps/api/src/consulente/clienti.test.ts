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
