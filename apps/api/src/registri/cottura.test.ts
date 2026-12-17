/** Template cottura e raffreddamento (F-045): durata calcolata e valutazione sui limiti definiti. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

describe('cottura e raffreddamento', () => {
  it('durata dagli orari (anche oltre la mezzanotte), limiti solo se definiti', async () => {
    const { t, s1, amministratore, membro } = await azienda();
    const res = await chiama('POST', `${t}/sedi/${s1}/punti-controllo/guidata`, amministratore, {
      template: 'cottura_raffreddamento',
      apparecchi: [{ nome: 'Abbattitore' }],
    });
    const [punto] = res.json<{ punti: { id: string; limiti: object }[] }>().punti;
    if (!punto) throw new Error('punto mancante');
    expect(punto.limiti).toEqual({});
    const url = `${t}/sedi/${s1}/punti-controllo/${punto.id}`;
    expect(
      (await chiama('PATCH', url, amministratore, { frequenza: { tipo: 'a_evento' } })).json(),
    ).toMatchObject({ configurato: true });

    const dipendente = await membro('dipendente', [s1]);
    const registra = (valori: object, azioneCorrettiva?: string) =>
      chiama('POST', `${t}/sedi/${s1}/registrazioni`, dipendente, {
        id: randomUUID(),
        puntoId: punto.id,
        eseguitaIl: new Date().toISOString(),
        valori,
        ...(azioneCorrettiva ? { azioneCorrettiva } : {}),
      });
    const base = { processo: 'Raffreddamento', prodotto: 'Ragù' };
    // Senza limiti: nessuna valutazione; la durata inviata dal client è ignorata.
    let r = await registra({
      ...base,
      ora_inizio: '22:30',
      temperatura_inizio: 80,
      ora_fine: '01:00',
      temperatura_fine: 8,
      durata: 5,
    });
    expect(r.json()).toMatchObject({ esito: 'senza_limite', fuoriLimite: [] });
    const salvata = await admin<{ valori: Record<string, unknown> }[]>`
      select valori from registrazione where id = ${r.json<{ id: string }>().id}`;
    expect(salvata[0]?.valori).toMatchObject({ durata: 150 });

    // ESEMPIO – da definire dal consulente HACCP: limiti usati solo per provare la valutazione.
    await chiama('PATCH', url, amministratore, {
      limiti: { durata: { max: 120 }, temperatura_fine: { max: 10 } },
    });
    r = await registra({ ...base, ora_inizio: '12:00', ora_fine: '13:30', temperatura_fine: 9 });
    expect(r.json()).toMatchObject({ esito: 'conforme' });
    r = await registra(
      { ...base, ora_inizio: '12:00', ora_fine: '14:30', temperatura_fine: 12 },
      'Prodotto eliminato',
    );
    expect(r.json()).toMatchObject({
      esito: 'non_conforme',
      fuoriLimite: ['temperatura_fine', 'durata'],
    });
    // Orari obbligatori e nel formato HH:MM.
    expect((await registra({ ...base, ora_inizio: '12:00' })).statusCode).toBe(400);
    expect((await registra({ ...base, ora_inizio: '12', ora_fine: '13:00' })).statusCode).toBe(400);
  });

  it('limite numerico su una durata accettato, su un orario no', async () => {
    const { t, s1, amministratore } = await azienda();
    const [punto] = (
      await chiama('POST', `${t}/sedi/${s1}/punti-controllo/guidata`, amministratore, {
        template: 'cottura_raffreddamento',
        apparecchi: [{ nome: 'Forno' }],
      })
    ).json<{ punti: { id: string }[] }>().punti;
    const url = `${t}/sedi/${s1}/punti-controllo/${punto?.id ?? ''}`;
    expect(
      (await chiama('PATCH', url, amministratore, { limiti: { ora_fine: { max: 10 } } }))
        .statusCode,
    ).toBe(422);
  });
});
