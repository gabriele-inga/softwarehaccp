/** Ricette e preparazioni (F-142): lotti della sede, lotto interno, più livelli, audit. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

describe('preparazioni', () => {
  it('ricetta, preparazione con lotti e con un’altra preparazione; lotti di altre sedi esclusi', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const materia = async (nome: string) =>
      (await chiama('POST', `${t}/materie-prime`, amministratore, { nome })).json<{ id: string }>()
        .id;
    const farina = await materia('Farina');
    const uova = await materia('Uova');
    const modelloId = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'ricevimento',
      })
    ).json<{ id: string }>().id;
    const lotti = async (sedeId: string, righe: object[]) => {
      // ESEMPIO – da definire dal consulente HACCP: checklist usata solo per la prova.
      const punto = (
        await chiama('POST', `${t}/sedi/${sedeId}/punti-controllo`, amministratore, {
          nome: `Ricevimento ${sedeId.slice(0, 4)}`,
          modelloId,
          limiti: { imballo_integro: { atteso: true } },
          frequenza: { tipo: 'a_evento' },
        })
      ).json<{ id: string }>().id;
      const reg = randomUUID();
      await chiama('POST', `${t}/sedi/${sedeId}/registrazioni`, amministratore, {
        id: reg,
        puntoId: punto,
        eseguitaIl: new Date().toISOString(),
        valori: {
          prodotto: 'Merce',
          imballo_integro: true,
          etichetta_presente: true,
          ddt_presente: true,
          fornitore: {
            id: (
              await chiama('POST', `${t}/fornitori`, amministratore, {
                ragioneSociale: `F ${randomUUID()}`,
              })
            ).json<{ id: string }>().id,
            nome: '',
          },
        },
      });
      return (
        await chiama('POST', `${t}/sedi/${sedeId}/registrazioni/${reg}/lotti`, amministratore, {
          righe,
        })
      )
        .json<{ lotti: { id: string }[] }>()
        .lotti.map((l) => l.id);
    };
    const [lFarina, lUova, lEsaurito] = await lotti(s1, [
      { materiaPrimaId: farina, codice: 'F1' },
      { materiaPrimaId: uova, codice: 'U1' },
      { materiaPrimaId: uova, codice: 'U0' },
    ]);
    const [lAltrove] = await lotti(s2, [{ materiaPrimaId: farina, codice: 'F-S2' }]);
    await chiama('POST', `${t}/sedi/${s1}/lotti/${lEsaurito ?? ''}/esaurito`, amministratore, {
      esaurito: true,
    });

    const responsabile = await membro('responsabile_haccp', '*');
    const dipendente = await membro('dipendente', [s1]);
    const ricetta = await chiama('POST', `${t}/ricette`, responsabile, {
      nome: 'Pasta fresca',
      ingredienti: [farina, uova],
    });
    expect(ricetta.statusCode).toBe(201);
    expect((await chiama('POST', `${t}/ricette`, dipendente, { nome: 'X' })).statusCode).toBe(403);
    expect(
      (await chiama('GET', `${t}/ricette`, dipendente)).json<{ ricette: unknown[] }>().ricette,
    ).toHaveLength(1);

    const prepara = (corpo: object) =>
      chiama('POST', `${t}/sedi/${s1}/preparazioni`, dipendente, {
        nome: 'Pasta fresca',
        preparataIl: '2026-10-02T08:00:00.000Z',
        ...corpo,
      });
    const p1 = await prepara({
      ricettaId: ricetta.json<{ id: string }>().id,
      ingredienti: [{ lottoId: lFarina }, { lottoId: lUova }],
      quantita: 3,
      unita: 'kg',
    });
    expect(p1.statusCode).toBe(201);
    const pasta = p1.json<{
      id: string;
      lottoInterno: string;
      ricetta: string;
      ingredienti: { codiceLotto: string; materia: string }[];
    }>();
    expect(pasta.lottoInterno).toBe('20261002-1');
    expect(pasta.ricetta).toBe('Pasta fresca');
    expect(pasta.ingredienti.map((i) => `${i.materia}:${i.codiceLotto}`)).toEqual([
      'Farina:F1',
      'Uova:U1',
    ]);

    // Una preparazione fatta con la pasta (secondo livello).
    const p2 = await prepara({ nome: 'Lasagne', ingredienti: [{ preparazioneId: pasta.id }] });
    expect(p2.json()).toMatchObject({
      lottoInterno: '20261002-2',
      ingredienti: [{ preparazione: 'Pasta fresca', lottoInterno: '20261002-1' }],
    });

    expect(codiceErrore(await prepara({ ingredienti: [{ lottoId: lAltrove }] }))).toBe(
      'LOTTO_NON_VALIDO',
    );
    expect(codiceErrore(await prepara({ ingredienti: [{ lottoId: lEsaurito }] }))).toBe(
      'LOTTO_NON_VALIDO',
    );
    expect((await prepara({ ingredienti: [] })).statusCode).toBe(400);

    const elenco = (await chiama('GET', `${t}/sedi/${s1}/preparazioni`, dipendente)).json<{
      preparazioni: { nome: string; numeroIngredienti: number }[];
    }>().preparazioni;
    expect(elenco.map((p) => [p.nome, p.numeroIngredienti]).sort()).toEqual([
      ['Lasagne', 1],
      ['Pasta fresca', 2],
    ]);
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/preparazioni/${pasta.id}`, dipendente)).json(),
    ).toMatchObject({ operatore: 'dipendente' });
    expect((await chiama('GET', `${t}/sedi/${s2}/preparazioni`, dipendente)).statusCode).toBe(404);
    const [n] = await admin<{ n: number }[]>`
      select count(*)::int as n from audit_log where tenant_id = ${tenantId} and entita_tipo = 'preparazione'`;
    expect(n?.n).toBe(2);
  });
});
