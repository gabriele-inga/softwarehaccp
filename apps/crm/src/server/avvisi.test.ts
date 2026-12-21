/** F-343: indirizzo di provenienza nelle email di avviso (docs/12-crm.md §6.8, P-007). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { componi, daDove } from './avvisi.js';
import {
  creaOperatoreAttivato,
  creaServizioProva,
  entra,
  passwordProva,
  primoPasso,
  type OperatoreProva,
  type ServizioProva,
} from './prova/aiuti.js';

describe('daDove', () => {
  it('niente per gli indirizzi locali o illeggibili', () => {
    for (const ip of [
      '127.0.0.1',
      '127.0.0.42',
      '::1',
      '0:0:0:0:0:0:0:1',
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
      '',
      'non-un-indirizzo',
      '203.0.113.7\nChi: altro',
      undefined,
    ]) {
      expect(daDove(ip), String(ip)).toBeNull();
    }
  });

  it('gli altri si scrivono, in forma IPv4 quando lo sono', () => {
    expect(daDove('203.0.113.7')).toBe('203.0.113.7');
    expect(daDove('::ffff:203.0.113.7')).toBe('203.0.113.7');
    expect(daDove('10.8.0.2')).toBe('10.8.0.2');
    expect(daDove('2001:db8::7')).toBe('2001:db8::7');
  });

  it('la riga compare nel messaggio solo quando serve', () => {
    const quando = new Date('2026-12-21T10:00:00Z');
    expect(componi('accesso', { nome: 'A', indirizzo: '203.0.113.7' }, quando, []).testo).toContain(
      '\nDa dove: 203.0.113.7\n',
    );
    for (const dati of [{ nome: 'A', indirizzo: '127.0.0.1' }, { nome: 'A' }]) {
      expect(componi('accesso', dati, quando, []).testo).not.toContain('Da dove');
    }
  });
});

describe('avvisi del servizio', () => {
  let s: ServizioProva;
  let op: OperatoreProva;
  const IP = '203.0.113.7';
  const FALSO = '198.18.0.9';
  /** Intestazioni che un client può inventare: non contano mai. */
  const intestazioni = {
    'x-forwarded-for': FALSO,
    'x-real-ip': FALSO,
    forwarded: `for=${FALSO}`,
  };
  beforeAll(async () => {
    s = await creaServizioProva({ env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' } });
    op = await creaOperatoreAttivato(s);
  });
  afterAll(async () => {
    await s.chiudi();
  });

  /** Testi delle email spedite durante `fn`, per oggetto. */
  async function emailDi(fn: () => Promise<unknown>): Promise<Record<string, string>> {
    await s.app.avvisi.finiti();
    const prima = s.email.length;
    await fn();
    await s.app.avvisi.finiti();
    return Object.fromEntries(s.email.slice(prima).map((m) => [m.oggetto, m.testo]));
  }

  it('accesso da fuori: l’indirizzo della connessione, mai quello delle intestazioni', async () => {
    const email = await emailDi(() => entra(s, op, { ip: IP, intestazioni }));
    expect(email['Nuovo accesso al CRM']).toContain(`Da dove: ${IP}`);
    expect(JSON.stringify(email)).not.toContain(FALSO);
  });

  it('accesso locale (tunnel): nessun indirizzo, nemmeno se l’intestazione ne propone uno', async () => {
    const email = await emailDi(() => entra(s, op, { intestazioni }));
    expect(email['Nuovo accesso al CRM']).toBeDefined();
    expect(JSON.stringify(email)).not.toMatch(/Da dove|\d+\.\d+\.\d+\.\d+/);
  });

  it('cambi dalle impostazioni e codice di recupero', async () => {
    const cookie = await entra(s, op, { ip: IP });
    const nuova = passwordProva();
    const email = await emailDi(async () => {
      const r = await s.chiedi('POST', '/api/profilo/password', {
        ip: IP,
        cookie,
        corpo: { passwordAttuale: op.password, passwordNuova: nuova, codice: op.codice() },
      });
      expect(r.statusCode).toBe(204);
      op = { ...op, password: nuova };
      const { cookie: sfida } = await primoPasso(s, op.email, op.password, { ip: IP });
      const a = await s.chiedi('POST', '/api/accesso/codice', {
        ip: IP,
        cookie: sfida,
        corpo: { codiceRecupero: op.codiciRecupero[0] },
      });
      expect(a.statusCode).toBe(204);
    });
    expect(Object.keys(email).sort()).toEqual([
      'Nuovo accesso al CRM',
      'Password del CRM cambiata',
      'Usato un codice di recupero del CRM',
    ]);
    for (const [oggetto, testo] of Object.entries(email)) {
      expect(testo, oggetto).toContain(`Da dove: ${IP}`);
    }
  });

  it('blocco: l’indirizzo del tentativo che lo ha fatto scattare', async () => {
    const email = await emailDi(async () => {
      for (let i = 0; i < 5; i++) await primoPasso(s, op.email, passwordProva(), { ip: IP });
    });
    expect(email['Accesso al CRM bloccato per troppi tentativi']).toContain(`Da dove: ${IP}`);
  });
});
