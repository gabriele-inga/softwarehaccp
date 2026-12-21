// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { it as testi } from '../../i18n/it.js';
import { lavoro } from '../../i18n/lavoro.js';
import {
  apri,
  controlliBassi,
  NON_AUTENTICATO,
  servizioFinto,
  SESSIONE,
} from '../../test/aiuti.js';
import { elenco, riga } from '../../test/aziende.js';
import { ID, NOME, registro, scheda, utilizzo } from '../../test/scheda.js';

const scrivi = (etichetta: string, valore: string) => {
  fireEvent.change(screen.getByLabelText(etichetta), { target: { value: valore } });
};
const premi = (nome: string) => {
  fireEvent.click(screen.getByRole('button', { name: nome }));
};

async function primoPasso() {
  await screen.findByRole('heading', { level: 1, name: testi.accesso.titolo });
  scrivi(testi.accesso.email, 'operatore.uno@esempio.invalid');
  scrivi(testi.accesso.password, 'una frase lunga di prova');
  premi(testi.comune.continua);
  await screen.findByRole('heading', { level: 1, name: testi.accesso.titoloCodice });
}

describe('accesso al CRM', () => {
  it('due passi: email e password, poi il codice; entra e apre la pagina iniziale', async () => {
    let dentro = false;
    const servizio = servizioFinto({
      'POST /api/accesso/password': { stato: 200, corpo: {} },
      'POST /api/accesso/codice': () => {
        dentro = true;
        return { stato: 204 };
      },
      'GET /api/sessione': () => (dentro ? { corpo: SESSIONE } : NON_AUTENTICATO),
    });
    apri('/accedi');
    await primoPasso();

    const [password] = servizio.verso('POST /api/accesso/password');
    expect(password?.corpo).toEqual({
      email: 'operatore.uno@esempio.invalid',
      password: 'una frase lunga di prova',
    });
    // Ogni modifica porta l'intestazione anti-CSRF e un corpo JSON (S-25).
    expect(password?.intestazioni['x-requested-with']).toBe('crm');
    expect(password?.intestazioni['content-type']).toBe('application/json');

    scrivi(testi.codice.etichetta, '123456');
    premi(testi.accesso.entra);
    await screen.findByRole('heading', { level: 1, name: testi.clienti.titolo });
    expect(servizio.verso('POST /api/accesso/codice')[0]?.corpo).toEqual({ codice: '123456' });
    expect(screen.getAllByText('Operatore Uno').length).toBeGreaterThan(0);
  });

  it('il primo passo non dice niente: anche con dati sbagliati si passa al codice', async () => {
    servizioFinto({ 'POST /api/accesso/password': { stato: 200, corpo: {} } });
    apri('/accedi');
    await primoPasso();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('un solo messaggio d’errore, che non dice quale dato è sbagliato né quanti tentativi restano', async () => {
    servizioFinto({
      'POST /api/accesso/password': { stato: 200, corpo: {} },
      'POST /api/accesso/codice': NON_AUTENTICATO,
    });
    apri('/accedi');
    await primoPasso();
    scrivi(testi.codice.etichetta, '000000');
    premi(testi.accesso.entra);

    const avviso = await screen.findByRole('alert');
    expect(avviso.textContent).toBe(`✕${testi.accesso.nonRiuscito}`);
    expect(document.body.textContent).not.toMatch(
      /tentativ[oi] rest|restano|rimast|inesistente|non esiste/i,
    );
    // Si resta sul codice (il campo è stato svuotato) e si può ricominciare.
    expect(screen.getByLabelText<HTMLInputElement>(testi.codice.etichetta).value).toBe('');
    premi(testi.accesso.ricomincia);
    await screen.findByRole('heading', { level: 1, name: testi.accesso.titolo });
    expect(screen.getByLabelText<HTMLInputElement>(testi.accesso.password).value).toBe('');
  });

  it('con il blocco mostra l’ora di sblocco, non i tentativi', async () => {
    servizioFinto({
      'POST /api/accesso/password': {
        stato: 429,
        corpo: { errore: { codice: 'TROPPI_TENTATIVI' } },
        intestazioni: { 'retry-after': '900' },
      },
    });
    apri('/accedi');
    await screen.findByRole('heading', { level: 1, name: testi.accesso.titolo });
    scrivi(testi.accesso.email, 'operatore.uno@esempio.invalid');
    scrivi(testi.accesso.password, 'una frase lunga di prova');
    premi(testi.comune.continua);

    await screen.findByRole('heading', { level: 1, name: testi.accesso.titoloBlocco });
    expect(screen.getByRole('alert').textContent).toMatch(/puoi riprovare alle \d{2}:\d{2}\./);
    expect(document.body.textContent).not.toMatch(/restano|rimast/i);
  });

  it('il blocco può arrivare anche al secondo passo', async () => {
    servizioFinto({
      'POST /api/accesso/password': { stato: 200, corpo: {} },
      'POST /api/accesso/codice': { stato: 429, corpo: { errore: { codice: 'TROPPI_TENTATIVI' } } },
    });
    apri('/accedi');
    await primoPasso();
    scrivi(testi.codice.etichetta, '000000');
    premi(testi.accesso.entra);
    await screen.findByRole('heading', { level: 1, name: testi.accesso.titoloBlocco });
    // Senza `Retry-After` la frase resta senza ora.
    expect(screen.getByRole('alert').textContent).toContain(testi.accesso.blocco);
  });

  it('codice di recupero: manda `codiceRecupero`, senza spazi', async () => {
    const servizio = servizioFinto({
      'POST /api/accesso/password': { stato: 200, corpo: {} },
      'POST /api/accesso/codice': NON_AUTENTICATO,
    });
    apri('/accedi');
    await primoPasso();
    premi(testi.accesso.usaRecupero);
    await screen.findByRole('heading', { level: 1, name: testi.accesso.titoloRecupero });
    scrivi(testi.accesso.codiceRecupero, ' abcd efgh ijkl mnop ');
    premi(testi.accesso.entraConRecupero);
    await waitFor(() => {
      expect(servizio.verso('POST /api/accesso/codice')).toHaveLength(1);
    });
    expect(servizio.verso('POST /api/accesso/codice')[0]?.corpo).toEqual({
      codiceRecupero: 'abcdefghijklmnop',
    });
  });

  it('controlla i campi prima di chiamare il servizio', async () => {
    const servizio = servizioFinto({});
    apri('/accedi');
    await screen.findByRole('heading', { level: 1, name: testi.accesso.titolo });
    premi(testi.comune.continua);
    expect(await screen.findByText(testi.campi.emailNonValida)).toBeTruthy();
    expect(screen.getByText(testi.campi.obbligatorio)).toBeTruthy();
    expect(servizio.chiamate).toHaveLength(0);
  });

  it('dopo una sessione finita dice perché si è di nuovo all’accesso', async () => {
    servizioFinto({});
    apri('/accedi?motivo=scaduta');
    expect(await screen.findByText(testi.accesso.sessioneScaduta)).toBeTruthy();
  });

  it('un motivo inventato nell’indirizzo viene ignorato', async () => {
    servizioFinto({});
    apri('/accedi?motivo=%3Cscript%3E');
    await screen.findByRole('heading', { level: 1, name: testi.accesso.titolo });
    expect(screen.queryByRole('status')).toBeNull();
  });
});

/** Servizio che fa entrare al secondo passo. */
function servizioCheFaEntrare(sessione: object = SESSIONE) {
  let dentro = false;
  return servizioFinto({
    'POST /api/accesso/password': { stato: 200, corpo: {} },
    'POST /api/accesso/codice': () => {
      dentro = true;
      return { stato: 204 };
    },
    'GET /api/sessione': () => (dentro ? { corpo: sessione } : NON_AUTENTICATO),
    'GET /api/sessioni': () => (dentro ? { corpo: { sessioni: [] } } : NON_AUTENTICATO),
  });
}

async function entraConCodice() {
  await primoPasso();
  scrivi(testi.codice.etichetta, '123456');
  premi(testi.accesso.entra);
}

describe('ritorno alla pagina chiesta (P-001)', () => {
  it.each([
    ['/promemoria', 'promemoria', '/promemoria', {}],
    ['/impostazioni', 'impostazioni', '/impostazioni', {}],
    ['/impostazioni?parte=sessioni', 'sessioni', '/impostazioni', { parte: 'sessioni' }],
    ['/impostazioni?parte=etichette', 'etichette', '/impostazioni', { parte: 'etichette' }],
    // Nemmeno i filtri del registro finiscono nell'indirizzo di accesso.
    [`/registro?gruppo=accessi&azienda=${ID}&chi=${ID}`, 'registro', '/registro', {}],
    [`/impostazioni?parte=registro&azienda=${ID}`, 'registro', '/registro', {}],
  ])('da %s si torna lì dopo l’accesso', async (chiesta, da, percorso, ricerca) => {
    servizioCheFaEntrare();
    const { router } = apri(chiesta);
    await screen.findByRole('heading', { level: 1, name: testi.accesso.titolo });
    expect(router.state.location.search).toEqual({ da });
    await entraConCodice();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(percorso);
    });
    expect(router.state.location.search).toEqual(ricerca);
  });

  it.each([
    'https://esempio.invalid',
    '//esempio.invalid',
    '/promemoria',
    'javascript:alert(1)',
    'constructor',
    '__proto__',
    '["promemoria"]',
  ])('un valore fuori dall’elenco (%s) porta alla pagina iniziale', async (valore) => {
    servizioCheFaEntrare();
    const { router } = apri(`/accedi?da=${encodeURIComponent(valore)}`);
    await entraConCodice();
    await screen.findByRole('heading', { level: 1, name: testi.clienti.titolo });
    expect(router.state.location.href).toBe('/');
  });

  it('sessione finita da sola: si torna dov’eri', async () => {
    const servizio = servizioFinto({
      'GET /api/sessione': { corpo: SESSIONE },
      'GET /api/sessioni': NON_AUTENTICATO,
    });
    const { router } = apri('/impostazioni?parte=sessioni');
    await screen.findByText(testi.accesso.sessioneScaduta);
    expect(router.state.location.search).toEqual({ motivo: 'scaduta', da: 'sessioni' });
    expect(servizio.verso('GET /api/sessioni')).toHaveLength(1);
  });

  const FILTRI = {
    vista: 'in_scadenza',
    stato: 'prova',
    piano: 'pro',
    indicatore: 'a_rischio',
    statoCommerciale: 'cliente',
    etichetta: '00000000-0000-4000-8000-0000000000e1',
    ordina: 'nome',
    direzione: 'desc',
    pagina: 2,
  };
  const conFiltri = (inizio: string) =>
    `${inizio}${Object.entries(FILTRI)
      .map(([k, v]) => `${k}=${String(v)}`)
      .join('&')}`;

  it('sessione finita sull’elenco: si rientra con vista, filtri, ordine e pagina, non il testo', async () => {
    let scaduta = false;
    const servizio = servizioCheFaEntrare();
    servizio.imposta('POST /api/aziende/cerca', () =>
      scaduta ? NON_AUTENTICATO : elenco([riga()], { totale: 120 }),
    );
    // Prima si è già dentro.
    servizio.imposta('GET /api/sessione', { corpo: SESSIONE });
    const { router } = apri(conFiltri('/?'));
    await screen.findByText('Trattoria di Prova (esempio)');
    scaduta = true;
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Mario Rossi' } });
    premi(testi.clienti.avviaRicerca);
    await screen.findByText(testi.accesso.sessioneScaduta);
    // La ricerca riparte dalla prima pagina.
    const senzaPagina = Object.fromEntries(
      Object.entries(FILTRI).filter(([campo]) => campo !== 'pagina'),
    );
    expect(router.state.location.search).toEqual({
      motivo: 'scaduta',
      da: 'clienti',
      ...senzaPagina,
    });
    expect(decodeURIComponent(router.state.location.href)).not.toMatch(/mario|rossi/i);
    scaduta = false;
    await entraConCodice();
    await screen.findByText('Trattoria di Prova (esempio)');
    expect(router.state.location.pathname).toBe('/');
    expect(router.state.location.search).toEqual(senzaPagina);
    expect(screen.getByRole<HTMLInputElement>('searchbox').value).toBe('');
  });

  it('senza sessione l’elenco filtrato, pagina compresa, si ritrova dopo l’accesso', async () => {
    const servizio = servizioCheFaEntrare();
    servizio.imposta('POST /api/aziende/cerca', elenco([riga()], { totale: 120 }));
    const { router } = apri(conFiltri('/?cerca=Mario&'));
    await screen.findByRole('heading', { level: 1, name: testi.accesso.titolo });
    expect(router.state.location.search).toEqual({ da: 'clienti', ...FILTRI });
    await entraConCodice();
    await screen.findByText('Trattoria di Prova (esempio)');
    expect(router.state.location.pathname).toBe('/');
    expect(router.state.location.search).toEqual(FILTRI);
  });

  it.each([
    'https://esempio.invalid',
    '//esempio.invalid',
    'javascript:alert(1)',
    '__proto__',
    '["prova"]',
  ])('un valore ostile (%s) in ogni filtro del ritorno viene scartato', async (valore) => {
    servizioCheFaEntrare();
    const parametri = [...Object.keys(FILTRI), 'to', 'cerca']
      .map((k) => `${k}=${encodeURIComponent(valore)}`)
      .join('&');
    const { router } = apri(`/accedi?da=clienti&${parametri}`);
    await entraConCodice();
    await screen.findByRole('heading', { level: 1, name: testi.clienti.titolo });
    expect(router.state.location.href).toBe('/');
  });

  it.each([
    ['?', '/'],
    ['?da=altro&', '/'],
    ['?da=promemoria&', '/promemoria'],
    ['?da=sicurezza&', '/impostazioni?parte=sicurezza'],
  ])('i filtri valgono solo per l’elenco: /accedi%s… porta a %s', async (inizio, attesa) => {
    servizioCheFaEntrare();
    const { router } = apri(conFiltri(`/accedi${inizio}`));
    await entraConCodice();
    await waitFor(() => {
      expect(router.state.location.href).toBe(attesa);
    });
  });

  it('chi esce apposta dall’elenco filtrato non lascia i filtri nell’indirizzo', async () => {
    const servizio = servizioCheFaEntrare();
    servizio.imposta('GET /api/sessione', { corpo: SESSIONE });
    servizio.imposta('POST /api/uscita', { stato: 204 });
    const { router } = apri(conFiltri('/?'));
    await screen.findByRole('heading', { level: 1, name: testi.clienti.titolo });
    fireEvent.click(screen.getAllByRole('button', { name: testi.guscio.esci })[0] as HTMLElement);
    await screen.findByText(testi.accesso.uscito);
    expect(router.state.location.href).toBe('/accedi?motivo=uscita');
  });

  const SCHEDA = `GET /api/aziende/${ID}`;
  const UTILIZZO = `${SCHEDA}/utilizzo?periodo=30`;

  it('sessione finita sulla scheda: si rientra nella stessa, senza altro nell’indirizzo', async () => {
    const servizio = servizioCheFaEntrare();
    servizio.imposta('GET /api/sessione', { corpo: SESSIONE });
    servizio.imposta(SCHEDA, NON_AUTENTICATO);
    servizio.imposta(UTILIZZO, NON_AUTENTICATO);
    const { router } = apri(`/aziende/${ID}?periodo=90&modulo=pulizie`);
    await screen.findByText(testi.accesso.sessioneScaduta);
    expect(router.state.location.search).toEqual({ motivo: 'scaduta', da: 'scheda', azienda: ID });
    servizio.imposta(SCHEDA, scheda());
    servizio.imposta(UTILIZZO, utilizzo());
    await entraConCodice();
    await screen.findByRole('heading', { level: 1, name: NOME });
    expect(router.state.location.href).toBe(`/aziende/${ID}`);
  });

  it('senza sessione la scheda chiesta si apre dopo l’accesso', async () => {
    const servizio = servizioCheFaEntrare();
    servizio.imposta(SCHEDA, scheda());
    servizio.imposta(UTILIZZO, utilizzo());
    const { router } = apri(`/aziende/${ID}`);
    await screen.findByRole('heading', { level: 1, name: testi.accesso.titolo });
    expect(router.state.location.search).toEqual({ da: 'scheda', azienda: ID });
    await entraConCodice();
    await screen.findByRole('heading', { level: 1, name: NOME });
  });

  it.each([
    'https://esempio.invalid',
    '//esempio.invalid',
    'javascript:alert(1)',
    '__proto__',
    '["prova"]',
    '../',
    '%2F..',
    `${ID}/../../registro`,
    `${ID}x`,
    `${ID}${ID}`,
    `["${ID}"]`,
    '',
  ])('da=scheda con un id non valido (%s) porta all’elenco', async (valore) => {
    servizioCheFaEntrare();
    const { router } = apri(`/accedi?da=scheda&azienda=${encodeURIComponent(valore)}`);
    await entraConCodice();
    await screen.findByRole('heading', { level: 1, name: testi.clienti.titolo });
    expect(router.state.location.href).toBe('/');
  });

  it('da=scheda con l’id ripetuto due volte porta all’elenco', async () => {
    servizioCheFaEntrare();
    const { router } = apri(`/accedi?da=scheda&azienda=${ID}&azienda=${ID}`);
    await entraConCodice();
    await screen.findByRole('heading', { level: 1, name: testi.clienti.titolo });
    expect(router.state.location.href).toBe('/');
  });

  it.each([
    ['?', '/'],
    ['?da=clienti&', '/'],
    ['?da=promemoria&', '/promemoria'],
    ['?da=registro&', '/registro'],
  ])('l’id vale solo con da=scheda: /accedi%s… porta a %s', async (inizio, attesa) => {
    const servizio = servizioCheFaEntrare();
    servizio.imposta('GET /api/registro', registro([]));
    const { router } = apri(`/accedi${inizio}azienda=${ID}`);
    await entraConCodice();
    await waitFor(() => {
      expect(router.state.location.href).toBe(attesa);
    });
  });

  it('chi esce apposta dalla scheda non lascia l’id nell’indirizzo', async () => {
    servizioFinto({
      'GET /api/sessione': { corpo: SESSIONE },
      'POST /api/uscita': { stato: 204 },
      [SCHEDA]: scheda(),
      [UTILIZZO]: utilizzo(),
    });
    const { router } = apri(`/aziende/${ID}`);
    await screen.findByRole('heading', { level: 1, name: NOME });
    fireEvent.click(screen.getAllByRole('button', { name: testi.guscio.esci })[0] as HTMLElement);
    await screen.findByText(testi.accesso.uscito);
    expect(router.state.location.href).toBe('/accedi?motivo=uscita');
  });

  it('chi esce apposta non lascia la pagina nell’indirizzo', async () => {
    servizioFinto({
      'GET /api/sessione': { corpo: SESSIONE },
      'POST /api/uscita': { stato: 204 },
    });
    const { router } = apri('/promemoria');
    await screen.findByRole('heading', { level: 1, name: lavoro.promemoria.titolo });
    fireEvent.click(screen.getAllByRole('button', { name: testi.guscio.esci })[0] as HTMLElement);
    await screen.findByText(testi.accesso.uscito);
    expect(router.state.location.search).toEqual({ motivo: 'uscita' });
  });
});

