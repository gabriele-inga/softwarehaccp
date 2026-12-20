// @vitest-environment jsdom
/** F-270: pannello laterale, suggerimento e pannellino a comparsa. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Comparsa } from './Comparsa.js';
import { BarraPannello, CorpoPannello, PannelloLaterale } from './PannelloLaterale.js';
import { posiziona } from './posizione.js';
import { Pulsante } from './Pulsante.js';
import { ATTESA_SUGGERIMENTO, Suggerimento } from './Suggerimento.js';

afterEach(cleanup);

const testi = {
  chiudi: 'Chiudi',
  conferma: 'Chiudere senza salvare?',
  spiegazione: 'I dati andranno persi.',
  resta: 'Continua',
  esci: 'Chiudi senza salvare',
};

function Pagina({ nonSalvato = false, larga = false, autofocus = true }) {
  const [aperto, setAperto] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setAperto(true);
        }}
      >
        Nuovo lotto
      </button>
      {/* Montato solo quando serve, come fanno le pagine. */}
      {aperto ? (
        <PannelloLaterale
          aperto
          onChiudi={() => {
            setAperto(false);
          }}
          titolo="Nuovo lotto"
          descrizione="Nota"
          larghezza={larga ? 'larga' : 'normale'}
          nonSalvato={nonSalvato}
          testi={testi}
        >
          <form aria-label="Nuovo lotto">
            <CorpoPannello>
              <input aria-label="Quantità" {...(autofocus ? { 'data-autofocus': '' } : {})} />
            </CorpoPannello>
            <BarraPannello annulla="Annulla" avviso={<p>Manca il prodotto</p>}>
              <Pulsante type="submit">Registra</Pulsante>
            </BarraPannello>
          </form>
        </PannelloLaterale>
      ) : null}
    </>
  );
}

