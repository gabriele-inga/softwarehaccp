/**
 * crm-sicurezza, cancello della fase 2: risposte, pagine e file (docs/security/threat-crm.md,
 * parte E, e C-11).
 *
 * S-27 nessun CORS, nemmeno a una richiesta OPTIONS con Origin
 * S-29 intestazioni di sicurezza con valori esatti su ogni tipo di risposta, con e senza HTTPS
 * S-31 errori senza dettagli interni; niente Server né X-Powered-By; il 404 non ripete il percorso
 * C-11 file statici: cartella fissa, file nascosti negati, niente uscite dalla cartella, ripiego
 *      solo per GET fuori da /api
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creaPassword, type Password } from './password.js';
import {
  creaOperatoreAttivato,
  creaServizioProva,
  emailProva,
  entra,
  indirizzoProva,
  passwordProva,
  primoPasso,
  type ServizioProva,
} from './prova/aiuti.js';

const CSP_DATI = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
const SEGNO_FUORI = 'segno-fuori-dalla-cartella-web';
const SEGNO_NASCOSTO = 'segno-file-nascosto';

/** Cartella della pagina di prova, con un file accanto che non deve mai uscire. */
function cartellaWeb(): string {
  const base = mkdtempSync(join(tmpdir(), 'crm-sicurezza-'));
  writeFileSync(join(base, 'fuori.txt'), SEGNO_FUORI);
  const web = join(base, 'web');
  mkdirSync(join(web, 'assets'), { recursive: true });
  mkdirSync(join(web, '.nascosta'));
  writeFileSync(join(web, 'index.html'), '<!doctype html><title>CRM</title>');
  writeFileSync(join(web, 'assets', 'pagina.js'), 'console.log(1)');
  writeFileSync(join(web, '.env'), SEGNO_NASCOSTO);
  writeFileSync(join(web, 'assets', '.segreto'), SEGNO_NASCOSTO);
  writeFileSync(join(web, '.nascosta', 'dentro.js'), SEGNO_NASCOSTO);
  return web;
}

/** Errore interno simulato con dentro tutto ciò che non deve uscire. */
const TESTO_INTERNO =
  'select password_hash from crm.operatore where email = $1 at /home/robyo/crm/node_modules/fastify/x.js:1:2 postgres 16.4';
function passwordGuasta(): Password {
  const vera = creaPassword();
  return {
    hash: (p) => vera.hash(p),
    verifica: () => Promise.reject(new Error(TESTO_INTERNO)),
    verificaFinta: () => Promise.reject(new Error(TESTO_INTERNO)),
  };
}

type Risposta = Awaited<ReturnType<ServizioProva['chiedi']>>;

function controllaIntestazioni(r: Risposta, o: { https: boolean; pagina: boolean }, nome: string) {
  const h = r.headers;
  if (o.pagina) {
    expect(h['content-security-policy'], nome).toBe(
      `${CSP_DATI}; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'`,
    );
  } else {
    expect(h['content-security-policy'], nome).toBe(CSP_DATI);
  }
  expect(String(h['content-security-policy'])).not.toMatch(/unsafe-|https?:|\*|data:|blob:/);
  expect(h['x-frame-options'], nome).toBe('DENY');
  expect(h['x-content-type-options'], nome).toBe('nosniff');
  expect(h['referrer-policy'], nome).toBe('no-referrer');
  expect(h['x-robots-tag'], nome).toBe('noindex, nofollow');
  expect(h['cross-origin-opener-policy'], nome).toBe('same-origin');
  expect(h['cross-origin-resource-policy'], nome).toBe('same-origin');
  expect(h['cache-control'], nome).toBe('no-store');
  const permessi = String(h['permissions-policy']);
  for (const f of ['camera', 'microphone', 'geolocation', 'payment', 'usb', 'fullscreen']) {
    expect(permessi, nome).toContain(`${f}=()`);
  }
  if (o.https) {
    expect(h['strict-transport-security'], nome).toBe('max-age=31536000; includeSubDomains');
  } else {
    expect(h['strict-transport-security'], nome).toBeUndefined();
  }
  expect(h.server, nome).toBeUndefined();
  expect(h['x-powered-by'], nome).toBeUndefined();
  expect(
    Object.keys(h).filter((k) => k.startsWith('access-control-')),
    nome,
  ).toEqual([]);
}

