/** Template controlli acqua (F-046): referto allegato, parametri aggiunti dal consulente, esito. */
import { randomUUID } from 'node:crypto';
import { TEMPLATE_REGISTRO } from '@haccp/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

describe('controlli acqua', () => {
  it('referto PDF allegato, parametro del consulente, esito "Non conforme" ⇒ NC', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const modello = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'acqua',
      })
    ).json<{ id: string }>();
    // Il consulente aggiunge un parametro (nessuno è precaricato nel template).
    const campi = TEMPLATE_REGISTRO.find((x) => x.codice === 'acqua')?.campi ?? [];
    expect(
      (
        await chiama('PATCH', `${t}/modelli-registro/${modello.id}`, amministratore, {
          campi: [
            ...campi,
            {
              chiave: 'parametro_1',
              etichetta: 'Parametro di esempio',
              tipo: 'numero',
              obbligatorio: false,
            },
          ],
        })
      ).statusCode,
    ).toBe(200);
    const punto = (
      await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
        nome: 'Acqua – pozzo',
        modelloId: modello.id,
        frequenza: { tipo: 'a_evento' },
      })
    ).json<{ id: string; limiti: object; apreNcAuto: boolean; configurato: boolean }>();
    expect(punto).toMatchObject({
      limiti: { esito: { ammessi: ['Conforme'] } },
      apreNcAuto: true,
      configurato: true,
    });

    const file = async (sedeId: string, mime = 'application/pdf') => {
      const id = randomUUID();
      await admin`insert into file (id, tenant_id, sede_id, funzionalita, chiave_storage,
          nome_originale, mime, dimensione, sha256, stato, caricato_da, caricato_il)
        values (${id}, ${tenantId}, ${sedeId}, 'registri', ${`t/${tenantId}/${id}`}, 'referto.pdf',
          ${mime}, 10, ${'a'.repeat(64)}, 'caricato', ${amministratore.id}, now())`;
      return id;
    };
    const responsabile = await membro('responsabile_haccp', [s1]);
    const registra = (valori: object, azioneCorrettiva?: string) =>
      chiama('POST', `${t}/sedi/${s1}/registrazioni`, responsabile, {
        id: randomUUID(),
        puntoId: punto.id,
        eseguitaIl: new Date().toISOString(),
        valori,
        ...(azioneCorrettiva ? { azioneCorrettiva } : {}),
      });
    const base = { data_prelievo: '2026-09-28', laboratorio: 'Laboratorio di esempio' };
    const referto = await file(s1);
    expect(
      (await registra({ ...base, esito: 'Conforme', referto: [referto], parametro_1: 3 })).json(),
    ).toMatchObject({ esito: 'conforme', ncId: null });
    const r = await registra(
      { ...base, esito: 'Non conforme', referto: [await file(s1)] },
      'Avvisato il fornitore dell’acqua',
    );
    expect(r.json()).toMatchObject({ esito: 'non_conforme', fuoriLimite: ['esito'] });
    expect(r.json<{ ncId: string | null }>().ncId).toBeTruthy();
    // Il referto deve essere caricato nella stessa sede.
    expect(
      codiceErrore(await registra({ ...base, esito: 'Conforme', referto: [await file(s2)] })),
    ).toBe('FOTO_NON_VALIDA');
  });
});
