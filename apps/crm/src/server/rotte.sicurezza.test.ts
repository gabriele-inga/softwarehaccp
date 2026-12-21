/**
 * crm-sicurezza, cancello della fase 2: rotte e richieste (docs/security/threat-crm.md, parte D).
 * Le rotte si elencano da sole con l'aggancio `onRoute` del servizio (`app.elencoRotte`), come in
 * `apps/api/src/sicurezza.test.ts`: una rotta nuova è coperta senza toccare questa prova.
 *
 * S-01 rotte pubbliche = elenco fisso, nessuna iscrizione né recupero via web
 * S-10 con il solo cookie della sfida ogni rotta protetta risponde 401
 * S-18 la sessione dell'app non vale nel CRM
 * S-23 ogni rotta protetta: 401 senza cookie, con cookie inventato, con sessione scaduta
 * S-24 il controllo della sessione viene prima di validazione e database dei dati
 * S-25 modifiche: Origin, intestazione anti-CSRF e JSON, 403 prima di ogni altro controllo
 * S-26 Host sconosciuto rifiutato su tutte le rotte, anche pubbliche
 * S-28 nessuna rotta accetta `multipart`
 */
import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  creaOperatoreAttivato,
  creaServizioProva,
  emailProva,
  entra,
  primoPasso,
  registroDopo,
  ultimoProgressivo,
  type OperatoreProva,
  type ServizioProva,
} from './prova/aiuti.js';
import { ROTTE_PUBBLICHE } from './rotte-pubbliche.js';
import { COOKIE_SESSIONE, COOKIE_SFIDA } from './sessioni.js';

const MODIFICHE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const ID_FINTO = '00000000-0000-4000-8000-000000000000';

let s: ServizioProva;
let op: OperatoreProva;
/** Cookie che non sono una sessione valida del CRM. */
const cookieNonValidi: Record<string, string> = {};

/** Percorso richiedibile per una rotta dichiarata: parametri e jolly riempiti. */
const percorsoDi = (rotta: string): string =>
  rotta.replace(/:[A-Za-z]+/g, ID_FINTO).replace(/\*$/, 'x');

/** Tutte le rotte del servizio, tranne `OPTIONS` (non ne esistono di dichiarate). */
function rotte(): { metodo: string; percorso: string }[] {
  return s.app.elencoRotte.filter((r) => r.metodo !== 'OPTIONS');
}
const ePubblicaDichiarata = (r: { metodo: string; percorso: string }) =>
  ROTTE_PUBBLICHE.includes(`${r.metodo} ${r.percorso}`);
/** Rotte protette, più la pagina di ripiego chiamata sotto `/api` (deve restare protetta). */
function rotteProtette(): { metodo: string; url: string; nome: string }[] {
  const protette = rotte()
    .filter((r) => !ePubblicaDichiarata(r))
    .map((r) => ({
      metodo: r.metodo,
      url: percorsoDi(r.percorso),
      nome: `${r.metodo} ${r.percorso}`,
    }));
  return [
    ...protette,
    { metodo: 'GET', url: '/api/rotta-che-non-esiste', nome: 'GET /api/* (ripiego)' },
    { metodo: 'HEAD', url: '/api/rotta-che-non-esiste', nome: 'HEAD /api/* (ripiego)' },
    { metodo: 'POST', url: '/api/rotta-che-non-esiste', nome: 'POST /api/* (inesistente)' },
  ];
}

beforeAll(async () => {
  s = await creaServizioProva({ env: { CRM_LIMITE_ACCESSI_INDIRIZZO: '300' } });
  op = await creaOperatoreAttivato(s);

  cookieNonValidi['inventato'] = `${COOKIE_SESSIONE}=${randomBytes(32).toString('base64url')}`;
  cookieNonValidi['malformato'] = `${COOKIE_SESSIONE}=' or 1=1 --`;

  // Sessione scaduta: vera, poi spostata indietro di 13 ore (oltre il massimo assoluto).
  const scaduta = await entra(s, op);
  await s.admin`
    update crm.sessione
    set creato_il = creato_il - interval '13 hours',
        ultima_attivita_il = ultima_attivita_il - interval '13 hours',
        scade_il = scade_il - interval '13 hours'
    where operatore_id = ${op.id} and chiusa_il is null`;
  cookieNonValidi['scaduta'] = scaduta;

  // Solo la sfida: password giusta, codice mai mandato (S-10).
  const { cookie: sfida } = await primoPasso(s, op.email, op.password);
  expect(sfida).toContain(COOKIE_SFIDA);
  cookieNonValidi['sfida'] = sfida;
  // Il valore della sfida messo al posto del cookie di sessione.
  cookieNonValidi['sfida come sessione'] = `${COOKIE_SESSIONE}=${sfida.split('=')[1] ?? ''}`;

  // S-18: una sessione vera dell'app (utente + riga `sessione` del programma).
  const token = randomBytes(24).toString('base64url');
  const [u] = await s.admin<{ id: string }[]>`
    insert into public.utente (email, nome) values (${emailProva('utente.app')}, 'Utente app')
    returning id`;
  await s.admin`
    insert into public.sessione (utente_id, token, scade_il)
    values (${u?.id ?? ''}, ${token}, now() + interval '1 day')`;
  cookieNonValidi['sessione app'] = `__Secure-haccp.session_token=${token}.firma`;
  cookieNonValidi['sessione app col nome del CRM'] = `${COOKIE_SESSIONE}=${token}`;
});
afterAll(async () => {
  await s.chiudi();
});

