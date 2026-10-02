/** Calendario attività (F-097): controlli registrati e previsti, scadenze, filtri, piano Pro. */
import { dataLocale } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

const tra = (giorni: number) => dataLocale(new Date(Date.now() + giorni * 86_400_000));

interface Evento {
  tipo: string;
  giorno: string;
  ora: string | null;
  titolo: string;
  stato: string;
  puntoId: string | null;
  attrezzaturaId: string | null;
}

describe('calendario attività', () => {
  it('controlli registrati e previsti senza doppioni, manutenzioni, filtro per tipo', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const calendario = (q: string, u = amministratore, sede = s1) =>
      chiama('GET', `${t}/sedi/${sede}/calendario?${q}`, u);
    const periodo = `dal=${tra(0)}&al=${tra(20)}`;
    // Funzione Pro: con il piano base non è inclusa.
    await admin`update tenant set piano = 'base' where id = ${tenantId}`;
    expect(codiceErrore(await calendario(periodo))).toBe('FUNZIONE_NON_INCLUSA');
    await admin`update tenant set piano = 'pro' where id = ${tenantId}`;

    const modelloId = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'ricevimento',
      })
    ).json<{ id: string }>().id;
    // ESEMPIO – da definire dal consulente HACCP: frequenza e limiti usati solo per la prova.
    const punto = await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
      nome: 'Controllo merci',
      modelloId,
      limiti: { imballo_integro: { atteso: true } },
      frequenza: {
        tipo: 'ricorrente',
        periodo: 'giornaliera',
        orari: ['23:30'],
        finestraMinuti: 20,
      },
    });
    expect(punto.statusCode).toBe(201);
    const a = (
      await chiama('POST', `${t}/sedi/${s1}/attrezzature`, amministratore, { nome: 'Abbattitore' })
    ).json<{ id: string }>();
    // ESEMPIO – da definire con il consulente o il manutentore.
    await chiama('POST', `${t}/sedi/${s1}/attrezzature/${a.id}/piani`, amministratore, {
      descrizione: 'Pulizia condensatore',
      frequenza: { ogni: 3, unita: 'mesi' },
      prossimaIl: tra(10),
    });

    const res = await calendario(periodo);
    expect(res.statusCode).toBe(200);
    const eventi = res.json<{ eventi: Evento[] }>().eventi;
    const controlli = eventi.filter((e) => e.tipo === 'controllo');
    // Uno al giorno: le finestre già create e, oltre, quelle previste dalla frequenza.
    const giorni = controlli.map((e) => e.giorno);
    expect(new Set(giorni).size).toBe(giorni.length);
    expect(giorni.length).toBeGreaterThanOrEqual(20);
    expect(controlli.every((e) => e.ora === '23:30' && e.titolo === 'Controllo merci')).toBe(true);
    expect(controlli.some((e) => e.stato === 'atteso')).toBe(true);
    expect(controlli.some((e) => e.stato === 'previsto')).toBe(true);
    expect(eventi.find((e) => e.tipo === 'manutenzione')).toMatchObject({
      giorno: tra(10),
      titolo: 'Abbattitore: Pulizia condensatore',
      stato: 'valido',
      attrezzaturaId: a.id,
    });

    const soloManutenzioni = (await calendario(`${periodo}&tipi=manutenzione`)).json<{
      eventi: Evento[];
    }>().eventi;
    expect(soloManutenzioni.map((e) => e.tipo)).toEqual(['manutenzione']);

    // Ambito di sede, periodo troppo lungo o rovesciato.
    const dipendente = await membro('dipendente', [s1]);
    expect((await calendario(periodo, dipendente)).statusCode).toBe(200);
    expect((await calendario(periodo, dipendente, s2)).statusCode).toBe(404);
    expect((await calendario(`dal=${tra(0)}&al=${tra(70)}`)).statusCode).toBe(400);
    expect((await calendario(`dal=${tra(5)}&al=${tra(0)}`)).statusCode).toBe(400);
  });
});
