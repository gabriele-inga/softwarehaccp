/** Punti di controllo (F-028) su PostgreSQL reale: configurazione, limiti, permessi, audit. */
import { randomUUID } from 'node:crypto';
import { dataLocale } from '@haccp/shared';
import { afterAll, describe, expect, it, onTestFinished, vi } from 'vitest';
import { cookieDi, creaAppTest, CSRF, dueFattoriGiaAttiva } from '../../test/app-test.js';

const { app, admin, chiudi } = creaAppTest();
afterAll(chiudi);

interface Utente {
  id: string;
  cookie: string;
}

async function utente(): Promise<Utente> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/registrazione',
    headers: CSRF,
    payload: {
      email: `p-${randomUUID()}@esempio.test`,
      password: 'una-password-lunga-1',
      nome: 'P',
    },
  });
  const id = res.json<{ utente: { id: string } }>().utente.id;
  await dueFattoriGiaAttiva(admin, id);
  return { id, cookie: cookieDi(res) };
}

const chiama = (metodo: 'GET' | 'POST' | 'PATCH', url: string, u: Utente, payload?: object) =>
  app.inject({
    method: metodo,
    url: `/api/v1${url}`,
    headers: { cookie: u.cookie, ...(metodo === 'GET' ? {} : CSRF) },
    ...(payload ? { payload: payload as Record<string, unknown> } : {}),
  });

async function preparazione() {
  const amministratore = await utente();
  const tenantId = (await chiama('POST', '/tenant', amministratore, { ragioneSociale: 'T' })).json<{
    id: string;
  }>().id;
  await admin`update tenant set piano = 'pro' where id = ${tenantId}`;
  const t = `/t/${tenantId}`;
  const s1 = (await chiama('POST', `${t}/sedi`, amministratore, { nome: 'S1' })).json<{
    id: string;
  }>().id;
  const s2 = (await chiama('POST', `${t}/sedi`, amministratore, { nome: 'S2' })).json<{
    id: string;
  }>().id;
  const localeS2 = (
    await chiama('POST', `${t}/sedi/${s2}/locali`, amministratore, { nome: 'Cucina' })
  ).json<{ id: string }>().id;
  const modelloId = (
    await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
      codice: 'temperatura',
    })
  ).json<{ id: string }>().id;
  const membro = async (ruolo: string, sedi: string[] | '*') => {
    const u = await utente();
    const id = randomUUID();
    await admin`insert into membership (id, utente_id, tenant_id, ruolo, stato, tutte_le_sedi)
      values (${id}, ${u.id}, ${tenantId}, ${ruolo}, 'attivo', ${sedi === '*'})`;
    if (sedi !== '*') {
      for (const s of sedi)
        await admin`insert into membership_sede (tenant_id, membership_id, sede_id) values (${tenantId}, ${id}, ${s})`;
    }
    return u;
  };
  return { t, tenantId, s1, s2, localeS2, modelloId, amministratore, membro };
}

// ESEMPIO – da definire dal consulente HACCP: valori usati solo per provare il meccanismo.
const LIMITI = { temperatura: { min: 0, max: 4 } };
const FREQUENZA = {
  tipo: 'ricorrente',
  periodo: 'giornaliera',
  orari: ['08:00', '16:00'],
  finestraMinuti: 120,
};
const codice = (res: { json: <T>() => T }) =>
  res.json<{ errore: { codice: string } }>().errore.codice;

