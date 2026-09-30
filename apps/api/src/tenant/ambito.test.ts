/** Integrazione su PostgreSQL reale: risoluzione di `/t/:tenantId` e autorizzazione (F-004). */
import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cookieDi, creaAppTest, CSRF, dueFattoriGiaAttiva } from '../../test/app-test.js';
import { gestoreErrori } from '../errori.js';
import { usaSchemiZod } from '../schemi.js';
import { ambitoTenant, contesto, richiedi, richiediFunzione } from './ambito.js';

const { app, admin, dipendenze, chiudi } = creaAppTest();

/** App di prova con rotte protette come quelle dei futuri moduli. */
const prova = Fastify();
prova.setErrorHandler(gestoreErrori);
usaSchemiZod(prova);
ambitoTenant(prova, dipendenze, (t) => {
  t.get<{ Params: { sedeId: string } }>('/sedi/:sedeId/registri', (req) => {
    richiedi(contesto(req), 'registri', 'scrittura', req.params.sedeId);
    return { ok: true };
  });
  t.get('/configurazione', (req) => {
    richiedi(contesto(req), 'config_registri', 'gestione');
    return { ok: true };
  });
  t.get('/piano/approva', (req) => {
    richiedi(contesto(req), 'piano', 'approvazione');
    return { ok: true };
  });
  t.get('/report-avanzati', (req) => {
    richiediFunzione(contesto(req), 'report_avanzati');
    return { ok: true };
  });
  t.get('/registri', () => ({ ok: true }));
  t.post('/registri', () => ({ ok: true }));
});

afterAll(async () => {
  await prova.close();
  await chiudi();
});

const PASSWORD = 'una-password-lunga-1';
const GIORNO = 86_400_000;

async function nuovoUtente(): Promise<{ id: string; cookie: string }> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/registrazione',
    headers: CSRF,
    payload: { email: `u-${randomUUID()}@esempio.test`, password: PASSWORD, nome: 'Prova' },
  });
  expect(res.statusCode).toBe(201);
  const id = res.json<{ utente: { id: string } }>().utente.id;
  // Qui si provano ruoli e ambito: l'obbligo di 2FA (F-011) ha i suoi test.
  await dueFattoriGiaAttiva(admin, id);
  return { id, cookie: cookieDi(res) };
}

interface TenantProva {
  id: string;
  sedeA: string;
  sedeB: string;
}

async function nuovoTenant(): Promise<TenantProva> {
  const id = randomUUID();
  const sedeA = randomUUID();
  const sedeB = randomUUID();
  await admin`insert into tenant (id, ragione_sociale) values (${id}, 'Trattoria di prova')`;
  await admin`insert into sede (id, tenant_id, nome) values
    (${sedeA}, ${id}, 'Sede A'), (${sedeB}, ${id}, 'Sede B')`;
  return { id, sedeA, sedeB };
}

interface OpzioniMembership {
  ruolo: string;
  stato?: string;
  sedi?: string[] | '*';
  validoDal?: Date;
  validoAl?: Date | null;
}

async function membro(utenteId: string, tenantId: string, o: OpzioniMembership): Promise<string> {
  const id = randomUUID();
  const sedi = o.sedi ?? '*';
  await admin`insert into membership
    (id, utente_id, tenant_id, ruolo, stato, tutte_le_sedi, valido_dal, valido_al)
    values (${id}, ${utenteId}, ${tenantId}, ${o.ruolo}, ${o.stato ?? 'attivo'}, ${sedi === '*'},
            ${o.validoDal ?? new Date(Date.now() - 60_000)}, ${o.validoAl ?? null})`;
  if (sedi !== '*') {
    for (const sedeId of sedi) {
      await admin`insert into membership_sede (tenant_id, membership_id, sede_id)
        values (${tenantId}, ${id}, ${sedeId})`;
    }
  }
  return id;
}

const getContesto = (tenantId: string, cookie?: string) =>
  app.inject({
    method: 'GET',
    url: `/api/v1/t/${tenantId}/contesto`,
    headers: cookie ? { cookie } : {},
  });
const getProva = (path: string, cookie: string) =>
  prova.inject({ method: 'GET', url: path, headers: { cookie } });

interface RispostaContesto {
  membershipId: string;
  statoTenant: string;
  soloLettura: boolean;
  ruolo: string;
  sedi: string[] | '*';
  permessi: Record<string, { livello: string; approvazione: boolean }>;
  capacita: string[];
}

