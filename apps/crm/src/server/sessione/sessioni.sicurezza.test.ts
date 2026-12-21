/**
 * crm-sicurezza, cancello della fase 2: sessioni (docs/security/threat-crm.md, parte B, e S-11).
 *
 * S-11 cambi delle credenziali: password attuale e codice, chiusura delle altre sessioni, avviso
 * S-13 solo l'impronta del cookie nel database
 * S-14 proprietà dei cookie
 * S-15 identificativo nuovo a ogni accesso (fissazione)
 * S-16 30 minuti di inattività, 12 ore al massimo; il controllo automatico non conta (C-1)
 * S-17 uscita, uscita da tutti i dispositivi, nessuna copia in memoria
 * S-18 cookie del CRM con un nome suo, diverso da quello dell'app
 * S-19 sessione legata al browser
 * C-15 i codici delle conferme passano dall'anti-riuso
 */
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sblocca } from '../comandi/operazioni.js';
import {
  BROWSER_PROVA,
  cookieDa,
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  indirizzoProva,
  passwordProva,
  primoPasso,
  registroDopo,
  ultimoProgressivo,
  type OperatoreProva,
  type ServizioProva,
} from '../prova/aiuti.js';
import { COOKIE_SESSIONE, COOKIE_SFIDA } from '../sessioni.js';
import { codiceIn } from '../totp.js';

let s: ServizioProva;

