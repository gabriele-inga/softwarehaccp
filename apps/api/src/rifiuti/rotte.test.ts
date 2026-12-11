/**
 * F-224: contenitori dei rifiuti con il proprio punto (template "rifiuti"), svuotamenti sul
 * motore dei registri, modifica con audit, permessi e ambito di sede/azienda.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

// ESEMPIO – valore dimostrativo: il regolamento non fissa una frequenza («al più presto»).
const FREQUENZA = {
  tipo: 'ricorrente',
  periodo: 'giornaliera',
  orari: ['00:00'],
  finestraMinuti: 1440,
};

interface Contenitore {
  id: string;
  nome: string;
  puntoId: string;
  configurato: boolean;
  locale: string | null;
}

describe('rifiuti (F-224)', () => {
  it('contenitore con punto proprio, svuotamento registrato, ambito e audit', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const cucina = (
      await chiama('POST', `${t}/sedi/${s1}/locali`, amministratore, { nome: 'Cucina' })
    ).json<{ id: string }>().id;
    const nuovo = (corpo: object, u = amministratore, sede = s1) =>
      chiama('POST', `${t}/sedi/${sede}/rifiuti`, u, corpo);
    const res = await nuovo({
      nome: 'Bidone organico',
      localeId: cucina,
      tipoRifiuto: 'Organico',
      deposito: 'Area esterna',
      chiudibile: true,
      frequenza: FREQUENZA,
    });
    expect(res.statusCode).toBe(201);
    const organico = res.json<Contenitore>();
    expect(organico).toMatchObject({
      nome: 'Bidone organico',
      locale: 'Cucina',
      tipoRifiuto: 'Organico',
      deposito: 'Area esterna',
      chiudibile: true,
      configurato: true,
      attivo: true,
    });
    // Senza frequenza il punto resta da configurare: nessun valore predefinito.
    const carta = (await nuovo({ nome: 'Carta' })).json<Contenitore>();
    expect(carta).toMatchObject({ configurato: false, chiudibile: null, tipoRifiuto: null });

    const modello = await admin<{ template: string; tipo: string }[]>`
      select m.template, m.tipo from punto_controllo p join modello_registro m on m.id = p.modello_id
      where p.id = ${organico.puntoId}`;
    expect(modello).toEqual([{ template: 'rifiuti', tipo: 'rifiuti' }]);
    const attesi = await admin<{ n: number }[]>`
      select count(*)::int as n from controllo_atteso where punto_controllo_id = ${organico.puntoId}`;
    expect(attesi[0]?.n).toBeGreaterThan(0);

    // Il Dipendente vede i contenitori e registra lo svuotamento; non li configura.
    const dipendente = await membro('dipendente', [s1]);
    const elenco = await chiama('GET', `${t}/sedi/${s1}/rifiuti`, dipendente);
    expect(elenco.json<{ contenitori: Contenitore[] }>().contenitori.map((c) => c.nome)).toEqual([
      'Bidone organico',
      'Carta',
    ]);
    const reg = await chiama('POST', `${t}/sedi/${s1}/registrazioni`, dipendente, {
      id: randomUUID(),
      puntoId: organico.puntoId,
      eseguitaIl: new Date().toISOString(),
      valori: { svuotato: true, contenitore_pulito: true },
    });
    expect(reg.statusCode).toBe(201);
    expect(reg.json<{ controlloAttesoId: string | null }>().controlloAttesoId).toBeTruthy();
    expect((await nuovo({ nome: 'x' }, dipendente)).statusCode).toBe(403);

    // Modifica: il punto segue nome e locale.
    const modifica = (corpo: object, u = amministratore) =>
      chiama('PATCH', `${t}/sedi/${s1}/rifiuti/${organico.id}`, u, corpo);
    const m = await modifica({ nome: 'Organico cucina', chiudibile: false, deposito: '' });
    expect(m.json()).toMatchObject({ nome: 'Organico cucina', chiudibile: false, deposito: null });
    const punto = await admin<{ nome: string }[]>`
      select nome from punto_controllo where id = ${organico.puntoId}`;
    expect(punto[0]?.nome).toBe('Organico cucina');
    expect((await modifica({ nome: 'y' }, dipendente)).statusCode).toBe(403);

    // Ambito: locale di un'altra sede, consulente di un'altra sede, altra azienda.
    const bar = (
      await chiama('POST', `${t}/sedi/${s2}/locali`, amministratore, { nome: 'Bar' })
    ).json<{ id: string }>().id;
    expect(codiceErrore(await nuovo({ nome: 'z', localeId: bar }))).toBe('LOCALE_NON_VALIDO');
    const consulente2 = await membro('consulente', [s2]);
    expect((await chiama('GET', `${t}/sedi/${s1}/rifiuti`, consulente2)).statusCode).toBe(404);
    expect(
      (await chiama('PATCH', `${t}/sedi/${s2}/rifiuti/${organico.id}`, amministratore, {}))
        .statusCode,
    ).toBe(404);
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/sedi/${s1}/rifiuti`, altra.amministratore)).statusCode,
    ).toBe(404);

    const audit = await admin<{ azione: string; prima: unknown; dopo: unknown }[]>`
      select azione, prima, dopo from audit_log
      where entita_tipo = 'contenitore_rifiuti' and entita_id = ${organico.id} order by progressivo`;
    expect(audit.map((a) => a.azione)).toEqual(['crea', 'modifica']);
    expect(audit[1]).toMatchObject({
      prima: { nome: 'Bidone organico', chiudibile: true, deposito: 'Area esterna' },
      dopo: { nome: 'Organico cucina', chiudibile: false, deposito: null },
    });
  });
});