describe('punti di controllo', () => {
  it('senza limiti e frequenza resta incompleto; configurato poi; limiti nell’audit con prima/dopo', async () => {
    const { t, s1, modelloId, membro } = await preparazione();
    const consulente = await membro('consulente', '*');
    const crea = await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, consulente, {
      nome: 'Frigo carni',
      modelloId,
    });
    expect(crea.statusCode).toBe(201);
    const punto = crea.json<{ id: string; qrToken: string }>();
    expect(punto).toMatchObject({
      configurato: false,
      limiti: {},
      frequenza: null,
      apreNcAuto: false,
    });
    expect(punto.qrToken).toMatch(/^[0-9a-f]{64}$/);

    const soloLimiti = await chiama(
      'PATCH',
      `${t}/sedi/${s1}/punti-controllo/${punto.id}`,
      consulente,
      { limiti: LIMITI },
    );
    expect(soloLimiti.json()).toMatchObject({ configurato: false });
    const completo = await chiama(
      'PATCH',
      `${t}/sedi/${s1}/punti-controllo/${punto.id}`,
      consulente,
      {
        frequenza: FREQUENZA,
        apreNcAuto: true,
        azioniCorrettive: ['Spostato il prodotto in altro frigo', 'Chiamato il tecnico'],
      },
    );
    expect(completo.json()).toMatchObject({ configurato: true, apreNcAuto: true });

    const cambio = await chiama(
      'PATCH',
      `${t}/sedi/${s1}/punti-controllo/${punto.id}`,
      consulente,
      {
        limiti: { temperatura: { min: 0, max: 5 } },
      },
    );
    expect(cambio.statusCode).toBe(200);
    const voci = await admin<
      { azione: string; prima: Record<string, unknown> | null; dopo: Record<string, unknown> }[]
    >`
      select azione, prima, dopo from audit_log where entita_id = ${punto.id} order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual(['crea', 'modifica', 'modifica', 'modifica']);
    expect(voci[3]).toMatchObject({
      prima: { limiti: { temperatura: { min: 0, max: 4 } } },
      dopo: { limiti: { temperatura: { min: 0, max: 5 } } },
    });
  });

  it('limiti non adatti al modello e locale di un’altra sede ⇒ 422', async () => {
    const { t, s1, localeS2, modelloId, amministratore } = await preparazione();
    const url = `${t}/sedi/${s1}/punti-controllo`;
    const limiti = await chiama('POST', url, amministratore, {
      nome: 'X',
      modelloId,
      limiti: { note: { min: 1 } },
    });
    expect(codice(limiti)).toBe('LIMITI_NON_VALIDI');
    const locale = await chiama('POST', url, amministratore, {
      nome: 'X',
      modelloId,
      localeId: localeS2,
    });
    expect(codice(locale)).toBe('LOCALE_NON_VALIDO');
    const modello = await chiama('POST', url, amministratore, {
      nome: 'X',
      modelloId: randomUUID(),
    });
    expect(codice(modello)).toBe('MODELLO_NON_VALIDO');
  });

  it('permessi e ambito: Responsabile e Dipendente non configurano; sede fuori ambito 404; altro tenant 404', async () => {
    const { t, s1, s2, modelloId, amministratore, membro } = await preparazione();
    const id = (
      await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
        nome: 'F',
        modelloId,
      })
    ).json<{ id: string }>().id;
    const responsabile = await membro('responsabile_haccp', '*');
    const dipendente = await membro('dipendente', [s1]);
    const consulenteS2 = await membro('consulente', [s2]);
    expect(
      (
        await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, responsabile, {
          nome: 'X',
          modelloId,
        })
      ).statusCode,
    ).toBe(403);
    expect((await chiama('GET', `${t}/sedi/${s1}/punti-controllo`, responsabile)).statusCode).toBe(
      200,
    );
    expect((await chiama('GET', `${t}/sedi/${s1}/punti-controllo`, dipendente)).statusCode).toBe(
      403,
    );
    expect(
      (await chiama('GET', `${t}/sedi/${s1}/punti-controllo/${id}`, consulenteS2)).statusCode,
    ).toBe(404);
    expect(
      (await chiama('PATCH', `${t}/sedi/${s2}/punti-controllo/${id}`, consulenteS2, { nome: 'X' }))
        .statusCode,
    ).toBe(404);
    const altro = await preparazione();
    expect(
      (await chiama('GET', `${altro.t}/sedi/${s1}/punti-controllo`, altro.amministratore))
        .statusCode,
    ).toBe(404);
  });

  it('creazione guidata (F-039): un punto per apparecchio, nessun limite, modello copiato una volta', async () => {
    const { t, s1, amministratore } = await preparazione();
    const url = `${t}/sedi/${s1}/punti-controllo/guidata`;
    const res = await chiama('POST', url, amministratore, {
      template: 'temperatura',
      apparecchi: [{ nome: 'Frigo carni' }, { nome: 'Frigo latticini' }, { nome: 'Congelatore 1' }],
    });
    expect(res.statusCode).toBe(201);
    const punti = res.json<{
      punti: {
        nome: string;
        limiti: object;
        frequenza: null;
        configurato: boolean;
        modelloId: string;
      }[];
    }>().punti;
    expect(punti.map((p) => p.nome)).toEqual(['Frigo carni', 'Frigo latticini', 'Congelatore 1']);
    for (const p of punti)
      expect(p).toMatchObject({ limiti: {}, frequenza: null, configurato: false });
    // Il modello usato è quello copiato dal template: struttura senza valori limite.
    const modello = (
      await chiama('GET', `${t}/modelli-registro/${punti[0]?.modelloId ?? ''}`, amministratore)
    ).json<object>();
    expect(JSON.stringify(modello)).not.toMatch(/"(min|max|limite|soglia)"/);
    await chiama('POST', url, amministratore, {
      template: 'temperatura',
      apparecchi: [{ nome: 'Cella verdure' }],
    });
    const [n] = await admin<{ n: number }[]>`
      select count(*)::int as n from modello_registro m join punto_controllo p on p.modello_id = m.id
      where p.sede_id = ${s1} group by m.id`;
    expect(n?.n).toBe(4);
    expect(
      (
        await chiama('POST', url, amministratore, {
          template: 'inesistente',
          apparecchi: [{ nome: 'X' }],
        })
      ).statusCode,
    ).toBe(404);
  });

  it('valori di esempio: segnalati finché il consulente non cambia limiti o frequenza', async () => {
    const { t, s1, modelloId, amministratore } = await preparazione();
    const p = (
      await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
        nome: 'Frigo',
        modelloId,
        limiti: LIMITI,
        frequenza: FREQUENZA,
        valoriEsempio: true,
      })
    ).json<{ id: string; valoriEsempio: boolean; configurato: boolean }>();
    expect(p).toMatchObject({ valoriEsempio: true, configurato: true });
    const url = `${t}/sedi/${s1}/punti-controllo/${p.id}`;
    expect((await chiama('PATCH', url, amministratore, { nome: 'Frigo 1' })).json()).toMatchObject({
      valoriEsempio: true,
    });
    expect((await chiama('PATCH', url, amministratore, { limiti: LIMITI })).json()).toMatchObject({
      valoriEsempio: false,
    });
  });

  it('pianificazione (F-029): configurando il punto compaiono i controlli attesi; cambi e disattivazione', async () => {
    const { t, s1, modelloId, amministratore } = await preparazione();
    const p = (
      await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
        nome: 'F',
        modelloId,
        limiti: LIMITI,
      })
    ).json<{ id: string }>();
    const conta = async (stato: string) => {
      const [r] = await admin<{ n: number }[]>`
        select count(*)::int as n from controllo_atteso where punto_controllo_id = ${p.id} and stato = ${stato}`;
      return r?.n ?? 0;
    };
    expect(await conta('atteso')).toBe(0);
    const url = `${t}/sedi/${s1}/punti-controllo/${p.id}`;
    // Orologio fermo prima delle finestre del giorno (solo `Date`): una finestra già aperta non
    // si annulla mai e renderebbe il test dipendente dall'ora di esecuzione.
    const domani = new Date(Date.now() + 86_400_000);
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${dataLocale(domani)}T02:00:00Z`) });
    onTestFinished(() => {
      vi.useRealTimers();
    });
    await chiama('PATCH', url, amministratore, { frequenza: FREQUENZA });
    // Due orari al giorno per l'orizzonte di pianificazione (7 giorni, ± la giornata in corso).
    const attesi = await conta('atteso');
    expect(attesi).toBeGreaterThanOrEqual(13);
    expect(attesi).toBeLessThanOrEqual(14);
    const [prima] = await admin<{ inizio: Date }[]>`
      select min(finestra_inizio) as inizio from controllo_atteso where punto_controllo_id = ${p.id}`;
    expect((prima?.inizio.getTime() ?? 0) > Date.now()).toBe(true);

    await chiama('PATCH', url, amministratore, { frequenza: { ...FREQUENZA, orari: ['08:00'] } });
    expect(await conta('atteso')).toBeLessThanOrEqual(7);
    expect(await conta('annullato')).toBeGreaterThanOrEqual(6);

    await chiama('PATCH', url, amministratore, { attivo: false });
    expect(await conta('atteso')).toBe(0);
  });
});