describe('codici di recupero rimasti (P-002)', () => {
  it('entrati con un codice di recupero, la pagina dice quanti ne restano', async () => {
    servizioCheFaEntrare({ ...SESSIONE, codiciRecuperoRimasti: 9 });
    apri('/accedi');
    await primoPasso();
    premi(testi.accesso.usaRecupero);
    scrivi(testi.accesso.codiceRecupero, 'abcd-efgh');
    premi(testi.accesso.entraConRecupero);
    expect(await screen.findByText(testi.guscio.entratoConRecupero(9))).toBeTruthy();
    expect(
      screen.getByRole('link', { name: testi.guscio.vaiAlSecondoFattore }).getAttribute('href'),
    ).toBe('/impostazioni?parte=sicurezza');
  });

  it('entrati con il codice dell’app non compare nessun avviso', async () => {
    servizioCheFaEntrare({ ...SESSIONE, codiciRecuperoRimasti: 9 });
    apri('/accedi');
    await entraConCodice();
    await screen.findByRole('heading', { level: 1, name: testi.clienti.titolo });
    expect(screen.queryByRole('link', { name: testi.guscio.vaiAlSecondoFattore })).toBeNull();
  });
});

describe('telefono (P-004)', () => {
  it('ogni pulsante dei tre passi ha l’altezza minima da telefono', async () => {
    servizioFinto({ 'POST /api/accesso/password': { stato: 200, corpo: {} } });
    apri('/accedi');
    await screen.findByRole('heading', { level: 1, name: testi.accesso.titolo });
    expect(controlliBassi()).toEqual([]);
    await primoPasso();
    expect(controlliBassi()).toEqual([]);
    premi(testi.accesso.usaRecupero);
    await screen.findByRole('heading', { level: 1, name: testi.accesso.titoloRecupero });
    expect(controlliBassi()).toEqual([]);
  });
});
