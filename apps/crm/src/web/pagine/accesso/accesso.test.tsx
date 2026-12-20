// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { it as testi } from '../../i18n/it.js';
import { apri, NON_AUTENTICATO, servizioFinto, SESSIONE } from '../../test/aiuti.js';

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
    await screen.findByRole('heading', { level: 1, name: testi.inArrivo.clientiTitolo });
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
