/** Gravità delle NC (F-050) su PostgreSQL reale: elenco configurabile, permessi, audit, tenant. */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Elenco {
  gravita: { id: string; nome: string; ordine: number; colore: string }[];
}

describe('gravità delle NC', () => {
  it('nessun elenco imposto; sostituzione con ordine, rinomina, rimozione (disattivata) e audit', async () => {
    const { t, tenantId, s1, amministratore } = await azienda();
    expect((await chiama('GET', `${t}/gravita-nc`, amministratore)).json()).toEqual({
      gravita: [],
    });

    // ESEMPIO – da definire dal consulente HACCP: nomi usati solo per provare il meccanismo.
    let res = await chiama('PUT', `${t}/gravita-nc`, amministratore, {
      gravita: [
        { nome: 'Minore', colore: 'giallo' },
        { nome: 'Maggiore', colore: 'rosso' },
      ],
    });
    expect(res.statusCode).toBe(200);
    const [minore, maggiore] = res.json<Elenco>().gravita;
    expect([minore?.nome, minore?.ordine, maggiore?.nome, maggiore?.ordine]).toEqual([
      'Minore',
      0,
      'Maggiore',
      1,
    ]);

    // Un punto usa "Minore": toglierla dall'elenco la disattiva, non la cancella.
    const modelloId = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'temperatura',
      })
    ).json<{ id: string }>().id;
    const punto = await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
      nome: 'Frigo',
      modelloId,
      gravitaNcId: minore?.id,
    });
    expect(punto.json()).toMatchObject({ gravitaNcId: minore?.id });

    res = await chiama('PUT', `${t}/gravita-nc`, amministratore, {
      gravita: [
        { id: maggiore?.id, nome: 'Critica', colore: 'rosso' },
        { nome: 'Lieve', colore: 'giallo' },
      ],
    });
    expect(res.json<Elenco>().gravita.map((g) => [g.nome, g.ordine])).toEqual([
      ['Critica', 0],
      ['Lieve', 1],
    ]);
    const [riga] = await admin<
      { attiva: boolean }[]
    >`select attiva from gravita_nc where id = ${minore?.id ?? ''}`;
    expect(riga?.attiva).toBe(false);
    // Una gravità disattivata non si assegna più.
    const altro = await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
      nome: 'Frigo 2',
      modelloId,
      gravitaNcId: minore?.id,
    });
    expect(codiceErrore(altro)).toBe('GRAVITA_NON_VALIDA');

    const voci = await admin<
      { prima: { gravita: { nome: string }[] }; dopo: { gravita: { nome: string }[] } }[]
    >`
      select prima, dopo from audit_log where entita_tipo = 'gravita_nc' and tenant_id = ${tenantId}
      order by progressivo desc limit 1`;
    expect(voci[0]?.prima.gravita.map((g) => g.nome)).toEqual(['Minore', 'Maggiore']);
    expect(voci[0]?.dopo.gravita.map((g) => g.nome)).toEqual(['Critica', 'Lieve']);

    expect(
      (
        await chiama('PUT', `${t}/gravita-nc`, amministratore, {
          gravita: [
            { nome: 'A', colore: 'giallo' },
            { nome: 'a', colore: 'rosso' },
          ],
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await chiama('PUT', `${t}/gravita-nc`, amministratore, {
          gravita: [{ nome: 'A', colore: 'blu' }],
        })
      ).statusCode,
    ).toBe(400);
  });

  it('solo nc:gestione modifica; gli altri leggono; isolamento tenant', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const responsabile = await membro('responsabile_haccp', '*');
    const consulente = await membro('consulente', '*');
    const dipendente = await membro('dipendente', [s1]);
    const elenco = { gravita: [{ nome: 'Unica', colore: 'rosso' }] };
    expect((await chiama('PUT', `${t}/gravita-nc`, responsabile, elenco)).statusCode).toBe(200);
    expect((await chiama('PUT', `${t}/gravita-nc`, consulente, elenco)).statusCode).toBe(403);
    expect((await chiama('PUT', `${t}/gravita-nc`, dipendente, elenco)).statusCode).toBe(403);
    for (const u of [consulente, dipendente]) {
      expect((await chiama('GET', `${t}/gravita-nc`, u)).json<Elenco>().gravita).toHaveLength(1);
    }

    const altra = await azienda();
    const propria = (await chiama('GET', `${t}/gravita-nc`, amministratore)).json<Elenco>()
      .gravita[0];
    // L'altra azienda non vede le gravità e non può usarne gli id.
    expect((await chiama('GET', `${altra.t}/gravita-nc`, altra.amministratore)).json()).toEqual({
      gravita: [],
    });
    expect(
      (
        await chiama('PUT', `${altra.t}/gravita-nc`, altra.amministratore, {
          gravita: [{ id: propria?.id, nome: 'Rubata', colore: 'rosso' }],
        })
      ).statusCode,
    ).toBe(404);
    expect((await chiama('GET', `${altra.t}/gravita-nc`, amministratore)).statusCode).toBe(404);
  });
});
