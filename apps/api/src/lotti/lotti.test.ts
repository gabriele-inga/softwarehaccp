/** Materie prime e lotti al ricevimento (F-139): righe, giacenza, permessi, ambito, audit. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Lotto {
  id: string;
  materia: string;
  codice: string;
  scadenza: string | null;
  tipoScadenza: string | null;
  quantita: number | null;
  unita: string | null;
  fornitore: string | null;
  esaurito: boolean;
}

describe('materie prime e lotti', () => {
  it('righe del ricevimento con fornitore del ricevimento, giacenza, esaurito, ambito e audit', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const fornitoreId = (
      await chiama('POST', `${t}/fornitori`, amministratore, { ragioneSociale: 'Latteria' })
    ).json<{ id: string }>().id;
    const materia = async (nome: string, unita: string) => {
      const r = await chiama('POST', `${t}/materie-prime`, amministratore, {
        nome,
        categoria: 'Latticini',
        unita,
        fornitori: [fornitoreId],
      });
      expect(r.statusCode).toBe(201);
      return r.json<{ id: string }>().id;
    };
    const mozzarella = await materia('Mozzarella', 'kg');
    const ricotta = await materia('Ricotta', 'kg');
    expect(
      codiceErrore(
        await chiama('POST', `${t}/materie-prime`, amministratore, { nome: 'Mozzarella' }),
      ),
    ).toBe('NOME_DUPLICATO');

    const punto = async (sedeId: string, codice: string) => {
      const modelloId = (
        await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, { codice })
      ).json<{ id: string }>().id;
      // ESEMPIO – da definire dal consulente HACCP: valori usati solo per la prova.
      return (
        await chiama('POST', `${t}/sedi/${sedeId}/punti-controllo`, amministratore, {
          nome: `Punto ${codice}`,
          modelloId,
          limiti:
            codice === 'ricevimento'
              ? { imballo_integro: { atteso: true } }
              : { temperatura: { max: 4 } },
          frequenza: { tipo: 'a_evento' },
        })
      ).json<{ id: string }>().id;
    };
    const ricevimento = await punto(s1, 'ricevimento');
    const ricevimento2 = await punto(s2, 'ricevimento');
    const frigo = await punto(s1, 'temperatura');
    const dipendente = await membro('dipendente', [s1]);
    const registra = async (sedeId: string, puntoId: string, valori: object) => {
      const id = randomUUID();
      const r = await chiama('POST', `${t}/sedi/${sedeId}/registrazioni`, amministratore, {
        id,
        puntoId,
        eseguitaIl: new Date().toISOString(),
        valori,
      });
      expect(r.statusCode).toBe(201);
      return id;
    };
    const valoriRicevimento = {
      fornitore: { id: fornitoreId, nome: '' },
      prodotto: 'Latticini',
      imballo_integro: true,
      etichetta_presente: true,
      ddt_presente: true,
    };
    const reg = await registra(s1, ricevimento, valoriRicevimento);

    // Il Dipendente vede le materie prime (registra) ma non le crea.
    expect(
      (await chiama('GET', `${t}/materie-prime`, dipendente)).json<{ materie: unknown[] }>()
        .materie,
    ).toHaveLength(2);
    expect(
      (await chiama('POST', `${t}/materie-prime`, dipendente, { nome: 'Burro' })).statusCode,
    ).toBe(403);
    const righe = await chiama('POST', `${t}/sedi/${s1}/registrazioni/${reg}/lotti`, dipendente, {
      righe: [
        { materiaPrimaId: mozzarella, codice: 'L123', scadenza: '2026-10-15', quantita: 5 },
        { materiaPrimaId: ricotta, codice: 'R9', scadenza: '2026-10-20', tipoScadenza: 'tmc' },
      ],
    });
    expect(righe.statusCode).toBe(201);
    const lotti = righe.json<{ lotti: Lotto[] }>().lotti;
    expect(
      lotti.map((l) => [l.materia, l.codice, l.tipoScadenza, l.quantita, l.unita, l.fornitore]),
    ).toEqual([
      ['Mozzarella', 'L123', 'scadenza', 5, 'kg', 'Latteria'],
      ['Ricotta', 'R9', 'tmc', null, 'kg', 'Latteria'],
    ]);
    // Non un ricevimento: rifiutato. Registrazione di un'altra sede: non trovata.
    const regFrigo = await registra(s1, frigo, { temperatura: 3 });
    expect(
      codiceErrore(
        await chiama('POST', `${t}/sedi/${s1}/registrazioni/${regFrigo}/lotti`, amministratore, {
          righe: [{ materiaPrimaId: mozzarella, codice: 'X' }],
        }),
      ),
    ).toBe('NON_RICEVIMENTO');
    const reg2 = await registra(s2, ricevimento2, valoriRicevimento);
    expect(
      (
        await chiama('POST', `${t}/sedi/${s1}/registrazioni/${reg2}/lotti`, amministratore, {
          righe: [{ materiaPrimaId: mozzarella, codice: 'X' }],
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await chiama('POST', `${t}/sedi/${s2}/registrazioni/${reg2}/lotti`, dipendente, {
          righe: [{ materiaPrimaId: mozzarella, codice: 'X' }],
        })
      ).statusCode,
    ).toBe(404);
    await chiama('POST', `${t}/sedi/${s2}/registrazioni/${reg2}/lotti`, amministratore, {
      righe: [{ materiaPrimaId: mozzarella, codice: 'S2-LOT' }],
    });

    // Giacenza della sede 1 (non vede i lotti della sede 2); esaurito.
    const giacenza = async () =>
      (await chiama('GET', `${t}/sedi/${s1}/lotti?giacenza=true`, dipendente))
        .json<{ lotti: Lotto[] }>()
        .lotti.map((l) => l.codice);
    expect(await giacenza()).toEqual(['L123', 'R9']);
    const l123 = lotti[0]?.id ?? '';
    expect(
      (
        await chiama('POST', `${t}/sedi/${s1}/lotti/${l123}/esaurito`, dipendente, {
          esaurito: true,
        })
      ).statusCode,
    ).toBe(204);
    expect(await giacenza()).toEqual(['R9']);
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/lotti`, dipendente)).json<{ lotti: Lotto[] }>().lotti,
    ).toHaveLength(2);
    expect((await chiama('GET', `${t}/sedi/${s2}/lotti`, dipendente)).statusCode).toBe(404);

    const voci = await admin<{ azione: string; entita_tipo: string }[]>`
      select azione, entita_tipo from audit_log where tenant_id = ${tenantId}
        and entita_tipo in ('lotto', 'materia_prima') order by progressivo`;
    expect(voci.filter((v) => v.entita_tipo === 'lotto').map((v) => v.azione)).toEqual([
      'crea',
      'crea',
      'crea',
      'modifica',
    ]);
    // Altra azienda.
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/materie-prime`, altra.amministratore)).json<{
        materie: unknown[];
      }>().materie,
    ).toEqual([]);
  });
});