describe('risoluzione di /t/:tenantId', () => {
  let t: TenantProva;
  beforeAll(async () => {
    t = await nuovoTenant();
  });

  it('senza sessione → 401', async () => {
    const res = await getContesto(t.id);
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ errore: { codice: 'NON_AUTENTICATO' } });
  });

  it('admin con tutte le sedi: contesto, permessi effettivi e capacità', async () => {
    const u = await nuovoUtente();
    const mId = await membro(u.id, t.id, { ruolo: 'admin' });
    const res = await getContesto(t.id, u.cookie);
    expect(res.statusCode).toBe(200);
    const corpo = res.json<RispostaContesto>();
    expect(corpo).toMatchObject({ membershipId: mId, ruolo: 'admin', sedi: '*' });
    expect(corpo.permessi.piano).toEqual({ livello: 'gestione', approvazione: true });
    expect(corpo.capacita).toEqual(['export_completo', 'reset_pin_dipendenti']);
  });

  it('dipendente con una sede: ambito limitato a quella sede', async () => {
    const u = await nuovoUtente();
    await membro(u.id, t.id, { ruolo: 'dipendente', sedi: [t.sedeA] });
    const corpo = (await getContesto(t.id, u.cookie)).json<RispostaContesto>();
    expect(corpo.sedi).toEqual([t.sedeA]);
    expect(corpo.permessi.audit?.livello).toBe('nessuno');
    expect(corpo.capacita).toEqual([]);
  });

  it('tenant di cui non si è membri → 404 (mai 403)', async () => {
    const u = await nuovoUtente();
    const altro = await nuovoTenant();
    await membro(u.id, altro.id, { ruolo: 'admin' });
    const res = await getContesto(t.id, u.cookie);
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ errore: { codice: 'NON_TROVATO' } });
  });

  it('tenant inesistente o id non valido → 404', async () => {
    const u = await nuovoUtente();
    await membro(u.id, t.id, { ruolo: 'admin' });
    expect((await getContesto(randomUUID(), u.cookie)).statusCode).toBe(404);
    expect((await getContesto('non-un-uuid', u.cookie)).statusCode).toBe(404);
  });

  it.each<[string, OpzioniMembership]>([
    ['revocata', { ruolo: 'admin', stato: 'revocato' }],
    ['sospesa', { ruolo: 'admin', stato: 'sospeso' }],
    ['invitata', { ruolo: 'admin', stato: 'invitato' }],
    [
      'auditor scaduta',
      {
        ruolo: 'auditor',
        validoDal: new Date(Date.now() - GIORNO),
        validoAl: new Date(Date.now() - 1000),
      },
    ],
    ['non ancora iniziata', { ruolo: 'admin', validoDal: new Date(Date.now() + GIORNO) }],
  ])('membership %s → 404', async (_nome, opzioni) => {
    const u = await nuovoUtente();
    await membro(u.id, t.id, opzioni);
    expect((await getContesto(t.id, u.cookie)).statusCode).toBe(404);
  });

  it('auditor: accesso finché valido, negato alla richiesta successiva alla scadenza', async () => {
    const u = await nuovoUtente();
    const mId = await membro(u.id, t.id, {
      ruolo: 'auditor',
      validoAl: new Date(Date.now() + GIORNO),
    });
    expect((await getContesto(t.id, u.cookie)).statusCode).toBe(200);
    await admin`update membership set valido_al = now() - interval '1 second',
      valido_dal = now() - interval '1 day' where id = ${mId}`;
    expect((await getContesto(t.id, u.cookie)).statusCode).toBe(404);
  });
});

describe('stato del tenant', () => {
  async function tenantConStato(stato: string) {
    const t = await nuovoTenant();
    await admin`update tenant set stato = ${stato} where id = ${t.id}`;
    const u = await nuovoUtente();
    await membro(u.id, t.id, { ruolo: 'admin' });
    return { t, u };
  }
  const postProva = (path: string, cookie: string) =>
    prova.inject({ method: 'POST', url: path, headers: { cookie } });

  it.each(['prova', 'attivo'])('tenant %s: lettura e scrittura consentite', async (stato) => {
    const { t, u } = await tenantConStato(stato);
    const res = await getContesto(t.id, u.cookie);
    expect(res.json()).toMatchObject({ statoTenant: stato, soloLettura: false });
    expect((await postProva(`/t/${t.id}/registri`, u.cookie)).statusCode).toBe(200);
  });

  it('tenant disdetto → 404 anche con membership attiva', async () => {
    const { t, u } = await tenantConStato('disdetto');
    const res = await getContesto(t.id, u.cookie);
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ errore: { codice: 'NON_TROVATO' } });
    expect((await getProva(`/t/${t.id}/registri`, u.cookie)).statusCode).toBe(404);
    expect((await postProva(`/t/${t.id}/registri`, u.cookie)).statusCode).toBe(404);
  });

  it('tenant sospeso → GET 200, POST 403 TENANT_SOSPESO', async () => {
    const { t, u } = await tenantConStato('sospeso');
    const ctx = await getContesto(t.id, u.cookie);
    expect(ctx.statusCode).toBe(200);
    expect(ctx.json()).toMatchObject({ statoTenant: 'sospeso', soloLettura: true });
    expect((await getProva(`/t/${t.id}/registri`, u.cookie)).statusCode).toBe(200);
    const res = await postProva(`/t/${t.id}/registri`, u.cookie);
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ errore: { codice: 'TENANT_SOSPESO' } });
  });

  it('il tenant riattivato torna scrivibile alla richiesta successiva', async () => {
    const { t, u } = await tenantConStato('sospeso');
    expect((await postProva(`/t/${t.id}/registri`, u.cookie)).statusCode).toBe(403);
    await admin`update tenant set stato = 'attivo' where id = ${t.id}`;
    expect((await postProva(`/t/${t.id}/registri`, u.cookie)).statusCode).toBe(200);
  });
});

