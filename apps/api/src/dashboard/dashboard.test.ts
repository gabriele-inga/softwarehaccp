/** Cruscotto (F-072) su PostgreSQL reale: conteggi, periodo, permessi e isolamento. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

describe('cruscotto', () => {
  it('controlli, fuori limite, NC aperte per gravità, punti incompleti; permessi e ambito', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const gravita = (
      await chiama('PUT', `${t}/gravita-nc`, amministratore, {
        gravita: [{ nome: 'Maggiore', colore: 'rosso' }],
      })
    ).json<{ gravita: { id: string }[] }>().gravita[0]?.id;
    const modelloId = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'temperatura',
      })
    ).json<{ id: string }>().id;
    const punto = async (nome: string, configura: boolean) =>
      (
        await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
          nome,
          modelloId,
          ...(configura
            ? {
                // ESEMPIO – da definire dal consulente HACCP: valori usati solo per provare il meccanismo.
                limiti: { temperatura: { max: 4 } },
                frequenza: {
                  tipo: 'ricorrente',
                  periodo: 'giornaliera',
                  orari: ['00:00'],
                  finestraMinuti: 1440,
                },
                apreNcAuto: true,
                gravitaNcId: gravita,
              }
            : {}),
        })
      ).json<{ id: string }>().id;
    const frigo = await punto('Frigo', true);
    await punto('Cella', true);
    await punto('Nuovo frigo', false);
    const registra = (temperatura: number) =>
      chiama('POST', `${t}/sedi/${s1}/registrazioni`, amministratore, {
        id: randomUUID(),
        puntoId: frigo,
        eseguitaIl: new Date().toISOString(),
        valori: { temperatura },
        ...(temperatura > 4 ? { azioneCorrettiva: 'Prodotto spostato' } : {}),
      });
    await registra(3);
    await registra(9);
    await chiama('POST', `${t}/sedi/${s1}/nc`, amministratore, { titolo: 'Senza gravità' });
    // Un controllo di ieri non fatto (mancato) conta nel periodo 7 giorni, non oggi.
    await admin`insert into controllo_atteso (tenant_id, sede_id, punto_controllo_id, finestra_inizio, finestra_fine, stato)
      values (${tenantId}, ${s1}, ${frigo}, now() - interval '1 day', now() - interval '23 hours', 'mancato')`;

    const inizio = Date.now();
    const oggi = await chiama('GET', `${t}/sedi/${s1}/dashboard`, amministratore);
    expect(Date.now() - inizio).toBeLessThan(1000);
    expect(oggi.json()).toMatchObject({
      periodo: 'oggi',
      attesi: 2,
      eseguiti: 1,
      mancati: 0,
      inFinestra: 1,
      tardivi: 0,
      indice: 50,
      fuoriLimite: 1,
      ncAperte: [
        { gravita: { nome: 'Maggiore', colore: 'rosso' }, n: 1 },
        { gravita: null, n: 1 },
      ],
      inScadenza: 0,
      puntiIncompleti: 1,
    });
    let settimana = (
      await chiama('GET', `${t}/sedi/${s1}/dashboard?periodo=7g`, amministratore)
    ).json<{ attesi: number; mancati: number }>();
    expect(settimana).toMatchObject({ attesi: 3, mancati: 1, indice: 33 });
    // F-073: il controllo di ieri registrato in ritardo conta tra i tardivi, non nell'indice.
    // ESEMPIO – soglia usata solo per provare il meccanismo.
    await chiama('PATCH', `${t}/sedi/${s1}`, amministratore, { sogliaTardivaMinuti: 60 });
    await chiama('POST', `${t}/sedi/${s1}/registrazioni`, amministratore, {
      id: randomUUID(),
      puntoId: frigo,
      eseguitaIl: new Date(Date.now() - 23.5 * 3_600_000).toISOString(),
      valori: { temperatura: 3 },
      motivoRitardo: 'Dimenticato',
    });
    settimana = (await chiama('GET', `${t}/sedi/${s1}/dashboard?periodo=7g`, amministratore)).json<{
      attesi: number;
      mancati: number;
    }>();
    expect(settimana).toMatchObject({ attesi: 3, eseguiti: 2, mancati: 0, tardivi: 1, indice: 33 });
    // La sede 2 è vuota; il Dipendente non ha il cruscotto; fuori ambito e altra azienda 404.
    expect((await chiama('GET', `${t}/sedi/${s2}/dashboard`, amministratore)).json()).toMatchObject(
      { attesi: 0, fuoriLimite: 0, ncAperte: [] },
    );
    const dipendente = await membro('dipendente', [s1]);
    expect((await chiama('GET', `${t}/sedi/${s1}/dashboard`, dipendente)).statusCode).toBe(403);
    const consulente = await membro('consulente', [s2]);
    expect((await chiama('GET', `${t}/sedi/${s1}/dashboard`, consulente)).statusCode).toBe(404);
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/sedi/${s1}/dashboard`, altra.amministratore)).statusCode,
    ).toBe(404);
  });
});
