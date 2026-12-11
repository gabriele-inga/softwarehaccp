/**
 * Menu per cartello e scheda allergeni (F-320): piatti con allergeni dalle ricette, sostituzioni,
 * versione che sale solo quando il contenuto cambia, «da ristampare», permessi, audit, isolamento.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Menu {
  id: string;
  nome: string;
  versione: number;
  stampatoIl: string | null;
  daRistampare: boolean;
  attivo: boolean;
  piatti: { nome: string; contiene: string[]; tracce: string[]; sostituzioni: string | null }[];
}

describe('menu allergeni (F-320)', () => {
  it('piatti, versione alla stampa, da ristampare quando cambia una scheda, audit', async () => {
    const { t, tenantId, amministratore } = await azienda();
    const farina = (
      await chiama('POST', `${t}/materie-prime`, amministratore, { nome: 'Farina' })
    ).json<{ id: string }>().id;
    await chiama('PUT', `${t}/materie-prime/${farina}/scheda`, amministratore, {
      allergeni: ['glutine'],
      tracce: ['soia'],
    });
    const pizza = (await chiama('POST', `${t}/ricette`, amministratore, { nome: 'Pizza' })).json<{
      id: string;
    }>().id;
    await chiama('PUT', `${t}/ricette/${pizza}/composizione`, amministratore, {
      righe: [{ materiaPrimaId: farina, quantita: 200, unita: 'g' }],
    });

    const creato = await chiama('POST', `${t}/allergeni/menu`, amministratore, {
      nome: 'Carta estiva',
      note: 'Chiedere al personale',
      voci: [{ ricettaId: pizza, sostituzioni: '  impasto senza glutine su richiesta ' }],
    });
    expect(creato.statusCode, creato.body).toBe(201);
    const menu = creato.json<Menu>();
    expect(menu).toMatchObject({ versione: 0, stampatoIl: null, daRistampare: false });
    expect(menu.piatti).toEqual([
      expect.objectContaining({
        nome: 'Pizza',
        contiene: ['glutine'],
        tracce: ['soia'],
        sostituzioni: 'impasto senza glutine su richiesta',
      }),
    ]);
    expect(
      codiceErrore(
        await chiama('POST', `${t}/allergeni/menu`, amministratore, {
          nome: 'Carta estiva',
          voci: [],
        }),
      ),
    ).toBe('NOME_DUPLICATO');
    expect(
      (
        await chiama('POST', `${t}/allergeni/menu`, amministratore, {
          nome: 'Doppio',
          voci: [{ ricettaId: pizza }, { ricettaId: pizza }],
        })
      ).statusCode,
    ).toBe(400);

    const stampa = (formato: string) =>
      chiama('POST', `${t}/export`, amministratore, {
        tipo: 'allergeni_menu',
        menuId: menu.id,
        formatoAllergeni: formato,
      });
    const e1 = await stampa('cartello');
    expect(e1.statusCode, e1.body).toBe(202);
    const leggi = async () =>
      (await chiama('GET', `${t}/allergeni/menu/${menu.id}`, amministratore)).json<Menu>();
    expect(await leggi()).toMatchObject({ versione: 1, daRistampare: false });
    // Stesso contenuto: la scheda resta alla versione 1.
    expect((await stampa('scheda')).statusCode).toBe(202);
    expect((await leggi()).versione).toBe(1);
    const [p] = await admin<{ parametri: { versione: number; formato: string } }[]>`
      select parametri from export_job where tenant_id = ${tenantId} order by creato_il desc limit 1`;
    expect(p?.parametri).toMatchObject({ versione: 1, formato: 'scheda' });

    // Cambia la scheda della farina: il menu va ristampato e la stampa successiva è la 2.
    await chiama('PUT', `${t}/materie-prime/${farina}/scheda`, amministratore, {
      allergeni: ['glutine', 'uova'],
      tracce: [],
    });
    expect(await leggi()).toMatchObject({ versione: 1, daRistampare: true });
    expect((await stampa('cartello')).statusCode).toBe(202);
    expect(await leggi()).toMatchObject({ versione: 2, daRistampare: false });

    const elenco = (await chiama('GET', `${t}/allergeni/menu`, amministratore)).json<{
      menu: Menu[];
    }>();
    expect(elenco.menu.map((m) => m.nome)).toEqual(['Carta estiva']);

    const mod = await chiama('PATCH', `${t}/allergeni/menu/${menu.id}`, amministratore, {
      voci: [],
      attivo: false,
    });
    expect(mod.statusCode, mod.body).toBe(200);
    expect(mod.json<Menu>()).toMatchObject({ attivo: false, piatti: [], daRistampare: true });

    const righe = await admin<{ azione: string }[]>`
      select azione from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'menu_allergeni' order by id`;
    expect(righe.map((r) => r.azione)).toEqual([
      'crea',
      'nuova_versione',
      'nuova_versione',
      'modifica',
    ]);
  });

  it('permessi e isolamento', async () => {
    const a = await azienda();
    const b = await azienda();
    const ricettaB = (
      await chiama('POST', `${b.t}/ricette`, b.amministratore, { nome: 'Segreta' })
    ).json<{ id: string }>().id;
    const menuB = (
      await chiama('POST', `${b.t}/allergeni/menu`, b.amministratore, {
        nome: 'Menu B',
        voci: [{ ricettaId: ricettaB }],
      })
    ).json<{ id: string }>().id;
    // Ricetta e menu di un'altra azienda: invisibili.
    expect(
      codiceErrore(
        await chiama('POST', `${a.t}/allergeni/menu`, a.amministratore, {
          nome: 'Furbo',
          voci: [{ ricettaId: ricettaB }],
        }),
      ),
    ).toBe('VALIDAZIONE');
    expect(
      (await chiama('GET', `${a.t}/allergeni/menu/${menuB}`, a.amministratore)).statusCode,
    ).toBe(404);
    expect(
      (
        await chiama('PATCH', `${a.t}/allergeni/menu/${menuB}`, a.amministratore, {
          nome: 'Preso',
        })
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await chiama('POST', `${a.t}/export`, a.amministratore, {
          tipo: 'allergeni_menu',
          menuId: menuB,
        })
      ).statusCode,
    ).toBe(404);
    const elenco = (await chiama('GET', `${a.t}/allergeni/menu`, a.amministratore)).json<{
      menu: unknown[];
    }>();
    expect(elenco.menu).toEqual([]);

    // Chi registra legge, solo config_registri scrive.
    const dipendente = await a.membro('dipendente', [a.s1]);
    expect((await chiama('GET', `${a.t}/allergeni/menu`, dipendente)).statusCode).toBe(200);
    expect(
      (await chiama('POST', `${a.t}/allergeni/menu`, dipendente, { nome: 'X', voci: [] }))
        .statusCode,
    ).toBe(403);
    const responsabile = await a.membro('responsabile_haccp', '*');
    expect(
      (await chiama('POST', `${a.t}/allergeni/menu`, responsabile, { nome: 'Y', voci: [] }))
        .statusCode,
    ).toBe(201);
  });
});
