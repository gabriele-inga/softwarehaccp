// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { it as testi } from '../i18n/it.js';
import { apri, NON_AUTENTICATO, servizioFinto, SESSIONE } from '../test/aiuti.js';

const conScadenze = (inattivitaTraSecondi: number, assolutaTraSecondi: number) => ({
  corpo: { ...SESSIONE, scadenze: { inattivitaTraSecondi, assolutaTraSecondi } },
});

describe('guscio e sessione', () => {
  it('senza sessione ogni pagina porta all’accesso', async () => {
    servizioFinto({ 'GET /api/sessione': NON_AUTENTICATO });
    const { router } = apri('/impostazioni');
    await screen.findByRole('heading', { level: 1, name: testi.accesso.titolo });
    expect(router.state.location.pathname).toBe('/accedi');
    // Chi non era entrato non legge «sessione scaduta».
    await new Promise((fatto) => setTimeout(fatto, 50));
    expect(router.state.location.search).toEqual({ da: 'impostazioni' });
    expect(screen.queryByText(testi.accesso.sessioneScaduta)).toBeNull();
  });

  it('con la sessione mostra menu, nome dell’operatore e pagina', async () => {
    servizioFinto({ 'GET /api/sessione': { corpo: SESSIONE } });
    apri('/');
    await screen.findByRole('heading', { level: 1, name: testi.clienti.titolo });
    const menu = within(screen.getByTestId('barra-laterale'));
    for (const voce of [
      testi.guscio.clienti,
      testi.guscio.promemoria,
      testi.guscio.impostazioni,
      testi.guscio.registro,
    ]) {
      expect(menu.getByRole('link', { name: voce })).toBeTruthy();
    }
    expect(
      within(screen.getByTestId('barra-inferiore'))
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual([
      testi.guscio.clienti,
      testi.guscio.promemoria,
      testi.guscio.registro,
      testi.guscio.impostazioni,
    ]);
    expect(screen.getAllByText('Operatore Uno').length).toBeGreaterThan(0);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Esci chiama il servizio e torna all’accesso', async () => {
    const servizio = servizioFinto({
      'GET /api/sessione': { corpo: SESSIONE },
      'POST /api/uscita': { stato: 204 },
    });
    apri('/');
    await screen.findByRole('heading', { level: 1, name: testi.clienti.titolo });
    fireEvent.click(screen.getAllByRole('button', { name: testi.guscio.esci })[0] as HTMLElement);
    expect(await screen.findByText(testi.accesso.uscito)).toBeTruthy();
    const [uscita] = servizio.verso('POST /api/uscita');
    expect(uscita?.intestazioni['x-requested-with']).toBe('crm');
    expect(uscita?.corpo).toEqual({});
  });

  it('un 401 a sessione aperta (sessione scaduta) riporta all’accesso e lo dice', async () => {
    const servizio = servizioFinto({
      'GET /api/sessione': { corpo: SESSIONE },
      'GET /api/sessioni': NON_AUTENTICATO,
    });
    apri('/impostazioni?parte=sessioni');
    expect(await screen.findByText(testi.accesso.sessioneScaduta)).toBeTruthy();
    expect(servizio.verso('GET /api/sessioni').length).toBeGreaterThan(0);
  });

  it('avvisa due minuti prima della chiusura per inattività; «Resta dentro» la rinnova', async () => {
    const servizio = servizioFinto({
      'GET /api/sessione': conScadenze(90, 40_000),
      'POST /api/sessione/rinnova': () => {
        servizio.imposta('GET /api/sessione', conScadenze(1800, 40_000));
        return { stato: 204 };
      },
    });
    apri('/');
    const finestra = await screen.findByRole('dialog', { name: testi.sessione.titoloAvviso });
    expect(within(finestra).getByRole('alert').textContent).toMatch(/si chiude tra 2 minuti/);
    fireEvent.click(within(finestra).getByRole('button', { name: testi.sessione.restaDentro }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    const rinnovi = servizio.verso('POST /api/sessione/rinnova');
    expect(rinnovi).toHaveLength(1);
    // Il servizio vuole un corpo JSON vuoto e l'intestazione anti-CSRF.
    expect(rinnovi[0]?.corpo).toEqual({});
    expect(rinnovi[0]?.intestazioni).toMatchObject({ 'x-requested-with': 'crm' });
  });

  it('vicino al limite delle 12 ore avvisa soltanto: non si può restare dentro', async () => {
    servizioFinto({ 'GET /api/sessione': conScadenze(1800, 45) });
    apri('/');
    const finestra = await screen.findByRole('dialog', { name: testi.sessione.titoloAvviso });
    expect(within(finestra).getByRole('alert').textContent).toMatch(/quasi 12 ore/);
    expect(within(finestra).queryByRole('button', { name: testi.sessione.restaDentro })).toBeNull();
    fireEvent.click(within(finestra).getByRole('button', { name: testi.sessione.hoCapito }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('dice se l’email di avviso dell’accesso non è partita', async () => {
    servizioFinto({ 'GET /api/sessione': { corpo: { ...SESSIONE, avvisoAccessoFallito: true } } });
    apri('/');
    expect(await screen.findByText(testi.guscio.avvisoAccessoFallito)).toBeTruthy();
  });

  it('un indirizzo sconosciuto mostra «Pagina non trovata»', async () => {
    servizioFinto({ 'GET /api/sessione': { corpo: SESSIONE } });
    apri('/non-esiste');
    await screen.findByRole('heading', { level: 1, name: testi.nonTrovata.titolo });
  });
});
