import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { FUNZIONALITA } from '@haccp/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useFunzione } from './funzioni.js';
import { creaQueryClient } from './query.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

const TENANT = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';

function monta(funzioni: string[]) {
  const fetchFinto = vi.fn<typeof fetch>(() =>
    Promise.resolve(
      new Response(
        JSON.stringify({
          membershipId: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
          statoTenant: 'attivo',
          soloLettura: false,
          ruolo: 'admin',
          sedi: '*',
          permessi: Object.fromEntries(
            FUNZIONALITA.map((f) => [f, { livello: 'lettura', approvazione: false }]),
          ),
          capacita: [],
          piano: 'pro',
          funzioni,
          limiti: { sedi: 5, storageGb: 25 },
        }),
      ),
    ),
  );
  vi.stubGlobal('fetch', fetchFinto);
  const client = creaQueryClient({ suNonAutenticato: vi.fn() });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { fetchFinto, wrapper };
}

describe('useFunzione (F-013)', () => {
  it('true se inclusa, false se no', async () => {
    const { wrapper } = monta(['report_avanzati']);
    const incluso = renderHook(() => useFunzione(TENANT, 'report_avanzati'), { wrapper });
    const escluso = renderHook(() => useFunzione(TENANT, 'sso'), { wrapper });
    await waitFor(() => {
      expect(incluso.result.current).toBe(true);
    });
    await waitFor(() => {
      expect(escluso.result.current).toBe(false);
    });
  });

  it('senza azienda scelta non chiama l’api e resta indefinito', () => {
    const { fetchFinto, wrapper } = monta([]);
    const { result } = renderHook(() => useFunzione(undefined, 'sso'), { wrapper });
    expect(result.current).toBeUndefined();
    expect(fetchFinto).not.toHaveBeenCalled();
  });
});