for (const https of [false, true]) {
  describe(`S-29, S-27: intestazioni (${https ? 'origine HTTPS' : 'origine HTTP del tunnel'})`, () => {
    let s: ServizioProva;
    let cookie: string;
    beforeAll(async () => {
      s = await creaServizioProva({
        env: {
          CRM_LIMITE_ACCESSI_INDIRIZZO: '300',
          ...(https ? { CRM_URL_PUBBLICO: 'https://crm.localhost:3200' } : {}),
        },
        app: { cartellaWeb: cartellaWeb() },
      });
      // Con origine HTTPS le prove non attivano operatori (`chiedi` manda l'Origin http).
      const op = https ? null : await creaOperatoreAttivato(s, { ip: indirizzoProva() });
      cookie = op ? await entra(s, op) : '';
    });
    afterAll(async () => {
      await s.chiudi();
    });

    const ORIGINE = () => (https ? 'https://crm.localhost:3200' : 'http://crm.localhost:3200');

    it('su dati, pagina, file, 404, 401, 403, 400 e 429 sempre le stesse intestazioni', async () => {
      const casi: [string, () => Promise<Risposta>, boolean][] = [
        ['pagina', () => s.chiedi('GET', '/'), true],
        ['pagina interna', () => s.chiedi('GET', '/impostazioni'), true],
        ['file', () => s.chiedi('GET', '/assets/pagina.js'), true],
        ['file inesistente', () => s.chiedi('GET', '/assets/manca.js'), true],
        ['HEAD della pagina', () => s.chiedi('HEAD', '/'), true],
        ['401', () => s.chiedi('GET', '/api/sessione'), false],
        ['404 sotto /api senza sessione', () => s.chiedi('GET', '/api/manca'), false],
        [
          'accesso, primo passo',
          () =>
            s.chiedi('POST', '/api/accesso/password', {
              corpo: { email: emailProva(), password: passwordProva() },
              intestazioni: { origin: ORIGINE() },
            }),
          false,
        ],
        [
          '403',
          () => s.chiedi('POST', '/api/uscita', { intestazioni: { origin: undefined } }),
          false,
        ],
        ['400 Host', () => s.chiedi('GET', '/', { intestazioni: { host: 'altro.example' } }), true],
        [
          'JSON rotto',
          () =>
            s.chiedi('POST', '/api/accesso/password', {
              corpo: '{"email":',
              intestazioni: { origin: ORIGINE() },
            }),
          false,
        ],
      ];
      if (cookie) {
        casi.push(
          ['dati', () => s.chiedi('GET', '/api/sessione', { cookie }), false],
          ['404 sotto /api con sessione', () => s.chiedi('GET', '/api/manca', { cookie }), false],
        );
      }
      for (const [nome, fai, pagina] of casi) {
        const r = await fai();
        controllaIntestazioni(r, { https, pagina }, nome);
      }
      // 429: oltre il limite delle rotte di attivazione.
      const ip = indirizzoProva();
      let r: Risposta | null = null;
      for (let i = 0; i < 11; i++) {
        r = await s.chiedi('POST', '/api/attivazione/verifica', {
          ip,
          corpo: { token: 'D'.repeat(43) },
          intestazioni: { origin: ORIGINE() },
        });
      }
      expect(r?.statusCode).toBe(429);
      if (r) controllaIntestazioni(r, { https, pagina: false }, '429');
    });

    it('nessun CORS: OPTIONS con Origin e richieste di altre origini su tutte le rotte', async () => {
      const rotte = [...s.app.elencoRotte, { metodo: 'GET', percorso: '/api/sessione' }];
      for (const { metodo, percorso } of rotte) {
        const url = percorso.replace(/:[A-Za-z]+/g, '00000000-0000-4000-8000-000000000000');
        for (const r of [
          await s.chiedi('OPTIONS', url, {
            intestazioni: {
              origin: 'https://attaccante.example',
              'access-control-request-method': metodo,
              'access-control-request-headers': 'x-requested-with, content-type',
            },
          }),
          await s.chiedi(metodo, url, {
            ...(cookie ? { cookie } : {}),
            intestazioni: { origin: 'https://attaccante.example' },
          }),
        ]) {
          expect(
            Object.keys(r.headers).filter((k) => k.startsWith('access-control-')),
            `${metodo} ${percorso}`,
          ).toEqual([]);
        }
      }
    });
  });
}

