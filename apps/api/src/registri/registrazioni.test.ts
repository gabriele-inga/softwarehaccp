/** Registrazioni (F-030) su PostgreSQL reale: esito, obblighi, idempotenza, permessi, audit. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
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
      email: `r-${randomUUID()}@esempio.test`,
      password: 'una-password-lunga-1',
      nome: 'R',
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

// ESEMPIO – da definire dal consulente HACCP: valori usati solo per provare il meccanismo.
const LIMITI = { temperatura: { max: 4 } };
const FREQUENZA = {
  tipo: 'ricorrente',
  periodo: 'giornaliera',
  orari: ['00:00'],
  finestraMinuti: 1440,
};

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
  const modelloId = (
    await chiama('POST', `${t}/modelli-registro/da-template`, amministratore, {
      codice: 'temperatura',
    })
  ).json<{ id: string }>().id;
  const puntoId = (
    await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
      nome: 'Frigo',
      modelloId,
      limiti: LIMITI,
      frequenza: FREQUENZA,
      azioniCorrettive: ['Prodotto spostato'],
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
  return { t, tenantId, s1, s2, puntoId, amministratore, membro };
}

const codice = (res: { json: <T>() => T }) =>
  res.json<{ errore: { codice: string } }>().errore.codice;
const registra = (u: Utente, url: string, puntoId: string, extra: object = {}) =>
  chiama('POST', url, u, {
    id: randomUUID(),
    puntoId,
    eseguitaIl: new Date().toISOString(),
    valori: { temperatura: 3.2 },
    ...extra,
  });

describe('registrazioni', () => {
  it('conforme: collegata al controllo atteso, doppio orario, audit; invio ripetuto ⇒ stesso esito', async () => {
    const { t, s1, puntoId, membro } = await preparazione();
    const dipendente = await membro('dipendente', [s1]);
    const id = randomUUID();
    const corpo = {
      id,
      puntoId,
      eseguitaIl: new Date().toISOString(),
      valori: { temperatura: 3.2 },
    };
    const res = await chiama('POST', `${t}/sedi/${s1}/registrazioni`, dipendente, corpo);
    expect(res.statusCode).toBe(201);
    const esito = res.json<{ controlloAttesoId: string | null }>();
    expect(esito).toMatchObject({
      id,
      esito: 'conforme',
      fuoriLimite: [],
      tardiva: false,
      ncId: null,
    });
    expect(esito.controlloAttesoId).not.toBeNull();
    const [atteso] = await admin<{ stato: string; registrazione_id: string }[]>`
      select stato, registrazione_id from controllo_atteso where id = ${esito.controlloAttesoId ?? ''}`;
    expect(atteso).toEqual({ stato: 'eseguito', registrazione_id: id });

    const ripetuta = await chiama('POST', `${t}/sedi/${s1}/registrazioni`, dipendente, corpo);
    expect(ripetuta.statusCode).toBe(200);
    expect(ripetuta.json()).toEqual(res.json());
    const [n] = await admin<
      { n: number }[]
    >`select count(*)::int as n from registrazione where id = ${id}`;
    expect(n?.n).toBe(1);
    const voci = await admin<{ azione: string; utente_id: string }[]>`
      select azione, utente_id from audit_log where entita_id = ${id}`;
    expect(voci).toEqual([{ azione: 'crea', utente_id: dipendente.id }]);
  });

  it('fuori limite: azione correttiva obbligatoria, poi non conforme con i campi fuori limite', async () => {
    const { t, s1, puntoId, amministratore } = await preparazione();
    const url = `${t}/sedi/${s1}/registrazioni`;
    const senza = await registra(amministratore, url, puntoId, { valori: { temperatura: 8.9 } });
    expect(senza.statusCode).toBe(422);
    expect(codice(senza)).toBe('AZIONE_CORRETTIVA_OBBLIGATORIA');
    const con = await registra(amministratore, url, puntoId, {
      valori: { temperatura: 8.9 },
      azioneCorrettiva: 'Prodotto spostato',
    });
    expect(con.json()).toMatchObject({ esito: 'non_conforme', fuoriLimite: ['temperatura'] });
  });

  it('valori non validi, orario nel futuro, inserimento tardivo con soglia della sede', async () => {
    const { t, s1, puntoId, amministratore } = await preparazione();
    const url = `${t}/sedi/${s1}/registrazioni`;
    const testo = await registra(amministratore, url, puntoId, { valori: { temperatura: '3,2' } });
    expect(testo.statusCode).toBe(400);
    expect(testo.json()).toMatchObject({
      errore: { codice: 'VALIDAZIONE', dettagli: { temperatura: expect.any(Array) } },
    });
    const futuro = await registra(amministratore, url, puntoId, {
      eseguitaIl: new Date(Date.now() + 3_600_000).toISOString(),
    });
    expect(codice(futuro)).toBe('ORARIO_NEL_FUTURO');

    // Senza soglia configurata nessuna marcatura; con la soglia della sede serve il motivo.
    const ieri = new Date(Date.now() - 3 * 3_600_000).toISOString();
    expect(
      (await registra(amministratore, url, puntoId, { eseguitaIl: ieri })).json(),
    ).toMatchObject({ tardiva: false });
    await chiama('PATCH', `${t}/sedi/${s1}`, amministratore, { sogliaTardivaMinuti: 60 });
    // F-169: la soglia arriva al form di compilazione (motivo da chiedere prima dell'invio).
    expect(
      (
        await chiama(
          'GET',
          `${t}/sedi/${s1}/punti-controllo/${puntoId}/compilazione`,
          amministratore,
        )
      ).json(),
    ).toMatchObject({ sogliaTardivaMinuti: 60 });
    const tardiva = await registra(amministratore, url, puntoId, { eseguitaIl: ieri });
    expect(codice(tardiva)).toBe('MOTIVO_RITARDO_OBBLIGATORIO');
    const conMotivo = await registra(amministratore, url, puntoId, {
      eseguitaIl: ieri,
      motivoRitardo: 'Dimenticato',
    });
    expect(conMotivo.json()).toMatchObject({ tardiva: true });
  });

  it('permessi e ambito: auditor non registra; sede fuori ambito 404; punto non configurato 422', async () => {
    const { t, s1, s2, tenantId, puntoId, amministratore, membro } = await preparazione();
    const dipendenteS2 = await membro('dipendente', [s2]);
    expect(
      (await registra(dipendenteS2, `${t}/sedi/${s1}/registrazioni`, puntoId)).statusCode,
    ).toBe(404);
    expect(
      (await registra(dipendenteS2, `${t}/sedi/${s2}/registrazioni`, puntoId)).statusCode,
    ).toBe(404);
    const auditor = await utente();
    await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi, valido_al)
      values (${auditor.id}, ${tenantId}, 'auditor', 'attivo', true, now() + interval '1 day')`;
    expect((await registra(auditor, `${t}/sedi/${s1}/registrazioni`, puntoId)).statusCode).toBe(
      403,
    );

    await chiama('PATCH', `${t}/sedi/${s1}/punti-controllo/${puntoId}`, amministratore, {
      frequenza: null,
    });
    const incompleto = await registra(amministratore, `${t}/sedi/${s1}/registrazioni`, puntoId);
    expect(codice(incompleto)).toBe('PUNTO_NON_CONFIGURATO');

    const altro = await preparazione();
    expect(
      (await registra(altro.amministratore, `${altro.t}/sedi/${altro.s1}/registrazioni`, puntoId))
        .statusCode,
    ).toBe(404);
  });

  it('oggi (F-032): da fare ⇒ fatti dopo la registrazione; mancati; a evento; ambito della sede', async () => {
    const { t, s1, s2, tenantId, puntoId, amministratore, membro } = await preparazione();
    const modelloId = (
      await admin<
        { modello_id: string }[]
      >`select modello_id from punto_controllo where id = ${puntoId}`
    )[0]?.modello_id;
    await chiama('POST', `${t}/sedi/${s1}/punti-controllo`, amministratore, {
      nome: 'Ricevimento',
      modelloId,
      limiti: LIMITI,
      frequenza: { tipo: 'a_evento' },
    });
    // Un controllo passato non eseguito (oggi o ieri, anche subito dopo mezzanotte).
    await admin`insert into controllo_atteso (tenant_id, sede_id, punto_controllo_id, finestra_inizio, finestra_fine, stato)
      values (${tenantId}, ${s1}, ${puntoId}, now() - interval '2 hours', now() - interval '1 hour', 'mancato')`;
    const dipendente = await membro('dipendente', [s1]);
    const oggi = async () =>
      (await chiama('GET', `${t}/sedi/${s1}/oggi`, dipendente)).json<{
        daFare: { puntoId: string; inCorso: boolean }[];
        mancati: { puntoId: string }[];
        fatti: { puntoId: string; esito: string; valori: object }[];
        aEvento: { nome: string }[];
      }>();
    const prima = await oggi();
    expect(prima.daFare).toEqual([
      expect.objectContaining({ puntoId, nome: 'Frigo', inCorso: true }),
    ]);
    expect(prima.mancati).toEqual([expect.objectContaining({ puntoId })]);
    expect(prima.fatti).toEqual([]);
    expect(prima.aEvento.map((x) => x.nome)).toEqual(['Ricevimento']);

    await registra(dipendente, `${t}/sedi/${s1}/registrazioni`, puntoId);
    const dopo = await oggi();
    expect(dopo.daFare).toEqual([]);
    expect(dopo.fatti).toEqual([
      expect.objectContaining({ puntoId, esito: 'conforme', valori: { temperatura: 3.2 } }),
    ]);

    expect((await chiama('GET', `${t}/sedi/${s2}/oggi`, dipendente)).statusCode).toBe(404);
    const auditor = await utente();
    await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi, valido_al)
      values (${auditor.id}, ${tenantId}, 'auditor', 'attivo', true, now() + interval '1 day')`;
    expect((await chiama('GET', `${t}/sedi/${s1}/oggi`, auditor)).statusCode).toBe(403);
  });

  it('compilazione (F-033): campi, limiti e azioni per chi registra; ambito e altro tenant', async () => {
    const { t, s1, s2, puntoId, membro } = await preparazione();
    const dipendente = await membro('dipendente', [s1]);
    const res = await chiama(
      'GET',
      `${t}/sedi/${s1}/punti-controllo/${puntoId}/compilazione`,
      dipendente,
    );
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      puntoId,
      nome: 'Frigo',
      configurato: true,
      limiti: LIMITI,
      azioniCorrettive: ['Prodotto spostato'],
      campi: expect.arrayContaining([
        expect.objectContaining({ chiave: 'temperatura', tipo: 'numero' }),
      ]),
    });
    // Punto di un'altra sede, sede fuori ambito, altra azienda.
    expect(
      (await chiama('GET', `${t}/sedi/${s2}/punti-controllo/${puntoId}/compilazione`, dipendente))
        .statusCode,
    ).toBe(404);
    const altro = await preparazione();
    expect(
      (
        await chiama(
          'GET',
          `${altro.t}/sedi/${altro.s1}/punti-controllo/${altro.puntoId}/compilazione`,
          dipendente,
        )
      ).statusCode,
    ).toBe(404);
    expect(
      (
        await chiama(
          'GET',
          `${t}/sedi/${s1}/punti-controllo/${altro.puntoId}/compilazione`,
          dipendente,
        )
      ).statusCode,
    ).toBe(404);
  });

  it('correzioni (F-031): finestra della sede, solo proprie, flag A oltre la finestra, versioni e audit', async () => {
    const { t, s1, puntoId, amministratore, membro } = await preparazione();
    const dipendente = await membro('dipendente', [s1]);
    const collega = await membro('dipendente', [s1]);
    const responsabile = await membro('responsabile_haccp', '*');
    const originale = (await registra(dipendente, `${t}/sedi/${s1}/registrazioni`, puntoId)).json<{
      id: string;
    }>().id;
    const correggi = (u: Utente, id: string, extra: object = {}) =>
      chiama('POST', `${t}/registrazioni/${id}/correzioni`, u, {
        id: randomUUID(),
        valori: { temperatura: 2.8 },
        motivo: 'Letto il termometro sbagliato',
        ...extra,
      });

    // Nessuna finestra configurata: senza il flag A non si corregge.
    let res = await correggi(dipendente, originale);
    expect(res.statusCode).toBe(403);
    expect(codice(res)).toBe('FUORI_FINESTRA_CORREZIONE');

    // ESEMPIO – da definire dal consulente HACCP: finestra usata solo per provare il meccanismo.
    await chiama('PATCH', `${t}/sedi/${s1}`, amministratore, { finestraCorrezioneMinuti: 60 });
    expect((await correggi(dipendente, originale, { motivo: '' })).statusCode).toBe(400);
    res = await correggi(collega, originale);
    expect(res.statusCode).toBe(403);
    expect(codice(res)).toBe('NON_PROPRIA');

    const corpo = {
      id: randomUUID(),
      valori: { temperatura: 2.8 },
      motivo: 'Letto il termometro sbagliato',
    };
    res = await chiama('POST', `${t}/registrazioni/${originale}/correzioni`, dipendente, corpo);
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ id: corpo.id, esito: 'conforme' });
    const ripetuta = await chiama(
      'POST',
      `${t}/registrazioni/${originale}/correzioni`,
      dipendente,
      corpo,
    );
    expect(ripetuta.statusCode).toBe(200);
    // La versione sostituita non si corregge più.
    res = await correggi(dipendente, originale);
    expect(res.statusCode).toBe(409);
    expect(codice(res)).toBe('GIA_CORRETTA');

    const versioni = await chiama('GET', `${t}/registrazioni/${originale}/versioni`, dipendente);
    expect(versioni.statusCode).toBe(200);
    expect(versioni.json()).toMatchObject({
      puntoNome: 'Frigo',
      correggibile: true,
      versioni: [
        { id: originale, versione: 1, sostituita: true, valori: { temperatura: 3.2 } },
        {
          id: corpo.id,
          versione: 2,
          sostituita: false,
          sostituisceId: originale,
          valori: { temperatura: 2.8 },
          motivoCorrezione: 'Letto il termometro sbagliato',
        },
      ],
    });
    const [voce] = await admin<{ azione: string; prima: object; dopo: object }[]>`
      select azione, prima, dopo from audit_log where entita_id = ${corpo.id}`;
    expect(voce).toMatchObject({
      azione: 'correggi',
      prima: { id: originale, valori: { temperatura: 3.2 } },
      dopo: { valori: { temperatura: 2.8 }, motivo: 'Letto il termometro sbagliato' },
    });
    // Nessuna modifica diretta, nemmeno dal superutente.
    await expect(
      admin`update registrazione set valori = '{}' where id = ${originale}`,
    ).rejects.toThrow();

    // Fuori limite nella correzione: azione correttiva obbligatoria.
    res = await correggi(dipendente, corpo.id, { valori: { temperatura: 9 } });
    expect(codice(res)).toBe('AZIONE_CORRETTIVA_OBBLIGATORIA');

    // Finestra tolta: il dipendente no, il Responsabile (flag A) sì, anche se non è sua.
    await chiama('PATCH', `${t}/sedi/${s1}`, amministratore, { finestraCorrezioneMinuti: null });
    expect(
      (await chiama('GET', `${t}/registrazioni/${originale}/versioni`, dipendente)).json<{
        correggibile: boolean;
      }>().correggibile,
    ).toBe(false);
    expect(codice(await correggi(dipendente, corpo.id))).toBe('FUORI_FINESTRA_CORREZIONE');
    expect((await correggi(responsabile, corpo.id)).statusCode).toBe(201);
  });

  it('correzioni: ambito della sede e altro tenant ⇒ 404', async () => {
    const { t, s1, s2, puntoId, membro } = await preparazione();
    const dipendente = await membro('dipendente', [s1]);
    const altroSede = await membro('dipendente', [s2]);
    const id = (await registra(dipendente, `${t}/sedi/${s1}/registrazioni`, puntoId)).json<{
      id: string;
    }>().id;
    const correggi = (u: Utente, base: string) =>
      chiama('POST', `${base}/registrazioni/${id}/correzioni`, u, {
        id: randomUUID(),
        valori: { temperatura: 2.8 },
        motivo: 'x',
      });
    expect((await correggi(altroSede, t)).statusCode).toBe(404);
    expect((await chiama('GET', `${t}/registrazioni/${id}/versioni`, altroSede)).statusCode).toBe(
      404,
    );
    const altro = await preparazione();
    expect((await correggi(altro.amministratore, altro.t)).statusCode).toBe(404);
    expect(
      (await chiama('GET', `${altro.t}/registrazioni/${id}/versioni`, altro.amministratore))
        .statusCode,
    ).toBe(404);
  });

  it('storico (F-049): versioni correnti, filtri, cursore; solo le sedi dell’ambito', async () => {
    const { t, tenantId, s1, s2, puntoId, amministratore, membro } = await preparazione();
    const dipendente = await membro('dipendente', [s1]);
    const ore = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
    const url = `${t}/sedi/${s1}/registrazioni`;
    const ids: string[] = [];
    for (const [h, temperatura] of [
      [1, 3],
      [26, 9],
      [50, 2],
      [74, 1],
    ] as const) {
      const r = await registra(dipendente, url, puntoId, {
        eseguitaIl: ore(h),
        valori: { temperatura },
        ...(temperatura > 4 ? { azioneCorrettiva: 'Prodotto spostato' } : {}),
      });
      ids.push(r.json<{ id: string }>().id);
    }
    // Una correzione: nell'elenco compare solo la versione corrente.
    await chiama('PATCH', `${t}/sedi/${s1}`, amministratore, { finestraCorrezioneMinuti: 60 });
    const corretta = randomUUID();
    await chiama('POST', `${t}/registrazioni/${ids[0] ?? ''}/correzioni`, dipendente, {
      id: corretta,
      valori: { temperatura: 3.5 },
      motivo: 'x',
    });
    interface Risposta {
      voci: { id: string; versione: number; esito: string; modello: string; eseguitaDa: string }[];
      campi: Record<string, unknown[]>;
      cursore: string | null;
    }
    const storico = async (q = '', u: Utente = dipendente) =>
      (await chiama('GET', `${url}${q}`, u)).json<Risposta>();

    const tutto = await storico();
    expect(tutto.voci.map((v) => v.id)).toEqual([corretta, ids[1], ids[2], ids[3]]);
    expect(tutto.voci[0]).toMatchObject({ versione: 2, eseguitaDa: 'R' });
    expect(Object.keys(tutto.campi)).toEqual([tutto.voci[0]?.modello]);
    expect(tutto.cursore).toBeNull();
    expect((await storico('?esito=non_conforme')).voci.map((v) => v.id)).toEqual([ids[1]]);
    expect((await storico('?tardive=true')).voci).toEqual([]);
    expect((await storico(`?punto=${puntoId}&offline=false`)).voci).toHaveLength(4);

    // Pagine da 3: tutte le voci una sola volta, nell'ordine.
    const visti: string[] = [];
    let cursore: string | null = null;
    do {
      const pagina: Risposta = await storico(`?limite=3${cursore ? `&cursore=${cursore}` : ''}`);
      visti.push(...pagina.voci.map((v) => v.id));
      cursore = pagina.cursore;
    } while (cursore);
    expect(visti).toEqual(tutto.voci.map((v) => v.id));
    expect((await chiama('GET', `${url}?cursore=abc`, dipendente)).statusCode).toBe(400);

    // Ambito: sede di un altro e altra azienda ⇒ 404; l'auditor legge.
    expect((await chiama('GET', `${t}/sedi/${s2}/registrazioni`, dipendente)).statusCode).toBe(404);
    const altro = await preparazione();
    expect(
      (await chiama('GET', `${altro.t}/sedi/${altro.s1}/registrazioni`, dipendente)).statusCode,
    ).toBe(404);
    expect(
      (await chiama('GET', `${t}/sedi/${altro.s1}/registrazioni`, amministratore)).statusCode,
    ).toBe(404);
    const auditor = await utente();
    await admin`insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi, valido_al)
      values (${auditor.id}, ${tenantId}, 'auditor', 'attivo', true, now() + interval '1 day')`;
    expect((await storico('', auditor)).voci).toHaveLength(4);
  });
});
