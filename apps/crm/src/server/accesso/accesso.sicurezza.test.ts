/**
 * crm-sicurezza, cancello della fase 2: account e accesso (docs/security/threat-crm.md, parte A).
 *
 * S-04 attivazione monouso, 24 ore, sostituibile, atomica; token mai in chiaro
 * S-05 regole della password e argon2id con parametri non inferiori ai minimi
 * S-06 due fattori sempre
 * S-07 un codice TOTP vale una volta, anche con due richieste insieme
 * S-08 segreto TOTP cifrato, mostrato solo in attivazione
 * S-09 codici di recupero monouso, rigenerazione, avviso
 * S-10 sfida di 5 minuti e 5 codici
 * S-12 stesse risposte e tempi simili per email esistenti e non
 * S-49 una copia del database non basta per entrare
 *
 * Le prove di concorrenza usano due istanze del servizio, ognuna con la sua connessione: così
 * le due richieste arrivano davvero insieme al database.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creaPassword, type Password } from '../password.js';
import {
  cookieDa,
  creaOperatoreAttivato,
  creaOperatoreDaComando,
  creaServizioProva,
  emailProva,
  entra,
  indirizzoProva,
  passwordProva,
  primoPasso,
  type OperatoreProva,
  type ServizioProva,
} from '../prova/aiuti.js';
import { azzeraPassword, disattivaOperatore, sblocca } from '../comandi/operazioni.js';
import { COOKIE_SESSIONE, COOKIE_SFIDA } from '../sessioni.js';
import { codiceIn } from '../totp.js';

/** Conta le verifiche argon2 fatte dal servizio (S-12: sempre una per primo passo). */
const conteggio = { verifiche: 0, finte: 0 };
function passwordContata(): Password {
  const vera = creaPassword();
  return {
    hash: (p) => vera.hash(p),
    verifica: async (h, p) => {
      conteggio.verifiche++;
      return vera.verifica(h, p);
    },
    verificaFinta: async (p) => {
      conteggio.finte++;
      return vera.verificaFinta(p);
    },
  };
}

let s: ServizioProva;
/** Seconda istanza sullo stesso database e con lo stesso orologio: richieste davvero insieme. */
let s2: ServizioProva;

beforeAll(async () => {
  s = await creaServizioProva({
    env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' },
    app: { password: passwordContata() },
  });
  s2 = await creaServizioProva({
    env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' },
    orologio: s.orologio,
  });
});
afterAll(async () => {
  await s2.chiudi();
  await s.chiudi();
});

const codiceSbagliato = (giusto: string) => (giusto === '000000' ? '111111' : '000000');

async function passo(
  srv: ServizioProva,
  nome: 'verifica' | 'prepara' | 'completa',
  corpo: Record<string, unknown>,
  ip: string,
) {
  return srv.chiedi('POST', `/api/attivazione/${nome}`, { corpo, ip });
}

/** Il rifiuto comune di ogni collegamento non buono (S-04). */
const RIFIUTO = {
  errore: { codice: 'COLLEGAMENTO_NON_VALIDO', messaggio: 'Collegamento non valido o scaduto' },
};

