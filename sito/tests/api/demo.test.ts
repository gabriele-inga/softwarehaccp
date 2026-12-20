import { describe, expect, it } from 'vitest';
import { leggiMassimoConferme } from '../../src/server/configurazione.ts';
import type { MessaggioEmail } from '../../src/server/email.ts';
import { creaGestoreDemo, type Dipendenze } from '../../src/server/richiesta-demo.ts';
import { errore, type Codice } from '../../src/server/risposte.ts';

const AMBIENTE: Record<string, string> = {
  SMTP_HOST: 'smtp.esempio.it',
  EMAIL_MITTENTE: 'sito@esempio.it',
  EMAIL_DESTINATARIO: 'demo@esempio.it, vendite@esempio.it',
  EMAIL_CONTATTO: 'info@esempio.it',
  PROXY_FIDATI: '0',
};

const DATI = {
  nome: 'Giulia Prova',
  email: 'giulia@esempio.it',
  telefono: '+39 02 1234567',
  attivita: 'ristorante',
  sedi: 2,
  messaggio: 'Vorrei vedere i controlli.\nGrazie',
  privacy: true,
  nota_interna: '',
  tempo: 8000,
};

type Invia = (m: MessaggioEmail) => Promise<void>;

function prepara(opzioni: { ambiente?: Record<string, string>; invia?: Invia } & Partial<Dipendenze> = {}) {
  const spedite: MessaggioEmail[] = [];
  const log: string[] = [];
  const ambiente = { ...AMBIENTE, ...opzioni.ambiente };
  const gestisci = creaGestoreDemo({
    leggi: (nome) => ambiente[nome],
    creaServizio: () => ({
      async invia(m) {
        await opzioni.invia?.(m);
        spedite.push(m);
        return { rifiutati: 0 };
      },
    }),
    registra: (e) => log.push(e),
    ...(opzioni.adesso && { adesso: opzioni.adesso }),
    ...(opzioni.attesaRichiestaMs && { attesaRichiestaMs: opzioni.attesaRichiestaMs }),
    ...(opzioni.attesaConfermaMs && { attesaConfermaMs: opzioni.attesaConfermaMs }),
  });
  return { gestisci, spedite, log };
}

const URL_API = 'https://www.esempio.it/api/demo';

function richiesta(dati: unknown, intestazioni: Record<string, string> = {}): Request {
  return new Request(URL_API, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://www.esempio.it', host: 'www.esempio.it', ...intestazioni },
    body: typeof dati === 'string' ? dati : JSON.stringify(dati),
  });
}

function modulo(dati: Record<string, unknown>): Request {
  const campi = new URLSearchParams(Object.entries(dati).map(([k, v]) => [k, String(v)]));
  return richiesta(campi.toString(), { 'content-type': 'application/x-www-form-urlencoded', accept: 'text/html' });
}

const IP = '203.0.113.7';
const INVITO = /scrivici|scriverci/gi;

async function attesoErrore(r: Response, stato: number, codice: string) {
  expect(r.status).toBe(stato);
  const corpo = await r.json();
  expect(corpo).toMatchObject({ ok: false, codice, contatto: 'info@esempio.it' });
  expect(corpo.messaggio).toBeTruthy();
  return corpo;
}

