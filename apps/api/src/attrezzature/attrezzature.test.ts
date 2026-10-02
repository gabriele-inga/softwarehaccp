/** Attrezzature (F-047): CRUD per sede, QR proprio, collegamento ai punti, isolamento, audit. */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Attrezzatura {
  id: string;
  nome: string;
  localeId: string | null;
  attiva: boolean;
}

describe('attrezzature', () => {
  it('creazione, scheda con i punti collegati, modifica e audit', async () => {
    const { t, s1, amministratore } = await azienda();
    const cucina = (
      await chiama('POST', `${t}/sedi/${s1}/locali`, amministratore, { nome: 'Cucina' })
    ).json<{ id: string }>().id;
    const res = await chiama('POST', `${t}/sedi/${s1}/attrezzature`, amministratore, {
      nome: 'Frigo carni',
      localeId: cucina,
      tipo: 'Frigorifero',
      marcaModello: '',
      matricola: 'SN-1',
    });
    expect(res.statusCode).toBe(201);
    const frigo = res.json<Attrezzatura>();
    expect(frigo).toMatchObject({ localeId: cucina, marcaModello: null, attiva: true });

    const [punto] = (
      await chiama('POST', `${t}/sedi/${s1}/punti-controllo/guidata`, amministratore, {
        template: 'temperatura',
        apparecchi: [{ nome: 'Frigo carni' }],
      })
    ).json<{ punti: { id: string }[] }>().punti;
    const patchPunto = await chiama(
      'PATCH',
      `${t}/sedi/${s1}/punti-controllo/${punto?.id ?? ''}`,
      amministratore,
      { attrezzaturaId: frigo.id },
    );
    expect(patchPunto.json()).toMatchObject({ attrezzaturaId: frigo.id });

    const scheda = await chiama('GET', `${t}/sedi/${s1}/attrezzature/${frigo.id}`, amministratore);
    expect(scheda.json()).toMatchObject({
      nome: 'Frigo carni',
      punti: [{ id: punto?.id, nome: 'Frigo carni', attivo: true }],
      interventi: [],
    });

    const mod = await chiama('PATCH', `${t}/sedi/${s1}/attrezzature/${frigo.id}`, amministratore, {
      nome: 'Frigo carni 2',
      attiva: false,
    });
    expect(mod.json()).toMatchObject({ nome: 'Frigo carni 2', attiva: false });
    const audit = await admin<{ azione: string; prima: unknown; dopo: unknown }[]>`
      select azione, prima, dopo from audit_log
      where entita_tipo = 'attrezzatura' and entita_id = ${frigo.id} order by id`;
    expect(audit.map((a) => a.azione)).toEqual(['crea', 'modifica']);
    expect(audit[1]).toMatchObject({
      prima: { nome: 'Frigo carni', attiva: true },
      dopo: { nome: 'Frigo carni 2', attiva: false },
    });

    const pdf = await chiama(
      'GET',
      `${t}/sedi/${s1}/attrezzature/${frigo.id}/etichetta.pdf`,
      amministratore,
    );
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('QR: risolve la scheda per chi la può vedere; permessi e isolamento di sede', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const a = (
      await chiama('POST', `${t}/sedi/${s1}/attrezzature`, amministratore, { nome: 'Friggitrice' })
    ).json<Attrezzatura>();
    const [riga] = await admin<{ qr_token: string }[]>`
      select qr_token from attrezzatura where id = ${a.id}`;
    const token = riga?.qr_token ?? '';
    const dipendente = await membro('dipendente', [s1]);
    expect((await chiama('GET', `${t}/qr/${token}`, dipendente)).json()).toEqual({
      sedeId: s1,
      puntoId: null,
      attrezzaturaId: a.id,
      nome: 'Friggitrice',
    });
    // Il Dipendente vede (manutenzioni) ma non modifica.
    expect((await chiama('GET', `${t}/sedi/${s1}/attrezzature`, dipendente)).statusCode).toBe(200);
    expect(
      (await chiama('POST', `${t}/sedi/${s1}/attrezzature`, dipendente, { nome: 'x' })).statusCode,
    ).toBe(403);

    // Altra sede: invisibile; locale e punti di un'altra sede rifiutati.
    const dipendente2 = await membro('dipendente', [s2]);
    expect((await chiama('GET', `${t}/qr/${token}`, dipendente2)).statusCode).toBe(404);
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/attrezzature/${a.id}`, dipendente2)).statusCode,
    ).toBe(404);
    expect(
      (await chiama('GET', `${t}/sedi/${s2}/attrezzature/${a.id}`, amministratore)).statusCode,
    ).toBe(404);
    const bar = (
      await chiama('POST', `${t}/sedi/${s2}/locali`, amministratore, { nome: 'Bar' })
    ).json<{ id: string }>().id;
    expect(
      codiceErrore(
        await chiama('POST', `${t}/sedi/${s1}/attrezzature`, amministratore, {
          nome: 'x',
          localeId: bar,
        }),
      ),
    ).toBe('LOCALE_NON_VALIDO');
    const [punto2] = (
      await chiama('POST', `${t}/sedi/${s2}/punti-controllo/guidata`, amministratore, {
        template: 'temperatura',
        apparecchi: [{ nome: 'Frigo bar' }],
      })
    ).json<{ punti: { id: string }[] }>().punti;
    expect(
      codiceErrore(
        await chiama(
          'PATCH',
          `${t}/sedi/${s2}/punti-controllo/${punto2?.id ?? ''}`,
          amministratore,
          {
            attrezzaturaId: a.id,
          },
        ),
      ),
    ).toBe('ATTREZZATURA_NON_VALIDA');

    // Altra azienda: nulla.
    const altra = await azienda();
    expect((await chiama('GET', `${altra.t}/qr/${token}`, altra.amministratore)).statusCode).toBe(
      404,
    );
    const visibili = await admin<{ n: number }[]>`
      select count(*)::int as n from attrezzatura where tenant_id = ${tenantId}`;
    expect(visibili[0]?.n).toBe(1);
  });
});
