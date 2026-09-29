// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { IndicatoreStato } from './IndicatoreStato.js';
import { Pulsante } from './Pulsante.js';

afterEach(cleanup);

describe('IndicatoreStato', () => {
  it.each([
    ['ok', '✓'],
    ['attenzione', '!'],
    ['critico', '✕'],
  ] as const)(
    'stato %s: simbolo %s nascosto ai lettori di schermo e testo visibile',
    (stato, simbolo) => {
      const { container } = render(<IndicatoreStato stato={stato}>Testo stato</IndicatoreStato>);
      const radice = container.firstElementChild;
      expect(radice?.getAttribute('data-stato')).toBe(stato);
      const icona = radice?.querySelector('[aria-hidden="true"]');
      expect(icona?.textContent).toBe(simbolo);
      expect(screen.getByText('Testo stato')).toBeDefined();
    },
  );
});

describe('Pulsante', () => {
  it('è di tipo button di default e rispetta il target touch minimo', () => {
    render(<Pulsante>Conferma</Pulsante>);
    const pulsante = screen.getByRole('button', { name: 'Conferma' });
    expect(pulsante.getAttribute('type')).toBe('button');
    expect(pulsante.className).toContain('min-h-tocco');
  });

  it('con asChild applica lo stile al figlio senza creare un button', () => {
    render(
      <Pulsante asChild variante="secondario">
        <a href="/registri">Registri</a>
      </Pulsante>,
    );
    const link = screen.getByRole('link', { name: 'Registri' });
    expect(link.className).toContain('border');
    expect(link.hasAttribute('type')).toBe(false);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
