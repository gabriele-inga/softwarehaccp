/**
 * F-330: schede dei prodotti finiti nel piano HACCP: attuali nelle bozze, firmate e congelate
 * all'approvazione, nel confronto tra versioni; versioni approvate prima di F-330 senza prodotti.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Prodotti {
  congelati: boolean;
  prodotti: { nome: string; contiene: string[]; campi: { usoPrevisto: string | null } }[] | null;
}

describe('prodotti nel piano (F-330)', () => {
  it('bozza con le schede attuali; approvazione con firma le congela; confronto', async () => {
    const { t, amministratore } = await azienda();
    const farina = (
      await chiama('POST', `${t}/materie-prime`, amministratore, { nome: 'Farina' })
    ).json<{ id: string }>().id;
    await chiama('PUT', `${t}/materie-prime/${farina}/scheda`, amministratore, {
      allergeni: ['glutine'],
      tracce: [],
    });
    const pane = (await chiama('POST', `${t}/ricette`, amministratore, { nome: 'Pane' })).json<{
      id: string;
    }>().id;
    await chiama('PUT', `${t}/ricette/${pane}/composizione`, amministratore, {
      righe: [{ materiaPrimaId: farina, quantita: 1, unita: 'kg' }],
    });
    // Un semilavorato non è un prodotto finito: non entra nel piano.
    await chiama('POST', `${t}/ricette`, amministratore, { nome: 'Impasto', tipo: 'semilavorato' });
    const scheda = (usoPrevisto: string) =>
      chiama('PUT', `${t}/ricette/${pane}/scheda-prodotto`, amministratore, { usoPrevisto });
    expect((await scheda('Consumo tal quale')).statusCode).toBe(200);

    const piano = (await chiama('POST', `${t}/piani`, amministratore, { titolo: 'Piano' })).json<{
      id: string;
      versione: { id: string };
    }>();
    const v1 = piano.versione.id;
    const prodotti = async (v: string) => {
      const r = await chiama('GET', `${t}/versioni/${v}/prodotti`, amministratore);
      expect(r.statusCode, r.body).toBe(200);
      return r.json<Prodotti>();
    };
    expect(await prodotti(v1)).toMatchObject({
      congelati: false,
      prodotti: [
        {
          nome: 'Pane',
          contiene: ['Cereali contenenti glutine'],
          campi: { usoPrevisto: 'Consumo tal quale' },
        },
      ],
    });

    const firma = async (u: Utente, versioneId: string) =>
      (
        await chiama('POST', `${t}/firme`, u, {
          entitaTipo: 'piano_versione',
          entitaId: versioneId,
          azione: 'approva',
          password: 'una-password-lunga-1',
        })
      ).json<{ id: string }>().id;
    const approva = async (v: string) => {
      await chiama('POST', `${t}/versioni/${v}/invia`, amministratore, {});
      return chiama('POST', `${t}/versioni/${v}/esito`, amministratore, {
        esito: 'approvata',
        firmaId: await firma(amministratore, v),
      });
    };

    // La firma copre anche le schede: se cambiano tra firma e approvazione, la firma non vale.
    await chiama('POST', `${t}/versioni/${v1}/invia`, amministratore, {});
    const vecchia = await firma(amministratore, v1);
    await scheda('Da riscaldare');
    const rifiutata = await chiama('POST', `${t}/versioni/${v1}/esito`, amministratore, {
      esito: 'approvata',
      firmaId: vecchia,
    });
    expect(codiceErrore(rifiutata)).toBe('FIRMA_OBBLIGATORIA');
    await chiama('POST', `${t}/versioni/${v1}/ritira`, amministratore, {});
    expect((await approva(v1)).statusCode).toBe(200);
    const [riga] = await admin<{ snapshot: { prodotti: { nome: string }[] } }[]>`
      select snapshot from piano_versione where id = ${v1}`;
    expect(riga?.snapshot.prodotti.map((p) => p.nome)).toEqual(['Pane']);

    // Dopo l'approvazione le schede della versione non cambiano più; la nuova bozza sì.
    await scheda('Da cuocere');
    expect(await prodotti(v1)).toMatchObject({
      congelati: true,
      prodotti: [{ campi: { usoPrevisto: 'Da riscaldare' } }],
    });
    const v2 = (await chiama('POST', `${t}/piani/${piano.id}/versioni`, amministratore, {})).json<{
      id: string;
    }>().id;
    expect(await prodotti(v2)).toMatchObject({
      congelati: false,
      prodotti: [{ campi: { usoPrevisto: 'Da cuocere' } }],
    });
    const confronto = await chiama(
      'GET',
      `${t}/piani/${piano.id}/confronto?da=${v1}&a=${v2}`,
      amministratore,
    );
    expect(confronto.json()).toMatchObject({
      prodotti: { aggiunte: [], modificate: ['Pane'], rimosse: [] },
    });

    // Versione congelata prima di F-330 (snapshot senza prodotti): `null`, confronto «aggiunte».
    // Lo snapshot approvato è immutabile: si simula con una versione nuova scritta da admin.
    await admin`alter table piano_versione disable trigger user`;
    try {
      await admin`update piano_versione set snapshot = snapshot - 'prodotti' where id = ${v1}`;
    } finally {
      await admin`alter table piano_versione enable trigger user`;
    }
    expect(await prodotti(v1)).toEqual({ congelati: true, prodotti: null });
    const vecchioConfronto = await chiama(
      'GET',
      `${t}/piani/${piano.id}/confronto?da=${v1}&a=${v2}`,
      amministratore,
    );
    expect(vecchioConfronto.json()).toMatchObject({ prodotti: { aggiunte: ['Pane'] } });
  });

  it('un’altra azienda non vede i prodotti della versione', async () => {
    const { t, amministratore } = await azienda();
    const piano = (await chiama('POST', `${t}/piani`, amministratore, { titolo: 'Piano' })).json<{
      versione: { id: string };
    }>();
    const altra = await azienda();
    const fuori = await chiama(
      'GET',
      `${altra.t}/versioni/${piano.versione.id}/prodotti`,
      altra.amministratore,
    );
    expect(fuori.statusCode).toBe(404);
  });
});
