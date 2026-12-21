/**
 * F-343: attivazione e accesso in due passi, contro un PostgreSQL vero con i ruoli del CRM.
 * Le prove di sicurezza complete (S-…) sono di `crm-sicurezza`; qui il comportamento previsto.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
  registroDopo,
  ultimoProgressivo,
  type ServizioProva,
} from '../prova/aiuti.js';
import { chiaveBlocco } from './blocco.js';
import { COOKIE_SESSIONE, COOKIE_SFIDA } from '../sessioni.js';
import { codiceIn } from '../totp.js';

let s: ServizioProva;

beforeAll(async () => {
  // Tante prove dallo stesso indirizzo: il limite per indirizzo si prova a parte, qui sotto.
  s = await creaServizioProva({ env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' } });
});
afterAll(async () => {
  await s.chiudi();
});

describe('attivazione (S-04, S-08, C-4)', () => {
  it('collegamento monouso: verifica, prepara, completa; poi non vale più', async () => {
    const op = await creaOperatoreDaComando(s, { nome: 'Anna Prova' });
    const v = await s.chiedi('POST', '/api/attivazione/verifica', { corpo: { token: op.token } });
    expect(v.statusCode).toBe(200);
    expect(v.json()).toEqual({ scopo: 'attivazione', nome: 'Anna Prova' });

    const corta = await s.chiedi('POST', '/api/attivazione/prepara', {
      corpo: { token: op.token, password: 'corta' },
    });
    expect(corta.statusCode).toBe(400);
    expect(corta.json()).toEqual({
      errore: expect.objectContaining({ codice: 'PASSWORD_NON_ACCETTATA' }),
    });

    const p = await s.chiedi('POST', '/api/attivazione/prepara', {
      corpo: { token: op.token, password: passwordProva() },
    });
    expect(p.statusCode).toBe(200);
    const { secondoFattore } = p.json<{
      secondoFattore: { otpauth: string; chiave: string; matrice: boolean[][] };
    }>();
    // Il segreto provvisorio nel database è cifrato (C-4).
    const [prov] = await s.admin<{ t: string; h: string }[]>`
      select totp_segreto_provvisorio as t, password_hash_provvisorio as h
      from crm.attivazione where operatore_id = ${op.id}`;
    expect(prov?.t).toMatch(/^v1\./);
    expect(prov?.t).not.toContain(secondoFattore.chiave);
    expect(prov?.h).toMatch(/^\$argon2id\$/);

    const sbagliato = await s.chiedi('POST', '/api/attivazione/completa', {
      corpo: {
        token: op.token,
        codice: '000000' === codiceIn(secondoFattore.chiave, s.orologio()) ? '111111' : '000000',
      },
    });
    expect(sbagliato.statusCode).toBe(403);
    expect(sbagliato.json()).toEqual({
      errore: expect.objectContaining({ codice: 'CONFERMA_ERRATA' }),
    });

    const c = await s.chiedi('POST', '/api/attivazione/completa', {
      corpo: { token: op.token, codice: codiceIn(secondoFattore.chiave, s.orologio()) },
    });
    expect(c.statusCode).toBe(200);
    const { codiciRecupero } = c.json<{ codiciRecupero: string[] }>();
    expect(codiciRecupero).toHaveLength(10);
    // Nessuna sessione nasce dall'attivazione.
    expect(cookieDa(c, COOKIE_SESSIONE)).toBeUndefined();

    // Campi provvisori svuotati, segreto definitivo cifrato, codici solo come impronta.
    const [dopo] = await s.admin<{ t: string | null; h: string | null; usato: Date | null }[]>`
      select totp_segreto_provvisorio as t, password_hash_provvisorio as h, usato_il as usato
      from crm.attivazione where operatore_id = ${op.id}`;
    expect(dopo).toEqual({ t: null, h: null, usato: expect.any(Date) });
    const codiciDb = await s.admin<{ codice_hash: string }[]>`
      select codice_hash from crm.codice_recupero where operatore_id = ${op.id}`;
    expect(codiciDb).toHaveLength(10);
    for (const r of codiciDb) expect(codiciRecupero).not.toContain(r.codice_hash);

    for (const passo of ['verifica', 'prepara', 'completa'] as const) {
      const r = await s.chiedi('POST', `/api/attivazione/${passo}`, {
        corpo: {
          token: op.token,
          ...(passo === 'completa' ? { codice: '123456' } : {}),
          ...(passo === 'prepara' ? { password: passwordProva() } : {}),
        },
      });
      expect(r.statusCode).toBe(404);
      expect(r.json()).toEqual({
        errore: expect.objectContaining({ codice: 'COLLEGAMENTO_NON_VALIDO' }),
      });
    }
  });

  it('un token inventato ha lo stesso rifiuto di uno usato', async () => {
    const r = await s.chiedi('POST', '/api/attivazione/verifica', {
      corpo: { token: 'A'.repeat(43) },
    });
    expect(r.statusCode).toBe(404);
    expect(r.json()).toEqual({
      errore: expect.objectContaining({ codice: 'COLLEGAMENTO_NON_VALIDO' }),
    });
  });
});

describe('accesso in due passi (S-06, S-07, S-10, S-12, S-21, C-2)', () => {
  it('password e codice giusti: sessione con cookie __Host- e avviso a entrambi', async () => {
    const op = await creaOperatoreAttivato(s);
    const email = s.email.length;
    const { risposta, cookie } = await primoPasso(s, op.email, op.password);
    expect(risposta.statusCode).toBe(200);
    const r = await s.chiedi('POST', '/api/accesso/codice', {
      cookie,
      corpo: { codice: op.codice() },
    });
    expect(r.statusCode).toBe(204);
    const setCookie = [r.headers['set-cookie']]
      .flat()
      .filter((c) => String(c).startsWith('__Host-crm_sessione='))
      .join('\n');
    expect(setCookie).toMatch(
      /__Host-crm_sessione=[A-Za-z0-9_-]{43}; Path=\/; HttpOnly; Secure; SameSite=Strict/,
    );
    expect(setCookie).not.toMatch(/Domain|Expires|Max-Age=[1-9]/);
    await s.app.avvisi.finiti();
    const nuove = s.email.slice(email);
    expect(nuove.some((m) => m.oggetto === 'Nuovo accesso al CRM')).toBe(true);
    expect(nuove[0]?.a).toEqual(['titolare.uno@example.test', 'titolare.due@example.test']);
  });

  it('il primo passo risponde uguale per email inesistente, password sbagliata e giusta', async () => {
    const op = await creaOperatoreAttivato(s);
    const casi = [
      await primoPasso(s, op.email, op.password),
      await primoPasso(s, op.email, 'password sbagliata ma lunga'),
      await primoPasso(s, emailProva('nessuno'), 'password sbagliata ma lunga'),
    ];
    for (const { risposta } of casi) {
      expect(risposta.statusCode).toBe(200);
      expect(risposta.body).toBe(casi[0]?.risposta.body);
      expect(Object.keys(risposta.headers).sort()).toEqual(
        Object.keys(casi[0]?.risposta.headers ?? {}).sort(),
      );
      expect(cookieDa(risposta, COOKIE_SFIDA)).toMatch(/^[A-Za-z0-9_-]{43}\.[0-9a-f]{64}$/);
    }
  });

  it('una password sbagliata va nel registro e nel blocco già al primo passo (C-2)', async () => {
    const op = await creaOperatoreAttivato(s);
    const da = await ultimoProgressivo(s);
    await primoPasso(s, op.email, 'password sbagliata ma lunga');
    const righe = await registroDopo(s, da);
    expect(righe.map((r) => r.azione)).toContain('accesso.fallito');
    const riga = righe.find((r) => r.azione === 'accesso.fallito');
    expect(riga?.dettagli).toMatchObject({ passo: 'password', esiste: true });
    expect(JSON.stringify(riga?.dettagli)).not.toContain(op.email);
    const [b] = await s.admin<{ falliti: number }[]>`
      select falliti from crm.blocco_accesso
      where chiave = ${chiaveBlocco(s.config.segreto, op.email)}`;
    expect(b?.falliti).toBe(1);
  });

  it('password sbagliata con codice giusto: 401 come un codice sbagliato', async () => {
    const op = await creaOperatoreAttivato(s);
    const { cookie } = await primoPasso(s, op.email, 'password sbagliata ma lunga');
    const r = await s.chiedi('POST', '/api/accesso/codice', {
      cookie,
      corpo: { codice: op.codice() },
    });
    expect(r.statusCode).toBe(401);
    expect(r.json()).toEqual({
      errore: expect.objectContaining({ codice: 'CREDENZIALI_NON_VALIDE' }),
    });
    expect(cookieDa(r, COOKIE_SESSIONE)).toBeUndefined();
  });

  it('lo stesso codice non vale due volte (S-07)', async () => {
    const op = await creaOperatoreAttivato(s);
    const codice = op.codice();
    const a = await primoPasso(s, op.email, op.password);
    expect(
      (await s.chiedi('POST', '/api/accesso/codice', { cookie: a.cookie, corpo: { codice } }))
        .statusCode,
    ).toBe(204);
    const b = await primoPasso(s, op.email, op.password);
    expect(
      (await s.chiedi('POST', '/api/accesso/codice', { cookie: b.cookie, corpo: { codice } }))
        .statusCode,
    ).toBe(401);
    s.orologio.prossimoCodice();
  });

  it('un codice di recupero vale una volta e avvisa tutti', async () => {
    const op = await creaOperatoreAttivato(s);
    const codice = op.codiciRecupero[0] ?? '';
    const a = await primoPasso(s, op.email, op.password);
    const r = await s.chiedi('POST', '/api/accesso/codice', {
      cookie: a.cookie,
      corpo: { codiceRecupero: codice.toLowerCase().replaceAll('-', ' ') },
    });
    expect(r.statusCode).toBe(204);
    await s.app.avvisi.finiti();
    expect(s.email.some((m) => m.oggetto === 'Usato un codice di recupero del CRM')).toBe(true);
    const b = await primoPasso(s, op.email, op.password);
    const di_nuovo = await s.chiedi('POST', '/api/accesso/codice', {
      cookie: b.cookie,
      corpo: { codiceRecupero: codice },
    });
    expect(di_nuovo.statusCode).toBe(401);
  });

  it('con la sola sfida le rotte protette rispondono 401 (S-10)', async () => {
    const op = await creaOperatoreAttivato(s);
    const { cookie } = await primoPasso(s, op.email, op.password);
    expect((await s.chiedi('GET', '/api/sessione', { cookie })).statusCode).toBe(401);
  });

  it('la sfida scade dopo 5 minuti', async () => {
    const op = await creaOperatoreAttivato(s);
    const { cookie } = await primoPasso(s, op.email, op.password);
    s.orologio.avanza(5 * 60_000 + 1_000);
    const r = await s.chiedi('POST', '/api/accesso/codice', {
      cookie,
      corpo: { codice: op.codice() },
    });
    expect(r.statusCode).toBe(401);
  });

  it('cinque errori: blocco di 15 minuti anche con le credenziali giuste, 429 con Retry-After', async () => {
    const op = await creaOperatoreAttivato(s);
    const email = s.email.length;
    for (let i = 0; i < 5; i++)
      await primoPasso(s, op.email, `password sbagliata numero ${String(i)}`);
    const bloccato = await primoPasso(s, op.email, op.password);
    expect(bloccato.risposta.statusCode).toBe(429);
    expect(Number(bloccato.risposta.headers['retry-after'])).toBeGreaterThan(14 * 60);
    expect(bloccato.risposta.json()).toEqual({
      errore: expect.objectContaining({ codice: 'TROPPI_TENTATIVI' }),
    });
    await s.app.avvisi.finiti();
    expect(s.email.slice(email).filter((m) => m.oggetto.includes('bloccato'))).toHaveLength(1);
    // Dopo 15 minuti si entra.
    s.orologio.avanza(15 * 60_000 + 1_000);
    await expect(entra(s, op)).resolves.toMatch(/^__Host-crm_sessione=/);
  });

  it('lo stesso blocco vale per un’email che non esiste', async () => {
    const email = emailProva('nessuno');
    for (let i = 0; i < 5; i++)
      await primoPasso(s, email, `password sbagliata numero ${String(i)}`);
    const r = await primoPasso(s, email, 'qualunque password lunga');
    expect(r.risposta.statusCode).toBe(429);
  });

  it('un cookie di sessione presentato all’accesso è ignorato e sostituito (S-15)', async () => {
    const op = await creaOperatoreAttivato(s);
    const inventato = `${COOKIE_SESSIONE}=${'B'.repeat(43)}`;
    const { cookie } = await primoPasso(s, op.email, op.password);
    const r = await s.chiedi('POST', '/api/accesso/codice', {
      cookie: `${cookie}; ${inventato}`,
      corpo: { codice: op.codice() },
    });
    expect(r.statusCode).toBe(204);
    expect(cookieDa(r, COOKIE_SESSIONE)).not.toBe('B'.repeat(43));
  });
});

describe('limite per indirizzo (S-20)', () => {
  it('oltre la soglia 429 con Retry-After, anche con dati giusti', async () => {
    const piccolo = await creaServizioProva({ env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '10' } });
    try {
      let ultimo = 0;
      for (let i = 0; i < 11; i++) {
        const r = await primoPasso(piccolo, emailProva('ip'), 'password lunga qualsiasi', {
          ip: '10.9.8.7',
        });
        ultimo = r.risposta.statusCode;
      }
      expect(ultimo).toBe(429);
      // Un altro indirizzo non è toccato.
      const altro = await primoPasso(piccolo, emailProva('ip'), 'password lunga qualsiasi', {
        ip: '10.9.8.8',
      });
      expect(altro.risposta.statusCode).toBe(200);
    } finally {
      await piccolo.chiudi();
    }
  });
});

describe('blocco dell’account con richieste mandate insieme (L-19)', () => {
  it('una sfida per ogni codice, tutte insieme: se ne provano 5, poi nemmeno quello giusto vale', async () => {
    const op = await creaOperatoreAttivato(s);
    const sfide: string[] = [];
    for (let i = 0; i < 13; i++) {
      sfide.push((await primoPasso(s, op.email, op.password, { ip: indirizzoProva() })).cookie);
    }
    const giusto = op.codice();
    const sbagliato = giusto === '000000' ? '111111' : '000000';
    const da = await ultimoProgressivo(s);
    const esiti = await Promise.all(
      sfide.map((cookie, i) =>
        s.chiedi('POST', '/api/accesso/codice', {
          cookie,
          ip: indirizzoProva(),
          corpo: { codice: i === sfide.length - 1 ? giusto : sbagliato },
        }),
      ),
    );
    await s.app.avvisi.finiti();
    const fallite = (await registroDopo(s, da)).filter((r) => r.azione === 'accesso.fallito');
    expect(fallite.filter((r) => r.dettagli.motivo !== 'bloccato')).toHaveLength(5);
    expect(esiti.at(-1)?.statusCode).toBe(429);
  });

  it('password sbagliate tutte insieme: se ne provano 5, le altre trovano l’account bloccato', async () => {
    const op = await creaOperatoreAttivato(s);
    const esiti = await Promise.all(
      Array.from({ length: 12 }, () =>
        s.chiedi('POST', '/api/accesso/password', {
          ip: indirizzoProva(),
          corpo: { email: op.email, password: passwordProva() },
        }),
      ),
    );
    // 503: troppe verifiche della password insieme, non è un tentativo.
    const stati = esiti.map((r) => r.statusCode).filter((x) => x !== 503);
    expect(stati.filter((x) => x === 200)).toHaveLength(5);
    expect(stati.filter((x) => x !== 200 && x !== 429)).toEqual([]);
  });
});
