import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { VOCI_NAVIGAZIONE } from './navigazione.js';
import { apriPagina } from './test/apri.js';

afterEach(cleanup);

const ETICHETTE = ['Inizio', 'Registri', 'Non conformità', 'Documenti', 'Altro'];

describe('Shell', () => {
  it('mostra la pagina demo con il titolo in italiano', async () => {
    await apriPagina('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Benvenuto' })).toBeDefined();
    expect(screen.getByText('Eseguito')).toBeDefined();
    expect(screen.getByText('Da fare a breve')).toBeDefined();
    expect(screen.getByText('Mancato o fuori limite')).toBeDefined();
  });

  it('la barra inferiore ha al massimo 5 voci ed è nascosta da md in su', async () => {
    await apriPagina('/');
    expect(VOCI_NAVIGAZIONE.length).toBeLessThanOrEqual(5);
    const barra = screen.getByRole('navigation', { name: 'Navigazione rapida' });
    expect(barra.className).toContain('md:hidden');
    expect(barra.className).toContain('fixed');
    const link = within(barra).getAllByRole('link');
    expect(link.map((l) => l.textContent)).toEqual(ETICHETTE);
  });

  it('la sidebar compare solo da md in su con le stesse voci', async () => {
    await apriPagina('/');
    const sidebar = screen.getByRole('navigation', { name: 'Navigazione principale' });
    expect(sidebar.className).toMatch(/(^|\s)hidden(\s|$)/);
    expect(sidebar.className).toContain('md:flex');
    expect(
      within(sidebar)
        .getAllByRole('link')
        .map((l) => l.textContent),
    ).toEqual(ETICHETTE);
  });

  it('i link della navigazione rispettano il target touch minimo', async () => {
    await apriPagina('/');
    for (const nome of ['Navigazione rapida', 'Navigazione principale']) {
      for (const link of within(screen.getByRole('navigation', { name: nome })).getAllByRole(
        'link',
      )) {
        expect(link.className).toMatch(/min-h-(tocco|16)/);
      }
    }
  });

  it('segna la voce attiva e naviga tra le sezioni', async () => {
    await apriPagina('/');
    const barra = screen.getByRole('navigation', { name: 'Navigazione rapida' });
    expect(within(barra).getByRole('link', { name: 'Inizio' }).getAttribute('aria-current')).toBe(
      'page',
    );

    fireEvent.click(within(barra).getByRole('link', { name: 'Registri' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Registri' })).toBeDefined();
    expect(screen.getByText('Questa sezione è in preparazione.')).toBeDefined();
    expect(within(barra).getByRole('link', { name: 'Registri' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(within(barra).getByRole('link', { name: 'Inizio' }).hasAttribute('aria-current')).toBe(
      false,
    );
  });

  it('un indirizzo sconosciuto mostra la pagina non trovata dentro la shell', async () => {
    await apriPagina('/inesistente');
    expect(screen.getByRole('heading', { level: 1, name: 'Pagina non trovata' })).toBeDefined();
    expect(screen.getByRole('navigation', { name: 'Navigazione rapida' })).toBeDefined();
  });

  it('offre il collegamento per saltare al contenuto', async () => {
    await apriPagina('/');
    const salta = screen.getByRole('link', { name: 'Vai al contenuto' });
    expect(salta.getAttribute('href')).toBe('#contenuto');
    expect(screen.getByRole('main').id).toBe('contenuto');
  });
});
