/** Template abbattimento e bonifica (F-147): durata oltre le 24 ore, valutazione sui soli limiti. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

describe('abbattimento e bonifica dei prodotti ittici', () => {
  it('a evento: durata da data e ora, nessun limite precaricato, fine prima dell’inizio rifiutata', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const [punto] = (
      await chiama('POST', `${t}/sedi/${s1}/punti-controllo/guidata`, amministratore, {
        template: 'abbattimento',
        apparecchi: [{ nome: 'Abbattitore – bonifica' }],
      })
    ).json<{ punti: { id: string; limiti: object }[] }>().punti;
    if (!punto) throw new Error('punto mancante');
    expect(punto.limiti).toEqual({});
    const url = `${t}/sedi/${s1}/punti-controllo/${punto.id}`;
    await chiama('PATCH', url, amministratore, { frequenza: { tipo: 'a_evento' } });

    const dipendente = await membro('dipendente', [s1]);
    const registra = (valori: object, azioneCorrettiva?: string) =>
      chiama('POST', `${t}/sedi/${s1}/registrazioni`, dipendente, {
        id: randomUUID(),
        puntoId: punto.id,
        eseguitaIl: new Date().toISOString(),
        valori,
        ...(azioneCorrettiva ? { azioneCorrettiva } : {}),
      });
    const base = { prodotto: 'Salmone', lotto: 'L1', esito: 'Completato' };
    let r = await registra({
      ...base,
      inizio: '2026-09-29T10:00',
      temperatura_iniziale: 4,
      fine: '2026-09-30T12:00',
      temperatura_finale: -20,
    });
    expect(r.json()).toMatchObject({ esito: 'senza_limite' });
    const [riga] = await admin<{ valori: Record<string, unknown> }[]>`
      select valori from registrazione where id = ${r.json<{ id: string }>().id}`;
    expect(riga?.valori).toMatchObject({ durata: 26 * 60 });
    expect(
      (await registra({ ...base, inizio: '2026-09-30T10:00', fine: '2026-09-29T10:00' }))
        .statusCode,
    ).toBe(400);

    // ESEMPIO – da definire dal consulente HACCP: limiti usati solo per la prova.
    await chiama('PATCH', url, amministratore, {
      limiti: { durata: { min: 1440 }, temperatura_finale: { max: -18 } },
    });
    r = await registra(
      { ...base, inizio: '2026-09-30T08:00', fine: '2026-09-30T20:00', temperatura_finale: -10 },
      'Ripetuto il trattamento',
    );
    expect(r.json()).toMatchObject({
      esito: 'non_conforme',
      fuoriLimite: ['temperatura_finale', 'durata'],
    });
  });
});
