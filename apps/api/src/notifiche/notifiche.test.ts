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

  it('F-069: conforme senza avviso; fuori limite smistato subito con valore e limite; correzione', async () => {
    const { t, tenantId, s1, amministratore, membro } = await azienda();
    const modelloId = (
      await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
        codice: 'temperatura',
      })
    ).json<{ id: string }>().id;
    // ESEMPIO – da definire dal consulente HACCP: limite usato solo per la prova.
    const puntoId = (
      await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
        nome: 'Frigo',
        modelloId,
        limiti: { temperatura: { max: 4 } },
        frequenza: { tipo: 'a_evento' },
        apreNcAuto: false,
        azioniCorrettive: ['Spostato'],
      })
    ).json<{ id: string }>().id;
    const dipendente = await membro('dipendente', [s1]);
    const outbox = () =>
      appTest.admin<{ titolo: string; corpo: string }[]>`
        select titolo, corpo from notifica_outbox
        where tenant_id = ${tenantId} and evento = 'valore.fuori_limite' order by creata_il`;
    const registra = (temperatura: number) =>
      chiama('POST', `${t}/sedi/${s1}/registrazioni`, dipendente, {
        id: randomUUID(),
        puntoId,
        eseguitaIl: new Date().toISOString(),
        valori: { temperatura },
        ...(temperatura > 4 ? { azioneCorrettiva: 'Spostato' } : {}),
      });
    const conforme = await registra(3);
    expect(conforme.json()).toMatchObject({ esito: 'conforme' });
    expect(await outbox()).toEqual([]);
    expect(appTest.smistati).not.toContain(tenantId);

    expect((await registra(9)).json()).toMatchObject({ esito: 'non_conforme' });
    const [avviso] = await outbox();
    expect(avviso?.titolo).toBe('Fuori limite: Frigo');
    expect(avviso?.corpo).toMatch(/9/);
    expect(avviso?.corpo).toMatch(/4/);
    expect(appTest.smistati.filter((x) => x === tenantId)).toHaveLength(1);

    // Correzione della registrazione conforme che la porta fuori limite: nuovo avviso.
    const corretta = await chiama(
      'POST',
      `${t}/registrazioni/${conforme.json<{ id: string }>().id}/correzioni`,
      amministratore,
      {
        id: randomUUID(),
        valori: { temperatura: 8 },
        azioneCorrettiva: 'Spostato',
        motivo: 'Lettura sbagliata',
      },
    );
    expect(corretta.statusCode).toBe(201);
    expect((await outbox()).map((o) => o.titolo)).toEqual([
      'Fuori limite: Frigo',
      'Fuori limite (da correzione): Frigo',
    ]);
    expect(appTest.smistati.filter((x) => x === tenantId)).toHaveLength(2);
  });
});
