/**
 * Codici lotto interni dei lotti ricevuti (F-240): formato aziendale con permessi e audit,
 * codice delle materie prime, generazione all'arrivo se vuoto, codice a mano unico nell'azienda,
 * lotto del fornitore ripetibile e ricercabile insieme al codice interno, progressivo sicuro con
 * ricevimenti in parallelo.
 */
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
  codice: string;
  codiceInterno: string | null;
}

async function prepara() {
  const a = await azienda();
  const { t, tenantId, amministratore } = a;
  const materia = async (nome: string) => {
    const id = randomUUID();
    await admin`insert into materia_prima (id, tenant_id, nome, unita) values (${id}, ${tenantId}, ${nome}, 'kg')`;
    return id;
  };
  const modelloId = (
    await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
      codice: 'ricevimento',
    })
  ).json<{ id: string }>().id;
  const fornitore = (
    await chiama('POST', `${t}/fornitori`, amministratore, { ragioneSociale: 'Mulino Srl' })
  ).json<{ id: string }>().id;
  const punti = new Map<string, string>();
  /** Un ricevimento nella sede con le righe dei lotti. */
  const ricevi = async (sedeId: string, righe: object[], eseguitaIl = new Date().toISOString()) => {
    let punto = punti.get(sedeId);
    if (!punto) {
      // ESEMPIO – valore dimostrativo: checklist usata solo per la prova.
      punto = (
        await chiama('POST', `${t}/sedi/${sedeId}/punti-controllo`, amministratore, {
          nome: `Ricevimento ${sedeId.slice(0, 4)}`,
          modelloId,
          limiti: { imballo_integro: { atteso: true } },
          frequenza: { tipo: 'a_evento' },
        })
      ).json<{ id: string }>().id;
      punti.set(sedeId, punto);
    }
    const reg = randomUUID();
    const r = await chiama('POST', `${t}/sedi/${sedeId}/registrazioni`, amministratore, {
      id: reg,
      puntoId: punto,
      eseguitaIl,
      valori: {
        prodotto: 'Merce',
        imballo_integro: true,
        etichetta_presente: true,
        ddt_presente: true,
        fornitore: { id: fornitore, nome: '' },
      },
    });
    expect(r.statusCode).toBe(201);
    return chiama('POST', `${t}/sedi/${sedeId}/registrazioni/${reg}/lotti`, amministratore, {
      righe,
    });
  };
  return { ...a, materia, ricevi, farina: await materia('Farina'), uova: await materia('Uova') };
}

