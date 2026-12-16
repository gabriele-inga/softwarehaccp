// @vitest-environment jsdom
/** F-270: finestra grande sopra il programma, uscita animata e icona di sfondo. */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CorpoFinestra, Finestra, useInFinestra } from './FinestraGrande.js';
import { IconaSfondo } from './IconaSfondo.js';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const testi = {
  chiudi: 'Chiudi',
  conferma: 'Chiudere senza salvare?',
  spiegazione: 'I dati andranno persi.',
  resta: 'Continua',
  esci: 'Chiudi senza salvare',
};

function Contenuto() {
  return <p>{useInFinestra() ? 'dentro' : 'fuori'}</p>;
}

function Pagina({ nonSalvato = false, children }: { nonSalvato?: boolean; children?: ReactNode }) {
  const [aperta, setAperta] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setAperta(true);
        }}
      >
        Profilo
      </button>
      {aperta ? (
        <Finestra
          titolo="Profilo e sicurezza"
          testi={testi}
          nonSalvato={nonSalvato}
          onChiudi={() => {
            setAperta(false);
          }}
        >
          <CorpoFinestra>
            <h1 id="titolo-profilo">Profilo</h1>
            <Contenuto />
            {children}
          </CorpoFinestra>
        </Finestra>
      ) : null}
    </>
  );
}

const apri = () => {
  const pulsante = screen.getByRole('button', { name: 'Profilo' });
  pulsante.focus();
  fireEvent.click(pulsante);
  return { pulsante, dialogo: screen.getByRole('dialog', { name: 'Profilo e sicurezza' }) };
};
const fuori = (dialogo: HTMLElement) => {
  fireEvent.mouseDown(dialogo);
  fireEvent.click(dialogo);
};

describe('Finestra (F-270)', () => {
  it('niente barre sopra e sotto: contenuto e X; il focus va al contenuto e poi torna', () => {
    render(
      <Pagina>
        <button type="button">Salva</button>
      </Pagina>,
    );
    const { pulsante, dialogo } = apri();
    expect(dialogo.getAttribute('aria-modal')).toBe('true');
    expect(dialogo.querySelector('header, footer')).toBeNull();
    expect(
      within(dialogo)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label') ?? b.textContent),
    ).toEqual(['Salva', 'Chiudi']);
    expect(within(dialogo).getByText('dentro')).toBeDefined();
    expect(document.activeElement?.contains(screen.getByText('dentro'))).toBe(true);
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Chiudi' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(pulsante);
  });

  it('si chiude con Esc e con un clic fuori, non con un clic cominciato dentro', () => {
    render(<Pagina />);
    fireEvent.keyDown(apri().dialogo, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    const { dialogo } = apri();
    fireEvent.mouseDown(screen.getByText('dentro'));
    fireEvent.click(dialogo);
    expect(screen.queryByRole('dialog')).not.toBeNull();
    fuori(dialogo);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('con dati non salvati chiede conferma; Esc torna al modulo', () => {
    render(<Pagina nonSalvato />);
    const { dialogo } = apri();
    fuori(dialogo);
    const domanda = screen.getByRole('alertdialog', { name: 'Chiudere senza salvare?' });
    expect(document.activeElement).toBe(within(domanda).getByRole('button', { name: 'Continua' }));
    fireEvent.keyDown(domanda, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    fireEvent.keyDown(dialogo, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Chiudi senza salvare' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('occupa lo schermo del telefono e, fuori, il contenuto sa di non esserci dentro', () => {
    render(<Pagina />);
    const { dialogo } = apri();
    expect(dialogo.className).toContain('h-dvh');
    expect(dialogo.className).toContain('w-screen');
    cleanup();
    render(<Contenuto />);
    expect(screen.getByText('fuori')).toBeDefined();
  });
});

describe('animaUscita (F-270)', () => {
  const anima = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers();
    anima.mockReset();
    Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: anima });
  });
  afterEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, 'animate');
  });
  const movimento = (ridotto: boolean) => {
    vi.stubGlobal('matchMedia', (q: string) => ({
      matches: q.includes('reduced-motion') ? ridotto : true,
    }));
  };

  it('la finestra chiusa resta un momento, inerte e senza id, poi sparisce', async () => {
    movimento(false);
    render(<Pagina />);
    fireEvent.keyDown(apri().dialogo, { key: 'Escape' });
    await Promise.resolve();
    const copia = document.querySelector<HTMLElement>('dialog');
    expect(copia?.getAttribute('aria-hidden')).toBe('true');
    expect(copia?.inert).toBe(true);
    expect(document.getElementById('titolo-profilo')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    // Il velo e la finestra, che su desktop si dissolve sul posto.
    expect(anima).toHaveBeenCalledTimes(2);
    expect(anima.mock.calls[1]?.[0]).toHaveProperty('opacity');
    vi.advanceTimersByTime(200);
    expect(document.querySelector('dialog')).toBeNull();
    expect(document.body.children).toHaveLength(1);
  });

  it('chi chiede meno movimento non vede nessuna uscita', async () => {
    movimento(true);
    render(<Pagina />);
    fireEvent.keyDown(apri().dialogo, { key: 'Escape' });
    await Promise.resolve();
    expect(document.querySelector('dialog')).toBeNull();
    expect(anima).not.toHaveBeenCalled();
  });
});

it('IconaSfondo: solo da vedere, con la luce del suo colore', () => {
  const { container } = render(
    <IconaSfondo colore="ambra" className="size-20">
      <svg />
    </IconaSfondo>,
  );
  const radice = container.firstElementChild;
  expect(radice?.getAttribute('aria-hidden')).toBe('true');
  expect(radice?.getAttribute('data-colore')).toBe('ambra');
  expect(radice?.querySelector('[class*="--luce-ambra"]')).not.toBeNull();
});
