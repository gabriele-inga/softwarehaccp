/** Template oli di frittura (F-044): soglia vuota di default, valutazione solo se configurata. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);

describe('oli di frittura', () => {
  it('senza soglia nessuna valutazione; con la soglia del consulente fuori limite', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const res = await chiama('POST', `${t}/sedi/${s1}/punti-controllo/guidata`, amministratore, {
      template: 'olio',
      apparecchi: [{ nome: 'Friggitrice 1' }],
    });
    const [friggitrice] = res.json<{ punti: { id: string; limiti: object }[] }>().punti;
    if (!friggitrice) throw new Error('friggitrice mancante');
    expect(friggitrice.limiti).toEqual({});
    const url = `${t}/sedi/${s1}/punti-controllo/${friggitrice.id}`;
    // Basta la frequenza: il valore misurato è facoltativo, quindi non serve una soglia.
    const configurato = await chiama('PATCH', url, amministratore, {
      frequenza: { tipo: 'a_evento' },
    });
    expect(configurato.json()).toMatchObject({ configurato: true, limiti: {} });

    const dipendente = await membro('dipendente', [s1]);
    const registra = (valori: object, azioneCorrettiva?: string) =>
      chiama('POST', `${t}/sedi/${s1}/registrazioni`, dipendente, {
        id: randomUUID(),
        puntoId: friggitrice.id,
        eseguitaIl: new Date().toISOString(),
        valori,
        ...(azioneCorrettiva ? { azioneCorrettiva } : {}),
      });
    const misura = { tipo_controllo: 'Tester elettronico', valore: 30.5, cambio_olio: false };
    expect((await registra(misura)).json()).toMatchObject({ esito: 'conforme', fuoriLimite: [] });
    expect((await registra({ tipo_controllo: 'Visivo', cambio_olio: true })).json()).toMatchObject({
      esito: 'conforme',
    });

    // ESEMPIO – da definire dal consulente HACCP: soglia usata solo per la prova.
    await chiama('PATCH', url, amministratore, { limiti: { valore: { max: 25 } } });
    const r = await registra(misura, 'Olio sostituito');
    expect(r.json()).toMatchObject({ esito: 'non_conforme', fuoriLimite: ['valore'] });
    expect((await registra({ tipo_controllo: 'Visivo' })).statusCode).toBe(400);
  });
});