describe('autorizzazione nei service (`richiedi`)', () => {
  let t: TenantProva;
  let titolare: { id: string; cookie: string };
  let dipendente: { id: string; cookie: string };
  let consulente: { id: string; cookie: string };
  beforeAll(async () => {
    t = await nuovoTenant();
    titolare = await nuovoUtente();
    dipendente = await nuovoUtente();
    consulente = await nuovoUtente();
    await membro(titolare.id, t.id, { ruolo: 'admin' });
    await membro(dipendente.id, t.id, { ruolo: 'dipendente', sedi: [t.sedeA] });
    await membro(consulente.id, t.id, { ruolo: 'consulente' });
  });

  it('permesso sufficiente → 200', async () => {
    expect((await getProva(`/t/${t.id}/configurazione`, titolare.cookie)).statusCode).toBe(200);
    const res = await getProva(`/t/${t.id}/sedi/${t.sedeA}/registri`, dipendente.cookie);
    expect(res.statusCode).toBe(200);
  });

  it('permesso insufficiente → 403 PERMESSO_NEGATO', async () => {
    const res = await getProva(`/t/${t.id}/configurazione`, dipendente.cookie);
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ errore: { codice: 'PERMESSO_NEGATO' } });
    // Il consulente ha `piano:G` ma non l'approvazione (docs/08, Q-018).
    expect((await getProva(`/t/${t.id}/piano/approva`, consulente.cookie)).statusCode).toBe(403);
    expect((await getProva(`/t/${t.id}/piano/approva`, titolare.cookie)).statusCode).toBe(200);
  });

  it('stessa risorsa ma sede fuori ambito → 404', async () => {
    const res = await getProva(`/t/${t.id}/sedi/${t.sedeB}/registri`, dipendente.cookie);
    expect(res.statusCode).toBe(404);
    expect(res.json()).toMatchObject({ errore: { codice: 'NON_TROVATO' } });
  });

  it('risorsa di un altro tenant → 404', async () => {
    const altro = await nuovoTenant();
    const res = await getProva(`/t/${altro.id}/sedi/${altro.sedeA}/registri`, titolare.cookie);
    expect(res.statusCode).toBe(404);
  });
});

describe('funzioni del piano (F-013)', () => {
  it('funzione non inclusa → 403 FUNZIONE_NON_INCLUSA; piano e eccezioni del tenant', async () => {
    const t = await nuovoTenant();
    const u = await nuovoUtente();
    await membro(u.id, t.id, { ruolo: 'admin' });
    const report = () => getProva(`/t/${t.id}/report-avanzati`, u.cookie);

    const base = await report();
    expect(base.statusCode).toBe(403);
    expect(base.json()).toMatchObject({
      errore: { codice: 'FUNZIONE_NON_INCLUSA', dettagli: { funzione: 'report_avanzati' } },
    });
    const contestoBase = (await getContesto(t.id, u.cookie)).json<Record<string, unknown>>();
    expect(contestoBase).toMatchObject({
      piano: 'base',
      funzioni: [],
      limiti: { sedi: 1, storageGb: 5 },
    });

    await admin`update tenant set piano = 'pro' where id = ${t.id}`;
    expect((await report()).statusCode).toBe(200);
    expect((await getContesto(t.id, u.cookie)).json()).toMatchObject({ piano: 'pro' });

    // Eccezione del tenant: spenta anche se il piano la prevede…
    await admin`update tenant set feature_flags = ${admin.json({ report_avanzati: false })} where id = ${t.id}`;
    expect((await report()).statusCode).toBe(403);
    // …o accesa anche se il piano non la prevede.
    await admin`update tenant set piano = 'base', feature_flags = ${admin.json({ report_avanzati: true, x: 1 })} where id = ${t.id}`;
    expect((await report()).statusCode).toBe(200);
    expect((await getContesto(t.id, u.cookie)).json()).toMatchObject({
      piano: 'base',
      funzioni: ['report_avanzati'],
    });
  });
});