beforeAll(async () => {
  s = await creaServizioProva({ env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' } });
});
afterAll(async () => {
  await s.chiudi();
});

const nuovo = () => creaOperatoreAttivato(s, { ip: indirizzoProva() });
const stato = async (cookie: string, browser?: string) =>
  (await s.chiedi('GET', '/api/sessione', { cookie, ...(browser ? { browser } : {}) })).statusCode;
const sbagliato = (giusto: string) => (giusto === '000000' ? '111111' : '000000');

/** `Set-Cookie` grezzi della risposta. */
const setCookie = (r: Awaited<ReturnType<ServizioProva['chiedi']>>): string[] =>
  [r.headers['set-cookie'] ?? []].flat().map(String);

describe('S-14, S-18: proprietà dei cookie', () => {
  it('sfida e sessione: __Host-, HttpOnly, Secure, SameSite=Strict, Path=/, senza Domain né scadenza', async () => {
    const op = await nuovo();
    const passo1 = await s.chiedi('POST', '/api/accesso/password', {
      corpo: { email: op.email, password: op.password },
    });
    const passo2 = await s.chiedi('POST', '/api/accesso/codice', {
      cookie: `${COOKIE_SFIDA}=${cookieDa(passo1, COOKIE_SFIDA) ?? ''}`,
      corpo: { codice: op.codice() },
    });
    s.orologio.prossimoCodice();
    const emessi = [...setCookie(passo1), ...setCookie(passo2)].filter(
      (c) => !/^[^=]+=;/.test(c), // le cancellazioni si controllano sotto
    );
    expect(emessi.map((c) => c.split('=')[0]).sort()).toEqual(
      [COOKIE_SESSIONE, COOKIE_SFIDA].sort(),
    );
    for (const c of emessi) {
      const parti = c.split(';').map((x) => x.trim().toLowerCase());
      expect(parti[0]?.startsWith('__host-')).toBe(true);
      expect(parti).toContain('httponly');
      expect(parti).toContain('secure');
      expect(parti).toContain('samesite=strict');
      expect(parti).toContain('path=/');
      expect(parti.some((p) => p.startsWith('domain='))).toBe(false);
      expect(parti.some((p) => p.startsWith('expires=') || p.startsWith('max-age='))).toBe(false);
    }
    // Nomi diversi da quelli dell'app (`__Secure-haccp.*`).
    for (const nome of [COOKIE_SESSIONE, COOKIE_SFIDA]) expect(nome).not.toMatch(/haccp|better/i);
    // La cancellazione all'uscita usa gli stessi attributi (altrimenti il browser la ignora).
    const sessione = `${COOKIE_SESSIONE}=${cookieDa(passo2, COOKIE_SESSIONE) ?? ''}`;
    const uscita = await s.chiedi('POST', '/api/uscita', { cookie: sessione });
    const tolto = setCookie(uscita).find((c) => c.startsWith(`${COOKIE_SESSIONE}=`)) ?? '';
    expect(tolto.toLowerCase()).toMatch(/secure/);
    expect(tolto.toLowerCase()).toMatch(/path=\//);
    expect(tolto.toLowerCase()).toMatch(/expires=thu, 01 jan 1970|max-age=0/);
  });
});

describe('S-13: solo l’impronta nel database', () => {
  it('impronta, identificativo o altre colonne della riga usati come cookie: 401', async () => {
    const op = await nuovo();
    const cookie = await entra(s, op);
    const valore = cookie.split('=')[1] ?? '';
    const [r] = await s.admin<{ id: string; token_hash: string; t: string }[]>`
      select id, token_hash, row_to_json(x)::text as t from crm.sessione x
      where operatore_id = ${op.id} and chiusa_il is null`;
    expect(r?.t).not.toContain(valore);
    expect(valore).toMatch(/^[A-Za-z0-9_-]{43}$/);
    for (const falso of [
      r?.token_hash ?? '',
      r?.id ?? '',
      Buffer.from(r?.token_hash ?? '', 'hex').toString('base64url'),
    ]) {
      expect(await stato(`${COOKIE_SESSIONE}=${falso}`)).toBe(401);
    }
    expect(await stato(cookie)).toBe(200);
  });
});

describe('S-15: fissazione', () => {
  it('un cookie scelto prima dell’accesso non diventa la sessione; due accessi, due identificativi', async () => {
    const op = await nuovo();
    const scelto = `${COOKIE_SESSIONE}=${randomBytes(32).toString('base64url')}`;
    const { cookie: sfida } = await primoPasso(s, op.email, op.password, { cookie: scelto });
    const r = await s.chiedi('POST', '/api/accesso/codice', {
      cookie: `${scelto}; ${sfida}`,
      corpo: { codice: op.codice() },
    });
    s.orologio.prossimoCodice();
    expect(r.statusCode).toBe(204);
    const dato = cookieDa(r, COOKIE_SESSIONE) ?? '';
    expect(`${COOKIE_SESSIONE}=${dato}`).not.toBe(scelto);
    expect(await stato(scelto)).toBe(401);
    expect(await stato(`${COOKIE_SESSIONE}=${dato}`)).toBe(200);
    // Una sessione precedente presentata all'accesso: il nuovo accesso ne crea un'altra.
    const secondo = await entra(s, op, { cookie: `${COOKIE_SESSIONE}=${dato}` });
    expect(secondo).not.toBe(`${COOKIE_SESSIONE}=${dato}`);
    const righe = await s.admin<{ token_hash: string }[]>`
      select token_hash from crm.sessione where operatore_id = ${op.id}`;
    expect(new Set(righe.map((x) => x.token_hash)).size).toBe(2);
  });
});

describe('S-16, C-1: scadenze', () => {
  it('il controllo automatico della sessione non tiene aperta la sessione: 401 a 30 minuti', async () => {
    const op = await nuovo();
    const cookie = await entra(s, op);
    const [prima] = await s.admin<{ u: Date }[]>`
      select ultima_attivita_il as u from crm.sessione
      where operatore_id = ${op.id} and chiusa_il is null`;
    for (let minuto = 1; minuto < 30; minuto++) {
      s.orologio.avanza(60_000);
      expect(await stato(cookie), `minuto ${String(minuto)}`).toBe(200);
      const h = await s.chiedi('HEAD', '/api/sessione', { cookie });
      expect(h.statusCode).toBe(200);
    }
    const [dopo] = await s.admin<{ u: Date }[]>`
      select ultima_attivita_il as u from crm.sessione
      where operatore_id = ${op.id} and chiusa_il is null`;
    expect(dopo?.u.getTime()).toBe(prima?.u.getTime());
    s.orologio.avanza(60_000);
    expect(await stato(cookie)).toBe(401);
    const [chiusa] = await s.admin<{ m: string }[]>`
      select motivo_chiusura as m from crm.sessione where operatore_id = ${op.id}`;
    expect(chiusa?.m).toBe('inattivita');
  });

  it('un’azione voluta rinnova l’inattività', async () => {
    const op = await nuovo();
    const cookie = await entra(s, op);
    s.orologio.avanza(25 * 60_000);
    expect((await s.chiedi('GET', '/api/sessioni', { cookie })).statusCode).toBe(200);
    s.orologio.avanza(25 * 60_000);
    expect(await stato(cookie)).toBe(200);
    s.orologio.avanza(30 * 60_000);
    expect(await stato(cookie)).toBe(401);
  });

  it('12 ore al massimo anche con attività continua; la scadenza non si allunga', async () => {
    const op = await nuovo();
    const cookie = await entra(s, op);
    const [prima] = await s.admin<{ scade: Date; creato: Date }[]>`
      select scade_il as scade, creato_il as creato from crm.sessione
      where operatore_id = ${op.id} and chiusa_il is null`;
    expect((prima?.scade.getTime() ?? 0) - (prima?.creato.getTime() ?? 0)).toBe(12 * 3600_000);
    for (let i = 0; i < 12 * 3 - 1; i++) {
      s.orologio.avanza(20 * 60_000);
      const r = await s.chiedi('POST', '/api/sessione/rinnova', { cookie });
      expect(r.statusCode, `rinnovo ${String(i)}`).toBe(204);
    }
    const [dopo] = await s.admin<{ scade: Date }[]>`
      select scade_il as scade from crm.sessione where operatore_id = ${op.id}`;
    expect(dopo?.scade.getTime()).toBe(prima?.scade.getTime());
    s.orologio.avanza(20 * 60_000);
    expect((await s.chiedi('POST', '/api/sessione/rinnova', { cookie })).statusCode).toBe(401);
  });
});

describe('S-17: uscita', () => {
  it('uscita: il vecchio cookie dà 401; uscita da tutti: anche le altre sessioni', async () => {
    const op = await nuovo();
    const a = await entra(s, op);
    const b = await entra(s, op);
    const c = await entra(s, op);
    expect((await s.chiedi('POST', '/api/uscita', { cookie: a })).statusCode).toBe(204);
    expect(await stato(a)).toBe(401);
    expect(await stato(b)).toBe(200);
    expect((await s.chiedi('POST', '/api/uscita-ovunque', { cookie: b })).statusCode).toBe(204);
    expect(await stato(b)).toBe(401);
    expect(await stato(c)).toBe(401);
  });

  it('una sessione chiusa nel database smette di valere alla richiesta successiva', async () => {
    const op = await nuovo();
    const cookie = await entra(s, op);
    expect(await stato(cookie)).toBe(200);
    await s.admin`
      update crm.sessione set chiusa_il = now(), motivo_chiusura = 'comando'
      where operatore_id = ${op.id}`;
    expect(await stato(cookie)).toBe(401);
  });

  it('un operatore non chiude le sessioni di un altro', async () => {
    const op = await nuovo();
    const altro = await nuovo();
    const mia = await entra(s, op);
    const sua = await entra(s, altro);
    const [id] = await s.admin<{ id: string }[]>`
      select id from crm.sessione where operatore_id = ${altro.id} and chiusa_il is null`;
    const r = await s.chiedi('DELETE', `/api/sessioni/${id?.id ?? ''}`, { cookie: mia });
    expect(r.statusCode).toBe(404);
    expect(await stato(sua)).toBe(200);
    // E non le vede.
    const elenco = await s.chiedi('GET', '/api/sessioni', { cookie: mia });
    expect(elenco.body).not.toContain(id?.id ?? '-');
  });
});

describe('S-19: sessione legata al browser', () => {
  it('stesso cookie da un altro browser: 401, sessione chiusa per sempre, riga nel registro', async () => {
    const op = await nuovo();
    const cookie = await entra(s, op);
    const da = await ultimoProgressivo(s);
    expect(await stato(cookie, 'Mozilla/5.0 (altro browser)')).toBe(401);
    expect(await stato(cookie, BROWSER_PROVA)).toBe(401);
    const [r] = await s.admin<{ m: string }[]>`
      select motivo_chiusura as m from crm.sessione where operatore_id = ${op.id}`;
    expect(r?.m).toBe('user_agent');
    const righe = await registroDopo(s, da);
    expect(righe.map((x) => x.azione)).toContain('sessione.chiusa_altro_browser');
  });

  it('senza User-Agent: 401', async () => {
    const op = await nuovo();
    const cookie = await entra(s, op);
    const r = await s.chiedi('GET', '/api/sessione', {
      cookie,
      intestazioni: { 'user-agent': undefined },
    });
    expect(r.statusCode).toBe(401);
  });
});

describe('S-11, C-15: cambi delle credenziali', () => {
  let op: OperatoreProva;
  beforeAll(async () => {
    op = await nuovo();
  });

  const azioni = (o: OperatoreProva, password: string, codice: string) =>
    [
      [
        '/api/profilo/password',
        { passwordAttuale: password, passwordNuova: passwordProva(), codice },
      ],
      ['/api/profilo/secondo-fattore/prepara', { passwordAttuale: password, codice }],
      ['/api/profilo/codici-recupero', { passwordAttuale: password, codice }],
    ] as const;

  it('senza password attuale, con password sbagliata o con codice sbagliato: rifiuto, nulla cambia', async () => {
    const [prima] = await s.admin<{ h: string; t: string }[]>`
      select password_hash as h, totp_segreto as t from crm.operatore where id = ${op.id}`;
    for (const [url, corpo] of azioni(op, op.password, op.codice())) {
      // Una sessione per azione: alla quinta conferma sbagliata la sessione si chiude.
      const cookie = await entra(s, op);
      const senzaPassword = Object.fromEntries(
        Object.entries(corpo).filter(([k]) => k !== 'passwordAttuale'),
      );
      const senzaCodice = Object.fromEntries(Object.entries(corpo).filter(([k]) => k !== 'codice'));
      expect((await s.chiedi('POST', url, { cookie, corpo: senzaPassword })).statusCode).toBe(400);
      expect((await s.chiedi('POST', url, { cookie, corpo: senzaCodice })).statusCode).toBe(400);
      const passwordSbagliata = { ...corpo, passwordAttuale: passwordProva(), codice: op.codice() };
      const r1 = await s.chiedi('POST', url, { cookie, corpo: passwordSbagliata });
      expect(r1.statusCode, url).toBe(403);
      const codiceSbagliato = { ...corpo, codice: sbagliato(op.codice()) };
      const r2 = await s.chiedi('POST', url, { cookie, corpo: codiceSbagliato });
      expect(r2.statusCode, url).toBe(403);
    }
    const [dopo] = await s.admin<{ h: string; t: string }[]>`
      select password_hash as h, totp_segreto as t from crm.operatore where id = ${op.id}`;
    expect(dopo).toEqual(prima);
  });

  it('il codice appena usato per entrare non vale per una conferma (C-15)', async () => {
    const codice = op.codice();
    const { cookie: sfida } = await primoPasso(s, op.email, op.password);
    const r = await s.chiedi('POST', '/api/accesso/codice', { cookie: sfida, corpo: { codice } });
    expect(r.statusCode).toBe(204);
    const cookie = `${COOKIE_SESSIONE}=${cookieDa(r, COOKIE_SESSIONE) ?? ''}`;
    const x = await s.chiedi('POST', '/api/profilo/codici-recupero', {
      cookie,
      corpo: { passwordAttuale: op.password, codice },
    });
    expect(x.statusCode).toBe(403);
    s.orologio.prossimoCodice();
  });

  it('ogni cambio chiude le altre sessioni, tiene quella attuale e avvisa tutti', async () => {
    const casi: [string, (o: OperatoreProva) => Record<string, unknown>, string][] = [
      [
        '/api/profilo/codici-recupero',
        (o) => ({ passwordAttuale: o.password, codice: o.codice() }),
        'Codici di recupero',
      ],
      [
        '/api/profilo/password',
        (o) => ({
          passwordAttuale: o.password,
          passwordNuova: passwordProva(),
          codice: o.codice(),
        }),
        'Password',
      ],
    ];
    for (const [url, corpo, oggetto] of casi) {
      const o = await nuovo();
      const altra = await entra(s, o);
      const attuale = await entra(s, o);
      await s.app.avvisi.finiti();
      const emailPrima = s.email.length;
      const r = await s.chiedi('POST', url, { cookie: attuale, corpo: corpo(o) });
      expect(r.statusCode, url).toBeLessThan(300);
      s.orologio.prossimoCodice();
      expect(await stato(altra), url).toBe(401);
      expect(await stato(attuale), url).toBe(200);
      await s.app.avvisi.finiti();
      const avvisi = s.email.slice(emailPrima).filter((m) => m.oggetto.startsWith(oggetto));
      expect(avvisi, url).toHaveLength(1);
      expect(avvisi[0]?.a.sort()).toEqual([...s.config.destinatariAvvisi].sort());
    }
  });

  it('nuovo secondo fattore: chiude le altre sessioni, il vecchio segreto non vale più', async () => {
    const o = await nuovo();
    const altra = await entra(s, o);
    const attuale = await entra(s, o);
    const p = await s.chiedi('POST', '/api/profilo/secondo-fattore/prepara', {
      cookie: attuale,
      corpo: { passwordAttuale: o.password, codice: o.codice() },
    });
    expect(p.statusCode).toBe(200);
    const chiave = p.json<{ chiave: string }>().chiave;
    s.orologio.prossimoCodice();
    const c = await s.chiedi('POST', '/api/profilo/secondo-fattore/conferma', {
      cookie: attuale,
      corpo: { codice: codiceIn(chiave, s.orologio()) },
    });
    expect(c.statusCode).toBe(200);
    expect(await stato(altra)).toBe(401);
    expect(await stato(attuale)).toBe(200);
    s.orologio.prossimoCodice();
    // Il vecchio segreto non apre più.
    const { cookie: sfida } = await primoPasso(s, o.email, o.password);
    const r = await s.chiedi('POST', '/api/accesso/codice', {
      cookie: sfida,
      corpo: { codice: o.codice() },
    });
    expect(r.statusCode).toBe(401);
    await sblocca(s.comando);
  });

  it('alla quinta conferma sbagliata la sessione si chiude', async () => {
    const o = await nuovo();
    const cookie = await entra(s, o);
    for (let i = 0; i < 5; i++) {
      const r = await s.chiedi('POST', '/api/profilo/codici-recupero', {
        cookie,
        corpo: { passwordAttuale: passwordProva(), codice: o.codice() },
      });
      expect(r.statusCode).toBe(403);
    }
    expect(await stato(cookie)).toBe(401);
  });
});
