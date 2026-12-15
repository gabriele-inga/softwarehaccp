// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Avviso } from './Avviso.js';
import { Badge } from './Badge.js';
import { CampoPassword } from './CampoPassword.js';
import {
  AreaTesto,
  CampoTesto,
  elencoPersonalizzabile,
  Interruttore,
  SceltaInRiga,
  Selezione,
} from './Controlli.js';
import { Dialogo } from './Dialogo.js';
import { classiRigaElenco, ElencoRighe } from './Elenco.js';
import { IndicatoreStato } from './IndicatoreStato.js';
import { ContenitorePagina, IntestazionePagina } from './Pagina.js';
import { Pulsante } from './Pulsante.js';
import { RiquadroIcona } from './RiquadroIcona.js';
import { IntestazioneScheda, Scheda } from './Scheda.js';
import { Scheletro } from './Scheletro.js';
import { Segmenti } from './Segmenti.js';
import { classiTabella } from './Tabella.js';

afterEach(cleanup);

describe('CampoPassword (F-259)', () => {
  const campo = () =>
    render(
      <form
        aria-label="Accesso"
        onSubmit={(e) => {
          e.preventDefault();
          inviato();
        }}
      >
        <label htmlFor="pw">Password</label>
        <CampoPassword
          id="pw"
          name="password"
          autoComplete="current-password"
          etichettaMostra="Mostra password"
          etichettaNascondi="Nascondi password"
        />
        <button type="submit">Accedi</button>
      </form>,
    );
  let invii = 0;
  const inviato = () => {
    invii += 1;
  };
  afterEach(() => {
    invii = 0;
  });

  it('l’occhio alterna password e testo, con nome e stato per i lettori di schermo', () => {
    campo();
    const input = screen.getByLabelText('Password') as HTMLInputElement;
    expect(input.type).toBe('password');
    expect(input.getAttribute('autocomplete')).toBe('current-password');
    const occhio = screen.getByRole('button', { name: 'Mostra password' });
    expect(occhio.getAttribute('aria-pressed')).toBe('false');
    expect(occhio.getAttribute('aria-controls')).toBe('pw');
    expect(occhio.className).toContain('min-h-tocco');
    expect(occhio.className).toContain('w-tocco');
    expect(occhio.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    // Il nome non è un aria-label: la ricerca per etichetta trova solo il campo.
    expect(occhio.hasAttribute('aria-label')).toBe(false);
    expect(screen.getAllByLabelText(/password/i)).toEqual([input]);
    fireEvent.click(occhio);
    expect(input.type).toBe('text');
    // autocomplete invariato: il gestore delle password continua a riconoscere il campo.
    expect(input.getAttribute('autocomplete')).toBe('current-password');
    expect(input.getAttribute('autocapitalize')).toBe('none');
    expect(input.getAttribute('spellcheck')).toBe('false');
    const nascondi = screen.getByRole('button', { name: 'Nascondi password' });
    expect(nascondi.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(nascondi);
    expect(input.type).toBe('password');
  });

  it('l’occhio non invia il modulo e non toglie il focus al campo', () => {
    campo();
    const input = screen.getByLabelText('Password');
    input.focus();
    const occhio = screen.getByRole('button', { name: 'Mostra password' });
    expect(occhio.getAttribute('type')).toBe('button');
    // mousedown annullato: il browser non sposta il focus sul pulsante.
    expect(fireEvent.mouseDown(occhio)).toBe(false);
    fireEvent.click(occhio);
    expect(invii).toBe(0);
    expect(document.activeElement).toBe(input);
  });

  it('inviando il modulo il testo torna nascosto', () => {
    campo();
    fireEvent.click(screen.getByRole('button', { name: 'Mostra password' }));
    fireEvent.submit(screen.getByRole('form', { name: 'Accesso' }));
    expect(invii).toBe(1);
    expect((screen.getByLabelText('Password') as HTMLInputElement).type).toBe('password');
    expect(screen.getByRole('button', { name: 'Mostra password' })).toBeDefined();
  });

  it('con errore: aria-invalid e bordo rosso; disabilitato anche l’occhio', () => {
    render(
      <CampoPassword
        aria-label="PIN"
        errore
        disabled
        etichettaMostra="Mostra PIN"
        etichettaNascondi="Nascondi PIN"
      />,
    );
    const input = screen.getByLabelText('PIN');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.className).toContain('border-tono-critico-forte');
    expect((screen.getByRole('button', { name: 'Mostra PIN' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
});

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

  it('su desktop è compatto, su mobile resta alto 48 px', () => {
    render(<Pulsante>Salva</Pulsante>);
    const classiPulsante = screen.getByRole('button', { name: 'Salva' }).className.split(' ');
    expect(classiPulsante).toContain('min-h-tocco');
    expect(classiPulsante).toContain('md:min-h-controllo');
  });

  it('con asChild applica lo stile al figlio senza creare un button', () => {
    render(
      <Pulsante asChild variante="secondario">
        <a href="/registri">Registri</a>
      </Pulsante>,
    );
    const link = screen.getByRole('link', { name: 'Registri' });
    expect(link.className).toContain('shadow-pulsante');
    expect(link.hasAttribute('type')).toBe(false);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it.each([
    ['primario', 'bg-primario'],
    ['secondario', 'bg-superficie'],
    ['fantasma', 'text-neutro-700'],
    ['critico', 'bg-tono-critico-forte'],
  ] as const)('variante %s usa i token %s', (variante, classe) => {
    render(<Pulsante variante={variante}>Azione</Pulsante>);
    expect(screen.getByRole('button', { name: 'Azione' }).className).toContain(classe);
  });

  it('la dimensione compatto riduce solo su desktop; grande occupa tutta la larghezza', () => {
    render(
      <>
        <Pulsante dimensione="compatto">Piccolo</Pulsante>
        <Pulsante dimensione="grande">Grande</Pulsante>
      </>,
    );
    const piccolo = screen.getByRole('button', { name: 'Piccolo' }).className;
    expect(piccolo).toContain('min-h-tocco');
    expect(piccolo).toContain('md:min-h-8');
    expect(piccolo).not.toContain('md:min-h-controllo');
    expect(screen.getByRole('button', { name: 'Grande' }).className).toContain('w-full');
  });
});

describe('Badge', () => {
  it.each(['successo', 'attenzione', 'critico', 'info', 'neutro'] as const)(
    'tono %s: colori del tono e testo visibile',
    (tono) => {
      const { container } = render(<Badge tono={tono}>Etichetta</Badge>);
      const radice = container.firstElementChild;
      expect(radice?.getAttribute('data-tono')).toBe(tono);
      expect(radice?.className).toContain(`bg-tono-${tono}-sfondo`);
      expect(radice?.className).toContain(`text-tono-${tono}`);
      expect(screen.getByText('Etichetta')).toBeDefined();
    },
  );

  it('senza tono è neutro; l’icona è decorativa', () => {
    const { container } = render(<Badge icona={<svg data-testid="icona" />}>Bozza</Badge>);
    expect(container.firstElementChild?.getAttribute('data-tono')).toBe('neutro');
    expect(screen.getByTestId('icona').parentElement?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('Scheda', () => {
  it('ha superficie, ombra e spaziatura; senza spaziatura il contenuto va a filo', () => {
    const { container, rerender } = render(<Scheda>Contenuto</Scheda>);
    const scheda = container.firstElementChild;
    expect(scheda?.className).toContain('bg-superficie');
    expect(scheda?.className).toContain('shadow-scheda');
    expect(scheda?.className).toContain('p-4');
    rerender(<Scheda spaziatura="nessuno">Contenuto</Scheda>);
    expect(container.firstElementChild?.className).not.toContain('p-4');
  });

  it('l’intestazione ha un titolo h2 (o h3) e le azioni', () => {
    render(
      <IntestazioneScheda
        titolo="Frigoriferi"
        descrizione="3 punti"
        azioni={<button type="button">Aggiungi</button>}
      />,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Frigoriferi' })).toBeDefined();
    expect(screen.getByText('3 punti')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Aggiungi' })).toBeDefined();
    cleanup();
    render(<IntestazioneScheda titolo="Dettaglio" livello={3} />);
    expect(screen.getByRole('heading', { level: 3, name: 'Dettaglio' })).toBeDefined();
  });
});

describe('Pagina', () => {
  it('IntestazionePagina: un solo h1 con sottotitolo, azioni, indietro e accessori', () => {
    render(
      <IntestazionePagina
        titolo="Non conformità"
        sottotitolo="Via Roma 1"
        azioni={<button type="button">Nuova</button>}
        indietro={<a href="/indietro">Indietro</a>}
        accessori={<Badge tono="critico">4 aperte</Badge>}
      />,
    );
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Non conformità' })).toBeDefined();
    expect(screen.getByText('Via Roma 1')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Nuova' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Indietro' })).toBeDefined();
    expect(screen.getByText('4 aperte')).toBeDefined();
  });

  it.each([
    ['stretta', 'max-w-2xl'],
    ['normale', 'max-w-4xl'],
    ['larga', 'max-w-6xl'],
    // F-266: 1320 px, la larghezza massima dell'app per elenchi e dettagli.
    ['piena', 'max-w-[82.5rem]'],
  ] as const)('ContenitorePagina %s → %s', (larghezza, classe) => {
    const { container } = render(<ContenitorePagina larghezza={larghezza}>x</ContenitorePagina>);
    expect(container.firstElementChild?.className).toContain(classe);
  });
});

describe('Controlli dei moduli', () => {
  it('senza errore: bordo normale e nessun aria-invalid', () => {
    render(<CampoTesto aria-label="Prodotto" />);
    const campo = screen.getByRole('textbox', { name: 'Prodotto' });
    expect(campo.hasAttribute('aria-invalid')).toBe(false);
    expect(campo.className).toContain('border-bordo-controllo');
    expect(campo.className).toContain('min-h-tocco');
  });

  it('con errore: aria-invalid e bordo rosso, su input, select e textarea', () => {
    render(
      <>
        <CampoTesto aria-label="Prodotto" errore />
        <Selezione aria-label="Fornitore" errore>
          <option>Uno</option>
        </Selezione>
        <AreaTesto aria-label="Note" errore />
      </>,
    );
    for (const el of [
      screen.getByRole('textbox', { name: 'Prodotto' }),
      screen.getByRole('combobox', { name: 'Fornitore' }),
      screen.getByRole('textbox', { name: 'Note' }),
    ]) {
      expect(el.getAttribute('aria-invalid')).toBe('true');
      expect(el.className).toContain('border-tono-critico-forte');
    }
  });

  // F-269: l'aspetto viene da controlli.css; qui contano ruolo, stato ed etichetta.
  it('Interruttore: una casella con ruolo switch, etichetta e stato', () => {
    render(
      <label>
        <Interruttore defaultChecked className="mt-1" />
        Notifiche
      </label>,
    );
    const interruttore = screen.getByRole('switch', { name: 'Notifiche' });
    expect(interruttore.getAttribute('type')).toBe('checkbox');
    expect(interruttore.className).toBe('interruttore mt-1');
    expect((interruttore as HTMLInputElement).checked).toBe(true);
    fireEvent.click(interruttore);
    expect((interruttore as HTMLInputElement).checked).toBe(false);
  });

  it('SceltaInRiga: niente dove l’elenco non è personalizzabile (qui, jsdom)', () => {
    expect(elencoPersonalizzabile()).toBe(false);
    render(
      <Selezione aria-label="Azienda" defaultValue="b">
        <SceltaInRiga />
        <option value="a">Uno</option>
        <option value="b">Due</option>
      </Selezione>,
    );
    const menu = screen.getByRole('combobox', { name: 'Azienda' });
    expect(menu.querySelector('button')).toBeNull();
    expect((menu as HTMLSelectElement).value).toBe('b');
  });

  it('SceltaInRiga: con l’elenco personalizzabile mette la scelta in <selectedcontent>', () => {
    vi.stubGlobal('CSS', {
      supports: (p: string, v: string) => `${p}:${v}` === 'appearance:base-select',
    });
    vi.stubGlobal('HTMLSelectedContentElement', class extends HTMLElement {});
    try {
      const { container } = render(<SceltaInRiga />);
      const pulsante = container.querySelector('button');
      expect(pulsante?.getAttribute('type')).toBe('button');
      expect(pulsante?.firstElementChild?.tagName.toLowerCase()).toBe('selectedcontent');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('Avviso (F-201)', () => {
  it.each([
    ['info', 'i'],
    ['attenzione', '!'],
    ['critico', '✕'],
    ['successo', '✓'],
  ] as const)('tono %s: simbolo %s nascosto, testo visibile, colori del tono', (tono, simbolo) => {
    const { container } = render(<Avviso tono={tono}>Messaggio</Avviso>);
    const radice = container.firstElementChild;
    expect(radice?.getAttribute('data-tono')).toBe(tono);
    expect(radice?.className).toContain(`bg-tono-${tono}-sfondo`);
    expect(radice?.querySelector('[aria-hidden="true"]')?.textContent).toBe(simbolo);
    expect(screen.getByText('Messaggio')).toBeDefined();
    expect(radice?.hasAttribute('role')).toBe(false);
  });

  it('con role alert viene annunciato', () => {
    render(
      <Avviso tono="critico" role="alert">
        Errore
      </Avviso>,
    );
    expect(screen.getByRole('alert').textContent).toContain('Errore');
  });
});

describe('ElencoRighe e tabella (F-201)', () => {
  it('righe separate da divisori; la riga cliccabile è alta almeno 48 px', () => {
    render(
      <ElencoRighe aria-label="Controlli">
        <li>
          <a href="/x" className={classiRigaElenco}>
            Frigo 1
          </a>
        </li>
      </ElencoRighe>,
    );
    expect(screen.getByRole('list', { name: 'Controlli' }).className).toContain('divide-y');
    expect(screen.getByRole('link', { name: 'Frigo 1' }).className).toContain('min-h-tocco');
  });

  it('classi della tabella: intestazione grigia e righe separate', () => {
    expect(classiTabella.intestazione).toContain('bg-superficie-tenue');
    expect(classiTabella.riga).toContain('border-b');
    expect(classiTabella.tabella).toContain('w-full');
  });
});

describe('Dialogo', () => {
  it('modale etichettato: si apre, mette il focus su data-autofocus, Esc chiede la chiusura', () => {
    let chiusure = 0;
    const { rerender } = render(
      <Dialogo
        aperto={false}
        onChiudi={() => (chiusure += 1)}
        titolo="Anteprima"
        descrizione="Nota"
        azioni={<Pulsante data-autofocus>Chiudi</Pulsante>}
      >
        <p>Contenuto</p>
      </Dialogo>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText('Contenuto')).toBeNull();
    rerender(
      <Dialogo
        aperto
        onChiudi={() => (chiusure += 1)}
        titolo="Anteprima"
        descrizione="Nota"
        azioni={<Pulsante data-autofocus>Chiudi</Pulsante>}
      >
        <p>Contenuto</p>
      </Dialogo>,
    );
    const d = screen.getByRole('dialog', { name: 'Anteprima' });
    expect(d.getAttribute('aria-modal')).toBe('true');
    expect(d.getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getByText('Contenuto')).toBeDefined();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Chiudi' }));
    fireEvent.keyDown(d, { key: 'Escape' });
    expect(chiusure).toBe(1);
  });
});

describe('primitive del cruscotto (F-262)', () => {
  it('RiquadroIcona: decorativo, colore e misura dai token', () => {
    const { container } = render(
      <RiquadroIcona colore="ambra" dimensione="grande">
        <svg data-icona="" />
      </RiquadroIcona>,
    );
    const riquadro = container.firstElementChild as HTMLElement;
    expect(riquadro.getAttribute('aria-hidden')).toBe('true');
    expect(riquadro.getAttribute('data-colore')).toBe('ambra');
    expect(riquadro.className).toContain('bg-tono-attenzione-sfondo/55');
    expect(riquadro.className).toContain('text-tono-attenzione');
    expect(riquadro.className).toContain('size-11');
    expect(riquadro.querySelector('[data-icona]')).not.toBeNull();
    // Senza colore indicato vale l'azzurro delle funzioni principali.
    cleanup();
    const azzurro = render(
      <RiquadroIcona>
        <svg />
      </RiquadroIcona>,
    ).container.firstElementChild as HTMLElement;
    expect(azzurro.className).toContain('bg-accento-tenue');
    expect(azzurro.className).toContain('size-9.5');
  });

  it('Segmenti: gruppo con nome, un solo segmento premuto, bersagli da 48 px su telefono', () => {
    const scelte: string[] = [];
    const opzioni = [
      { valore: 'oggi', etichetta: 'Oggi' },
      { valore: '7g', etichetta: '7 giorni' },
    ] as const;
    const { rerender } = render(
      <Segmenti
        etichetta="Periodo"
        opzioni={opzioni}
        valore="oggi"
        onCambia={(v) => scelte.push(v)}
      />,
    );
    const gruppo = screen.getByRole('group', { name: 'Periodo' });
    const pulsanti = screen.getAllByRole('button');
    expect(pulsanti.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    for (const b of pulsanti) {
      expect(b.getAttribute('type')).toBe('button');
      expect(b.className).toContain('min-h-tocco');
      expect(b.className).toContain('min-w-tocco');
      expect(b.className).toContain('focus-visible:outline-2');
    }
    expect(gruppo.contains(pulsanti[1] as Node)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '7 giorni' }));
    expect(scelte).toEqual(['7g']);
    rerender(
      <Segmenti
        etichetta="Periodo"
        opzioni={opzioni}
        valore="7g"
        onCambia={(v) => scelte.push(v)}
      />,
    );
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-pressed'))).toEqual([
      'false',
      'true',
    ]);
  });

  it('Scheletro: sagoma decorativa, ferma per chi chiede meno movimento', () => {
    const { container } = render(<Scheletro className="h-8 w-24" />);
    const sagoma = container.firstElementChild as HTMLElement;
    expect(sagoma.getAttribute('aria-hidden')).toBe('true');
    expect(sagoma.hasAttribute('data-scheletro')).toBe(true);
    expect(sagoma.className).toContain('animate-pulse');
    expect(sagoma.className).toContain('motion-reduce:animate-none');
    expect(sagoma.className).toContain('h-8 w-24');
    expect(sagoma.textContent).toBe('');
  });
});
