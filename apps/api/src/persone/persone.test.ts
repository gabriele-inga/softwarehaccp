/** Persone e inviti (F-020) su PostgreSQL reale: invito, accettazione, regole di docs/08, audit. */
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { cookieDi, creaAppTest, CSRF, registraConfermato } from '../../test/app-test.js';
import { codiceErrore, scenario, type Utente } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { app, admin, email } = appTest;

const PASSWORD = 'una-password-lunga-1';

async function registra(indirizzo: string): Promise<Utente> {
  const { id, cookie } = await registraConfermato(appTest, {
    email: indirizzo,
    password: PASSWORD,
    nome: 'Luca',
  });
  return { id, cookie };
}

/** F-406: registrazione dal link dell'invito, con il suo token. */
const registraConInvito = (indirizzo: string, invito: string) =>
  app.inject({
    method: 'POST',
    url: '/api/v1/auth/registrazione',
    headers: CSRF,
    payload: { email: indirizzo, password: PASSWORD, nome: 'Luca', invito },
  });

const tokenInviato = (invitoId: string) => {
  const job = email.find(
    (j) => j.destinatario.tipo === 'invito' && j.destinatario.invitoId === invitoId,
  );
  return job?.parametri?.token ?? '';
};

const pubblico = (metodo: 'GET' | 'POST', url: string, u?: Utente) =>
  app.inject({
    method: metodo,
    url: `/api/v1${url}`,
    headers: { ...(u ? { cookie: u.cookie } : {}), ...(metodo === 'POST' ? CSRF : {}) },
  });

