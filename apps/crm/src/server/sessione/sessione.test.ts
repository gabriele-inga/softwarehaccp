/** F-343: sessioni sul server, scadenze e uscite (S-13…S-19, C-1). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  cookieDa,
  creaOperatoreAttivato,
  creaOperatoreDaComando,
  creaServizioProva,
  entra,
  primoPasso,
  registroDopo,
  ultimoProgressivo,
  type OperatoreProva,
  type ServizioProva,
} from '../prova/aiuti.js';
import { disattivaOperatore } from '../comandi/operazioni.js';
import { sha256 } from '../cripto.js';
import { COOKIE_SESSIONE } from '../sessioni.js';

let s: ServizioProva;
let op: OperatoreProva;

beforeAll(async () => {
  s = await creaServizioProva({ env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' } });
  op = await creaOperatoreAttivato(s, { nome: 'Bruno Prova' });
  // Il database è di tutte le prove: un'altra può aver lasciato un calcolo dei riepiloghi.
  await s.admin`truncate crm.calcolo`;
});
afterAll(async () => {
  await s.chiudi();
});

const MINUTO = 60_000;

describe('sessione', () => {
  it('GET /api/sessione: operatore, scadenze in secondi, stato dei riepiloghi', async () => {
    const cookie = await entra(s, op);
    const r = await s.chiedi('GET', '/api/sessione', { cookie });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({
      operatore: { id: op.id, nome: 'Bruno Prova' },
      // `entra` sposta l'orologio al codice successivo: al più 31 secondi.
      scadenze: {
        inattivitaTraSecondi: expect.toSatisfy((n: number) => n > 30 * 60 - 32 && n <= 30 * 60),
        assolutaTraSecondi: expect.toSatisfy((n: number) => n > 12 * 3600 - 32 && n <= 12 * 3600),
      },
      riepilogoCalcolatoIl: null,
      riepilogoVecchio: true,
      avvisoAccessoFallito: false,
      codiciRecuperoRimasti: 10,
      novita: await ultimoProgressivo(s),
    });
  });

  it('nel database c’è solo l’impronta del cookie (S-13)', async () => {
    const cookie = await entra(s, op);
    const valore = cookie.split('=')[1] ?? '';
    const righe = await s.admin<{ token_hash: string }[]>`
      select token_hash from crm.sessione where operatore_id = ${op.id}`;
    expect(righe.map((r) => r.token_hash)).toContain(sha256(valore));
    expect(JSON.stringify(righe)).not.toContain(valore);
  });

  it('GET /api/sessione non rinnova l’inattività; dopo 30 minuti 401 (C-1, S-16)', async () => {
    const cookie = await entra(s, op);
    for (let i = 0; i < 5; i++) {
      s.orologio.avanza(5 * MINUTO);
      expect((await s.chiedi('GET', '/api/sessione', { cookie })).statusCode).toBe(200);
    }
    // `entra` ha già spostato l'orologio al codice successivo: qui sono passati più di 30 minuti.
    s.orologio.avanza(5 * MINUTO);
    expect((await s.chiedi('GET', '/api/sessione', { cookie })).statusCode).toBe(401);
  });

  it('«resta dentro» rinnova l’inattività e va nel registro', async () => {
    const cookie = await entra(s, op);
    s.orologio.avanza(25 * MINUTO);
    const da = await ultimoProgressivo(s);
    expect((await s.chiedi('POST', '/api/sessione/rinnova', { cookie })).statusCode).toBe(204);
    expect((await registroDopo(s, da)).map((r) => r.azione)).toContain('sessione.rinnovata');
    s.orologio.avanza(25 * MINUTO);
    const r = await s.chiedi('GET', '/api/sessione', { cookie });
    expect(r.statusCode).toBe(200);
    expect(
      r.json<{ scadenze: { inattivitaTraSecondi: number } }>().scadenze.inattivitaTraSecondi,
    ).toBe(5 * 60);
  });

  it('dopo 12 ore 401 anche con attività continua (S-16)', async () => {
    const cookie = await entra(s, op);
    for (let i = 0; i < 12 * 3; i++) {
      s.orologio.avanza(20 * MINUTO);
      const r = await s.chiedi('POST', '/api/sessione/rinnova', { cookie });
      if (i < 12 * 3 - 1) expect(r.statusCode).toBe(204);
      else expect(r.statusCode).toBe(401);
    }
  });

  it('un altro User-Agent chiude la sessione e lascia traccia (S-19)', async () => {
    const cookie = await entra(s, op);
    const da = await ultimoProgressivo(s);
    const r = await s.chiedi('GET', '/api/sessione', { cookie, browser: 'curl/8.0' });
    expect(r.statusCode).toBe(401);
    expect((await registroDopo(s, da)).map((x) => x.azione)).toContain(
      'sessione.chiusa_altro_browser',
    );
    expect((await s.chiedi('GET', '/api/sessione', { cookie })).statusCode).toBe(401);
  });

  it('uscita: il vecchio cookie non vale più (S-17)', async () => {
    const cookie = await entra(s, op);
    const r = await s.chiedi('POST', '/api/uscita', { cookie });
    expect(r.statusCode).toBe(204);
    expect([r.headers['set-cookie']].flat().join()).toMatch(/__Host-crm_sessione=;/);
    expect((await s.chiedi('GET', '/api/sessione', { cookie })).statusCode).toBe(401);
  });

  it('uscita da tutti i dispositivi; elenco e chiusura delle proprie sessioni', async () => {
    const a = await entra(s, op);
    const b = await entra(s, op, { browser: 'Altro browser 1.0' });
    const elenco = await s.chiedi('GET', '/api/sessioni', { cookie: a });
    expect(elenco.statusCode).toBe(200);
    const sessioni = elenco.json<{
      sessioni: { id: string; attuale: boolean; browser: string | null }[];
    }>().sessioni;
    expect(sessioni.filter((x) => x.attuale)).toHaveLength(1);
    const altra = sessioni.find((x) => x.browser === 'Altro browser 1.0');
    expect(altra).toBeDefined();
    expect(
      (await s.chiedi('DELETE', `/api/sessioni/${altra?.id ?? ''}`, { cookie: a })).statusCode,
    ).toBe(204);
    expect(
      (await s.chiedi('GET', '/api/sessione', { cookie: b, browser: 'Altro browser 1.0' }))
        .statusCode,
    ).toBe(401);

    const c = await entra(s, op, { browser: 'Terzo browser' });
    expect((await s.chiedi('POST', '/api/uscita-ovunque', { cookie: a })).statusCode).toBe(204);
    expect((await s.chiedi('GET', '/api/sessione', { cookie: a })).statusCode).toBe(401);
    expect(
      (await s.chiedi('GET', '/api/sessione', { cookie: c, browser: 'Terzo browser' })).statusCode,
    ).toBe(401);
  });

  it('la sessione di un altro operatore non si chiude: 404', async () => {
    const altro = await creaOperatoreAttivato(s, { nome: 'Carla Prova' });
    const sua = await entra(s, altro);
    const mia = await entra(s, op);
    const [r] = await s.admin<{ id: string }[]>`
      select id from crm.sessione where operatore_id = ${altro.id} and chiusa_il is null limit 1`;
    expect(
      (await s.chiedi('DELETE', `/api/sessioni/${r?.id ?? ''}`, { cookie: mia })).statusCode,
    ).toBe(404);
    expect((await s.chiedi('GET', '/api/sessione', { cookie: sua })).statusCode).toBe(200);
  });

  it('operatori e opzioni: solo con sessione; nelle eccezioni solo chiavi note (L-2)', async () => {
    const cookie = await entra(s, op);
    const o = await s.chiedi('GET', '/api/operatori', { cookie });
    expect(o.json<{ operatori: unknown[] }>().operatori).toContainEqual({
      id: op.id,
      nome: 'Bruno Prova',
      attivo: true,
    });
    const opzioni = await s.chiedi('GET', '/api/opzioni', { cookie });
    expect(opzioni.statusCode).toBe(200);
    expect(opzioni.json()).toMatchObject({
      moduli: expect.arrayContaining(['registri', 'altro']) as unknown,
      soglie: { daSeguire: 7, aRischio: 14, mese: 30, inScadenza: 7 },
    });
    expect(opzioni.json<{ stati: string[] }>().stati).toEqual([
      'prova',
      'attivo',
      'sospeso',
      'disdetto',
    ]);
  });

  it('operatori: anche disattivati e non ancora attivati, dopo gli attivi (F-348)', async () => {
    const cookie = await entra(s, op);
    const spento = await creaOperatoreAttivato(s, { nome: 'Aaa Spento' });
    await disattivaOperatore(s.comando, spento.email);
    const nuovo = await creaOperatoreDaComando(s, { nome: 'Aaa Nuovo' });
    const { operatori } = (await s.chiedi('GET', '/api/operatori', { cookie })).json<{
      operatori: { id: string; nome: string; attivo: boolean }[];
    }>();
    expect(operatori.filter((o) => [spento.id, nuovo.id].includes(o.id))).toEqual([
      { id: nuovo.id, nome: 'Aaa Nuovo', attivo: false },
      { id: spento.id, nome: 'Aaa Spento', attivo: false },
    ]);
    const attivi = operatori.map((o) => o.attivo);
    expect(attivi).toEqual([...attivi].sort((a, b) => Number(b) - Number(a)));
  });

  it('codici di recupero rimasti: solo il numero, solo i propri e solo con sessione (P-002)', async () => {
    const o = await creaOperatoreAttivato(s);
    const altro = await creaOperatoreAttivato(s);
    const rimasti = async (cookie: string) => {
      const r = await s.chiedi('GET', '/api/sessione', { cookie });
      for (const c of o.codiciRecupero) expect(r.body).not.toContain(c);
      return r.json<{ codiciRecuperoRimasti: number }>().codiciRecuperoRimasti;
    };
    const { cookie: sfida } = await primoPasso(s, o.email, o.password);
    const r = await s.chiedi('POST', '/api/accesso/codice', {
      cookie: sfida,
      corpo: { codiceRecupero: o.codiciRecupero[0] },
    });
    const cookie = `${COOKIE_SESSIONE}=${cookieDa(r, COOKIE_SESSIONE) ?? ''}`;
    expect(await rimasti(cookie)).toBe(9);
    expect(await rimasti(await entra(s, altro))).toBe(10);
    const nuovi = await s.chiedi('POST', '/api/profilo/codici-recupero', {
      cookie,
      corpo: { passwordAttuale: o.password, codice: o.codice() },
    });
    expect(nuovi.statusCode).toBe(200);
    expect(await rimasti(cookie)).toBe(10);
    await s.admin`update crm.codice_recupero set usato_il = now() where operatore_id = ${o.id}`;
    expect(await rimasti(cookie)).toBe(0);
    expect((await s.chiedi('GET', '/api/sessione')).body).not.toContain('codiciRecupero');
  });

  it('avviso di accesso non partito: si vede anche con gli orologi sfasati (L-7)', async () => {
    const guasto = await creaServizioProva({
      env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' },
      app: { postino: () => Promise.reject(new Error('SMTP fermo')) },
    });
    try {
      const o = await creaOperatoreAttivato(guasto);
      const avviso = async (cookie: string) =>
        (await guasto.chiedi('GET', '/api/sessione', { cookie })).json<{
          avvisoAccessoFallito: boolean;
        }>().avvisoAccessoFallito;
      // Il servizio è un'ora avanti rispetto al database, che data le righe del registro.
      guasto.orologio.avanza(60 * MINUTO);
      const cookie = await entra(guasto, o);
      await guasto.app.avvisi.finiti();
      expect(await avviso(cookie)).toBe(true);
    } finally {
      await guasto.chiudi();
    }
  });

  it('una lettura che non si riesce a registrare non esce, nemmeno riprovando subito (L-17)', async () => {
    const cookie = await entra(s, op);
    await s.app.avvisi.finiti();
    for (const [url, azione] of [
      ['/api/sessioni', 'sessioni.consultate'],
      ['/api/operatori', 'operatori.consultati'],
    ] as const) {
      const da = await ultimoProgressivo(s);
      await s.admin.unsafe(`alter table crm.registro
        add constraint prova_guasto check (azione <> '${azione}') not valid`);
      try {
        for (let i = 0; i < 2; i++) {
          const r = await s.chiedi('GET', url, { cookie });
          expect(r.statusCode, url).toBe(500);
          expect(r.body).not.toContain(op.nome);
        }
      } finally {
        await s.admin.unsafe('alter table crm.registro drop constraint prova_guasto');
      }
      // Tornato il registro: la stessa lettura riesce e lascia una riga, una sola.
      expect((await s.chiedi('GET', url, { cookie })).statusCode).toBe(200);
      expect((await s.chiedi('GET', url, { cookie })).statusCode).toBe(200);
      expect((await registroDopo(s, da)).map((x) => x.azione)).toEqual([azione]);
    }
  });
});
