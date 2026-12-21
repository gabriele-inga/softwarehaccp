// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { it as testi } from '../../i18n/it.js';
import { apri, servizioFinto } from '../../test/aiuti.js';

const TOKEN = 'token-finto-di-prova';
const CHIAVE = 'ESEMPIOFINTOCHIAVE23';
const SECONDO_FATTORE = {
  otpauth: 'otpauth://totp/finto',
  chiave: CHIAVE,
  matrice: [
    [true, false, true],
    [false, true, false],
    [true, true, true],
  ],
};
const CODICI = ['aaaa-bbbb-cccc-dddd', 'eeee-ffff-gggg-hhhh'];
const PASSWORD = 'una frase lunga che ricordo solo io';

const scrivi = (etichetta: string, valore: string) => {
  fireEvent.change(screen.getByLabelText(etichetta), { target: { value: valore } });
};
const premi = (nome: string) => {
  fireEvent.click(screen.getByRole('button', { name: nome }));
};

function apriConToken() {
  window.history.replaceState(null, '', `/attiva#${TOKEN}`);
  return apri('/attiva');
}

describe('attivazione dell’account', () => {
  it('senza token, o con un collegamento rifiutato, dice che non è più valido', async () => {
    const servizio = servizioFinto({});
    apri('/attiva');
    await screen.findByRole('heading', { level: 1, name: testi.attivazione.titoloNonValido });
    expect(servizio.chiamate).toHaveLength(0);
  });

  it('collegamento scaduto o già usato: stesso messaggio', async () => {
    servizioFinto({
      'POST /api/attivazione/verifica': {
        stato: 404,
        corpo: {
          errore: {
            codice: 'COLLEGAMENTO_NON_VALIDO',
            messaggio: 'Collegamento non valido o scaduto',
          },
        },
      },
    });
    apriConToken();
    await screen.findByRole('heading', { level: 1, name: testi.attivazione.titoloNonValido });
    expect(screen.getByRole('alert').textContent).toContain(testi.attivazione.nonValido);
  });

  it('password, QR e codici di recupero; il token sta nel corpo e sparisce dall’indirizzo', async () => {
    const servizio = servizioFinto({
      'POST /api/attivazione/verifica': { corpo: { scopo: 'attivazione', nome: 'Operatore Uno' } },
      'POST /api/attivazione/prepara': { corpo: { secondoFattore: SECONDO_FATTORE } },
      'POST /api/attivazione/completa': { corpo: { codiciRecupero: CODICI } },
    });
    apriConToken();
    await screen.findByRole('heading', { level: 1, name: testi.attivazione.titoloPassword });
    expect(window.location.hash).toBe('');
    expect(servizio.verso('POST /api/attivazione/verifica')[0]?.corpo).toEqual({ token: TOKEN });
    expect(servizio.chiamate.every((c) => !c.percorso.includes(TOKEN))).toBe(true);

    // Passo 1: la password corta non parte, e la misura dice quanto manca.
    scrivi(testi.attivazione.nuovaPassword, 'corta');
    expect(screen.getByText(testi.misuraPassword.mancano(5, 10))).toBeTruthy();
    premi(testi.comune.continua);
    expect(await screen.findByText(testi.campi.passwordCorta(10))).toBeTruthy();
    scrivi(testi.attivazione.nuovaPassword, PASSWORD);
    scrivi(testi.attivazione.ripetiPassword, `${PASSWORD}!`);
    premi(testi.comune.continua);
    expect(await screen.findByText(testi.campi.passwordDiverse)).toBeTruthy();
    expect(servizio.verso('POST /api/attivazione/prepara')).toHaveLength(0);
    scrivi(testi.attivazione.ripetiPassword, PASSWORD);
    premi(testi.comune.continua);

    // Passo 2: QR in SVG; la chiave a mano c'è solo dopo un clic.
    await screen.findByRole('heading', { level: 1, name: testi.attivazione.titoloApp });
    expect(servizio.verso('POST /api/attivazione/prepara')[0]?.corpo).toEqual({
      token: TOKEN,
      password: PASSWORD,
    });
    expect(screen.getByRole('img', { name: testi.qr.etichetta }).tagName.toLowerCase()).toBe('svg');
    expect(document.querySelector('img[src^="data:"]')).toBeNull();
    expect(document.body.textContent).not.toContain('ESEM');
    premi(testi.qr.mostraChiave);
    expect(screen.getByLabelText(testi.qr.chiave).textContent).toBe('ESEM PIOF INTO CHIA VE23');
    scrivi(testi.attivazione.codiceNuovaApp, '123456');
    premi(testi.comune.continua);

    // Passo 3: i codici, e si va avanti solo dopo la spunta.
    await screen.findByRole('heading', { level: 1, name: testi.attivazione.titoloCodici });
    expect(servizio.verso('POST /api/attivazione/completa')[0]?.corpo).toEqual({
      token: TOKEN,
      codice: '123456',
    });
    for (const codice of CODICI) expect(screen.getByText(codice)).toBeTruthy();
    expect(screen.getByRole('button', { name: testi.codiciRecupero.stampa })).toBeTruthy();
    expect(screen.getByRole('button', { name: testi.codiciRecupero.copia })).toBeTruthy();
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: testi.attivazione.vaiAdAccedere })
        .disabled,
    ).toBe(true);
    fireEvent.click(screen.getByLabelText(testi.codiciRecupero.salvati));
    fireEvent.click(screen.getByRole('link', { name: testi.attivazione.vaiAdAccedere }));

    // L'attivazione non apre una sessione: si arriva alla pagina di accesso.
    await screen.findByRole('heading', { level: 1, name: testi.accesso.titolo });
    expect(screen.getByText(testi.accesso.attivazioneFatta)).toBeTruthy();
    expect(servizio.verso('GET /api/sessione')).toHaveLength(0);
  });

  it('codice della nuova app sbagliato: lo dice e resta sul QR', async () => {
    servizioFinto({
      'POST /api/attivazione/verifica': { corpo: { scopo: 'attivazione', nome: 'Operatore Uno' } },
      'POST /api/attivazione/prepara': { corpo: { secondoFattore: SECONDO_FATTORE } },
      'POST /api/attivazione/completa': {
        stato: 403,
        corpo: { errore: { codice: 'CONFERMA_ERRATA', messaggio: 'Conferma non valida' } },
      },
    });
    apriConToken();
    await screen.findByRole('heading', { level: 1, name: testi.attivazione.titoloPassword });
    scrivi(testi.attivazione.nuovaPassword, PASSWORD);
    scrivi(testi.attivazione.ripetiPassword, PASSWORD);
    premi(testi.comune.continua);
    await screen.findByRole('heading', { level: 1, name: testi.attivazione.titoloApp });
    scrivi(testi.attivazione.codiceNuovaApp, '000000');
    premi(testi.comune.continua);
    expect((await screen.findByRole('alert')).textContent).toContain(
      testi.attivazione.codiceNonValido,
    );
    expect(screen.getByRole('img', { name: testi.qr.etichetta })).toBeTruthy();
  });

  it('password azzerata dal server: nuova password confermata con il codice dell’app', async () => {
    const servizio = servizioFinto({
      'POST /api/attivazione/verifica': {
        corpo: { scopo: 'nuova_password', nome: 'Operatore Uno' },
      },
      'POST /api/attivazione/prepara': { corpo: { secondoFattore: null } },
    });
    apriConToken();
    await screen.findByRole('heading', { level: 1, name: testi.attivazione.titoloNuovaPassword });
    // La pagina dice che un codice vale una volta sola.
    expect(screen.getByText(testi.codice.aspettaIlProssimo)).toBeTruthy();
    scrivi(testi.attivazione.nuovaPassword, PASSWORD);
    scrivi(testi.attivazione.ripetiPassword, PASSWORD);
    scrivi(testi.attivazione.codiceAttuale, '654321');
    premi(testi.comune.continua);
    await screen.findByRole('heading', { level: 1, name: testi.attivazione.titoloFatto });
    expect(servizio.verso('POST /api/attivazione/prepara')[0]?.corpo).toEqual({
      token: TOKEN,
      password: PASSWORD,
      codice: '654321',
    });
  });

  it('secondo fattore azzerato dal server: chiede la password di adesso, non una nuova', async () => {
    const servizio = servizioFinto({
      'POST /api/attivazione/verifica': {
        corpo: { scopo: 'nuovo_secondo_fattore', nome: 'Operatore Uno' },
      },
      'POST /api/attivazione/prepara': { corpo: { secondoFattore: SECONDO_FATTORE } },
    });
    apriConToken();
    await screen.findByRole('heading', {
      level: 1,
      name: testi.attivazione.titoloConfermaPassword,
    });
    expect(screen.queryByLabelText(testi.attivazione.ripetiPassword)).toBeNull();
    scrivi(testi.attivazione.passwordAttuale, 'la mia password di adesso');
    premi(testi.comune.continua);
    await screen.findByRole('heading', { level: 1, name: testi.attivazione.titoloApp });
    await waitFor(() => {
      expect(servizio.verso('POST /api/attivazione/prepara')).toHaveLength(1);
    });
  });

  it('password rifiutata dal servizio, poi collegamento annullato: lo dice e si ferma', async () => {
    const servizio = servizioFinto({
      'POST /api/attivazione/verifica': { corpo: { scopo: 'attivazione', nome: 'Operatore Uno' } },
      'POST /api/attivazione/prepara': () => {
        servizio.imposta('POST /api/attivazione/prepara', {
          stato: 404,
          corpo: {
            errore: {
              codice: 'COLLEGAMENTO_NON_VALIDO',
              messaggio: 'Collegamento non valido o scaduto',
            },
          },
        });
        return {
          stato: 400,
          corpo: {
            errore: { codice: 'PASSWORD_NON_ACCETTATA', messaggio: 'Password non accettata' },
          },
        };
      },
    });
    apriConToken();
    await screen.findByRole('heading', { level: 1, name: testi.attivazione.titoloPassword });
    scrivi(testi.attivazione.nuovaPassword, PASSWORD);
    scrivi(testi.attivazione.ripetiPassword, PASSWORD);
    premi(testi.comune.continua);
    expect((await screen.findByRole('alert')).textContent).toContain(
      testi.errori.passwordNonAccettata,
    );
    scrivi(testi.attivazione.nuovaPassword, PASSWORD);
    scrivi(testi.attivazione.ripetiPassword, PASSWORD);
    premi(testi.comune.continua);
    await screen.findByRole('heading', { level: 1, name: testi.attivazione.titoloNonValido });
  });

  it('collegamento nuovo incollato nella stessa scheda: si apre e il token sparisce (P-003)', async () => {
    const NUOVO = 'token-nuovo-di-prova';
    const servizio = servizioFinto({
      'POST /api/attivazione/verifica': ({ corpo }) =>
        (corpo as { token: string }).token === NUOVO
          ? { corpo: { scopo: 'attivazione', nome: 'Operatore Uno' } }
          : { stato: 404, corpo: { errore: { codice: 'COLLEGAMENTO_NON_VALIDO' } } },
      'POST /api/attivazione/prepara': { corpo: { secondoFattore: SECONDO_FATTORE } },
    });
    const { queryClient } = apriConToken();
    await screen.findByRole('heading', { level: 1, name: testi.attivazione.titoloNonValido });

    window.location.hash = `#${NUOVO}`;
    await screen.findByRole('heading', { level: 1, name: testi.attivazione.titoloPassword });
    expect(window.location.href).not.toContain(NUOVO);
    expect(document.body.innerHTML).not.toContain(NUOVO);
    expect(
      JSON.stringify(
        queryClient
          .getQueryCache()
          .getAll()
          .map((q) => q.queryKey),
      ),
    ).not.toContain(NUOVO);
    // Anche i passi dopo usano il collegamento nuovo.
    scrivi(testi.attivazione.nuovaPassword, PASSWORD);
    scrivi(testi.attivazione.ripetiPassword, PASSWORD);
    premi(testi.comune.continua);
    await screen.findByRole('heading', { level: 1, name: testi.attivazione.titoloApp });
    expect(servizio.verso('POST /api/attivazione/prepara')[0]?.corpo).toMatchObject({
      token: NUOVO,
    });
    expect(servizio.chiamate.every((c) => !c.percorso.includes(NUOVO))).toBe(true);
  });

  it('un collegamento nuovo a metà percorso ricomincia da capo, senza i dati di prima (P-003)', async () => {
    const servizio = servizioFinto({
      'POST /api/attivazione/verifica': { corpo: { scopo: 'attivazione', nome: 'Operatore Uno' } },
      'POST /api/attivazione/prepara': { corpo: { secondoFattore: SECONDO_FATTORE } },
    });
    apriConToken();
    await screen.findByRole('heading', { level: 1, name: testi.attivazione.titoloPassword });
    scrivi(testi.attivazione.nuovaPassword, PASSWORD);
    window.location.hash = '#secondo-token';
    await waitFor(() => {
      expect(servizio.verso('POST /api/attivazione/verifica')).toHaveLength(2);
    });
    await screen.findByRole('heading', { level: 1, name: testi.attivazione.titoloPassword });
    expect(screen.getByLabelText<HTMLInputElement>(testi.attivazione.nuovaPassword).value).toBe('');
    expect(window.location.hash).toBe('');
  });
});
