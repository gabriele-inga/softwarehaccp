/** Firma elettronica semplice (F-035): conferma, password, invio, errori, testi. */
import '../i18n/index.js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Firma } from './Firma.js';

const fetchFinto = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal('fetch', fetchFinto);
});
afterEach(() => {
  cleanup();
  fetchFinto.mockReset();
  vi.unstubAllGlobals();
});

const T = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const N = 'e10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
const firmata = {
  id: 'f10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
  entitaTipo: 'non_conformita',
  entitaId: N,
  azione: 'chiude',
  utente: { id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f', nome: 'Giulia' },
  firmataIl: '2026-01-15T10:00:00.000Z',
  metodo: 'conferma_autenticata',
  hashContenuto: 'a'.repeat(64),
  immagineFileId: null,
};

function monta(onFirmata = vi.fn()) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Firma
        tenantId={T}
        sedeId={null}
        entitaTipo="non_conformita"
        entitaId={N}
        azione="chiude"
        riepilogo="Chiusura di NC-2026-0001"
        onFirmata={onFirmata}
      />
    </QueryClientProvider>,
  );
  return onFirmata;
}

describe('firma elettronica semplice', () => {
  it('serve conferma e password; invio con la password; mai "digitale" o "qualificata"', async () => {
    fetchFinto.mockResolvedValue(json(firmata, 201));
    const onFirmata = monta();
    expect(document.body.textContent).not.toMatch(/digitale|qualificata/i);
    const bottone = () => screen.getByRole('button', { name: 'Firma' }) as HTMLButtonElement;
    expect(bottone().disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/Confermo di aver verificato/));
    expect(bottone().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('La tua password'), { target: { value: 'segreta' } });
    fireEvent.click(bottone());
    await vi.waitFor(() => {
      expect(onFirmata).toHaveBeenCalled();
    });
    const [url, init] = fetchFinto.mock.calls[0] ?? [];
    expect(String(url)).toContain(`/t/${T}/firme`);
    expect(JSON.parse(String(init?.body))).toEqual({
      entitaTipo: 'non_conformita',
      entitaId: N,
      azione: 'chiude',
      password: 'segreta',
      immagineFileId: null,
    });
  });

  it('F-266 (A-02): due clic ravvicinati su «Firma» mandano una sola richiesta', async () => {
    let rispondi: (r: Response) => void = () => undefined;
    fetchFinto.mockImplementation(
      () =>
        new Promise<Response>((ok) => {
          rispondi = ok;
        }),
    );
    const onFirmata = monta();
    fireEvent.click(screen.getByLabelText(/Confermo di aver verificato/));
    fireEvent.change(screen.getByLabelText('La tua password'), { target: { value: 'segreta' } });
    const modulo = screen.getByRole('button', { name: 'Firma' }).closest('form');
    if (!modulo) throw new Error('modulo della firma non trovato');
    // Due invii nello stesso istante, prima che React ridisegni il pulsante disattivato.
    fireEvent.submit(modulo);
    fireEvent.submit(modulo);
    await vi.waitFor(() => {
      expect(fetchFinto).toHaveBeenCalledTimes(1);
    });
    // Durante l'invio il pulsante è disattivato e lo dice.
    const inCorso = (await screen.findByRole('button', {
      name: 'Firma in corso…',
    })) as HTMLButtonElement;
    expect(inCorso.disabled).toBe(true);
    expect(inCorso.getAttribute('aria-busy')).toBe('true');
    fireEvent.submit(modulo);
    expect(fetchFinto).toHaveBeenCalledTimes(1);

    rispondi(json(firmata, 201));
    await vi.waitFor(() => {
      expect(onFirmata).toHaveBeenCalledTimes(1);
    });
    expect(fetchFinto).toHaveBeenCalledTimes(1);
  });

  it('F-266: resta disattivato finché chi usa la firma completa la sua azione', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Firma
          tenantId={T}
          sedeId={null}
          entitaTipo="non_conformita"
          entitaId={N}
          azione="chiude"
          riepilogo="Chiusura di NC-2026-0001"
          onFirmata={vi.fn()}
          occupato
        />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByLabelText(/Confermo di aver verificato/));
    fireEvent.change(screen.getByLabelText('La tua password'), { target: { value: 'segreta' } });
    const bottone = screen.getByRole('button', { name: 'Firma in corso…' }) as HTMLButtonElement;
    expect(bottone.disabled).toBe(true);
    const modulo = bottone.closest('form');
    if (modulo) fireEvent.submit(modulo);
    expect(fetchFinto).not.toHaveBeenCalled();
  });

  it('password errata: messaggio chiaro, nessuna firma', async () => {
    fetchFinto.mockResolvedValue(
      json({ errore: { codice: 'RIAUTENTICAZIONE_FALLITA', messaggio: 'x' } }, 403),
    );
    const onFirmata = monta();
    fireEvent.click(screen.getByLabelText(/Confermo di aver verificato/));
    fireEvent.change(screen.getByLabelText('La tua password'), { target: { value: 'sbagliata' } });
    fireEvent.click(screen.getByRole('button', { name: 'Firma' }));
    expect(
      await screen.findByText('Password non corretta: la firma non è stata apposta.'),
    ).toBeDefined();
    expect(onFirmata).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText(/firma disegnata/));
    expect(screen.getByRole('img', { name: 'Area per disegnare la firma' })).toBeDefined();
  });
});
