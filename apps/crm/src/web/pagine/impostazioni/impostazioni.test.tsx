// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { it as testi } from '../../i18n/it.js';
import {
  apri,
  controlliBassi,
  NON_AUTENTICATO,
  servizioFinto,
  SESSIONE,
} from '../../test/aiuti.js';

const t = testi.impostazioni;
const PASSWORD = 'la mia password di adesso';
const NUOVA = 'una frase nuova e abbastanza lunga';
const CODICI = ['aaaa-bbbb-cccc-dddd', 'eeee-ffff-gggg-hhhh'];
const SESSIONI = {
  sessioni: [
    {
      id: 's-1',
      iniziataIl: '2026-12-20T08:48:00.000Z',
      ultimaAttivitaIl: '2026-12-20T09:12:00.000Z',
      indirizzo: '192.0.2.10',
      browser:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      attuale: true,
    },
    {
      id: 's-2',
      iniziataIl: '2026-12-20T07:15:00.000Z',
      ultimaAttivitaIl: '2026-12-20T09:00:00.000Z',
      indirizzo: '198.51.100.24',
      browser: null,
      attuale: false,
    },
  ],
};

const scrivi = (etichetta: string, valore: string) => {
  fireEvent.change(screen.getByLabelText(etichetta), { target: { value: valore } });
};
const premi = (nome: string) => {
  fireEvent.click(screen.getByRole('button', { name: nome }));
};