describe('invio riuscito', () => {
  it('per un consulente conta le aziende seguite', async () => {
    const { gestisci, spedite } = prepara();
    await gestisci(richiesta({ ...DATI, attivita: 'consulente' }), IP);
    expect(spedite[0]!.testo).toContain('Aziende seguite: 2');
  });

  it('manda l\'email a noi e la conferma a chi scrive', async () => {
    const { gestisci, spedite, log } = prepara();
    const r = await gestisci(richiesta(DATI), IP);
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ ok: true, conferma: true });
    expect(spedite).toHaveLength(2);
    expect(spedite[0]).toMatchObject({ destinatari: ['demo@esempio.it', 'vendite@esempio.it'], rispondiA: DATI.email });
    for (const atteso of ['Giulia Prova', '+39 02 1234567', 'Ristorante o pizzeria', 'Numero di sedi: 2', DATI.messaggio]) {
      expect(spedite[0]!.testo).toContain(atteso);
    }
    expect(spedite[1]!.destinatari).toEqual([DATI.email]);
    expect(log).toEqual(['ricevuta']);
  });

  it('la conferma non contiene ciò che è stato scritto nel modulo', async () => {
    const { gestisci, spedite } = prepara();
    await gestisci(richiesta(DATI), IP);
    const conferma = spedite[1]!.oggetto + spedite[1]!.testo;
    for (const dato of [DATI.nome, DATI.telefono, 'Vorrei vedere']) expect(conferma).not.toContain(dato);
  });

  it('accetta i campi facoltativi vuoti', async () => {
    const { gestisci } = prepara();
    const { telefono: _t, messaggio: _m, ...minimi } = DATI;
    expect((await gestisci(richiesta(minimi), IP)).status).toBe(200);
  });

  it('se fallisce solo la conferma la richiesta risulta ricevuta', async () => {
    const { gestisci, spedite, log } = prepara({
      invia: async (m) => {
        if (m.destinatari[0] === DATI.email) throw Object.assign(new Error('no'), { code: 'EENVELOPE' });
      },
    });
    const r = await gestisci(richiesta(DATI), IP);
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ ok: true, conferma: false });
    expect(spedite).toHaveLength(1);
    expect(log).toEqual(['conferma_fallita EENVELOPE', 'ricevuta']);
  });
});

describe('dati sbagliati', () => {
  it('segnala tutti i campi obbligatori e non spedisce', async () => {
    const { gestisci, spedite } = prepara();
    const corpo = await attesoErrore(await gestisci(richiesta({}), IP), 422, 'dati_non_validi');
    expect(Object.keys(corpo.errori).sort()).toEqual(['attivita', 'email', 'nome', 'privacy', 'sedi']);
    expect(spedite).toHaveLength(0);
  });

  it.each([
    ['nome', 'A'], ['nome', 'x'.repeat(101)], ['nome', 'Anna\r\nBcc: altri@esempio.it'], ['nome', { a: 1 }],
    ['email', 'giulia'], ['email', 'a@b'], ['email', 'a@esempio.it, b@esempio.it'], ['email', 'a@esempio.it\r\nBcc: b@esempio.it'],
    ['email', `${'a'.repeat(250)}@esempio.it`],
    ['telefono', '12'], ['telefono', 'chiamami'], ['telefono', '1234567890123456'],
    ['attivita', 'astronave'], ['attivita', 'toString'],
    ['sedi', 0], ['sedi', 1000], ['sedi', '2,5'], ['sedi', -1],
    ['messaggio', 'x'.repeat(2001)],
    ['privacy', false], ['privacy', 'no'],
  ])('respinge %s = %j', async (campo, valore) => {
    const { gestisci, spedite } = prepara();
    const corpo = await attesoErrore(await gestisci(richiesta({ ...DATI, [campo]: valore }), IP), 422, 'dati_non_validi');
    expect(Object.keys(corpo.errori)).toEqual([campo]);
    expect(spedite).toHaveLength(0);
  });

  it('conta gli a capo del modulo come un carattere solo', async () => {
    const { gestisci } = prepara();
    const messaggio = `${'x'.repeat(999)}\r\n${'x'.repeat(1000)}`;
    expect((await gestisci(richiesta({ ...DATI, messaggio }), IP)).status).toBe(200);
  });

  it('respinge richieste illeggibili, troppo grandi, di altro formato o metodo', async () => {
    const { gestisci } = prepara();
    await attesoErrore(await gestisci(richiesta('{rotto'), IP), 400, 'richiesta_non_valida');
    await attesoErrore(await gestisci(richiesta('[]'), IP), 400, 'richiesta_non_valida');
    await attesoErrore(await gestisci(richiesta({ ...DATI, messaggio: 'x'.repeat(21_000) }), IP), 413, 'richiesta_troppo_grande');
    await attesoErrore(
      await gestisci(richiesta('x', { 'content-type': 'text/plain', accept: 'application/json' }), IP), 415, 'formato_non_ammesso',
    );
    const get = await gestisci(new Request(URL_API, { headers: { accept: 'application/json' } }), IP);
    expect(get.headers.get('allow')).toBe('POST');
    await attesoErrore(get, 405, 'metodo_non_ammesso');
  });
});

