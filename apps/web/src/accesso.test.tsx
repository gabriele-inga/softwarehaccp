import './i18n/index.js';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { percorsoSicuro } from './accesso.js';
import { ErroreApi } from './api/errori.js';
import { AvvisoErrore } from './componenti/AvvisoErrore.js';
import { apriPagina } from './test/apri.js';

afterEach(cleanup);

describe('percorsoSicuro', () => {
  it('accetta solo percorsi interni', () => {
    expect(percorsoSicuro('/registri')).toBe('/registri');
    expect(percorsoSicuro('/t/abc/registri?sede=1')).toBe('/t/abc/registri?sede=1');
    for (const valore of [
      '//evil.example',
      '/\\evil.example',
      'https://evil.example',
      'registri',
      '',
      '/accesso',
      '/accesso?ritorno=/x',
      42,
      undefined,
    ]) {
      expect(percorsoSicuro(valore)).toBeUndefined();
    }
  });
});

describe('401 dall’API', () => {
  it('porta alla pagina di accesso ricordando la pagina corrente', async () => {
    const { router, queryClient } = await apriPagina('/registri?vista=elenco');
    await queryClient
      .fetchQuery({
        queryKey: ['prova'],
        queryFn: () => Promise.reject(new ErroreApi(401, 'NON_AUTENTICATO', 'Accesso richiesto')),
      })
      .catch(() => undefined);

    expect(await screen.findByRole('heading', { level: 1, name: 'Accedi' })).toBeDefined();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/accesso');
    });
    expect(router.state.location.search).toEqual({ ritorno: '/registri?vista=elenco' });
  });

  it('un ritorno esterno nell’indirizzo viene scartato', async () => {
    const { router } = await apriPagina('/accesso?ritorno=%2F%2Fevil.example');
    // Conta il valore validato della rotta, non la query grezza dell'indirizzo.
    const accesso = router.state.matches.find((m) => m.routeId === '/accesso');
    expect(accesso?.search).toEqual({});
  });
});

describe('AvvisoErrore', () => {
  it.each([
    [new ErroreApi(403, 'PERMESSO_NEGATO', 'x'), 'Non hai il permesso per questa operazione.'],
    [new ErroreApi(404, 'NON_TROVATO', 'x'), /Elemento non trovato/],
    [new ErroreApi(0, 'RETE', 'x'), /Connessione assente/],
  ])('mostra il messaggio in italiano come avviso', (errore, testo) => {
    render(<AvvisoErrore errore={errore} />);
    expect(screen.getByRole('alert').textContent).toMatch(testo);
  });
});