describe('codici lotto interni dei lotti ricevuti', () => {
  it('formato e codici delle materie prime: permessi, validazione e audit', async () => {
    const { t, s1, amministratore, membro, farina, uova } = await prepara();
    const dipendente = await membro('dipendente', [s1]);
    // Chi registra il ricevimento legge il formato, ma non lo cambia.
    const vuoto = await chiama('GET', `${t}/codici-lotto/materie`, dipendente);
    expect(vuoto.json()).toMatchObject({ formato: null });
    expect(
      (
        await chiama('PUT', `${t}/codici-lotto/materie/formato`, dipendente, {
          formato: 'MP{NNN}',
          azzeramento: 'mai',
        })
      ).statusCode,
    ).toBe(403);
    expect(
      (
        await chiama('PUT', `${t}/codici-lotto/materie/formato`, amministratore, {
          formato: 'MP{AA}',
          azzeramento: 'mai',
        })
      ).statusCode,
    ).toBe(400);
    const salvato = await chiama('PUT', `${t}/codici-lotto/materie/formato`, amministratore, {
      formato: 'MP{AA}{MM}{GG}-{PROD}-{NN}',
      azzeramento: 'giorno',
      perProdotto: true,
    });
    expect(salvato.statusCode).toBe(200);
    // Il formato dei lotti di produzione resta separato.
    expect(
      (await chiama('GET', `${t}/codici-lotto`, amministratore)).json<{ formato: unknown }>()
        .formato,
    ).toBeNull();

    const codice = (id: string, c: string | null, chi = amministratore) =>
      chiama('PUT', `${t}/codici-lotto/materie/${id}`, chi, { codice: c });
    expect((await codice(farina, 'FAR')).statusCode).toBe(204);
    expect(codiceErrore(await codice(uova, 'FAR'))).toBe('CODICE_MATERIA_OCCUPATO');
    expect((await codice(uova, 'UOV ok')).statusCode).toBe(400);
    expect((await codice(uova, 'UOV', dipendente)).statusCode).toBe(403);
    expect((await codice(randomUUID(), 'X')).statusCode).toBe(404);
    const config = (await chiama('GET', `${t}/codici-lotto/materie`, amministratore)).json<{
      materie: { nome: string; codice: string | null }[];
    }>();
    expect(config.materie).toEqual([
      expect.objectContaining({ nome: 'Farina', codice: 'FAR' }),
      expect.objectContaining({ nome: 'Uova', codice: null }),
    ]);
    const voci = await admin<{ entita_tipo: string }[]>`
      select entita_tipo from audit_log
       where tenant_id = (select tenant_id from materia_prima where id = ${farina})
         and entita_tipo in ('formato_codice_lotto', 'codice_materia_prima')`;
    expect(voci.map((v) => v.entita_tipo).sort()).toEqual([
      'codice_materia_prima',
      'formato_codice_lotto',
    ]);
  });

  it('generazione all’arrivo, codice a mano unico, lotto del fornitore ripetibile e ricerca', async () => {
    const { t, s1, s2, amministratore, ricevi, farina, uova } = await prepara();
    // Senza formato: nessun codice interno, salvo quello indicato a mano.
    const senza = (
      await ricevi(s1, [
        { materiaPrimaId: farina, codice: 'F-1' },
        { materiaPrimaId: farina, codice: 'F-1', codiceInterno: 'INT-A' },
      ])
    ).json<{ lotti: Lotto[] }>().lotti;
    expect(senza.map((l) => l.codiceInterno).sort()).toEqual(['INT-A', null]);

    await chiama('PUT', `${t}/codici-lotto/materie/formato`, amministratore, {
      formato: 'MP{AAAA}{MM}{GG}-{PROD}-{NN}',
      azzeramento: 'giorno',
      perProdotto: true,
    });
    await chiama('PUT', `${t}/codici-lotto/materie/${farina}`, amministratore, { codice: 'FAR' });
    const r = await ricevi(
      s1,
      [
        { materiaPrimaId: farina, codice: 'F-1' },
        { materiaPrimaId: farina, codice: 'F-2' },
        // Il formato usa {PROD} ma le uova non hanno codice: nessun codice interno.
        { materiaPrimaId: uova, codice: 'U-1' },
      ],
      '2026-12-10T23:30:00.000Z',
    );
    expect(r.statusCode).toBe(201);
    const lotti = r.json<{ lotti: Lotto[] }>().lotti;
    // Il giorno del ricevimento è quello di Roma (11/12 alle 00:30).
    expect(lotti.map((l) => `${l.codice}:${l.codiceInterno ?? '-'}`).sort()).toEqual([
      'F-1:MP20261211-FAR-01',
      'F-2:MP20261211-FAR-02',
      'U-1:-',
    ]);
    // Anche dall'altra sede il progressivo è aziendale.
    const altra = (
      await ricevi(s2, [{ materiaPrimaId: farina, codice: 'F-1' }], '2026-12-11T08:00:00.000Z')
    ).json<{ lotti: Lotto[] }>().lotti;
    expect(altra[0]?.codiceInterno).toBe('MP20261211-FAR-03');

    // Codice a mano già usato nell'azienda (anche se generato): 409, niente lotto creato.
    const doppio = await ricevi(s2, [
      { materiaPrimaId: farina, codice: 'F-9', codiceInterno: 'MP20261211-FAR-01' },
    ]);
    expect(codiceErrore(doppio)).toBe('CODICE_INTERNO_OCCUPATO');
    const [{ n } = { n: 0 }] = await admin<{ n: number }[]>`
      select count(*)::int as n from lotto where codice = 'F-9'`;
    expect(n).toBe(0);

    // Ricerca per lotto del fornitore (ripetuto) e per codice interno.
    const cerca = (q: string) =>
      chiama('GET', `${t}/sedi/${s1}/lotti?codice=${encodeURIComponent(q)}`, amministratore).then(
        (x) => x.json<{ lotti: Lotto[] }>().lotti,
      );
    expect(await cerca('F-1')).toHaveLength(3);
    expect((await cerca('FAR-02')).map((l) => l.codice)).toEqual(['F-2']);
    const tracciabili = (
      await chiama('GET', `${t}/sedi/${s1}/tracciabilita/cerca?q=FAR-01`, amministratore)
    ).json<{ lottiMateria: { codice: string }[] }>();
    expect(tracciabili.lottiMateria.map((l) => l.codice)).toEqual(['F-1']);
  });

  it('ricevimenti in parallelo: progressivi diversi', async () => {
    const { t, s1, amministratore, ricevi, farina } = await prepara();
    await chiama('PUT', `${t}/codici-lotto/materie/formato`, amministratore, {
      formato: 'R{AA}{GGG}-{NNN}',
      azzeramento: 'giorno',
    });
    const quando = '2026-12-11T10:00:00.000Z';
    const risposte = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        ricevi(s1, [{ materiaPrimaId: farina, codice: `P-${String(i)}` }], quando),
      ),
    );
    expect(risposte.map((x) => x.statusCode)).toEqual(Array(6).fill(201));
    const codici = risposte.map((x) => x.json<{ lotti: Lotto[] }>().lotti[0]?.codiceInterno);
    expect(new Set(codici).size).toBe(6);
    expect([...codici].sort()).toEqual(
      ['001', '002', '003', '004', '005', '006'].map((n) => `R26345-${n}`),
    );
  });
});
