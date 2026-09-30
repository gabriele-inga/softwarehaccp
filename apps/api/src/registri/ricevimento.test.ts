/** Template ricevimento merci (F-040): a evento, checklist con limiti, esito e azione. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);

describe('ricevimento merci', () => {
  it('a evento da "Oggi": checklist nei limiti o no, azione dall’elenco configurato', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const fornitoreId = (
      await chiama('POST', `${t}/fornitori`, amministratore, { ragioneSociale: 'Latteria' })
    ).json<{ id: string }>().id;
    const modelloId = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'ricevimento',
      })
    ).json<{ id: string }>().id;
    // ESEMPIO – da definire dal consulente HACCP: checklist attesa e azioni usate per la prova.
    const res = await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
      nome: 'Ricevimento',
      modelloId,
      limiti: { imballo_integro: { atteso: true }, ddt_presente: { atteso: true } },
      frequenza: { tipo: 'a_evento' },
      azioniCorrettive: ['Merce respinta', 'Accettata con riserva'],
    });
    expect(res.statusCode).toBe(201);
    const puntoId = res.json<{ id: string }>().id;

    const dipendente = await membro('dipendente', [s1]);
    const oggi = async () =>
      (await chiama('GET', `${t}/sedi/${s1}/oggi`, dipendente)).json<{
        aEvento: { puntoId: string }[];
        fatti: { puntoId: string; esito: string }[];
      }>();
    expect((await oggi()).aEvento.map((p) => p.puntoId)).toEqual([puntoId]);
    const compilazione = (
      await chiama('GET', `${t}/sedi/${s1}/punti-controllo/${puntoId}/compilazione`, dipendente)
    ).json<{ azioniCorrettive: string[]; configurato: boolean }>();
    expect(compilazione).toMatchObject({
      configurato: true,
      azioniCorrettive: ['Merce respinta', 'Accettata con riserva'],
    });

    const registra = (valori: object, azioneCorrettiva?: string) =>
      chiama('POST', `${t}/sedi/${s1}/registrazioni`, dipendente, {
        id: randomUUID(),
        puntoId,
        eseguitaIl: new Date().toISOString(),
        valori: {
          fornitore: { id: fornitoreId, nome: '' },
          prodotto: 'Mozzarella',
          lotto: 'L123',
          scadenza_prodotto: '2026-10-15',
          etichetta_presente: true,
          ddt_presente: true,
          ...valori,
        },
        ...(azioneCorrettiva ? { azioneCorrettiva } : {}),
      });
    let r = await registra({ imballo_integro: true });
    expect(r.json()).toMatchObject({ esito: 'conforme' });
    // Senza prodotto: obbligatorio nel template.
    expect(
      (
        await chiama('POST', `${t}/sedi/${s1}/registrazioni`, dipendente, {
          id: randomUUID(),
          puntoId,
          eseguitaIl: new Date().toISOString(),
          valori: {
            fornitore: { id: fornitoreId, nome: '' },
            imballo_integro: true,
            etichetta_presente: true,
            ddt_presente: true,
          },
        })
      ).statusCode,
    ).toBe(400);
    // Imballo non integro: non conforme, serve l'azione.
    expect(codiceErrore(await registra({ imballo_integro: false }))).toBe(
      'AZIONE_CORRETTIVA_OBBLIGATORIA',
    );
    r = await registra({ imballo_integro: false }, 'Merce respinta');
    expect(r.json()).toMatchObject({ esito: 'non_conforme', fuoriLimite: ['imballo_integro'] });
    expect((await oggi()).fatti.map((f) => f.esito).sort()).toEqual(['conforme', 'non_conforme']);
  });
});
