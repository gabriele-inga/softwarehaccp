/** Sincronizzazione della coda offline (F-037): idempotenza, esito per elemento, tardività. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Esito {
  risultati: { id: string; stato: string; errore: { codice: string } | null }[];
}

describe('sync della coda offline', () => {
  it('salvate, già presenti ed errori per elemento; offline conservato; niente doppioni', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const modelloId = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'ricevimento',
      })
    ).json<{ id: string }>().id;
    const fornitoreId = (
      await chiama('POST', `${t}/fornitori`, amministratore, { ragioneSociale: 'Fornitore' })
    ).json<{ id: string }>().id;
    // ESEMPIO – da definire dal consulente HACCP: limiti e soglia usati solo per la prova.
    const punto = async (sedeId: string) =>
      (
        await chiama('POST', `${t}/sedi/${sedeId}/punti-controllo`, amministratore, {
          nome: 'Ricevimento',
          modelloId,
          limiti: { imballo_integro: { atteso: true } },
          frequenza: { tipo: 'a_evento' },
        })
      ).json<{ id: string }>().id;
    const p1 = await punto(s1);
    const p2 = await punto(s2);
    await chiama('PATCH', `${t}/sedi/${s1}`, amministratore, { sogliaTardivaMinuti: 30 });
    const dueOreFa = new Date(Date.now() - 2 * 3_600_000);
    const voce = (puntoId: string, extra: object = {}) => ({
      id: randomUUID(),
      puntoId,
      eseguitaIl: dueOreFa.toISOString(),
      valori: {
        prodotto: 'Merce',
        imballo_integro: true,
        etichetta_presente: true,
        ddt_presente: true,
        fornitore: { id: fornitoreId, nome: '' },
      },
      ...extra,
    });
    const salvataIl = new Date(dueOreFa.getTime() + 60_000).toISOString();
    const a = voce(p1, { salvataIl });
    const b = voce(p2, { salvataIl });
    const c = voce(p1);
    const dipendente = await membro('dipendente', [s1]);
    const sync = (corpo: object[]) =>
      chiama('POST', `${t}/sedi/${s1}/registrazioni/sync`, dipendente, { registrazioni: corpo });

    const r1 = await sync([a, b, c]);
    expect(r1.statusCode).toBe(200);
    expect(
      r1.json<Esito>().risultati.map((r) => [r.id, r.stato, r.errore?.codice ?? null]),
    ).toEqual([
      [a.id, 'salvata', null],
      [b.id, 'errore', 'NON_TROVATO'], // punto di un'altra sede
      [c.id, 'errore', 'MOTIVO_RITARDO_OBBLIGATORIO'], // senza l'ora del dispositivo è tardiva
    ]);
    // Secondo invio (rete caduta prima della risposta): nessun doppione.
    expect((await sync([a])).json<Esito>().risultati[0]?.stato).toBe('gia_presente');
    const righe = await admin<{ offline: boolean; tardiva: boolean }[]>`
      select offline, tardiva from registrazione where id = ${a.id}`;
    expect(righe).toEqual([{ offline: true, tardiva: false }]);
    expect((await sync([])).statusCode).toBe(400);
    expect(
      (
        await chiama('POST', `${t}/sedi/${s2}/registrazioni/sync`, dipendente, {
          registrazioni: [b],
        })
      ).statusCode,
    ).toBe(404);

    // F-095: pacchetto per la compilazione offline, solo punti attivi e sedi nell'ambito.
    const pacchetto = await chiama('GET', `${t}/sedi/${s1}/compilazioni`, dipendente);
    expect(pacchetto.statusCode).toBe(200);
    const corpo = pacchetto.json<{ versione: string; compilazioni: { puntoId: string }[] }>();
    expect(corpo.compilazioni.map((x) => x.puntoId)).toEqual([p1]);
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/compilazioni`, dipendente)).json<{ versione: string }>()
        .versione,
    ).toBe(corpo.versione);
    await chiama('PATCH', `${t}/sedi/${s1}/punti-controllo/${p1}`, amministratore, {
      azioniCorrettive: ['Respingere la merce'],
    });
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/compilazioni`, dipendente)).json<{ versione: string }>()
        .versione,
    ).not.toBe(corpo.versione);
    expect((await chiama('GET', `${t}/sedi/${s2}/compilazioni`, dipendente)).statusCode).toBe(404);
  });
});
