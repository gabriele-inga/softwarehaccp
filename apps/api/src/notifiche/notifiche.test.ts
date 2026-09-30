/** Centro notifiche (F-066): eventi ⇒ outbox ⇒ notifiche; solo le proprie; lette. */
import { randomUUID } from 'node:crypto';
import { smistaNotifiche, UTENTE_SISTEMA, withTenant } from '@haccp/db';
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const smista = (tenantId: string) =>
  withTenant(appTest.dipendenze.db, { tenantId, userId: UTENTE_SISTEMA, sedi: '*' }, (tx) =>
    smistaNotifiche(tx),
  );

interface Elenco {
  notifiche: { id: string; evento: string; titolo: string; link: string; letta: boolean }[];
  nonLette: number;
}

describe('centro notifiche', () => {
  it('fuori limite e NC aperta notificano i responsabili della sede, non l’autore', async () => {
    const { t, tenantId, s1, s2, amministratore, membro } = await azienda();
    const modelloId = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'temperatura',
      })
    ).json<{ id: string }>().id;
    // ESEMPIO – da definire dal consulente HACCP: limite e frequenza usati solo per la prova.
    const puntoId = (
      await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
        nome: 'Frigo',
        modelloId,
        limiti: { temperatura: { max: 4 } },
        frequenza: { tipo: 'a_evento' },
        apreNcAuto: true,
        azioniCorrettive: ['Spostato'],
      })
    ).json<{ id: string }>().id;
    const responsabile = await membro('responsabile_haccp', [s1], 'Giulia');
    const responsabileS2 = await membro('responsabile_haccp', [s2]);
    const dipendente = await membro('dipendente', [s1]);
    const res = await chiama('POST', `${t}/sedi/${s1}/registrazioni`, dipendente, {
      id: randomUUID(),
      puntoId,
      eseguitaIl: new Date().toISOString(),
      valori: { temperatura: 9 },
      azioneCorrettiva: 'Spostato',
    });
    expect(res.json()).toMatchObject({ esito: 'non_conforme' });
    await smista(tenantId);

    const elenco = async (u: Utente, q = '') =>
      (await chiama('GET', `${t}/notifiche${q}`, u)).json<Elenco>();
    const r = await elenco(responsabile);
    expect(r.nonLette).toBe(2);
    expect(r.notifiche.map((n) => n.evento).sort()).toEqual(['nc.aperta', 'valore.fuori_limite']);
    expect(r.notifiche.find((n) => n.evento === 'valore.fuori_limite')).toMatchObject({
      titolo: 'Fuori limite: Frigo',
      link: expect.stringMatching(new RegExp(`^/t/${tenantId}/registri/`)) as string,
    });
    // L'amministratore (tutte le sedi) riceve il fuori limite; la responsabile della sede 2 e
    // il dipendente che ha registrato no.
    expect((await elenco(amministratore)).notifiche.map((n) => n.evento)).toEqual([
      'valore.fuori_limite',
    ]);
    expect((await elenco(responsabileS2)).nonLette).toBe(0);
    expect((await elenco(dipendente)).nonLette).toBe(0);

    // Letta: solo le proprie (quella di un altro utente ⇒ 404).
    const [prima] = r.notifiche;
    expect(
      (await chiama('POST', `${t}/notifiche/${prima?.id ?? ''}/letta`, amministratore)).statusCode,
    ).toBe(404);
    let letta = await chiama('POST', `${t}/notifiche/${prima?.id ?? ''}/letta`, responsabile);
    expect(letta.json()).toEqual({ nonLette: 1 });
    expect((await elenco(responsabile, '?nonLette=true')).notifiche).toHaveLength(1);
    letta = await chiama('POST', `${t}/notifiche/lette`, responsabile);
    expect(letta.json()).toEqual({ nonLette: 0 });
    expect((await elenco(responsabile)).notifiche.every((n) => n.letta)).toBe(true);

    // Un'altra azienda non vede nulla.
    const altra = await azienda();
    expect(
      (await chiama('GET', `${altra.t}/notifiche`, altra.amministratore)).json<Elenco>().nonLette,
    ).toBe(0);
    expect(
      (await chiama('POST', `${altra.t}/notifiche/${prima?.id ?? ''}/letta`, altra.amministratore))
        .statusCode,
    ).toBe(404);
  });
});
