/**
 * crm-sicurezza, S-18: una sessione del CRM non vale nel programma e una del programma non vale nel
 * CRM. Servizi veri e sessioni vere: ognuna si prova prima e dopo dove deve valere, con la stessa
 * chiamata, così un rifiuto non può dipendere da una sessione già chiusa o da una richiesta sbagliata.
 */
import { randomUUID } from 'node:crypto';
import { request, type IncomingHttpHeaders } from 'node:http';
import { PORTA_API, URL_WEB } from '../../ambiente.js';
import { entra } from '../aiuti.js';
import { PORTA_CRM, URL_CRM } from '../ambiente.js';
import { expect, test } from '../fixture.js';

const COOKIE_CRM = '__Host-crm_sessione';
const COOKIE_APP = '__Secure-haccp.session_token';

interface Servizio {
  porta: number;
  origine: string;
  /** Valore dell'intestazione `x-requested-with`: ogni servizio accetta solo il suo. */
  antiCsrf: string;
}
const CRM: Servizio = { porta: PORTA_CRM, origine: URL_CRM, antiCsrf: 'crm' };
const PROGRAMMA: Servizio = { porta: PORTA_API, origine: URL_WEB, antiCsrf: 'haccp' };

interface Prova {
  metodo: 'GET' | 'POST';
  percorso: string;
  /** Stato con la sessione giusta. */
  dentro: number;
}
/** Letture e modifiche, anche dove un corpo o un'azienda sbagliati darebbero un altro errore. */
const NEL_CRM: Prova[] = [
  { metodo: 'GET', percorso: '/api/sessione', dentro: 200 },
  { metodo: 'GET', percorso: '/api/etichette', dentro: 200 },
  { metodo: 'POST', percorso: '/api/aziende/cerca', dentro: 200 },
];
const NEL_PROGRAMMA: Prova[] = [
  { metodo: 'GET', percorso: '/api/v1/me', dentro: 200 },
  { metodo: 'POST', percorso: '/api/v1/me/giro-iniziale', dentro: 204 },
  // Azienda che non esiste: chi è entrato riceve 404, chi non lo è 401.
  { metodo: 'GET', percorso: `/api/v1/t/${randomUUID()}/contesto`, dentro: 404 },
];

interface Risposta {
  stato: number;
  intestazioni: IncomingHttpHeaders;
  corpo: unknown;
}

/** Diretta al servizio: un browser non lascia scegliere i cookie da mandare. */
function chiedi(
  s: Servizio,
  { metodo, percorso }: Pick<Prova, 'metodo' | 'percorso'>,
  o: { browser: string; cookie?: string; corpo?: unknown },
): Promise<Risposta> {
  return new Promise((risolvi, rifiuta) => {
    const req = request(
      {
        host: '127.0.0.1',
        port: s.porta,
        agent: false,
        method: metodo,
        path: percorso,
        headers: {
          host: new URL(s.origine).host,
          origin: s.origine,
          'user-agent': o.browser,
          'x-requested-with': s.antiCsrf,
          ...(metodo === 'POST' ? { 'content-type': 'application/json' } : {}),
          ...(o.cookie ? { cookie: o.cookie } : {}),
        },
      },
      (res) => {
        let testo = '';
        res.setEncoding('utf8');
        res.on('data', (p: string) => (testo += p));
        res.on('error', rifiuta);
        res.on('end', () => {
          risolvi({
            stato: res.statusCode ?? 0,
            intestazioni: res.headers,
            corpo: testo ? (JSON.parse(testo) as unknown) : null,
          });
        });
      },
    );
    req.on('error', rifiuta);
    req.end(metodo === 'POST' ? JSON.stringify(o.corpo ?? {}) : undefined);
  });
}

test('S-18: la sessione del CRM non vale nel programma, quella del programma non vale nel CRM', async ({
  page,
  operatori,
  operatoreDiProcesso: operatore,
}) => {
  await entra(page, operatori, operatore, '/impostazioni');
  // La sessione del CRM vale solo con il browser in cui è nata (S-19): le chiamate usano il suo.
  const browser = await page.evaluate(() => navigator.userAgent);
  const delCrm = (await page.context().cookies()).find((c) => c.name === COOKIE_CRM)?.value ?? '';
  expect(delCrm.length, 'cookie del CRM').toBeGreaterThan(0);

  const email = `s18.${randomUUID().slice(0, 8)}@example.test`;
  const registrazione = await chiedi(
    PROGRAMMA,
    { metodo: 'POST', percorso: '/api/v1/auth/registrazione' },
    { browser, corpo: { email, password: `prova ${randomUUID()}`, nome: 'Anna' } },
  );
  expect(registrazione.stato, 'registrazione nel programma').toBe(201);
  const dellApp =
    (registrazione.intestazioni['set-cookie'] ?? [])
      .find((c) => c.startsWith(`${COOKIE_APP}=`))
      ?.slice(COOKIE_APP.length + 1)
      .split(';')[0] ?? '';
  // Il valore è `identificativo.firma`.
  const [identificativo = '', firma = ''] = dellApp.split('.');
  expect(Math.min(identificativo.length, firma.length), 'cookie dell’app').toBeGreaterThan(0);

  const ognunaValeACasaSua = async (quando: string): Promise<void> => {
    for (const p of NEL_CRM) {
      const r = await chiedi(CRM, p, { browser, cookie: `${COOKIE_CRM}=${delCrm}` });
      expect(r.stato, `${quando}, CRM: ${p.percorso}`).toBe(p.dentro);
      if (p.percorso === '/api/sessione') {
        expect(r.corpo).toMatchObject({ operatore: { id: operatore.id } });
      }
    }
    for (const p of NEL_PROGRAMMA) {
      const r = await chiedi(PROGRAMMA, p, { browser, cookie: `${COOKIE_APP}=${dellApp}` });
      expect(r.stato, `${quando}, programma: ${p.percorso}`).toBe(p.dentro);
      if (p.percorso === '/api/v1/me') expect(r.corpo).toMatchObject({ utente: { email } });
    }
  };
  const respinte = async (s: Servizio, prove: Prova[], cookie: Record<string, string>) => {
    for (const [quale, valore] of Object.entries(cookie)) {
      for (const p of prove) {
        const r = await chiedi(s, p, { browser, cookie: valore });
        expect(r.stato, `${quale}: ${p.percorso}`).toBe(401);
        expect(r.corpo, quale).toMatchObject({ errore: { codice: 'NON_AUTENTICATO' } });
        expect(r.intestazioni['set-cookie'], `${quale}: nessuna sessione nuova`).toBeUndefined();
      }
    }
  };

  await ognunaValeACasaSua('prima');
  await respinte(PROGRAMMA, NEL_PROGRAMMA, {
    'cookie del CRM': `${COOKIE_CRM}=${delCrm}`,
    'cookie del CRM col nome dell’app': `${COOKIE_APP}=${delCrm}`,
    'cookie del CRM con la firma dell’app': `${COOKIE_APP}=${delCrm}.${firma}`,
  });
  await respinte(CRM, NEL_CRM, {
    'cookie dell’app': `${COOKIE_APP}=${dellApp}`,
    'cookie dell’app col nome del CRM': `${COOKIE_CRM}=${dellApp}`,
    'identificativo dell’app col nome del CRM': `${COOKIE_CRM}=${identificativo}`,
  });
  await ognunaValeACasaSua('dopo');
});