describe('PannelloLaterale (F-270)', () => {
  const apri = () => {
    const pulsante = screen.getByRole('button', { name: 'Nuovo lotto' });
    pulsante.focus();
    fireEvent.click(pulsante);
    return { pulsante, dialogo: screen.getByRole('dialog', { name: 'Nuovo lotto' }) };
  };

  it('finestra modale con nome e descrizione; il focus va al campo e poi torna al pulsante', () => {
    render(<Pagina />);
    expect(screen.queryByRole('dialog')).toBeNull();
    const { pulsante, dialogo } = apri();
    expect(dialogo.getAttribute('aria-modal')).toBe('true');
    expect(
      document.getElementById(dialogo.getAttribute('aria-describedby') ?? '')?.textContent,
    ).toBe('Nota');
    expect(document.activeElement).toBe(screen.getByLabelText('Quantità'));
    fireEvent.keyDown(dialogo, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(pulsante);
  });

  it('senza un campo da cui cominciare il focus parte dal titolo', () => {
    render(<Pagina autofocus={false} />);
    apri();
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Nuovo lotto' }));
  });

  it('larghezze dai token, tutto schermo sul telefono, movimento ridotto a dissolvenza', () => {
    render(<Pagina larga />);
    const { dialogo } = apri();
    expect(dialogo.className).toContain('h-dvh');
    expect(dialogo.className).toContain('w-screen');
    expect(dialogo.className).toContain('md:w-[min(55rem,calc(100vw-1.5rem))]');
    expect(dialogo.className).toContain('motion-reduce:open:animate-dissolvenza');
    cleanup();
    render(<Pagina />);
    expect(apri().dialogo.className).toContain('md:w-[min(32.5rem,calc(100vw-1.5rem))]');
  });

  it('con dati non salvati chiede conferma dentro il pannello; Esc torna al modulo', () => {
    render(<Pagina nonSalvato />);
    const { dialogo } = apri();
    for (const chiudi of [
      () => fireEvent.keyDown(dialogo, { key: 'Escape' }),
      () => fireEvent.click(screen.getByRole('button', { name: 'Annulla' })),
      () => fireEvent.click(screen.getByRole('button', { name: 'Chiudi' })),
      () => {
        fireEvent.mouseDown(dialogo);
        fireEvent.click(dialogo);
      },
    ]) {
      chiudi();
      expect(dialogo.contains(screen.getByRole('alertdialog'))).toBe(true);
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Continua' }));
      fireEvent.keyDown(dialogo, { key: 'Escape' });
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(screen.getByRole('dialog')).toBeDefined();
    }
    fireEvent.keyDown(dialogo, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Chiudi senza salvare' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('un clic cominciato dentro e finito fuori non chiude', () => {
    render(<Pagina />);
    const { dialogo } = apri();
    fireEvent.mouseDown(screen.getByLabelText('Quantità'));
    fireEvent.click(dialogo);
    expect(screen.getByRole('dialog')).toBeDefined();
    fireEvent.mouseDown(dialogo);
    fireEvent.click(dialogo);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('gli avvisi della barra stanno in una zona annunciata', () => {
    render(<Pagina />);
    apri();
    expect(screen.getByText('Manca il prodotto').closest('[aria-live="polite"]')).not.toBeNull();
  });
});

describe('Suggerimento (F-270)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const attendi = (ms: number) => {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  };
  const mostra = (testo?: string) => {
    render(
      <Suggerimento titolo="Scarica CSV" testo={testo}>
        <button type="button" aria-label="Scarica CSV" />
      </Suggerimento>,
    );
    return screen.getByRole('button', { name: 'Scarica CSV' });
  };

  it('compare dopo l’attesa al passaggio del mouse e sparisce uscendo', () => {
    const pulsante = mostra();
    fireEvent.pointerEnter(pulsante, { pointerType: 'mouse' });
    attendi(ATTESA_SUGGERIMENTO - 1);
    expect(screen.queryByRole('tooltip')).toBeNull();
    attendi(1);
    expect(screen.getByRole('tooltip').textContent).toBe('Scarica CSV');
    fireEvent.pointerLeave(pulsante);
    attendi(500);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('resta aperto se il puntatore ci passa sopra; si chiude con Esc e premendo', () => {
    const pulsante = mostra();
    fireEvent.pointerEnter(pulsante, { pointerType: 'mouse' });
    attendi(ATTESA_SUGGERIMENTO);
    fireEvent.pointerLeave(pulsante);
    fireEvent.pointerEnter(screen.getByRole('tooltip'));
    attendi(500);
    expect(screen.getByRole('tooltip')).toBeDefined();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.pointerEnter(pulsante, { pointerType: 'mouse' });
    attendi(ATTESA_SUGGERIMENTO);
    fireEvent.click(pulsante);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('al tocco non compare', () => {
    const pulsante = mostra();
    fireEvent.pointerEnter(pulsante, { pointerType: 'touch' });
    attendi(1000);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('la spiegazione descrive il pulsante anche da chiuso', () => {
    const pulsante = mostra('Tutti i lotti in un file.');
    const id = pulsante.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(id)?.textContent).toBe('Tutti i lotti in un file.');
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(mostraSenzaTesto().getAttribute('aria-describedby')).toBeNull();
  });
  const mostraSenzaTesto = () => {
    cleanup();
    return mostra();
  };
});

function Menu() {
  const ancora = useRef<HTMLButtonElement>(null);
  const [aperto, setAperto] = useState(false);
  return (
    <>
      <button
        ref={ancora}
        type="button"
        aria-expanded={aperto}
        onClick={() => {
          setAperto((a) => !a);
        }}
      >
        Filtri
      </button>
      {aperto ? (
        <Comparsa
          id="filtri"
          ancora={ancora}
          etichetta="Filtri dell’elenco"
          onChiudi={() => {
            setAperto(false);
          }}
        >
          <button type="button" data-autofocus="">
            Dentro
          </button>
        </Comparsa>
      ) : null}
      <button type="button">Fuori</button>
    </>
  );
}

describe('Comparsa (F-270)', () => {
  it('gruppo con nome, focus al primo comando, Esc chiude e torna al pulsante', () => {
    render(<Menu />);
    const pulsante = screen.getByRole('button', { name: 'Filtri' });
    fireEvent.click(pulsante);
    expect(screen.getByRole('group', { name: 'Filtri dell’elenco' })).toBeDefined();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Dentro' }));
    fireEvent.keyDown(document.activeElement as Element, { key: 'Escape' });
    expect(screen.queryByRole('group')).toBeNull();
    expect(document.activeElement).toBe(pulsante);
  });

  it('si chiude toccando fuori, uscendo con Tab o toccando il fondo velato', () => {
    render(<Menu />);
    const pulsante = screen.getByRole('button', { name: 'Filtri' });
    const fuori = screen.getByRole('button', { name: 'Fuori' });
    fireEvent.click(pulsante);
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Dentro' }));
    expect(screen.getByRole('group')).toBeDefined();
    fireEvent.mouseDown(fuori);
    expect(screen.queryByRole('group')).toBeNull();
    fireEvent.click(pulsante);
    act(() => {
      fuori.focus();
    });
    expect(screen.queryByRole('group')).toBeNull();
    fireEvent.click(pulsante);
    fireEvent.click(document.getElementById('filtri') as Element);
    expect(screen.queryByRole('group')).toBeNull();
  });
});

describe('posizione accanto al pulsante (F-270)', () => {
  function misura(
    ancora: Partial<DOMRect>,
    elemento: { larghezza: number; altezza: number },
    allinea: 'inizio' | 'centro' | 'fine' | 'lato',
  ) {
    const el = document.createElement('div');
    const a = document.createElement('button');
    a.getBoundingClientRect = () =>
      ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, ...ancora }) as DOMRect;
    Object.defineProperty(el, 'offsetWidth', { value: elemento.larghezza });
    Object.defineProperty(el, 'scrollHeight', { value: elemento.altezza });
    Object.defineProperty(document.documentElement, 'clientWidth', {
      value: 1000,
      configurable: true,
    });
    vi.stubGlobal('innerHeight', 600);
    posiziona(el, a, allinea);
    vi.unstubAllGlobals();
    const v = (n: string) => Number.parseInt(el.style.getPropertyValue(n), 10);
    return { x: v('--comparsa-x'), y: v('--comparsa-y'), altezza: v('--comparsa-altezza') };
  }

  it('sotto il pulsante, allineato come chiesto', () => {
    const ancora = { left: 400, right: 440, width: 40, top: 100, bottom: 136 };
    const el = { larghezza: 200, altezza: 100 };
    expect(misura(ancora, el, 'inizio')).toMatchObject({ x: 400, y: 144 });
    expect(misura(ancora, el, 'fine')).toMatchObject({ x: 240, y: 144 });
    expect(misura(ancora, el, 'centro')).toMatchObject({ x: 320, y: 144 });
  });

  it('mai fuori dallo schermo: ai bordi si sposta, in fondo si apre sopra', () => {
    const el = { larghezza: 200, altezza: 100 };
    expect(misura({ left: 960, right: 996, top: 100, bottom: 136 }, el, 'inizio').x).toBe(792);
    expect(misura({ left: 4, right: 40, top: 100, bottom: 136 }, el, 'fine').x).toBe(8);
    expect(misura({ left: 400, right: 436, top: 550, bottom: 586 }, el, 'inizio').y).toBe(442);
  });

  it('F-294: di lato sta a destra del pulsante, a metà altezza, dentro lo schermo', () => {
    const el = { larghezza: 120, altezza: 28 };
    const voce = { left: 22, right: 58, width: 36, top: 300, bottom: 336, height: 36 };
    expect(misura(voce, el, 'lato')).toMatchObject({ x: 66, y: 304 });
    expect(misura({ ...voce, top: 580, bottom: 616 }, el, 'lato').y).toBe(564);
    expect(misura({ ...voce, left: 900, right: 936 }, el, 'lato').x).toBe(872);
  });

  it('più alto dello spazio: si limita e scorre', () => {
    const r = misura(
      { left: 400, right: 436, top: 300, bottom: 336 },
      { larghezza: 200, altezza: 900 },
      'inizio',
    );
    expect(r.altezza).toBe(284);
    expect(r.y).toBe(8);
  });
});