describe('S-04: collegamento di attivazione', () => {
  it('scaduto, già usato, sostituito o inventato: stessa risposta su tutti e tre i passi', async () => {
    // Scaduto: 24 ore e un secondo dopo.
    const scaduto = await creaOperatoreDaComando(s);
    // Sostituito: un comando dà un collegamento nuovo e annulla il vecchio.
    const sostituito = await creaOperatoreDaComando(s);
    await azzeraPassword(s.comando, sostituito.email);
    // Già usato: attivazione completa, poi lo stesso collegamento.
    const usato = await creaOperatoreDaComando(s);
    const ipUsato = indirizzoProva();
    const p = await passo(s, 'prepara', { token: usato.token, password: passwordProva() }, ipUsato);
    const chiave = p.json<{ secondoFattore: { chiave: string } }>().secondoFattore.chiave;
    const c = await passo(
      s,
      'completa',
      { token: usato.token, codice: codiceIn(chiave, s.orologio()) },
      ipUsato,
    );
    expect(c.statusCode).toBe(200);

    s.orologio.avanza(24 * 3600_000 + 1000);
    const casi: Record<string, string> = {
      scaduto: scaduto.token,
      sostituito: sostituito.token,
      usato: usato.token,
      inventato: 'B'.repeat(43),
    };
    for (const [nome, token] of Object.entries(casi)) {
      // Un indirizzo per caso: il limite delle rotte di attivazione (10 all'ora) resta quello vero.
      const ip = indirizzoProva();
      for (const [p, extra] of [
        ['verifica', {}],
        ['prepara', { password: passwordProva() }],
        ['completa', { codice: '123456' }],
      ] as const) {
        const r = await passo(s, p, { token, ...extra }, ip);
        expect(r.statusCode, `${nome} ${p}`).toBe(404);
        expect(r.json(), `${nome} ${p}`).toEqual(RIFIUTO);
      }
    }
  });

  it('un token con forma sbagliata non arriva al database: 400 senza dettagli', async () => {
    for (const token of ["' or 1=1 --", 'A'.repeat(44), 'A'.repeat(42), '../../etc/passwd']) {
      const r = await passo(s, 'verifica', { token }, indirizzoProva());
      expect(r.statusCode).toBe(400);
      expect(r.body).not.toContain(token);
    }
  });

  it('due «completa» insieme con lo stesso collegamento: ne riesce uno solo', async () => {
    const ip = indirizzoProva();
    const op = await creaOperatoreDaComando(s);
    const p = await passo(s, 'prepara', { token: op.token, password: passwordProva() }, ip);
    const chiave = p.json<{ secondoFattore: { chiave: string } }>().secondoFattore.chiave;
    const codice = codiceIn(chiave, s.orologio());
    const esiti = await Promise.all([
      passo(s, 'completa', { token: op.token, codice }, ip),
      passo(s2, 'completa', { token: op.token, codice }, ip),
    ]);
    expect(esiti.map((r) => r.statusCode).sort()).toEqual([200, 404]);
    const [n] = await s.admin<{ n: number }[]>`
      select count(*)::int as n from crm.codice_recupero where operatore_id = ${op.id}`;
    expect(n?.n).toBe(10);
  });

  it('senza la conferma del codice l’account non entra; la password scelta non basta', async () => {
    const ip = indirizzoProva();
    const op = await creaOperatoreDaComando(s);
    const password = passwordProva();
    const p = await passo(s, 'prepara', { token: op.token, password }, ip);
    expect(p.statusCode).toBe(200);
    const chiave = p.json<{ secondoFattore: { chiave: string } }>().secondoFattore.chiave;
    const { cookie } = await primoPasso(s, op.email, password);
    const r = await s.chiedi('POST', '/api/accesso/codice', {
      cookie,
      corpo: { codice: codiceIn(chiave, s.orologio()) },
    });
    expect(r.statusCode).toBe(401);
    expect(cookieDa(r, COOKIE_SESSIONE)).toBeUndefined();
    const [o] = await s.admin<{ attivo: boolean }[]>`
      select (password_hash is not null or totp_attivato_il is not null) as attivo
      from crm.operatore where id = ${op.id}`;
    expect(o?.attivo).toBe(false);
  });

  it('cinque conferme sbagliate annullano il collegamento', async () => {
    const ip = indirizzoProva();
    const op = await creaOperatoreDaComando(s);
    const p = await passo(s, 'prepara', { token: op.token, password: passwordProva() }, ip);
    const chiave = p.json<{ secondoFattore: { chiave: string } }>().secondoFattore.chiave;
    const giusto = codiceIn(chiave, s.orologio());
    for (let i = 0; i < 5; i++) {
      const r = await passo(
        s,
        'completa',
        { token: op.token, codice: codiceSbagliato(giusto) },
        ip,
      );
      expect(r.statusCode).toBe(403);
    }
    const r = await s.chiedi('POST', '/api/attivazione/completa', {
      corpo: { token: op.token, codice: giusto },
      ip: indirizzoProva(),
    });
    expect(r.statusCode).toBe(404);
    const [a] = await s.admin<{ t: string | null; h: string | null }[]>`
      select totp_segreto_provvisorio as t, password_hash_provvisorio as h
      from crm.attivazione where operatore_id = ${op.id}`;
    expect(a).toEqual({ t: null, h: null });
  });

  it('nel database solo lo SHA-256 del token, mai il token', async () => {
    const op = await creaOperatoreDaComando(s);
    const [riga] = await s.admin<{ t: string }[]>`
      select row_to_json(a)::text as t from crm.attivazione a where operatore_id = ${op.id}`;
    expect(riga?.t).not.toContain(op.token);
    // 256 bit: 43 caratteri base64url.
    expect(op.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});

describe('S-05: password', () => {
  it('rifiutate: 14 caratteri, oltre 128, compromesse, con l’email o il nome dentro', async () => {
    const op = await creaOperatoreDaComando(s, { nome: 'Gianluca Rossetti' });
    const locale = op.email.split('@')[0] ?? '';
    const rifiutate = [
      'kq8#vZ!m2Lp@x9',
      'x'.repeat(129),
      'tiamotantissimo',
      'sicurezzaalimentare',
      `Mia ${locale} password`,
      'cavallo gianluca batteria',
    ];
    for (const password of rifiutate) {
      const r = await passo(s, 'prepara', { token: op.token, password }, indirizzoProva());
      expect(r.statusCode, password.slice(0, 20)).toBe(400);
      expect(r.json<{ errore: { codice: string } }>().errore.codice).toBe('PASSWORD_NON_ACCETTATA');
    }
  });

  it('salvata come argon2id con parametri non inferiori ai minimi OWASP', async () => {
    const op = await creaOperatoreAttivato(s, { ip: indirizzoProva() });
    const [r] = await s.admin<{ h: string }[]>`
      select password_hash as h from crm.operatore where id = ${op.id}`;
    const m = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$/.exec(r?.h ?? '');
    expect(m).not.toBeNull();
    expect(Number(m?.[1])).toBeGreaterThanOrEqual(19 * 1024);
    expect(Number(m?.[2])).toBeGreaterThanOrEqual(2);
    expect(r?.h).not.toContain(op.password);
  });
});

describe('S-06, S-10: due fattori sempre, sfida', () => {
  let op: OperatoreProva;
  beforeAll(async () => {
    op = await creaOperatoreAttivato(s, { ip: indirizzoProva() });
  });

  it('password giusta con codice sbagliato o di un intervallo lontano: 401 e nessun cookie di sessione', async () => {
    const lontani = [-2, 2, 20].map((k) =>
      codiceIn(op.segreto, new Date(s.orologio().getTime() + k * 30_000)),
    );
    const vicini = [-1, 0, 1].map((k) =>
      codiceIn(op.segreto, new Date(s.orologio().getTime() + k * 30_000)),
    );
    for (const codice of [
      ...lontani.filter((c) => !vicini.includes(c)),
      codiceSbagliato(op.codice()),
    ]) {
      const { cookie } = await primoPasso(s, op.email, op.password);
      const r = await s.chiedi('POST', '/api/accesso/codice', { cookie, corpo: { codice } });
      expect(r.statusCode).toBe(401);
      expect(cookieDa(r, COOKIE_SESSIONE)).toBeUndefined();
      expect(r.json()).toEqual({
        errore: { codice: 'CREDENZIALI_NON_VALIDE', messaggio: 'Credenziali non valide' },
      });
    }
    await sblocca(s.comando);
  });

  it('nessun «ricorda il dispositivo»: con una sessione aperta il nuovo accesso vuole ancora il codice', async () => {
    const sessione = await entra(s, op);
    const r = await s.chiedi('POST', '/api/accesso/password', {
      cookie: sessione,
      corpo: { email: op.email, password: op.password },
    });
    expect(r.json()).toEqual({ prossimoPasso: 'codice' });
    expect(cookieDa(r, COOKIE_SESSIONE)).toBeUndefined();
    // Secondo passo senza codice: dati non validi, nessuna sessione.
    const sfida = `${COOKIE_SFIDA}=${cookieDa(r, COOKIE_SFIDA) ?? ''}`;
    for (const corpo of [{}, { codice: '' }, { codice: null }, { codiceRecupero: '' }]) {
      const x = await s.chiedi('POST', '/api/accesso/codice', { cookie: sfida, corpo });
      expect(x.statusCode).toBe(400);
      expect(cookieDa(x, COOKIE_SESSIONE)).toBeUndefined();
    }
  });

  it('la sfida scade dopo 5 minuti: anche il codice giusto è respinto', async () => {
    const { cookie } = await primoPasso(s, op.email, op.password);
    s.orologio.avanza(5 * 60_000 + 1000);
    const r = await s.chiedi('POST', '/api/accesso/codice', {
      cookie,
      corpo: { codice: op.codice() },
    });
    expect(r.statusCode).toBe(401);
    expect(cookieDa(r, COOKIE_SESSIONE)).toBeUndefined();
    s.orologio.prossimoCodice();
  });

  it('la sfida si esaurisce dopo 5 codici sbagliati: poi anche il codice giusto è respinto', async () => {
    const { cookie } = await primoPasso(s, op.email, op.password);
    for (let i = 0; i < 5; i++) {
      await s.chiedi('POST', '/api/accesso/codice', {
        cookie,
        corpo: { codice: codiceSbagliato(op.codice()) },
      });
    }
    // Il quinto errore blocca anche l'account (S-21): lo si toglie per provare la sola sfida.
    await sblocca(s.comando);
    const r = await s.chiedi('POST', '/api/accesso/codice', {
      cookie,
      corpo: { codice: op.codice() },
    });
    expect(r.statusCode).toBe(401);
    expect(cookieDa(r, COOKIE_SESSIONE)).toBeUndefined();
    // Si riparte dalla password.
    await entra(s, op);
  });

  it('una sfida di un altro operatore o con la chiave del blocco cambiata non vale', async () => {
    const altro = await creaOperatoreAttivato(s, { ip: indirizzoProva() });
    const { cookie } = await primoPasso(s, altro.email, altro.password);
    // Codice giusto dell'operatore sbagliato.
    const r = await s.chiedi('POST', '/api/accesso/codice', {
      cookie,
      corpo: { codice: op.codice() },
    });
    expect(r.statusCode).toBe(401);
    // Chiave del blocco sostituita nel cookie: la sfida non si trova più.
    const { cookie: c2 } = await primoPasso(s, altro.email, altro.password);
    const alterato = c2.replace(/\.[0-9a-f]{64}$/, `.${'0'.repeat(64)}`);
    const r2 = await s.chiedi('POST', '/api/accesso/codice', {
      cookie: alterato,
      corpo: { codice: altro.codice() },
    });
    expect(r2.statusCode).toBe(401);
    await sblocca(s.comando);
  });
});

describe('S-07: un codice TOTP vale una volta', () => {
  it('in sequenza e con due richieste insieme: si apre una sola sessione', async () => {
    const op = await creaOperatoreAttivato(s, { ip: indirizzoProva() });
    const codice = op.codice();
    const a = await primoPasso(s, op.email, op.password);
    const b = await primoPasso(s2, op.email, op.password);
    const esiti = await Promise.all([
      s.chiedi('POST', '/api/accesso/codice', { cookie: a.cookie, corpo: { codice } }),
      s2.chiedi('POST', '/api/accesso/codice', { cookie: b.cookie, corpo: { codice } }),
    ]);
    expect(esiti.map((r) => r.statusCode).sort()).toEqual([204, 401]);
    // Di nuovo, in sequenza, con una sfida nuova: stesso codice respinto.
    const c = await primoPasso(s, op.email, op.password);
    const r = await s.chiedi('POST', '/api/accesso/codice', {
      cookie: c.cookie,
      corpo: { codice },
    });
    expect(r.statusCode).toBe(401);
    // Anche il codice dell'intervallo precedente (ancora nella tolleranza) è respinto.
    const prima = codiceIn(op.segreto, new Date(s.orologio().getTime() - 30_000));
    const d = await primoPasso(s, op.email, op.password);
    const r2 = await s.chiedi('POST', '/api/accesso/codice', {
      cookie: d.cookie,
      corpo: { codice: prima },
    });
    expect(r2.statusCode).toBe(401);
    const [n] = await s.admin<{ n: number }[]>`
      select count(*)::int as n from crm.sessione where operatore_id = ${op.id}`;
    expect(n?.n).toBe(1);
    await sblocca(s.comando);
  });
});

describe('S-08: segreto TOTP', () => {
  it('cifrato nel database e mai più in una risposta dopo l’attivazione', async () => {
    const op = await creaOperatoreAttivato(s, { ip: indirizzoProva() });
    const [r] = await s.admin<{ t: string }[]>`
      select totp_segreto as t from crm.operatore where id = ${op.id}`;
    expect(r?.t).toMatch(/^v1\./);
    expect(r?.t).not.toContain(op.segreto);
    // 160 bit: 32 caratteri base32.
    expect(op.segreto.replace(/=+$/, '')).toHaveLength(32);
    const cookie = await entra(s, op);
    for (const url of ['/api/sessione', '/api/sessioni', '/api/operatori', '/api/opzioni']) {
      const x = await s.chiedi('GET', url, { cookie });
      expect(x.statusCode).toBe(200);
      expect(x.body).not.toContain(op.segreto);
      expect(x.body).not.toContain('otpauth');
    }
  });
});

describe('S-09: codici di recupero', () => {
  it('uno vale una volta, anche con due richieste insieme; avviso a tutti', async () => {
    const op = await creaOperatoreAttivato(s, { ip: indirizzoProva() });
    const [codice] = op.codiciRecupero;
    const a = await primoPasso(s, op.email, op.password);
    const b = await primoPasso(s2, op.email, op.password);
    await s.app.avvisi.finiti();
    await s2.app.avvisi.finiti();
    const emailPrima = s.email.length;
    const emailPrima2 = s2.email.length;
    const esiti = await Promise.all([
      s.chiedi('POST', '/api/accesso/codice', {
        cookie: a.cookie,
        corpo: { codiceRecupero: codice },
      }),
      s2.chiedi('POST', '/api/accesso/codice', {
        cookie: b.cookie,
        corpo: { codiceRecupero: codice },
      }),
    ]);
    expect(esiti.map((r) => r.statusCode).sort()).toEqual([204, 401]);
    // Scritto in altro modo (minuscole, spazi): è lo stesso codice, già usato.
    const c = await primoPasso(s, op.email, op.password);
    const r = await s.chiedi('POST', '/api/accesso/codice', {
      cookie: c.cookie,
      corpo: { codiceRecupero: ` ${(codice ?? '').toLowerCase().replaceAll('-', ' ')} ` },
    });
    expect(r.statusCode).toBe(401);
    await s.app.avvisi.finiti();
    await s2.app.avvisi.finiti();
    const avvisi = [...s.email.slice(emailPrima), ...s2.email.slice(emailPrima2)].filter((m) =>
      m.oggetto.includes('codice di recupero'),
    );
    expect(avvisi.length).toBeGreaterThanOrEqual(1);
    expect(avvisi[0]?.a.sort()).toEqual([...s.config.destinatariAvvisi].sort());
    await sblocca(s.comando);
  });

  it('dopo la rigenerazione i vecchi non valgono; sono 10, da 80 bit, diversi', async () => {
    const op = await creaOperatoreAttivato(s, { ip: indirizzoProva() });
    expect(new Set(op.codiciRecupero).size).toBe(10);
    for (const c of op.codiciRecupero) expect(c.replaceAll('-', '')).toMatch(/^[A-Z2-9]{16}$/);
    const cookie = await entra(s, op);
    const r = await s.chiedi('POST', '/api/profilo/codici-recupero', {
      cookie,
      corpo: { passwordAttuale: op.password, codice: op.codice() },
    });
    expect(r.statusCode).toBe(200);
    s.orologio.prossimoCodice();
    const { cookie: sfida } = await primoPasso(s, op.email, op.password);
    const x = await s.chiedi('POST', '/api/accesso/codice', {
      cookie: sfida,
      corpo: { codiceRecupero: op.codiciRecupero[3] },
    });
    expect(x.statusCode).toBe(401);
    await sblocca(s.comando);
  });
});

describe('S-12: nessuna enumerazione delle email', () => {
  /** La risposta ridotta a ciò che si può confrontare: stato, corpo, intestazioni, cookie. */
  function forma(r: Awaited<ReturnType<ServizioProva['chiedi']>>) {
    const intestazioni = Object.keys(r.headers)
      .filter((k) => !['date', 'x-request-id', 'content-length', 'set-cookie'].includes(k))
      .sort()
      .map((k) => `${k}: ${String(r.headers[k])}`);
    const cookie = r.cookies.map((c) => ({
      ...c,
      value: `<${String(c.value.length)} caratteri>`,
    }));
    return { stato: r.statusCode, corpo: r.body, intestazioni, cookie };
  }

  it('primo passo identico per esistente (password giusta o no), inesistente, non attivato, disattivato', async () => {
    const attivo = await creaOperatoreAttivato(s, { ip: indirizzoProva() });
    const nonAttivato = await creaOperatoreDaComando(s);
    const disattivato = await creaOperatoreAttivato(s, { ip: indirizzoProva() });
    await disattivaOperatore(s.comando, disattivato.email);
    const casi: [string, string, string][] = [
      ['password giusta', attivo.email, attivo.password],
      ['password sbagliata', attivo.email, passwordProva()],
      ['email inesistente', emailProva('nessuno'), passwordProva()],
      ['non attivato', nonAttivato.email, passwordProva()],
      ['disattivato, password giusta', disattivato.email, disattivato.password],
    ];
    const forme = [];
    for (const [nome, email, password] of casi) {
      const prima = conteggio.verifiche + conteggio.finte;
      const { risposta } = await primoPasso(s, email, password);
      // La verifica argon2 si fa sempre, una volta.
      expect(conteggio.verifiche + conteggio.finte - prima, nome).toBe(1);
      forme.push([nome, forma(risposta)] as const);
    }
    const [, riferimento] = forme[0] ?? [];
    for (const [nome, f] of forme) expect(f, nome).toEqual(riferimento);
    expect(riferimento?.stato).toBe(200);
  });

  it('secondo passo identico per password giusta con codice sbagliato e per email inesistente', async () => {
    const op = await creaOperatoreAttivato(s, { ip: indirizzoProva() });
    const a = await primoPasso(s, op.email, op.password);
    const b = await primoPasso(s, emailProva('nessuno'), passwordProva());
    const ra = await s.chiedi('POST', '/api/accesso/codice', {
      cookie: a.cookie,
      corpo: { codice: codiceSbagliato(op.codice()) },
    });
    const rb = await s.chiedi('POST', '/api/accesso/codice', {
      cookie: b.cookie,
      corpo: { codice: op.codice() },
    });
    expect(forma(rb)).toEqual(forma(ra));
    await sblocca(s.comando);
  });

  it('bloccato: stessa risposta per email esistente e inesistente', async () => {
    const op = await creaOperatoreAttivato(s, { ip: indirizzoProva() });
    const nessuno = emailProva('nessuno');
    for (const email of [op.email, nessuno]) {
      for (let i = 0; i < 5; i++) await primoPasso(s, email, passwordProva());
    }
    const ra = (await primoPasso(s, op.email, op.password)).risposta;
    const rb = (await primoPasso(s, nessuno, passwordProva())).risposta;
    expect(ra.statusCode).toBe(429);
    expect(forma(rb)).toEqual(forma(ra));
    await sblocca(s.comando);
  });

  it('tempi simili tra email esistente e inesistente (mediane, soglia larga)', async () => {
    const op = await creaOperatoreAttivato(s, { ip: indirizzoProva() });
    const misura = async (email: string) => {
      const t = performance.now();
      await primoPasso(s, email, passwordProva());
      return performance.now() - t;
    };
    // Riscaldamento (l'hash finto si calcola alla prima email inesistente).
    await misura(emailProva('nessuno'));
    await misura(op.email);
    await sblocca(s.comando);
    const esistente: number[] = [];
    const inesistente: number[] = [];
    for (let i = 0; i < 4; i++) {
      esistente.push(await misura(op.email));
      inesistente.push(await misura(emailProva('nessuno')));
    }
    await sblocca(s.comando);
    const mediana = (v: number[]) => [...v].sort((x, y) => x - y)[Math.floor(v.length / 2)] ?? 0;
    const [me, mi] = [mediana(esistente), mediana(inesistente)];
    expect(Math.abs(me - mi)).toBeLessThan(Math.max(me, mi) * 0.5 + 40);
  });
});

describe('S-49: una copia del database non basta', () => {
  it('dopo uno scenario completo nessuna tabella crm contiene un segreto usato', async () => {
    const ip = indirizzoProva();
    const creato = await creaOperatoreDaComando(s);
    const password = passwordProva();
    const p = await passo(s, 'prepara', { token: creato.token, password }, ip);
    const segreto = p.json<{ secondoFattore: { chiave: string } }>().secondoFattore.chiave;
    const c = await passo(
      s,
      'completa',
      { token: creato.token, codice: codiceIn(segreto, s.orologio()) },
      ip,
    );
    const codici = c.json<{ codiciRecupero: string[] }>().codiciRecupero;
    s.orologio.prossimoCodice();
    const { cookie: sfida } = await primoPasso(s, creato.email, password);
    const r = await s.chiedi('POST', '/api/accesso/codice', {
      cookie: sfida,
      corpo: { codice: codiceIn(segreto, s.orologio()) },
    });
    const sessione = cookieDa(r, COOKIE_SESSIONE) ?? '';
    expect(sessione).toHaveLength(43);
    // Una sfida ancora aperta.
    const { cookie: sfidaAperta } = await primoPasso(s, creato.email, password);

    const tabelle = await s.admin<{ t: string }[]>`
      select tablename as t from pg_catalog.pg_tables where schemaname = 'crm' order by 1`;
    expect(tabelle.length).toBeGreaterThan(5);
    let scarico = '';
    for (const { t } of tabelle) {
      const righe = await s.admin.unsafe<{ r: string }[]>(
        `select row_to_json(x)::text as r from crm.${t} x`,
      );
      scarico += righe.map((x) => x.r).join('\n');
    }
    const segreti = [
      password,
      segreto,
      creato.token,
      sessione,
      sfida.split('=')[1] ?? '',
      (sfida.split('=')[1] ?? '').split('.')[0] ?? '',
      (sfidaAperta.split('=')[1] ?? '').split('.')[0] ?? '',
      ...codici,
      ...codici.map((x) => x.replaceAll('-', '')),
    ];
    for (const x of segreti) {
      expect(x.length).toBeGreaterThan(10);
      expect(scarico.includes(x), `segreto nel database: ${x.slice(0, 4)}…`).toBe(false);
    }
    await sblocca(s.comando);
  });
});