describe('impostazioni', () => {
  it('le quattro parti; un valore inventato di `parte` apre «Il mio account»', async () => {
    servizioFinto({ 'GET /api/sessione': { corpo: SESSIONE } });
    apri('/impostazioni?parte=inventata');
    await screen.findByRole('heading', { level: 1, name: t.titolo });
    const parti = within(screen.getByRole('group', { name: t.parti.etichetta }));
    expect(parti.getAllByRole('button').map((b) => b.textContent)).toEqual([
      t.parti.account,
      t.parti.sicurezza,
      t.parti.sessioni,
      t.parti.etichette,
    ]);
    expect(parti.getByRole('button', { name: t.parti.account }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(parti.getByRole('button', { name: t.parti.sicurezza }));
    await parti.findByRole('button', { name: t.parti.sicurezza, pressed: true });
  });

  it('il tema si sceglie senza scrivere niente nel browser', async () => {
    const scrittura = vi.spyOn(Storage.prototype, 'setItem');
    servizioFinto({ 'GET /api/sessione': { corpo: SESSIONE } });
    apri('/impostazioni');
    await screen.findByRole('heading', { level: 2, name: t.account.aspetto });
    premi(t.account.scuro);
    expect(document.documentElement.getAttribute('data-tema')).toBe('scuro');
    premi(t.account.chiaro);
    expect(document.documentElement.getAttribute('data-tema')).toBe('chiaro');
    expect(scrittura).not.toHaveBeenCalled();
  });

  it('sessioni attive: elenco, chiusura di una, uscita da tutti i dispositivi', async () => {
    const servizio = servizioFinto({
      'GET /api/sessione': { corpo: SESSIONE },
      'GET /api/sessioni': { corpo: SESSIONI },
      'DELETE /api/sessioni/s-2': { stato: 204 },
      'POST /api/uscita-ovunque': { stato: 204 },
    });
    apri('/impostazioni?parte=sessioni');
    const elenco = await screen.findByRole('list', { name: t.sessioni.elenco });
    const righe = within(elenco).getAllByRole('listitem');
    expect(righe).toHaveLength(2);
    expect(within(righe[0] as HTMLElement).getByText(t.sessioni.questa)).toBeTruthy();
    // Dal User-Agent grezzo del servizio una descrizione corta.
    expect(within(righe[0] as HTMLElement).getByText('Chrome su Windows')).toBeTruthy();
    // La sessione in uso non ha «Chiudi»: si chiude con Esci.
    expect(within(righe[0] as HTMLElement).queryByRole('button')).toBeNull();
    expect(within(righe[1] as HTMLElement).getByText(t.sessioni.browserSconosciuto)).toBeTruthy();
    // Ora di Roma: le 08:48 UTC di dicembre sono le 09:48.
    expect(within(righe[0] as HTMLElement).getByText('20/12/2026, 09:48')).toBeTruthy();

    fireEvent.click(
      within(righe[1] as HTMLElement).getByRole('button', { name: t.sessioni.chiudi }),
    );
    await waitFor(() => {
      expect(servizio.verso('DELETE /api/sessioni/s-2')).toHaveLength(1);
    });

    premi(t.sessioni.esciDaTutti);
    const finestra = await screen.findByRole('dialog', { name: t.sessioni.titoloEsciDaTutti });
    fireEvent.click(within(finestra).getByRole('button', { name: t.sessioni.confermaEsciDaTutti }));
    expect(await screen.findByText(testi.accesso.uscitoOvunque)).toBeTruthy();
    expect(servizio.verso('POST /api/uscita-ovunque')).toHaveLength(1);
  });

  it('cambio password: controlli sui campi, poi password di adesso, nuova e codice', async () => {
    const servizio = servizioFinto({
      'GET /api/sessione': { corpo: SESSIONE },
      'POST /api/profilo/password': { stato: 204 },
    });
    apri('/impostazioni?parte=sicurezza');
    await screen.findByRole('heading', { level: 2, name: t.password.titolo });
    // Tra due azioni col codice si aspetta il codice successivo: la pagina lo dice.
    expect(screen.getAllByText(new RegExp(testi.codice.aspettaIlProssimo)).length).toBeGreaterThan(
      0,
    );

    premi(t.password.invia);
    expect(await screen.findByText(testi.campi.passwordCorta(15))).toBeTruthy();
    expect(screen.getByText(testi.campi.codiceSeiCifre)).toBeTruthy();
    expect(servizio.verso('POST /api/profilo/password')).toHaveLength(0);

    scrivi(t.password.attuale, PASSWORD);
    scrivi(t.password.nuova, PASSWORD);
    scrivi(t.password.ripeti, PASSWORD);
    scrivi(t.password.codice, '123456');
    premi(t.password.invia);
    expect(await screen.findByText(testi.campi.passwordUgualeAllaVecchia)).toBeTruthy();

    scrivi(t.password.nuova, NUOVA);
    scrivi(t.password.ripeti, NUOVA);
    premi(t.password.invia);
    expect(await screen.findByText(t.password.fatto)).toBeTruthy();
    expect(servizio.verso('POST /api/profilo/password')[0]?.corpo).toEqual({
      passwordAttuale: PASSWORD,
      passwordNuova: NUOVA,
      codice: '123456',
    });
    // Le password non restano nei campi.
    expect(screen.getByLabelText<HTMLInputElement>(t.password.attuale).value).toBe('');
    expect(screen.getByLabelText<HTMLInputElement>(t.password.nuova).value).toBe('');
  });

  it('conferma sbagliata: una frase sola, che non dice se era la password o il codice', async () => {
    servizioFinto({
      'GET /api/sessione': { corpo: SESSIONE },
      'POST /api/profilo/password': {
        stato: 403,
        corpo: { errore: { codice: 'CONFERMA_ERRATA', messaggio: 'Conferma non valida' } },
      },
    });
    apri('/impostazioni?parte=sicurezza');
    await screen.findByRole('heading', { level: 2, name: t.password.titolo });
    scrivi(t.password.attuale, PASSWORD);
    scrivi(t.password.nuova, NUOVA);
    scrivi(t.password.ripeti, NUOVA);
    scrivi(t.password.codice, '123456');
    premi(t.password.invia);
    const avviso = await screen.findByRole('alert');
    expect(avviso.textContent).toContain(testi.errori.confermaErrata);
    // Mai quanti tentativi restano. (I codici di recupero rimasti invece si vedono: P-002.)
    expect(avviso.textContent).not.toMatch(/resta|rimast/i);
    expect(document.body.textContent).not.toMatch(/tentativ/i);
  });

  it('nuovi codici di recupero: conferma, codici con Copia e Stampa, spunta prima di chiudere', async () => {
    const copia = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: copia },
      configurable: true,
    });
    const stampa = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const servizio = servizioFinto({
      'GET /api/sessione': { corpo: SESSIONE },
      'POST /api/profilo/codici-recupero': { corpo: { codiciRecupero: CODICI } },
    });
    apri('/impostazioni?parte=sicurezza');
    await screen.findByRole('heading', { level: 2, name: t.codici.titolo });
    premi(t.codici.apri);
    // Anche il cambio password ha un campo per il codice: qui si scrive nel modulo dei codici.
    const modulo = within(
      screen.getByRole('heading', { level: 3, name: t.codici.titoloConferma })
        .parentElement as HTMLElement,
    );
    fireEvent.change(modulo.getByLabelText(t.codici.passwordAttuale), {
      target: { value: PASSWORD },
    });
    fireEvent.change(modulo.getByLabelText(t.codici.codice), { target: { value: '123456' } });
    premi(t.codici.invia);

    expect(await screen.findByText(CODICI[0] as string)).toBeTruthy();
    expect(servizio.verso('POST /api/profilo/codici-recupero')[0]?.corpo).toEqual({
      passwordAttuale: PASSWORD,
      codice: '123456',
    });
    premi(testi.codiciRecupero.copia);
    await waitFor(() => {
      expect(copia).toHaveBeenCalledWith(CODICI.join('\n'));
    });
    premi(testi.codiciRecupero.stampa);
    expect(stampa).toHaveBeenCalledTimes(1);

    const fine = screen.getByRole<HTMLButtonElement>('button', { name: t.codici.hoFinito });
    expect(fine.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(testi.codiciRecupero.salvati));
    expect(fine.disabled).toBe(false);
    fireEvent.click(fine);
    // Chiusa la parte, i codici non sono più in pagina.
    expect(screen.queryByText(CODICI[0] as string)).toBeNull();
  });

  it('rifare il secondo fattore: conferma, QR senza chiave a mano, codice nuovo, codici nuovi', async () => {
    const servizio = servizioFinto({
      'GET /api/sessione': { corpo: SESSIONE },
      'POST /api/profilo/secondo-fattore/prepara': {
        corpo: { otpauth: 'otpauth://totp/finto', chiave: 'CHIAVEFINTA234567', matrice: [[true]] },
      },
      'POST /api/profilo/secondo-fattore/conferma': { corpo: { codiciRecupero: CODICI } },
    });
    apri('/impostazioni?parte=sicurezza');
    await screen.findByRole('heading', { level: 2, name: t.secondoFattore.titolo });
    premi(t.secondoFattore.apri);
    // Si può confermare con un codice di recupero al posto del codice della vecchia app.
    premi(t.secondoFattore.usaRecupero);
    scrivi(t.secondoFattore.passwordAttuale, PASSWORD);
    scrivi(t.secondoFattore.codiceRecupero, 'aaaa bbbb');
    premi(testi.comune.continua);

    expect(await screen.findByRole('img', { name: testi.qr.etichetta })).toBeTruthy();
    expect(servizio.verso('POST /api/profilo/secondo-fattore/prepara')[0]?.corpo).toEqual({
      passwordAttuale: PASSWORD,
      codiceRecupero: 'aaaabbbb',
    });
    // Fuori dall'attivazione la chiave da scrivere a mano non c'è, nemmeno dietro un clic.
    expect(screen.queryByRole('button', { name: testi.qr.mostraChiave })).toBeNull();
    expect(document.body.textContent).not.toContain('CHIA');

    scrivi(t.secondoFattore.codiceNuovo, '654321');
    premi(t.secondoFattore.conferma);
    expect(await screen.findByText(CODICI[1] as string)).toBeTruthy();
    expect(servizio.verso('POST /api/profilo/secondo-fattore/conferma')[0]?.corpo).toEqual({
      codice: '654321',
    });
  });

  it('alla quinta conferma sbagliata il servizio chiude la sessione: si torna all’accesso', async () => {
    const servizio = servizioFinto({
      'GET /api/sessione': { corpo: SESSIONE },
      'POST /api/profilo/codici-recupero': () => {
        // Il servizio chiude la sessione e toglie il cookie: la lettura dopo risponde 401.
        servizio.imposta('GET /api/sessione', NON_AUTENTICATO);
        return {
          stato: 403,
          corpo: { errore: { codice: 'CONFERMA_ERRATA', messaggio: 'Conferma non valida' } },
        };
      },
    });
    apri('/impostazioni?parte=sicurezza');
    await screen.findByRole('heading', { level: 2, name: t.codici.titolo });
    premi(t.codici.apri);
    const modulo = within(
      screen.getByRole('heading', { level: 3, name: t.codici.titoloConferma })
        .parentElement as HTMLElement,
    );
    fireEvent.change(modulo.getByLabelText(t.codici.passwordAttuale), {
      target: { value: PASSWORD },
    });
    fireEvent.change(modulo.getByLabelText(t.codici.codice), { target: { value: '123456' } });
    premi(t.codici.invia);
    expect(await screen.findByText(testi.accesso.sessioneScaduta)).toBeTruthy();
  });

  it('nuovo QR scaduto prima della conferma: lo dice e fa ricominciare dalla conferma', async () => {
    servizioFinto({
      'GET /api/sessione': { corpo: SESSIONE },
      'POST /api/profilo/secondo-fattore/prepara': {
        corpo: { otpauth: 'otpauth://totp/finto', chiave: 'CHIAVEFINTA234567', matrice: [[true]] },
      },
      'POST /api/profilo/secondo-fattore/conferma': {
        stato: 409,
        corpo: {
          errore: {
            codice: 'NIENTE_DA_CONFERMARE',
            messaggio: 'Nessun secondo fattore da confermare',
          },
        },
      },
    });
    apri('/impostazioni?parte=sicurezza');
    await screen.findByRole('heading', { level: 2, name: t.secondoFattore.titolo });
    premi(t.secondoFattore.apri);
    const modulo = within(
      screen.getByRole('heading', { level: 3, name: t.secondoFattore.titoloConferma })
        .parentElement as HTMLElement,
    );
    fireEvent.change(modulo.getByLabelText(t.secondoFattore.passwordAttuale), {
      target: { value: PASSWORD },
    });
    fireEvent.change(modulo.getByLabelText(t.secondoFattore.codiceOppureRecupero), {
      target: { value: '123456' },
    });
    premi(testi.comune.continua);
    await screen.findByRole('img', { name: testi.qr.etichetta });
    scrivi(t.secondoFattore.codiceNuovo, '654321');
    premi(t.secondoFattore.conferma);
    expect((await screen.findByRole('alert')).textContent).toContain(t.secondoFattore.qrScaduto);
    expect(screen.queryByRole('img', { name: testi.qr.etichetta })).toBeNull();
    expect(
      screen.getByRole('heading', { level: 3, name: t.secondoFattore.titoloConferma }),
    ).toBeTruthy();
  });

  /** Compila e manda il modulo «Crea nuovi codici». */
  async function creaNuoviCodici() {
    premi(t.codici.apri);
    const modulo = within(
      screen.getByRole('heading', { level: 3, name: t.codici.titoloConferma })
        .parentElement as HTMLElement,
    );
    fireEvent.change(modulo.getByLabelText(t.codici.passwordAttuale), {
      target: { value: PASSWORD },
    });
    fireEvent.change(modulo.getByLabelText(t.codici.codice), { target: { value: '123456' } });
    premi(t.codici.invia);
    await screen.findByText(CODICI[0] as string);
  }

  it('rifatti i codici, sessioni e numero dei codici rimasti si rileggono (P-005, P-002)', async () => {
    const servizio = servizioFinto({
      'GET /api/sessione': { corpo: { ...SESSIONE, codiciRecuperoRimasti: 1 } },
      'GET /api/sessioni': { corpo: SESSIONI },
      'POST /api/profilo/codici-recupero': () => {
        // Come il servizio: chiude le altre sessioni e i codici tornano dieci.
        servizio.imposta('GET /api/sessioni', { corpo: { sessioni: [SESSIONI.sessioni[0]] } });
        servizio.imposta('GET /api/sessione', { corpo: SESSIONE });
        return { corpo: { codiciRecupero: CODICI } };
      },
    });
    apri('/impostazioni?parte=sessioni');
    const elenco = () => screen.findByRole('list', { name: t.sessioni.elenco });
    expect(within(await elenco()).getAllByRole('listitem')).toHaveLength(2);
    premi(t.parti.sicurezza);
    expect(await screen.findByText(t.codici.pochi(1))).toBeTruthy();
    await creaNuoviCodici();
    fireEvent.click(screen.getByLabelText(testi.codiciRecupero.salvati));
    premi(t.codici.hoFinito);
    expect(await screen.findByText(t.codici.rimasti(10))).toBeTruthy();
    premi(t.parti.sessioni);
    await elenco();
    await waitFor(() => {
      expect(
        within(screen.getByRole('list', { name: t.sessioni.elenco })).getAllByRole('listitem'),
      ).toHaveLength(1);
    });
  });

  it('i pulsanti hanno l’altezza minima da telefono, anche nella conferma (P-004)', async () => {
    servizioFinto({ 'GET /api/sessione': { corpo: SESSIONE } });
    apri('/impostazioni?parte=sicurezza');
    await screen.findByRole('heading', { level: 2, name: t.secondoFattore.titolo });
    premi(t.secondoFattore.apri);
    expect(
      screen
        .getByRole('button', { name: t.secondoFattore.usaRecupero })
        .classList.contains('min-h-tocco'),
    ).toBe(true);
    expect(controlliBassi()).toEqual([]);
  });
});