describe('senza JavaScript', () => {
  const { tempo: _tempo, ...senzaTempo } = DATI;
  const dati = { ...senzaTempo, privacy: 'si', tempo: '' };

  it('porta alla pagina di richiesta ricevuta', async () => {
    const { gestisci, spedite } = prepara();
    const r = await gestisci(modulo(dati), IP);
    expect(r.status).toBe(303);
    expect(r.headers.get('location')).toBe('/richiesta-ricevuta/');
    expect(spedite).toHaveLength(2);
  });

  it('mostra gli errori in una pagina con il contatto', async () => {
    const { gestisci } = prepara();
    const r = await gestisci(modulo({ ...dati, email: '<script>alert(1)</script>' }), IP);
    expect(r.status).toBe(422);
    const pagina = await r.text();
    expect(pagina).toContain('<strong>Email:</strong>');
    expect(pagina).toContain('mailto:info@esempio.it');
    expect(pagina).not.toContain('<script>');
  });
});

describe('spam', () => {
  it('campo trappola: errore vero, nessuna email', async () => {
    const { gestisci, spedite } = prepara();
    await attesoErrore(await gestisci(richiesta({ ...DATI, nota_interna: 'x' }), IP), 422, 'non_accettata');
    expect(spedite).toHaveLength(0);
  });

  it.each([0, 2999, -5, 'abc'])('tempo %j: troppo veloce', async (tempo) => {
    const { gestisci, spedite } = prepara();
    await attesoErrore(await gestisci(richiesta({ ...DATI, tempo }), IP), 422, 'troppo_veloce');
    expect(spedite).toHaveLength(0);
  });

  it('modulo vuoto inviato subito: mostra i campi da correggere', async () => {
    const { gestisci } = prepara();
    await attesoErrore(await gestisci(richiesta({ tempo: 500 }), IP), 422, 'dati_non_validi');
  });

  it('origine: solo il sito', async () => {
    const { gestisci, spedite } = prepara();
    for (const origin of ['https://altro.it', 'null', 'https://www.esempio.it.altro.it']) {
      await attesoErrore(await gestisci(richiesta(DATI, { origin }), IP), 403, 'origine_non_valida');
    }
    const senza = richiesta(DATI);
    senza.headers.delete('origin');
    await attesoErrore(await gestisci(senza, IP), 403, 'origine_non_valida');
    expect(spedite).toHaveLength(0);
  });

  it('origine: se c\'è un elenco vale solo quello', async () => {
    const { gestisci } = prepara({ ambiente: { ORIGINI_CONSENTITE: 'https://esempio.it/' } });
    expect((await gestisci(richiesta(DATI), IP)).status).toBe(403);
    expect((await gestisci(richiesta(DATI, { origin: 'https://esempio.it' }), IP)).status).toBe(200);
  });

  const conEmail = (n: number) => richiesta({ ...DATI, email: `p${n}@esempio.it` });

  it('limite per indirizzo di rete, che dopo un\'ora si libera', async () => {
    let ora = 1_000_000;
    const { gestisci, spedite } = prepara({ adesso: () => ora });
    for (let n = 0; n < 5; n++) expect((await gestisci(conEmail(n), IP)).status).toBe(200);
    const r = await gestisci(conEmail(5), IP);
    expect(r.headers.get('retry-after')).toBe('3600');
    await attesoErrore(r, 429, 'troppi_invii');
    expect(spedite).toHaveLength(10);
    expect((await gestisci(conEmail(6), '203.0.113.8')).status).toBe(200);
    ora += 3_600_001;
    expect((await gestisci(conEmail(5), IP)).status).toBe(200);
  });

  it('limite per indirizzo email, anche da reti diverse', async () => {
    const { gestisci } = prepara();
    for (let n = 1; n <= 3; n++) expect((await gestisci(richiesta(DATI), `203.0.113.${n}`)).status).toBe(200);
    expect((await gestisci(richiesta({ ...DATI, email: 'GIULIA@esempio.it' }), '203.0.113.9')).status).toBe(429);
  });

  it('il limite regge a richieste contemporanee', async () => {
    const { gestisci } = prepara({ invia: () => new Promise((f) => setTimeout(f, 10)) });
    const stati = await Promise.all(Array.from({ length: 8 }, (_, n) => gestisci(conEmail(n), IP).then((r) => r.status)));
    expect(stati.filter((s) => s === 200)).toHaveLength(5);
    expect(stati.filter((s) => s === 429)).toHaveLength(3);
  });

  it('errori di compilazione non consumano il limite', async () => {
    const { gestisci } = prepara();
    for (let n = 0; n < 10; n++) await gestisci(richiesta({ ...DATI, nome: '' }), IP);
    expect((await gestisci(richiesta(DATI), IP)).status).toBe(200);
  });
});