describe('inviti', () => {
  it('invito con ruolo e sedi, email, accettazione con la stessa email, token monouso', async () => {
    const { t, s1, amministratore } = await azienda();
    const indirizzo = `luca-${randomUUID().slice(0, 8)}@esempio.test`;
    const res = await chiama('POST', `${t}/inviti`, amministratore, {
      email: indirizzo.toUpperCase(),
      ruolo: 'dipendente',
      tutteLeSedi: false,
      sedi: [s1],
    });
    expect(res.statusCode).toBe(201);
    const invito = res.json<{ id: string; email: string }>();
    expect(invito.email).toBe(indirizzo);
    const token = tokenInviato(invito.id);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const [salvato] = await admin<{ token_hash: string }[]>`
      select token_hash from invito where id = ${invito.id}`;
    expect(salvato?.token_hash).not.toContain(token);

    expect((await pubblico('GET', `/inviti/${token}`)).json()).toMatchObject({
      azienda: 'T',
      ruolo: 'dipendente',
      stato: 'valido',
    });
    // Senza accesso, o con un account di un'altra email, non si accetta.
    expect((await pubblico('POST', `/inviti/${token}/accetta`)).statusCode).toBe(401);
    const estraneo = await registra(`altro-${randomUUID().slice(0, 8)}@esempio.test`);
    expect(codiceErrore(await pubblico('POST', `/inviti/${token}/accetta`, estraneo))).toBe(
      'EMAIL_DIVERSA',
    );

    // F-406: il token dell'invito vale solo per la sua email; con un'altra risposta neutra.
    const altra = await registraConInvito(`altra-${randomUUID().slice(0, 8)}@esempio.test`, token);
    expect(altra.json()).toEqual({ esito: 'email_inviata' });
    expect(altra.headers['set-cookie']).toBeUndefined();
    // Con la sua email si entra subito, indirizzo confermato e nessun link di conferma.
    const conInvito = await registraConInvito(indirizzo.toUpperCase(), token);
    expect(conInvito.statusCode).toBe(201);
    const nuovo = conInvito.json<{ utente: { id: string; emailVerificata: boolean } }>().utente;
    expect(nuovo.emailVerificata).toBe(true);
    expect(
      email.some(
        (j) =>
          j.modello === 'verifica_email' &&
          j.destinatario.tipo === 'utente' &&
          j.destinatario.utenteId === nuovo.id,
      ),
    ).toBe(false);
    const luca: Utente = { id: nuovo.id, cookie: cookieDi(conInvito) };
    const accetta = await pubblico('POST', `/inviti/${token}/accetta`, luca);
    expect(accetta.json()).toEqual({ tenantId: t.slice(3) });
    // F-402 (B-30): l'invito è arrivato a questa email: l'indirizzo risulta confermato.
    const [verificata] = await admin<{ email_verificata: boolean }[]>`
      select email_verificata from utente where email = ${indirizzo.toLowerCase()}`;
    expect(verificata?.email_verificata).toBe(true);
    // Membro della sola sede 1.
    const sedi = (await chiama('GET', `${t}/sedi`, luca)).json<{ sedi: { id: string }[] }>();
    expect(sedi.sedi.map((s) => s.id)).toEqual([s1]);
    expect(codiceErrore(await pubblico('POST', `/inviti/${token}/accetta`, luca))).toBe(
      'INVITO_USATO',
    );
    expect((await pubblico('GET', `/inviti/${token}`)).json()).toMatchObject({ stato: 'usato' });
    // Di nuovo invitato: è già membro.
    expect(
      codiceErrore(
        await chiama('POST', `${t}/inviti`, amministratore, {
          email: indirizzo,
          ruolo: 'dipendente',
          tutteLeSedi: true,
          sedi: [],
        }),
      ),
    ).toBe('GIA_MEMBRO');
    const voci = await admin<{ azione: string }[]>`
      select azione from audit_log where entita_id = ${invito.id} order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual(['invita', 'accetta']);
  });

  it('scaduto e revocato; validazione di sedi e ruolo; chi non gestisce gli utenti non invita', async () => {
    const { t, amministratore, membro } = await azienda();
    const invita = (u: Utente, corpo: object = {}) =>
      chiama('POST', `${t}/inviti`, u, {
        email: `x-${randomUUID().slice(0, 8)}@esempio.test`,
        ruolo: 'dipendente',
        tutteLeSedi: true,
        sedi: [],
        ...corpo,
      });
    const scaduto = (await invita(amministratore)).json<{ id: string }>();
    await admin`update invito set scade_il = now() - interval '1 minute' where id = ${scaduto.id}`;
    const tokenScaduto = tokenInviato(scaduto.id);
    expect((await pubblico('GET', `/inviti/${tokenScaduto}`)).json()).toMatchObject({
      stato: 'scaduto',
    });
    const revocato = (await invita(amministratore)).json<{ id: string }>();
    expect(
      (await chiama('POST', `${t}/inviti/${revocato.id}/revoca`, amministratore)).statusCode,
    ).toBe(204);
    expect((await pubblico('GET', `/inviti/${tokenInviato(revocato.id)}`)).statusCode).toBe(404);

    expect((await invita(amministratore, { tutteLeSedi: false, sedi: [] })).statusCode).toBe(400);
    expect(
      codiceErrore(await invita(amministratore, { tutteLeSedi: false, sedi: [randomUUID()] })),
    ).toBe('SEDE_NON_VALIDA');
    expect((await invita(amministratore, { ruolo: 'auditor' })).statusCode).toBe(400);

    const responsabile = await membro('responsabile_haccp', '*');
    expect((await invita(responsabile)).statusCode).toBe(403);
    // Legge l'elenco (utenti: lettura) ma non vede i token.
    const persone = await chiama('GET', `${t}/persone`, responsabile);
    expect(persone.statusCode).toBe(200);
    expect(persone.body).not.toContain('token');
    const dipendente = await membro('dipendente', '*');
    expect((await chiama('GET', `${t}/persone`, dipendente)).statusCode).toBe(403);
  });

  it('modifica e revoca: niente auto-modifica, sedi, accesso chiuso, audit; altra azienda 404', async () => {
    const { t, s1, s2, amministratore, membro } = await azienda();
    const dipendente = await membro('dipendente', [s1]);
    const persone = async () =>
      (await chiama('GET', `${t}/persone`, amministratore)).json<{
        membri: { id: string; utenteId: string; io: boolean }[];
      }>().membri;
    const idDi = async (u: Utente) => (await persone()).find((m) => m.utenteId === u.id)?.id ?? '';
    const io = (await persone()).find((m) => m.io);
    expect(
      codiceErrore(
        await chiama('PATCH', `${t}/membri/${io?.id ?? ''}`, amministratore, {
          ruolo: 'dipendente',
        }),
      ),
    ).toBe('AUTO_MODIFICA');
    expect(
      codiceErrore(await chiama('POST', `${t}/membri/${io?.id ?? ''}/revoca`, amministratore)),
    ).toBe('AUTO_MODIFICA');

    const idDipendente = await idDi(dipendente);
    const res = await chiama('PATCH', `${t}/membri/${idDipendente}`, amministratore, {
      tutteLeSedi: false,
      sedi: [s2],
    });
    expect(res.json()).toMatchObject({ sedi: [s2], ruolo: 'dipendente' });
    const sedi = (await chiama('GET', `${t}/sedi`, dipendente)).json<{ sedi: { id: string }[] }>();
    expect(sedi.sedi.map((s) => s.id)).toEqual([s2]);
    const [voce] = await admin<{ prima: { sedi: string[] }; dopo: { sedi: string[] } }[]>`
      select prima, dopo from audit_log where entita_tipo = 'membership' and entita_id = ${idDipendente}`;
    expect(voce).toMatchObject({ prima: { sedi: [s1] }, dopo: { sedi: [s2] } });

    expect(
      (await chiama('POST', `${t}/membri/${idDipendente}/revoca`, amministratore)).statusCode,
    ).toBe(204);
    // Accesso chiuso dalla richiesta successiva.
    expect((await chiama('GET', `${t}/contesto`, dipendente)).statusCode).toBe(404);

    const altra = await azienda();
    expect(
      (
        await chiama('PATCH', `${altra.t}/membri/${idDipendente}`, altra.amministratore, {
          ruolo: 'consulente',
        })
      ).statusCode,
    ).toBe(404);
  });
});

describe('auditor (F-024)', () => {
  it('invito con scadenza obbligatoria, sola lettura anche con override, accesso negato dopo', async () => {
    const { t, tenantId, s1, amministratore } = await azienda();
    const indirizzo = `audit-${randomUUID().slice(0, 8)}@esempio.test`;
    const invita = (corpo: object) =>
      chiama('POST', `${t}/inviti`, amministratore, {
        email: indirizzo,
        ruolo: 'auditor',
        tutteLeSedi: false,
        sedi: [s1],
        ...corpo,
      });
    expect((await invita({})).statusCode).toBe(400);
    expect(
      codiceErrore(await invita({ validoAl: new Date(Date.now() + 86_400_000).toISOString() })),
    ).toBe('SCADENZA_NON_VALIDA');
    const fine = new Date(Date.now() + 30 * 86_400_000).toISOString();
    const res = await invita({ validoAl: fine });
    expect(res.statusCode).toBe(201);
    const auditor = await registra(indirizzo);
    await pubblico(
      'POST',
      `/inviti/${tokenInviato(res.json<{ id: string }>().id)}/accetta`,
      auditor,
    );
    const [m] = await admin<{ id: string; valido_al: Date; ruolo: string }[]>`
      select id, valido_al, ruolo from membership where utente_id = ${auditor.id} and tenant_id = ${tenantId}`;
    expect(m?.ruolo).toBe('auditor');
    expect(m?.valido_al.toISOString()).toBe(fine);
    const persone = (await chiama('GET', `${t}/persone`, amministratore)).json<{
      membri: { utenteId: string; validoAl: string | null }[];
    }>();
    expect(persone.membri.find((x) => x.utenteId === auditor.id)?.validoAl).toBe(fine);

    // Legge, ma non scrive nemmeno con un override che lo concederebbe (tetto del ruolo).
    expect((await chiama('GET', `${t}/fornitori`, auditor)).statusCode).toBe(200);
    await admin`insert into permesso_override (tenant_id, membership_id, sede_id, funzionalita, livello)
      values (${tenantId}, ${m?.id ?? ''}, null, 'anagrafica', 'gestione')`;
    expect(
      (await chiama('POST', `${t}/fornitori`, auditor, { ragioneSociale: 'X' })).statusCode,
    ).toBe(403);
    // L'amministratore non può concederlo con la matrice dei permessi.
    expect(
      codiceErrore(
        await chiama('PUT', `${t}/membri/${m?.id ?? ''}/permessi`, amministratore, {
          override: [
            { sedeId: null, funzionalita: 'anagrafica', livello: 'scrittura', approvazione: false },
          ],
        }),
      ),
    ).toBe('OLTRE_TETTO');

    // Dopo la scadenza ogni richiesta è rifiutata.
    await admin`update membership set valido_dal = now() - interval '2 days', valido_al = now() - interval '1 minute' where id = ${m?.id ?? ''}`;
    expect((await chiama('GET', `${t}/fornitori`, auditor)).statusCode).toBe(404);
    const voci = await admin<{ azione: string; dopo: { ruolo: string } }[]>`
      select azione, dopo from audit_log where entita_tipo = 'invito' and azione = 'invita'
        and tenant_id = ${tenantId}`;
    expect(voci.map((v) => v.dopo.ruolo)).toEqual(['auditor']);
  });
});

describe('inviti ripetuti (F-401)', () => {
  it('tocchi ripetuti: un solo invito in attesa e una sola email, anche senza id', async () => {
    const { t, s1, amministratore } = await azienda();
    const corpo = (extra: object = {}) => ({
      email: `rip-${randomUUID().slice(0, 8)}@esempio.test`,
      ruolo: 'dipendente',
      tutteLeSedi: false,
      sedi: [s1],
      ...extra,
    });
    const id = randomUUID();
    const conId = corpo({ id });
    const risposte = await Promise.all(
      [1, 2, 3].map(() => chiama('POST', `${t}/inviti`, amministratore, conId)),
    );
    expect(risposte.map((r) => r.statusCode)).toEqual([201, 201, 201]);
    expect(
      email.filter((j) => j.destinatario.tipo === 'invito' && j.destinatario.invitoId === id),
    ).toHaveLength(1);
    // Senza id: gli inviti contemporanei si sostituiscono, uno solo resta in attesa.
    const senzaId = corpo();
    await Promise.all([1, 2, 3].map(() => chiama('POST', `${t}/inviti`, amministratore, senzaId)));
    for (const indirizzo of [conId.email, senzaId.email]) {
      const [n] = await admin<{ n: number }[]>`
        select count(*)::int as n from invito
        where email = ${indirizzo} and accettato_il is null and revocato_il is null`;
      expect(n?.n).toBe(1);
    }
  });
});
