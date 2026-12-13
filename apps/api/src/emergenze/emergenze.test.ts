/**
 * F-209: tipi di emergenza (config_registri), attivazione in due passaggi con NC, timeline e
 * notifica, passi e note, chiusura con l'approvazione; audit, isolamento per sede e tenant.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Dettaglio {
  id: string;
  nomeTipo: string;
  ncId: string | null;
  ncCodice: string | null;
  passiFatti: number[];
  numeroPassi: number;
  chiusaIl: string | null;
  eventi: { tipo: string; passo: number | null; testo: string | null; utente: string }[];
}

// ESEMPIO – valore dimostrativo: tipo e passi scritti dall'azienda.
const tipo = {
  nome: 'Guasto del freddo',
  descrizione: null,
  passi: [
    { testo: 'Sposta gli alimenti nel frigo di riserva', responsabile: 'Cuoco' },
    { testo: 'Chiama il tecnico', responsabile: null },
  ],
  contatti: 'Tecnico: 000 000000 (demo)',
  gravitaId: null,
  ruoliAvviso: ['responsabile_haccp'],
  tracciabilita: false,
  attivo: true,
};

describe('emergenze', () => {
  it('tipi, attivazione con NC e notifica, timeline, chiusura', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const dipendente = await membro('dipendente', [s1]);

    // Tipi: li scrive chi configura i registri.
    expect((await chiama('POST', `${t}/emergenze/tipi`, dipendente, tipo)).statusCode).toBe(403);
    expect(
      (
        await chiama('POST', `${t}/emergenze/tipi`, amministratore, {
          ...tipo,
          gravitaId: randomUUID(),
        })
      ).statusCode,
    ).toBe(422);
    const creato = await chiama('POST', `${t}/emergenze/tipi`, amministratore, tipo);
    expect(creato.statusCode).toBe(201);
    const tipoId = creato.json<{ id: string }>().id;
    const elenco = await chiama('GET', `${t}/emergenze/tipi`, dipendente);
    expect(elenco.json<{ tipi: { nome: string }[] }>().tipi.map((x) => x.nome)).toEqual([
      'Guasto del freddo',
    ]);

    // Attivazione: senza la conferma no; il dipendente sì, nella sua sede.
    const base = `${t}/sedi/${s1}/emergenze`;
    const attiva = { tipoId, motivo: 'Cella a 12 °C alle 7:30' };
    expect((await chiama('POST', base, dipendente, attiva)).statusCode).toBe(400);
    expect(
      (await chiama('POST', base, dipendente, { ...attiva, conferma: false })).statusCode,
    ).toBe(400);
    expect(
      [403, 404].includes(
        (
          await chiama('POST', `${t}/sedi/${s2}/emergenze`, dipendente, {
            ...attiva,
            conferma: true,
          })
        ).statusCode,
      ),
    ).toBe(true);
    const attivata = await chiama('POST', base, dipendente, { ...attiva, conferma: true });
    expect(attivata.statusCode).toBe(201);
    const e = attivata.json<Dettaglio>();
    expect(e).toMatchObject({ nomeTipo: 'Guasto del freddo', numeroPassi: 2, passiFatti: [] });
    expect(e.ncId).not.toBeNull();
    expect(e.ncCodice).toMatch(/^NC-/);
    expect(e.eventi.map((x) => x.tipo)).toEqual(['attivazione']);
    const [nc] = await admin<{ titolo: string; sede_id: string }[]>`
      select titolo, sede_id from non_conformita where id = ${e.ncId}`;
    expect(nc).toEqual({ titolo: 'Emergenza: Guasto del freddo', sede_id: s1 });
    const [avviso] = await admin<{ destinatari: { ruoli: string[] }; link: string }[]>`
      select destinatari, link from notifica_outbox
      where tenant_id = ${tenantId} and evento = 'emergenza.attivata'`;
    expect(avviso?.destinatari.ruoli).toEqual(['responsabile_haccp']);
    expect(avviso?.link).toBe(`/t/${tenantId}/emergenze/${e.id}`);

    // Timeline: passi fatti e note; passo inesistente no.
    const eventi = `${base}/${e.id}/eventi`;
    expect(
      (await chiama('POST', eventi, dipendente, { tipo: 'passo', passo: 5, testo: null }))
        .statusCode,
    ).toBe(422);
    expect(
      (await chiama('POST', eventi, dipendente, { tipo: 'passo', passo: 1, testo: null }))
        .statusCode,
    ).toBe(201);
    const nota = await chiama('POST', eventi, dipendente, {
      tipo: 'nota',
      testo: 'Tecnico in arrivo',
    });
    expect(nota.json<Dettaglio>().passiFatti).toEqual([1]);
    expect(nota.json<Dettaglio>().eventi.map((x) => x.tipo)).toEqual([
      'attivazione',
      'passo',
      'nota',
    ]);
    // Foto di un file mai caricato: no.
    expect(
      (
        await chiama('POST', eventi, dipendente, {
          tipo: 'foto',
          fileId: randomUUID(),
          testo: null,
        })
      ).statusCode,
    ).toBe(422);

    // Il tipo cambia: l'emergenza attivata resta com'era.
    expect(
      (
        await chiama('PUT', `${t}/emergenze/tipi/${tipoId}`, amministratore, {
          ...tipo,
          nome: 'Guasto frigo',
          passi: [],
        })
      ).statusCode,
    ).toBe(200);
    const letta = await chiama('GET', `${base}/${e.id}`, dipendente);
    expect(letta.json<Dettaglio>()).toMatchObject({
      nomeTipo: 'Guasto del freddo',
      numeroPassi: 2,
    });

    // Chiusura: serve l'approvazione; una volta sola; poi niente eventi.
    const chiusura = `${base}/${e.id}/chiusura`;
    expect(
      (await chiama('POST', chiusura, dipendente, { esito: 'Cella riparata' })).statusCode,
    ).toBe(403);
    const chiusa = await chiama('POST', chiusura, amministratore, { esito: 'Cella riparata' });
    expect(chiusa.statusCode).toBe(200);
    expect(chiusa.json<Dettaglio>().chiusaIl).not.toBeNull();
    expect((await chiama('POST', chiusura, amministratore, { esito: 'di nuovo' })).statusCode).toBe(
      409,
    );
    expect(
      (await chiama('POST', eventi, dipendente, { tipo: 'nota', testo: 'tardi' })).statusCode,
    ).toBe(409);
    const audit = await admin<{ azione: string; entita_tipo: string }[]>`
      select azione, entita_tipo from audit_log
      where tenant_id = ${tenantId} and entita_tipo in ('emergenza', 'emergenza_tipo')
      order by progressivo`;
    expect(audit.map((a) => `${a.entita_tipo}:${a.azione}`)).toEqual(
      expect.arrayContaining([
        'emergenza_tipo:crea',
        'emergenza_tipo:modifica',
        'emergenza:crea',
        'emergenza:aggiorna',
        'emergenza:chiude',
      ]),
    );

    // Tipo disattivato: non si attiva.
    await chiama('PUT', `${t}/emergenze/tipi/${tipoId}`, amministratore, {
      ...tipo,
      attivo: false,
    });
    expect((await chiama('POST', base, dipendente, { ...attiva, conferma: true })).statusCode).toBe(
      422,
    );

    // Altro tenant: né l'emergenza né il tipo.
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/sedi/${altra.s1}/emergenze/${e.id}`, altra.amministratore))
        .statusCode,
    ).toBe(404);
    expect(
      (
        await chiama('POST', `${altra.t}/sedi/${altra.s1}/emergenze`, altra.amministratore, {
          ...attiva,
          conferma: true,
        })
      ).statusCode,
    ).toBe(422);
  });
});