describe('tetto alle email di conferma', () => {
  const prova = (ambiente?: Record<string, string>) => {
    let ora = 1_000_000;
    let n = 0;
    const p = prepara({ ambiente, adesso: () => ora });
    // Ogni richiesta arriva da una rete e da un'email diverse: gli altri limiti non scattano.
    const chiedi = async () => {
      n++;
      const r = await p.gestisci(richiesta({ ...DATI, email: `p${n}@esempio.it` }), `203.0.113.${n}`);
      expect(r.status).toBe(200);
      return r.json();
    };
    return { ...p, chiedi, avanza: (ms: number) => { ora += ms; } };
  };

  it('30 all\'ora: oltre, la richiesta arriva lo stesso e lo diciamo; dopo un\'ora ripartono', async () => {
    const { chiedi, avanza, spedite, log } = prova();
    for (let i = 0; i < 30; i++) expect((await chiedi()).conferma).toBe(true);
    expect(spedite).toHaveLength(60);

    const oltre = await chiedi();
    expect(oltre).toMatchObject({ ok: true, conferma: false });
    expect(oltre.messaggio).toMatch(/^La richiesta ci è arrivata/);
    expect(spedite).toHaveLength(61);
    expect(spedite.at(-1)!.destinatari).toEqual(['demo@esempio.it', 'vendite@esempio.it']);
    expect(log.slice(-2)).toEqual(['conferma_oltre_il_tetto', 'ricevuta']);

    avanza(3_599_999);
    expect((await chiedi()).conferma).toBe(false);
    avanza(1);
    expect((await chiedi()).conferma).toBe(true);
  });

  it('il tetto si cambia con CONFERME_ORA', async () => {
    const { chiedi } = prova({ CONFERME_ORA: '2' });
    expect([await chiedi(), await chiedi(), await chiedi()].map((r) => r.conferma)).toEqual([true, true, false]);
  });

  it.each(['', '0', '-1', 'molte', '2.5'])('CONFERME_ORA %j vale 30', (valore) => {
    expect(leggiMassimoConferme(() => valore)).toBe(30);
  });

  it('regge a richieste contemporanee', async () => {
    const { chiedi } = prova({ CONFERME_ORA: '3' });
    const esiti = await Promise.all(Array.from({ length: 8 }, chiedi));
    expect(esiti.filter((r) => r.conferma)).toHaveLength(3);
  });

  it('senza JavaScript si arriva comunque alla pagina di richiesta ricevuta', async () => {
    const { gestisci, chiedi, spedite } = prova({ CONFERME_ORA: '1' });
    await chiedi();
    const r = await gestisci(modulo({ ...DATI, privacy: 'si', email: 'altra@esempio.it' }), '203.0.113.200');
    expect(r.headers.get('location')).toBe('/richiesta-ricevuta/');
    expect(spedite).toHaveLength(3);
  });
});