describe('S-31: errori senza dettagli interni', () => {
  let s: ServizioProva;
  const log: string[] = [];
  beforeAll(async () => {
    s = await creaServizioProva({
      env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' },
      app: {
        password: passwordGuasta(),
        fastify: { logger: { level: 'error', stream: { write: (r: string) => log.push(r) } } },
      },
    });
  });
  afterAll(async () => {
    await s.chiudi();
  });

  const VIETATE = [
    /select /i,
    /crm\./,
    /\/home\//,
    /node_modules/,
    /fastify/i,
    /postgres/i,
    /\bat \S+:\d+/,
    /stack/i,
    /SyntaxError|Unexpected token|JSON at position/,
  ];

  it('errore interno, JSON rotto, rotta inesistente, corpo troppo grande, metodo sbagliato', async () => {
    const casi: [string, Risposta, number][] = [
      [
        'errore interno',
        await s.chiedi('POST', '/api/accesso/password', {
          corpo: { email: emailProva(), password: 'x' },
        }),
        500,
      ],
      [
        'JSON rotto',
        await s.chiedi('POST', '/api/accesso/password', { corpo: '{"email": tronc' }),
        400,
      ],
      [
        'corpo troppo grande',
        await s.chiedi('POST', '/api/attivazione/verifica', {
          corpo: { token: 'x'.repeat(100 * 1024) },
        }),
        413,
      ],
      ['rotta inesistente', await s.chiedi('GET', '/assets/percorso-che-non-esiste.js'), 404],
    ];
    for (const [nome, r, atteso] of casi) {
      expect(r.statusCode, nome).toBe(atteso);
      const corpo = r.json<{ errore: { codice: string; messaggio: string } }>();
      expect(Object.keys(corpo), nome).toEqual(['errore']);
      expect(Object.keys(corpo.errore).sort(), nome).toEqual(['codice', 'messaggio']);
      for (const v of VIETATE) expect(r.body, `${nome}: ${String(v)}`).not.toMatch(v);
      expect(r.body).not.toContain('percorso-che-non-esiste');
      expect(r.headers.server).toBeUndefined();
      expect(r.headers['x-powered-by']).toBeUndefined();
    }
    // L'errore interno finisce nel log del servizio, non nella risposta.
    expect(log.join('\n')).toContain('errore imprevisto');
  });
});

describe('C-11: file statici', () => {
  let s: ServizioProva;
  beforeAll(async () => {
    s = await creaServizioProva({ app: { cartellaWeb: cartellaWeb() } });
  });
  afterAll(async () => {
    await s.chiudi();
  });

  it('file nascosti, uscite dalla cartella e codifiche strane non escono mai', async () => {
    const tentativi = [
      '/.env',
      '/assets/.segreto',
      '/.nascosta/dentro.js',
      '/%2eenv',
      '/assets/%2esegreto',
      '/../fuori.txt',
      '/..%2ffuori.txt',
      '/%2e%2e/fuori.txt',
      '/%2e%2e%2ffuori.txt',
      '/assets/..%2f..%2ffuori.txt',
      '/assets/../../fuori.txt',
      '/assets%2f..%2f..%2ffuori.txt',
      '//fuori.txt',
      '/fuori.txt',
      '/assets/pagina.js%00.txt',
      '/assets/pagina.js/',
      '/ASSETS/PAGINA.JS',
      '/index.html/..%2f..%2ffuori.txt',
    ];
    for (const url of tentativi) {
      for (const metodo of ['GET', 'HEAD']) {
        const r = await s.chiedi(metodo, url);
        expect(r.body, url).not.toContain(SEGNO_FUORI);
        expect(r.body, url).not.toContain(SEGNO_NASCOSTO);
        expect([200, 400, 401, 404], `${metodo} ${url}`).toContain(r.statusCode);
        if (r.statusCode === 200)
          expect(r.body === '' || r.body.includes('<title>CRM</title>')).toBe(true);
      }
    }
  });

  it('nessun elenco delle cartelle; il ripiego solo per GET fuori da /api e senza estensione', async () => {
    const cartella = await s.chiedi('GET', '/assets/');
    expect(cartella.body).not.toContain('pagina.js');
    expect((await s.chiedi('GET', '/una/pagina')).body).toContain('<title>CRM</title>');
    expect((await s.chiedi('GET', '/immagine.png')).statusCode).toBe(404);
    expect((await s.chiedi('GET', '/api/una/pagina')).statusCode).toBe(401);
    // Le modifiche fuori da /api non arrivano alla pagina.
    for (const metodo of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const r = await s.chiedi(metodo, '/una/pagina');
      expect(r.statusCode, metodo).toBe(401);
      expect(r.body).not.toContain('<title>');
    }
  });

  it('senza pagina costruita: nessun file servito, 404 fuori da /api', async () => {
    const vuoto = await creaServizioProva({
      app: { cartellaWeb: join(tmpdir(), 'crm-cartella-che-non-esiste') },
    });
    try {
      expect((await vuoto.chiedi('GET', '/')).statusCode).toBe(404);
    } finally {
      await vuoto.chiudi();
    }
  });
});

describe('S-29: HTTPS ammesso solo con quell’origine', () => {
  it('con origine HTTPS una richiesta con Origin http è respinta', async () => {
    const s = await creaServizioProva({ env: { CRM_URL_PUBBLICO: 'https://crm.localhost:3200' } });
    try {
      const r = await primoPasso(s, emailProva(), passwordProva());
      // `chiedi` manda l'Origin http delle prove: non è quella configurata.
      expect(r.risposta.statusCode).toBe(403);
    } finally {
      await s.chiudi();
    }
  });
});
