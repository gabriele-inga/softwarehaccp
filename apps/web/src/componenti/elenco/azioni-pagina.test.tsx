/** F-270: azioni nell'intestazione di una pagina e PDF chiesto da un'icona. */
import '../../i18n/index.js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FileText, Globe } from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AzioniPagina } from './AzioniPagina.js';
import { useEsportaPdf } from './useEsportaPdf.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function desktop() {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

const T = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const esportazione = (stato: string) => ({
  id: 'e4000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
  tipo: 'matrice_allergeni',
  sedeId: null,
  stato,
  creatoIl: '2026-12-11T10:00:00.000Z',
  completatoIl: null,
  scadeIl: null,
  url: stato === 'completato' ? 'https://esempio.it/matrice.pdf' : null,
  dal: null,
  al: null,
  versione: null,
  impronta: null,
});
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

describe('AzioniPagina (F-270)', () => {
  const scegli = vi.fn();
  const azioni = [
    { id: 'export', Icona: Globe, etichetta: 'Esportazione', onScegli: scegli },
    { id: 'pdf', Icona: FileText, etichetta: 'Scheda', onScegli: scegli },
  ];

  it('su desktop le azioni sono icone, sul telefono voci del menu con lo stesso nome', () => {
    desktop();
    const { unmount } = render(<AzioniPagina azioni={azioni}>principale</AzioniPagina>);
    fireEvent.click(screen.getByRole('button', { name: 'Esportazione' }));
    expect(scegli).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Altre azioni' })).toBeNull();
    unmount();
    vi.unstubAllGlobals();

    render(<AzioniPagina azioni={azioni}>principale</AzioniPagina>);
    expect(screen.queryByRole('button', { name: 'Esportazione' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    fireEvent.click(screen.getByRole('button', { name: 'Esportazione' }));
    expect(scegli).toHaveBeenCalledTimes(2);
    expect(screen.getByText('principale')).toBeDefined();
  });

  it('da sole restano accanto al titolo anche sul telefono', () => {
    const { container, rerender } = render(<AzioniPagina azioni={azioni} />);
    expect(container.querySelector('[data-solo-icone]')).not.toBeNull();
    rerender(<AzioniPagina azioni={azioni}>principale</AzioniPagina>);
    expect(container.querySelector('[data-solo-icone]')).toBeNull();
  });
});

describe('useEsportaPdf (F-270)', () => {
  function Prova() {
    const pdf = useEsportaPdf(T);
    return (
      <>
        <button
          disabled={pdf.inCorso}
          onClick={() => {
            pdf.chiedi({ tipo: 'matrice_allergeni' }, 'Matrice degli allergeni');
          }}
        >
          chiedi
        </button>
        {pdf.esito}
      </>
    );
  }
  const mostra = () =>
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <Prova />
      </QueryClientProvider>,
    );

  it('chiede il PDF e, pronto, offre di aprirlo con il suo nome', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_: string, init?: RequestInit) =>
        Promise.resolve(
          init?.method === 'POST'
            ? json(esportazione('in_coda'), 202)
            : json(esportazione('completato')),
        ),
      ),
    );
    mostra();
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'chiedi' }));
    expect(await screen.findByRole('button', { name: 'Apri il PDF' })).toBeDefined();
    expect(screen.getByRole('status').textContent).toContain('Matrice degli allergeni');
  });

  it('se il worker non riesce lo dice', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((_: string, init?: RequestInit) =>
        Promise.resolve(
          init?.method === 'POST'
            ? json(esportazione('in_coda'), 202)
            : json(esportazione('errore')),
        ),
      ),
    );
    mostra();
    fireEvent.click(screen.getByRole('button', { name: 'chiedi' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Non è stato possibile preparare il PDF',
    );
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'chiedi' }).disabled).toBe(false);
  });
});