describe('servizio email non disponibile', () => {
  it('invio respinto: errore, contatto e nessuna conferma', async () => {
    const tentate: string[] = [];
    const { gestisci, log } = prepara({
      invia: async (m) => {
        tentate.push(m.destinatari[0]!);
        throw Object.assign(new Error(`connessione rifiutata per ${DATI.email}`), { code: 'ECONNREFUSED' });
      },
    });
    await attesoErrore(await gestisci(richiesta(DATI), IP), 502, 'invio_fallito');
    expect(tentate).toEqual(['demo@esempio.it']);
    expect(log).toEqual(['invio_fallito ECONNREFUSED']);
  });

  it('servizio che non risponde: errore allo scadere del tempo', async () => {
    const { gestisci } = prepara({ invia: () => new Promise(() => {}), attesaRichiestaMs: 20 });
    await attesoErrore(await gestisci(richiesta(DATI), IP), 502, 'invio_fallito');
  });

  it('dopo invii falliti si può riprovare', async () => {
    let rotto = true;
    const { gestisci } = prepara({ invia: async () => { if (rotto) throw new Error('giù'); } });
    for (let n = 0; n < 6; n++) expect((await gestisci(richiesta(DATI), IP)).status).toBe(502);
    rotto = false;
    expect((await gestisci(richiesta(DATI), IP)).status).toBe(200);
  });

  it.each(['SMTP_HOST', 'EMAIL_MITTENTE', 'EMAIL_DESTINATARIO'])('senza %s non dice mai «inviato»', async (nome) => {
    const { gestisci, spedite, log } = prepara({ ambiente: { [nome]: '' } });
    await attesoErrore(await gestisci(richiesta(DATI), IP), 503, 'servizio_non_configurato');
    expect(spedite).toHaveLength(0);
    expect(log).toEqual([`servizio_non_configurato ${nome}`]);
  });

  it('invita a scrivere una volta sola, con e senza JavaScript', async () => {
    const { gestisci } = prepara({ ambiente: { SMTP_HOST: '' } });
    const corpo = await attesoErrore(await gestisci(richiesta(DATI), IP), 503, 'servizio_non_configurato');
    expect(corpo.messaggio).not.toMatch(INVITO);

    const r = await gestisci(modulo({ ...DATI, privacy: 'si' }), IP);
    expect(r.status).toBe(503);
    const pagina = await r.text();
    expect(pagina.match(INVITO)).toHaveLength(1);
    expect(pagina).toContain('mailto:info@esempio.it');
  });

  it('senza contatto mostra il segnaposto', async () => {
    const { gestisci } = prepara({ ambiente: { EMAIL_CONTATTO: '', SMTP_HOST: '' } });
    expect((await (await gestisci(richiesta(DATI), IP)).json()).contatto).toBe('[DA DEFINIRE: email]');
  });
});

// Il contatto lo aggiunge chi mostra l'errore: il messaggio non deve ripetere l'invito.
it.each([
  'richiesta_non_valida', 'origine_non_valida', 'metodo_non_ammesso', 'richiesta_troppo_grande',
  'formato_non_ammesso', 'dati_non_validi', 'non_accettata', 'troppo_veloce', 'troppi_invii',
  'invio_fallito', 'servizio_non_configurato', 'errore_interno',
] satisfies Codice[])('%s: un solo invito a scriverci', async (codice) => {
  expect((await errore(true, codice, 'info@esempio.it').json()).messaggio).not.toMatch(INVITO);
  expect((await errore(false, codice, 'info@esempio.it').text()).match(INVITO)).toHaveLength(1);
});

it('nei log non compaiono dati personali', async () => {
  const { gestisci, log } = prepara({ invia: async () => { throw new Error(`550 ${DATI.email} ${IP}`); } });
  await gestisci(richiesta(DATI), IP);
  await gestisci(richiesta({ ...DATI, sedi: 'x' }), IP);
  await gestisci(richiesta({ ...DATI, nota_interna: DATI.email }), IP);
  const tutto = log.join('\n');
  for (const dato of [DATI.email, DATI.nome, DATI.telefono, IP]) expect(tutto).not.toContain(dato);
});