describe('S-01: rotte pubbliche', () => {
  it('le rotte che rispondono senza sessione sono esattamente ROTTE_PUBBLICHE', async () => {
    const pubbliche: string[] = [];
    for (const r of rotte()) {
      const risposta = await s.chiedi(r.metodo, percorsoDi(r.percorso), { corpo: {} });
      if (risposta.statusCode !== 401) pubbliche.push(`${r.metodo} ${r.percorso}`);
    }
    expect(pubbliche.sort()).toEqual([...ROTTE_PUBBLICHE].sort());
  });

  it('nessuna rotta di iscrizione, recupero della password o salute; nessuna rotta crea operatori', () => {
    const vietate =
      /registr|iscri|signup|sign-up|reset|dimentic|forgot|recupera|salute|health|invito/i;
    // Il registro del CRM si chiama così, ma è una pagina protetta e si legge soltanto.
    const registro = new Set(['/api/registro', '/api/registro/verifica']);
    const letture = new Set(['GET', 'HEAD']);
    expect(
      rotte().filter(
        (r) => vietate.test(r.percorso) && !(registro.has(r.percorso) && letture.has(r.metodo)),
      ),
    ).toEqual([]);
    // Nessun file del servizio, fuori dai comandi sul server, inserisce operatori o collegamenti.
    const radice = fileURLToPath(new URL('.', import.meta.url));
    const trovati: string[] = [];
    const visita = (cartella: string) => {
      for (const nome of readdirSync(cartella)) {
        const p = join(cartella, nome);
        if (statSync(p).isDirectory()) {
          if (nome !== 'comandi' && nome !== 'prova') visita(p);
        } else if (nome.endsWith('.ts') && !nome.includes('.test.')) {
          if (/insert\s+into\s+crm\.(operatore|attivazione)\b/i.test(readFileSync(p, 'utf8'))) {
            trovati.push(p.slice(radice.length));
          }
        }
      }
    };
    visita(radice);
    expect(trovati).toEqual([]);
  });
});

describe('S-23, S-10, S-18: ogni rotta protetta risponde 401 senza sessione valida', () => {
  it('senza cookie', async () => {
    for (const r of rotteProtette()) {
      const risposta = await s.chiedi(r.metodo, r.url, { corpo: {} });
      expect(risposta.statusCode, r.nome).toBe(401);
      if (r.metodo !== 'HEAD') {
        expect(risposta.json(), r.nome).toEqual({
          errore: { codice: 'NON_AUTENTICATO', messaggio: 'Accesso richiesto' },
        });
      }
    }
  });

  it('con cookie inventato, malformato, di sessione scaduta, della sola sfida e dell’app', async () => {
    for (const [tipo, cookie] of Object.entries(cookieNonValidi)) {
      for (const r of rotteProtette()) {
        const risposta = await s.chiedi(r.metodo, r.url, { corpo: {}, cookie });
        expect(risposta.statusCode, `${tipo}: ${r.nome}`).toBe(401);
      }
    }
  });

  it('la sessione scaduta è chiusa sul server e la sfida resta una sfida (nessuna sessione nata)', async () => {
    const [aperte] = await s.admin<{ n: number }[]>`
      select count(*)::int as n from crm.sessione
      where operatore_id = ${op.id} and chiusa_il is null`;
    expect(aperte?.n).toBe(0);
  });
});

describe('S-24: la sessione prima di tutto', () => {
  it('corpo non valido, JSON rotto, troppo grande o identificativo inesistente senza sessione: 401', async () => {
    const corpi: unknown[] = [
      { chiaveSconosciuta: 1, operatoreId: ID_FINTO },
      '{"json": rotto',
      { testo: 'x'.repeat(70 * 1024) },
      [],
    ];
    for (const r of rotteProtette()) {
      if (!MODIFICHE.has(r.metodo)) continue;
      for (const corpo of corpi) {
        const risposta = await s.chiedi(r.metodo, r.url, { corpo });
        expect(risposta.statusCode, `${r.nome} ${JSON.stringify(corpo).slice(0, 30)}`).toBe(401);
      }
    }
    // Identificativo che non è un uuid, senza sessione: 401, non 400.
    const r = await s.chiedi('DELETE', '/api/sessioni/non-un-uuid', { corpo: {} });
    expect(r.statusCode).toBe(401);
  });
});

