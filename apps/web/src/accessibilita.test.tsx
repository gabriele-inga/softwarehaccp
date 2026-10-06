import { cleanup, screen, waitFor } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';
import { apriPagina } from './test/apri.js';

afterEach(cleanup);

// jsdom non calcola gli stili: il contrasto dei token è verificato in packages/ui (tema.test.ts).
const OPZIONI: axe.RunOptions = { rules: { 'color-contrast': { enabled: false } } };

async function violazioniGravi(percorso: string) {
  await apriPagina(percorso);
  const esito = await axe.run(document.documentElement, OPZIONI);
  return esito.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`);
}

describe('accessibilità (axe)', () => {
  it.each([
    '/',
    '/t/3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
    '/t/3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f/registri',
    '/t/3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f/altro',
    '/t/3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f/impostazioni/sedi',
    '/t/3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f/impostazioni/punti-controllo',
    '/accedi',
    '/registrati',
    '/recupero-password',
    '/nuova-password?token=abcdefghijklmnop1234',
    '/verifica-email',
    '/due-fattori',
    '/crea-azienda',
    '/inesistente',
  ])('nessuna violazione grave in %s', async (percorso) => {
    expect(await violazioniGravi(percorso)).toEqual([]);
  });
});

describe('focus al cambio di pagina (F-088)', () => {
  it('dopo una navigazione nell’app il focus va al contenuto; al primo caricamento no', async () => {
    const { router } = await apriPagina('/privacy');
    expect(document.activeElement).not.toBe(document.querySelector('main'));
    await router.navigate({ to: '/termini' });
    await screen.findByRole('heading', { level: 1, name: 'Termini di servizio' });
    await waitFor(() => {
      expect(document.activeElement).toBe(document.querySelector('main'));
    });
  });
});
