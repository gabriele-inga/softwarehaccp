/** Template controllo scadenze prodotti (F-043): un punto per area, esito ed eliminati, NC. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);

const SCADUTI = 'Prodotti scaduti trovati ed eliminati';

describe('controllo scadenze prodotti', () => {
  it('per area; senza limite nessuna valutazione, con limite non conforme e NC', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const res = await chiama('POST', `${t}/sedi/${s1}/punti-controllo/guidata`, amministratore, {
      template: 'scadenze',
      apparecchi: [{ nome: 'Frigo latticini' }, { nome: 'Dispensa' }],
    });
    expect(res.statusCode).toBe(201);
    const [frigo, dispensa] = res.json<{
      punti: { id: string; limiti: object; apreNcAuto: boolean }[];
    }>().punti;
    if (!frigo || !dispensa) throw new Error('aree mancanti');
    // Nessun limite né NC precompilati: li decide il consulente.
    expect(frigo).toMatchObject({ limiti: {}, apreNcAuto: false });
    // ESEMPIO – da definire dal consulente HACCP: esito ammesso, NC e frequenza della prova.
    await chiama('PATCH', `${t}/sedi/${s1}/punti-controllo/${frigo.id}`, amministratore, {
      limiti: { esito: { ammessi: ['Nessun prodotto scaduto'] } },
      apreNcAuto: true,
      frequenza: { tipo: 'a_evento' },
    });
    await chiama('PATCH', `${t}/sedi/${s1}/punti-controllo/${dispensa.id}`, amministratore, {
      frequenza: { tipo: 'a_evento' },
    });

    const dipendente = await membro('dipendente', [s1]);
    const registra = (puntoId: string, valori: object, azioneCorrettiva?: string) =>
      chiama('POST', `${t}/sedi/${s1}/registrazioni`, dipendente, {
        id: randomUUID(),
        puntoId,
        eseguitaIl: new Date().toISOString(),
        valori,
        ...(azioneCorrettiva ? { azioneCorrettiva } : {}),
      });
    const eliminati = { esito: SCADUTI, prodotti_eliminati: 'Yogurt bianco ×2' };
    // Dispensa senza limite configurato: nessuna valutazione automatica.
    expect((await registra(dispensa.id, eliminati)).json()).toMatchObject({
      esito: 'senza_limite',
      ncId: null,
    });
    expect((await registra(frigo.id, { esito: 'Nessun prodotto scaduto' })).json()).toMatchObject({
      esito: 'conforme',
    });
    const r = await registra(frigo.id, eliminati, 'Prodotti eliminati');
    expect(r.json()).toMatchObject({ esito: 'non_conforme', fuoriLimite: ['esito'] });
    expect(r.json<{ ncId: string | null }>().ncId).toBeTruthy();
    expect((await registra(frigo.id, { prodotti_eliminati: 'x' })).statusCode).toBe(400);
  });
});
