/** Esportazioni PDF (F-076): richiesta, permessi, solo le proprie, link a scadenza, audit. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Export {
  id: string;
  stato: string;
  url: string | null;
  sedeId: string | null;
}

describe('esportazioni', () => {
  it('richiesta accodata con audit; stato, url firmato e scadenza; solo le proprie', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const res = await chiama('POST', `${t}/export`, amministratore, { tipo: 'prova' });
    expect(res.statusCode).toBe(202);
    const e = res.json<Export>();
    expect(e).toMatchObject({ stato: 'in_coda', url: null, sedeId: null });
    expect(appTest.exportAccodati).toContainEqual({ tenantId, exportId: e.id });
    const [voce] = await admin<{ azione: string }[]>`
      select azione from audit_log where tenant_id = ${tenantId} and entita_id = ${e.id}`;
    expect(voce?.azione).toBe('export');

    // Il worker completa: file generato, scadenza tra 7 giorni.
    const fileId = randomUUID();
    const [u] = await admin<
      { richiesto_da: string }[]
    >`select richiesto_da from export_job where id = ${e.id}`;
    await admin`insert into file (id, tenant_id, funzionalita, chiave_storage, nome_originale, mime, dimensione, sha256, stato, caricato_da)
      values (${fileId}, ${tenantId}, 'export', ${`t/${tenantId}/${fileId}`}, 'prova.pdf', 'application/pdf', 10, ${'a'.repeat(64)}, 'caricato', ${u?.richiesto_da ?? ''})`;
    await admin`update export_job set stato = 'completato', file_id = ${fileId}, impronta = ${'b'.repeat(64)},
      completato_il = now(), scade_il = now() + interval '7 days' where id = ${e.id}`;
    const letto = (await chiama('GET', `${t}/export/${e.id}`, amministratore)).json<Export>();
    expect(letto.stato).toBe('completato');
    expect(decodeURIComponent(letto.url ?? '')).toContain(`t/${tenantId}/${fileId}`);
    expect(
      (await chiama('GET', `${t}/export`, amministratore)).json<{ export: Export[] }>().export,
    ).toHaveLength(1);

    await admin`update export_job set scade_il = now() - interval '1 minute' where id = ${e.id}`;
    expect(
      (await chiama('GET', `${t}/export/${e.id}`, amministratore)).json<Export>(),
    ).toMatchObject({
      stato: 'scaduto',
      url: null,
    });

    // Un altro utente con export non vede la richiesta altrui.
    const responsabile = await membro('responsabile_haccp', [s1]);
    expect((await chiama('GET', `${t}/export/${e.id}`, responsabile)).statusCode).toBe(404);
    expect(
      (await chiama('GET', `${t}/export`, responsabile)).json<{ export: Export[] }>().export,
    ).toEqual([]);
    // Sede fuori ambito ⇒ 403/404; sede propria ⇒ ok.
    expect([403, 404]).toContain(
      (await chiama('POST', `${t}/export`, responsabile, { tipo: 'prova', sedeId: s2 })).statusCode,
    );
    expect(
      (await chiama('POST', `${t}/export`, responsabile, { tipo: 'prova', sedeId: s1 })).statusCode,
    ).toBe(202);
    // Dipendente senza export.
    const dipendente = await membro('dipendente', [s1]);
    expect((await chiama('POST', `${t}/export`, dipendente, { tipo: 'prova' })).statusCode).toBe(
      403,
    );
    expect(
      (await chiama('POST', `${t}/export`, amministratore, { tipo: 'altro' })).statusCode,
    ).toBe(400);
    // Altra azienda.
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/export/${e.id}`, altra.amministratore)).statusCode,
    ).toBe(404);
  });

  it('F-077: registri con sede e periodo validi; permessi su registri e sede', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const chiedi = (u: Parameters<typeof chiama>[2], corpo: object) =>
      chiama('POST', `${t}/export`, u, { tipo: 'registri', ...corpo });
    expect((await chiedi(amministratore, { dal: '2026-09-01', al: '2026-09-30' })).statusCode).toBe(
      400,
    );
    expect(
      (await chiedi(amministratore, { sedeId: s1, dal: '2026-09-30', al: '2026-09-01' }))
        .statusCode,
    ).toBe(400);
    expect(
      (await chiedi(amministratore, { sedeId: s1, dal: '2025-01-01', al: '2026-09-30' }))
        .statusCode,
    ).toBe(400);
    const ok = await chiedi(amministratore, { sedeId: s1, dal: '2026-09-01', al: '2026-09-30' });
    expect(ok.statusCode).toBe(202);
    expect(ok.json()).toMatchObject({
      tipo: 'registri',
      sedeId: s1,
      dal: '2026-09-01',
      al: '2026-09-30',
    });
    const [riga] = await admin<
      { parametri: unknown }[]
    >`select parametri from export_job where id = ${ok.json<{ id: string }>().id}`;
    expect(riga?.parametri).toEqual({ dal: '2026-09-01', al: '2026-09-30' });
    expect(appTest.exportAccodati).toContainEqual({
      tenantId,
      exportId: ok.json<{ id: string }>().id,
    });
    // Responsabile della sede 1: ok sulla sua sede, non sull'altra.
    const responsabile = await membro('responsabile_haccp', [s1]);
    expect(
      (await chiedi(responsabile, { sedeId: s1, dal: '2026-09-01', al: '2026-09-01' })).statusCode,
    ).toBe(202);
    expect([403, 404]).toContain(
      (await chiedi(responsabile, { sedeId: s2, dal: '2026-09-01', al: '2026-09-01' })).statusCode,
    );
    // Export senza lettura dei registri: negato.
    await admin`insert into permesso_override (tenant_id, membership_id, funzionalita, livello, approvazione)
      select tenant_id, id, 'registri', 'nessuno', false from membership
      where tenant_id = ${tenantId} and ruolo = 'responsabile_haccp'`;
    expect(
      (await chiedi(responsabile, { sedeId: s1, dal: '2026-09-01', al: '2026-09-01' })).statusCode,
    ).toBe(403);
  });

  it('F-078: piano per versione; la sede è quella del piano; permessi su piano ed export', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const crea = async (sedeId: string | null) => {
      const id = (
        await chiama('POST', `${t}/piani`, amministratore, { titolo: 'Piano HACCP', sedeId })
      ).json<{ id: string }>().id;
      return (await chiama('GET', `${t}/piani/${id}`, amministratore)).json<{
        piano: { versione: { id: string } };
      }>().piano.versione.id;
    };
    const vSede2 = await crea(s2);
    const vAziendale = await crea(null);
    expect(
      (await chiama('POST', `${t}/export`, amministratore, { tipo: 'piano' })).statusCode,
    ).toBe(400);
    const ok = await chiama('POST', `${t}/export`, amministratore, {
      tipo: 'piano',
      versioneId: vSede2,
    });
    expect(ok.statusCode).toBe(202);
    expect(ok.json()).toMatchObject({ tipo: 'piano', sedeId: s2, versione: 1 });
    const responsabile = await membro('responsabile_haccp', [s1]);
    expect(
      (await chiama('POST', `${t}/export`, responsabile, { tipo: 'piano', versioneId: vSede2 }))
        .statusCode,
    ).toBe(404);
    expect(
      (await chiama('POST', `${t}/export`, responsabile, { tipo: 'piano', versioneId: vAziendale }))
        .statusCode,
    ).toBe(202);
    // F-332: la versione è in bozza e il Dipendente vede solo quella in vigore: non trovata.
    const dipendente = await membro('dipendente', [s1]);
    expect(
      (await chiama('POST', `${t}/export`, dipendente, { tipo: 'piano', versioneId: vAziendale }))
        .statusCode,
    ).toBe(404);
    expect(
      (
        await chiama('POST', `${t}/export`, amministratore, {
          tipo: 'piano',
          versioneId: randomUUID(),
        })
      ).statusCode,
    ).toBe(404);
  });

  it('F-079: NC e pacchetto ispezione per sede e periodo; Auditor ammesso, Dipendente no', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const periodo = { dal: '2026-10-01', al: '2026-10-31' };
    const chiedi = (u: Parameters<typeof chiama>[2], tipo: string, sedeId: string) =>
      chiama('POST', `${t}/export`, u, { tipo, sedeId, ...periodo });
    expect((await chiedi(amministratore, 'nc', s1)).json()).toMatchObject({
      tipo: 'nc',
      dal: '2026-10-01',
      al: '2026-10-31',
    });
    expect((await chiedi(amministratore, 'pacchetto_ispezione', s1)).statusCode).toBe(202);
    expect(
      (
        await chiama('POST', `${t}/export`, amministratore, {
          tipo: 'pacchetto_ispezione',
          ...periodo,
        })
      ).statusCode,
    ).toBe(400);
    const auditor = await membro('auditor', [s1]);
    expect((await chiedi(auditor, 'pacchetto_ispezione', s1)).statusCode).toBe(202);
    expect([403, 404]).toContain((await chiedi(auditor, 'pacchetto_ispezione', s2)).statusCode);
    const dipendente = await membro('dipendente', [s1]);
    expect((await chiedi(dipendente, 'nc', s1)).statusCode).toBe(403);

    // F-252: il pacchetto contiene gli strumenti di misura, quindi serve anche `manutenzioni`.
    const ridotto = await membro('auditor', [s1]);
    await admin`insert into permesso_override (tenant_id, membership_id, funzionalita, livello, approvazione)
      select tenant_id, id, 'manutenzioni', 'nessuno', false from membership
      where utente_id = ${ridotto.id}`;
    expect((await chiedi(ridotto, 'pacchetto_ispezione', s1)).statusCode).toBe(403);
    expect((await chiedi(ridotto, 'nc', s1)).statusCode).toBe(202);
  });

  it('F-080: export completo solo per l’Amministratore, aziendale', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    expect(
      (await chiama('POST', `${t}/export`, amministratore, { tipo: 'completo' })).json(),
    ).toMatchObject({ tipo: 'completo', sedeId: null });
    expect(
      (await chiama('POST', `${t}/export`, amministratore, { tipo: 'completo', sedeId: s1 }))
        .statusCode,
    ).toBe(403);
    const responsabile = await membro('responsabile_haccp', '*');
    expect(
      (await chiama('POST', `${t}/export`, responsabile, { tipo: 'completo' })).statusCode,
    ).toBe(403);
    const consulente = await membro('consulente', '*');
    expect((await chiama('POST', `${t}/export`, consulente, { tipo: 'completo' })).statusCode).toBe(
      403,
    );
  });

  it('F-298: riferimento letto dai dati dell’azienda, mai da quelli di un’altra', async () => {
    const { t, tenantId, s1, amministratore } = await azienda();
    const [sede] = await admin<{ nome: string }[]>`select nome from sede where id = ${s1}`;
    const reg = await chiama('POST', `${t}/export`, amministratore, {
      tipo: 'registri',
      sedeId: s1,
      dal: '2026-12-01',
      al: '2026-12-22',
    });
    expect(reg.json()).toMatchObject({ riferimento: sede?.nome, lotto: null });

    // Etichette: una del proprio prodotto, una (forzata) con il prodotto di un'altra azienda.
    const altra = await azienda();
    const mia = randomUUID();
    const sua = randomUUID();
    await admin`insert into ricetta (id, tenant_id, nome, tipo) values (${mia}, ${tenantId}, 'Torta di mele', 'prodotto')`;
    await admin`insert into ricetta (id, tenant_id, nome, tipo) values (${sua}, ${altra.tenantId}, 'Segreto altrui', 'prodotto')`;
    const [u] = await admin<{ richiesto_da: string }[]>`
      select richiesto_da from export_job where id = ${reg.json<Export>().id}`;
    for (const [ricettaId, lotto] of [
      [mia, 'L-1'],
      [sua, 'L-2'],
    ] as const)
      await admin`insert into export_job (tenant_id, richiesto_da, tipo, parametri)
        values (${tenantId}, ${u?.richiesto_da ?? ''}, 'etichetta_prodotto',
          ${admin.json({ ricettaId, lotto, dataProduzione: null })})`;
    const elenco = (await chiama('GET', `${t}/export`, amministratore)).json<{
      export: (Export & { riferimento: string | null; lotto: string | null })[];
    }>().export;
    const etichette = elenco.filter((e) => e.lotto);
    expect(etichette.map((e) => [e.lotto, e.riferimento]).sort()).toEqual([
      ['L-1', 'Torta di mele'],
      ['L-2', null],
    ]);
    expect(JSON.stringify(elenco)).not.toContain('Segreto altrui');
  });
});