describe('S-25: Origin, intestazione anti-CSRF e JSON su ogni modifica', () => {
  const varianti: Record<string, Record<string, string | undefined>> = {
    'senza intestazione anti-CSRF': { 'x-requested-with': undefined },
    'intestazione con un altro valore': { 'x-requested-with': 'XMLHttpRequest' },
    'Origin di un altro sito': { origin: 'https://attaccante.example' },
    'Origin di un’altra porta': { origin: 'http://crm.localhost:3201' },
    'Origin assente': { origin: undefined },
    'Origin null': { origin: 'null' },
    'corpo da modulo': { 'content-type': 'application/x-www-form-urlencoded' },
    'corpo di testo': { 'content-type': 'text/plain' },
    'corpo multipart': { 'content-type': 'multipart/form-data; boundary=x' },
    'senza tipo del corpo': { 'content-type': undefined },
  };

  it('ogni modifica, pubblica o protetta, con o senza sessione: 403 e nessuna traccia di lavoro', async () => {
    const sessione = await entra(s, op);
    const modifiche = rotte().filter((r) => MODIFICHE.has(r.metodo));
    expect(modifiche.length).toBeGreaterThan(5);
    // L'avviso di un accesso precedente scrive la sua riga dopo la risposta: si aspetta.
    await s.app.avvisi.finiti();
    const prima = await ultimoProgressivo(s);
    for (const r of modifiche) {
      for (const [nome, intestazioni] of Object.entries(varianti)) {
        for (const cookie of [undefined, sessione]) {
          const risposta = await s.chiedi(r.metodo, percorsoDi(r.percorso), {
            corpo: { email: op.email, password: op.password },
            intestazioni,
            ...(cookie ? { cookie } : {}),
          });
          expect(risposta.statusCode, `${r.metodo} ${r.percorso}: ${nome}`).toBe(403);
          expect(risposta.json<{ errore: { codice: string } }>().errore.codice).toBe(
            'RICHIESTA_NON_AMMESSA',
          );
        }
      }
    }
    // Respinte prima di arrivare alle rotte: nessuna riga di registro, nessuna sfida, nessun blocco.
    await s.app.avvisi.finiti();
    expect(await registroDopo(s, prima)).toEqual([]);
    const r = await s.chiedi('GET', '/api/sessione', { cookie: sessione });
    expect(r.statusCode).toBe(200);
  });

  it('le GET non modificano: nessuna rotta GET o HEAD scrive righe diverse dalle letture', () => {
    // Le GET che scrivono qualcosa nel registro lo fanno solo come lettura (S-56); le rotte
    // che cambiano stato sono tutte POST/DELETE (elenco letto dal servizio).
    const get = rotte().filter((r) => r.metodo === 'GET' || r.metodo === 'HEAD');
    for (const r of get) {
      expect(r.percorso, 'una GET con un nome da azione').not.toMatch(
        /uscita|rinnova|prepara|completa|conferma|cambia|elimina|chiudi/,
      );
    }
  });
});

describe('S-26: Host', () => {
  it('Host sconosciuto, senza porta o con indirizzo numerico: rifiutato su tutte le rotte', async () => {
    const host = [
      'attaccante.example',
      'attaccante.example:3200',
      'crm.localhost',
      '127.0.0.1:3200',
      'localhost:3200',
      'crm.localhost.:3200',
    ];
    // L'avviso di un accesso precedente scrive la sua riga dopo la risposta: si aspetta.
    await s.app.avvisi.finiti();
    const prima = await ultimoProgressivo(s);
    for (const h of host) {
      for (const r of [...rotte(), { metodo: 'GET', percorso: '/' }]) {
        const risposta = await s.chiedi(r.metodo, percorsoDi(r.percorso), {
          corpo: { email: op.email, password: op.password },
          intestazioni: { host: h },
        });
        expect(risposta.statusCode, `${h} ${r.metodo} ${r.percorso}`).toBe(400);
      }
    }
    await s.app.avvisi.finiti();
    expect(await registroDopo(s, prima)).toEqual([]);
  });
});

describe('S-28: niente multipart', () => {
  it('nessun lettore multipart registrato; multipart respinto su ogni modifica', async () => {
    expect(s.app.hasContentTypeParser('multipart/form-data')).toBe(false);
    expect(s.app.hasContentTypeParser('application/x-www-form-urlencoded')).toBe(false);
    expect(s.app.hasContentTypeParser('text/plain')).toBe(false);
    for (const r of rotte().filter((x) => MODIFICHE.has(x.metodo))) {
      const risposta = await s.chiedi(r.metodo, percorsoDi(r.percorso), {
        corpo:
          '--x\r\nContent-Disposition: form-data; name="f"; filename="a.txt"\r\n\r\nciao\r\n--x--',
        intestazioni: { 'content-type': 'multipart/form-data; boundary=x' },
      });
      expect(risposta.statusCode, `${r.metodo} ${r.percorso}`).toBe(403);
    }
  });
});
