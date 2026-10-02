/** F-138: NC automatica dalle correzioni, una sola per catena di versioni. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

describe('NC automatica dalle correzioni', () => {
  it('correzione fuori limite ⇒ una NC; altre correzioni della catena non ne aprono altre', async () => {
    const { t, s1, amministratore } = await azienda();
    const [punto] = (
      await chiama('POST', `${t}/sedi/${s1}/punti-controllo/guidata`, amministratore, {
        template: 'temperatura',
        apparecchi: [{ nome: 'Frigo' }],
      })
    ).json<{ punti: { id: string }[] }>().punti;
    const puntoId = punto?.id ?? '';
    // ESEMPIO – da definire dal consulente HACCP: limite e frequenza della prova.
    await chiama('PATCH', `${t}/sedi/${s1}/punti-controllo/${puntoId}`, amministratore, {
      limiti: { temperatura: { max: 4 } },
      frequenza: { tipo: 'a_evento' },
      apreNcAuto: true,
    });
    const originale = randomUUID();
    const r = await chiama('POST', `${t}/sedi/${s1}/registrazioni`, amministratore, {
      id: originale,
      puntoId,
      eseguitaIl: new Date().toISOString(),
      valori: { temperatura: 3 },
    });
    expect(r.json()).toMatchObject({ esito: 'conforme', ncId: null });

    const correggi = (da: string, temperatura: number) => {
      const id = randomUUID();
      return chiama('POST', `${t}/registrazioni/${da}/correzioni`, amministratore, {
        id,
        valori: { temperatura },
        motivo: 'Errore di battitura',
        ...(temperatura > 4 ? { azioneCorrettiva: 'Prodotto spostato' } : {}),
      }).then((res) => ({ id, res }));
    };
    const prima = await correggi(originale, 7);
    expect(prima.res.statusCode).toBe(201);
    const ncId = prima.res.json<{ ncId: string | null }>().ncId;
    expect(ncId).toBeTruthy();
    const [nc] = await admin<{ registrazione_id: string; titolo: string }[]>`
      select registrazione_id, titolo from non_conformita where id = ${ncId ?? ''}`;
    expect(nc).toEqual({
      registrazione_id: prima.id,
      titolo: 'Frigo: valore fuori limite (da correzione)',
    });

    // Rientra nei limiti e poi esce di nuovo: la catena ha già la sua NC.
    const seconda = await correggi(prima.id, 3);
    expect(seconda.res.json()).toMatchObject({ esito: 'conforme', ncId: null });
    const terza = await correggi(seconda.id, 8);
    expect(terza.res.json()).toMatchObject({ esito: 'non_conforme', ncId: null });
    const quante = await admin<{ n: number }[]>`
      select count(*)::int as n from non_conformita where punto_controllo_id = ${puntoId}`;
    expect(quante[0]?.n).toBe(1);
  });

  it('senza NC automatica sul punto la correzione fuori limite non apre NC', async () => {
    const { t, s1, amministratore } = await azienda();
    const [punto] = (
      await chiama('POST', `${t}/sedi/${s1}/punti-controllo/guidata`, amministratore, {
        template: 'temperatura',
        apparecchi: [{ nome: 'Frigo' }],
      })
    ).json<{ punti: { id: string }[] }>().punti;
    const puntoId = punto?.id ?? '';
    await chiama('PATCH', `${t}/sedi/${s1}/punti-controllo/${puntoId}`, amministratore, {
      limiti: { temperatura: { max: 4 } },
      frequenza: { tipo: 'a_evento' },
    });
    const id = randomUUID();
    await chiama('POST', `${t}/sedi/${s1}/registrazioni`, amministratore, {
      id,
      puntoId,
      eseguitaIl: new Date().toISOString(),
      valori: { temperatura: 3 },
    });
    const res = await chiama('POST', `${t}/registrazioni/${id}/correzioni`, amministratore, {
      id: randomUUID(),
      valori: { temperatura: 9 },
      motivo: 'Errore',
      azioneCorrettiva: 'Prodotto spostato',
    });
    expect(res.json()).toMatchObject({ esito: 'non_conforme', ncId: null });
  });
});
