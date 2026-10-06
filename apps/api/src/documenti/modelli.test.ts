/** Modelli di documento (F-164): piattaforma in sola lettura, copia, modifica, isolamento. */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Modello {
  id: string;
  origine: string;
  daModello: string | null;
  titolo: string;
  categoriaId: string | null;
  sezioni: { titolo: string; campi: { id: string }[] }[];
  attivo: boolean;
}

describe('modelli di documento', () => {
  it('copia di un modello della piattaforma nella categoria proposta, modifica e audit', async () => {
    const { t, tenantId, s1, amministratore, membro } = await azienda();
    const dipendente = await membro('dipendente', [s1]);
    const schede = (
      await chiama('POST', `${t}/categorie-documento`, amministratore, { nome: 'Schede tecniche' })
    ).json<{ id: string }>().id;

    const elenco = (await chiama('GET', `${t}/modelli-documento`, dipendente)).json<{
      modelli: Modello[];
    }>().modelli;
    expect(elenco.every((m) => m.origine === 'piattaforma')).toBe(true);
    expect(elenco.map((m) => m.id)).toContain('scheda-tecnica-prodotto');

    // Il Dipendente legge ma non crea; la piattaforma non si modifica.
    expect(
      (await chiama('POST', `${t}/modelli-documento/scheda-tecnica-prodotto/copia`, dipendente))
        .statusCode,
    ).toBe(403);
    expect(
      (
        await chiama('PATCH', `${t}/modelli-documento/scheda-tecnica-prodotto`, amministratore, {
          titolo: 'X',
        })
      ).statusCode,
    ).toBe(404);

    const copia = await chiama(
      'POST',
      `${t}/modelli-documento/scheda-tecnica-prodotto/copia`,
      amministratore,
    );
    expect(copia.statusCode).toBe(201);
    const m = copia.json<Modello>();
    expect(m).toMatchObject({
      origine: 'azienda',
      daModello: 'scheda-tecnica-prodotto',
      categoriaId: schede,
      titolo: 'Scheda tecnica di prodotto (esempio)',
    });

    const sezioni = [
      ...m.sezioni,
      {
        titolo: 'Lotto',
        campi: [{ id: 'lotto', etichetta: 'Lotto', tipo: 'testo', obbligatorio: true }],
      },
    ];
    const mod = await chiama('PATCH', `${t}/modelli-documento/${m.id}`, amministratore, {
      titolo: 'Scheda tecnica — Ragù',
      sezioni,
    });
    expect(mod.json<Modello>()).toMatchObject({ titolo: 'Scheda tecnica — Ragù' });
    expect(mod.json<Modello>().sezioni.at(-1)?.campi[0]?.id).toBe('lotto');
    expect(
      codiceErrore(
        await chiama('PATCH', `${t}/modelli-documento/${m.id}`, amministratore, {
          categoriaId: '00000000-0000-4000-8000-000000000000',
        }),
      ),
    ).toBe('CATEGORIA_NON_VALIDA');
    expect(
      (
        await chiama('PATCH', `${t}/modelli-documento/${m.id}`, amministratore, {
          sezioni: [{ titolo: 'S', campi: [{ id: 'x', etichetta: 'X', tipo: 'scelta' }] }],
        })
      ).statusCode,
    ).toBe(400);
    await chiama('PATCH', `${t}/modelli-documento/${m.id}`, amministratore, { attivo: false });
    expect(
      (await chiama('GET', `${t}/modelli-documento`, amministratore))
        .json<{ modelli: Modello[] }>()
        .modelli.some((x) => x.id === m.id),
    ).toBe(false);

    // Nuovo da zero.
    const nuovo = await chiama('POST', `${t}/modelli-documento`, amministratore, {
      titolo: 'Verbale di consegna',
      sezioni: [{ titolo: 'Dati', campi: [{ id: 'data', etichetta: 'Data', tipo: 'data' }] }],
    });
    expect(nuovo.statusCode).toBe(201);

    // Un'altra azienda non vede i modelli di questa.
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/modelli-documento/${m.id}`, altra.amministratore))
        .statusCode,
    ).toBe(404);
    expect(
      (await chiama('GET', `${altra.t}/modelli-documento?tutti=true`, altra.amministratore))
        .json<{ modelli: Modello[] }>()
        .modelli.filter((x) => x.origine === 'azienda'),
    ).toEqual([]);

    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log where tenant_id = ${tenantId} and entita_tipo = 'modello_documento'
       order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'modifica', 'modifica', 'crea']);
  });

  it('F-165: richiesta dei moduli vuoti (documento e foglio di registro) con ambito e permessi', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const esporta = (u: Parameters<typeof chiama>[2], corpo: object) =>
      chiama('POST', `${t}/export`, u, corpo);
    expect(
      (
        await esporta(amministratore, {
          tipo: 'modulo_vuoto',
          modelloId: 'scheda-tecnica-prodotto',
        })
      ).statusCode,
    ).toBe(202);
    expect(
      (await esporta(amministratore, { tipo: 'modulo_vuoto', modelloId: 'inesistente' }))
        .statusCode,
    ).toBe(404);
    expect((await esporta(amministratore, { tipo: 'modulo_vuoto' })).statusCode).toBe(400);
    const dipendente = await membro('dipendente', [s1]);
    expect(
      (await esporta(dipendente, { tipo: 'modulo_vuoto', modelloId: 'scheda-tecnica-prodotto' }))
        .statusCode,
    ).toBe(403);

    const modelloId = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'temperatura',
      })
    ).json<{ id: string }>().id;
    const punto = async (sede: string) =>
      (
        await chiama('POST', `${t}/sedi/${sede}/punti-controllo`, amministratore, {
          nome: 'Frigo 1',
          modelloId,
          frequenza: { tipo: 'a_evento' },
        })
      ).json<{ id: string }>().id;
    const p1 = await punto(s1);
    const p2 = await punto(s2);
    const ok = await esporta(amministratore, {
      tipo: 'registro_vuoto',
      modelloRegistroId: modelloId,
      sedeId: s1,
      puntoId: p1,
      righe: 30,
    });
    expect(ok.statusCode).toBe(202);
    const [job] = await admin<{ parametri: unknown }[]>`
      select parametri from export_job where id = ${ok.json<{ id: string }>().id}`;
    expect(job?.parametri).toEqual({ modelloRegistroId: modelloId, puntoId: p1, righe: 30 });
    expect(
      (
        await esporta(amministratore, {
          tipo: 'registro_vuoto',
          modelloRegistroId: modelloId,
          sedeId: s1,
          puntoId: p2,
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await esporta(amministratore, {
          tipo: 'registro_vuoto',
          modelloRegistroId: modelloId,
          righe: 2,
        })
      ).statusCode,
    ).toBe(400);
  });
});
