/**
 * Export e import CSV delle attrezzature di una sede (F-281): anteprima senza scritture, conferma
 * tutto o niente, esistenti saltate o aggiornate, mai cancellate; locale per nome; permessi,
 * isolamento per sede e per azienda, audit.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Esito {
  righe: { riga: number; nome: string; stato: string; errori: string[] }[];
  errori: string[];
  applicato: boolean;
  create: number;
  aggiornate: number;
  saltate: number;
}
interface Attrezzatura {
  id: string;
  nome: string;
  localeId: string | null;
  tipo: string | null;
  marcaModello: string | null;
  matricola: string | null;
  attiva: boolean;
}

describe('CSV delle attrezzature (F-281)', () => {
  it('anteprima, conferma, esistenti saltate o aggiornate, export reimportabile, audit', async () => {
    const { t, tenantId, s1, s2, amministratore } = await azienda();
    const cucina = (
      await chiama('POST', `${t}/sedi/${s1}/locali`, amministratore, { nome: 'Cucina' })
    ).json<{ id: string }>().id;
    await chiama('POST', `${t}/sedi/${s2}/locali`, amministratore, { nome: 'Bar' });
    const frigo = (
      await chiama('POST', `${t}/sedi/${s1}/attrezzature`, amministratore, {
        nome: 'Frigo 1',
        matricola: 'FR-001',
        tipo: 'Frigorifero',
      })
    ).json<Attrezzatura>().id;
    const importa = (csv: string, extra: object = {}, sede = s1) =>
      chiama('POST', `${t}/sedi/${sede}/attrezzature/importa`, amministratore, { csv, ...extra });
    const elenco = async (sede = s1) =>
      (await chiama('GET', `${t}/sedi/${sede}/attrezzature`, amministratore)).json<{
        attrezzature: Attrezzatura[];
      }>().attrezzature;
    const csv =
      'Nome;Locale;Marca e modello;Matricola\n' +
      'Abbattitore;cucina;Gelo X2;AB-7\n' +
      'Frigorifero grande;Cucina;Freddo 300;fr 001\n';

    const anteprima = (await importa(csv)).json<Esito>();
    expect(anteprima).toMatchObject({ applicato: false, create: 0, errori: [] });
    expect(anteprima.righe.map((r) => [r.riga, r.nome, r.stato, r.errori])).toEqual([
      [2, 'Abbattitore', 'nuova', []],
      [3, 'Frigorifero grande', 'esistente', []],
    ]);
    expect(await elenco()).toHaveLength(1);

    // Il locale di un'altra sede non vale; nome mancante; niente viene applicato.
    const errato = (
      await importa('Nome;Locale\nForno;Bar\n;Cucina\n', { conferma: true })
    ).json<Esito>();
    expect(errato.applicato).toBe(false);
    expect(errato.righe.map((r) => r.errori)).toEqual([
      ["Locale: «Bar» non c'è tra i locali di questa sede"],
      ['Nome: Campo obbligatorio'],
    ]);
    expect(await elenco()).toHaveLength(1);

    const fatto = (await importa(csv, { conferma: true })).json<Esito>();
    expect(fatto).toMatchObject({ applicato: true, create: 1, aggiornate: 0, saltate: 1 });
    let tutte = await elenco();
    expect(tutte.find((a) => a.nome === 'Abbattitore')).toMatchObject({
      localeId: cucina,
      marcaModello: 'Gelo X2',
      matricola: 'AB-7',
      attiva: true,
    });
    expect(tutte.find((a) => a.id === frigo)).toMatchObject({ nome: 'Frigo 1', localeId: null });

    // Con «aggiorna»: solo le colonne del file (il tipo resta), niente doppioni.
    await chiama('PATCH', `${t}/sedi/${s1}/attrezzature/${frigo}`, amministratore, {
      attiva: false,
    });
    const sovra = (await importa(csv, { conferma: true, sovrascrivi: true })).json<Esito>();
    expect(sovra).toMatchObject({ applicato: true, create: 0, aggiornate: 2, saltate: 0 });
    tutte = await elenco();
    expect(tutte).toHaveLength(2);
    expect(tutte.find((a) => a.id === frigo)).toMatchObject({
      nome: 'Frigorifero grande',
      localeId: cucina,
      tipo: 'Frigorifero',
      marcaModello: 'Freddo 300',
      matricola: 'fr 001',
      attiva: false,
    });

    // Il file esportato si ricarica così com'è; l'altra sede resta vuota.
    const esportato = await chiama('GET', `${t}/sedi/${s1}/attrezzature.csv`, amministratore);
    expect(esportato.body).toContain('Nome;Locale;Tipo;Marca e modello;Matricola;Attiva');
    expect(esportato.body).toContain('Abbattitore;Cucina;;Gelo X2;AB-7;sì');
    const giro = (await importa(esportato.body)).json<Esito>();
    expect(giro.errori).toEqual([]);
    expect(giro.righe.map((r) => [r.stato, r.errori])).toEqual([
      ['esistente', []],
      ['esistente', []],
    ]);
    expect(await elenco(s2)).toHaveLength(0);

    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log
       where tenant_id = ${tenantId} and entita_tipo = 'attrezzatura'
         and (dopo->>'origine' = 'import CSV' or azione = 'export')
       order by id`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'modifica', 'modifica', 'export']);
  });

  it('importa solo chi può creare un’attrezzatura a mano, nella propria sede', async () => {
    const { t, s1, s2, membro } = await azienda();
    const csv = 'Nome\nAttrezzatura X\n';
    for (const ruolo of ['dipendente', 'responsabile_haccp'] as const) {
      // Ha la sede 1, non la 2.
      const utente = await membro(ruolo, [s1]);
      const r = await chiama('POST', `${t}/sedi/${s2}/attrezzature/importa`, utente, {
        csv,
        conferma: true,
      });
      expect(r.statusCode).toBeGreaterThanOrEqual(403);
    }
    const dipendente = await membro('dipendente', [s1], 'dip2');
    expect(
      (
        await chiama('POST', `${t}/sedi/${s1}/attrezzature/importa`, dipendente, {
          csv,
          conferma: true,
        })
      ).statusCode,
    ).toBe(403);
    const altra = await azienda();
    expect(
      (
        await chiama('POST', `${t}/sedi/${s1}/attrezzature/importa`, altra.amministratore, {
          csv,
          conferma: true,
        })
      ).statusCode,
    ).toBeGreaterThanOrEqual(403);
    const [conta] = await admin<{ n: number }[]>`
      select count(*)::int as n from attrezzatura where nome = 'Attrezzatura X'`;
    expect(conta?.n).toBe(0);
  });
});
