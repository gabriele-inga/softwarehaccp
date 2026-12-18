/** F-270: barra strumenti, azioni di riga, aiuto e tabella degli elenchi. */
import '../../i18n/index.js';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { FileDown, Pencil, Printer, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Aiuto } from './Aiuto.js';
import { AzioniRiga, type Azione } from './azioni.js';
import { BarraStrumenti, FiltroBarra, FiltroCasella } from './BarraStrumenti.js';
import { PannelloConferma } from './PannelloConferma.js';
import { TabellaElenco } from './TabellaElenco.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Larghezza finta della finestra: risponde alle `min-width` in rem usate dai componenti. */
function schermo(px: number) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: px >= Number(/min-width: (\d+)rem/.exec(query)?.[1] ?? Infinity) * 16,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

const csv = vi.fn();
const scaricaCsv: Azione = {
  id: 'csv',
  Icona: FileDown,
  etichetta: 'Scarica CSV',
  spiegazione: 'In un file per Excel.',
  onScegli: csv,
};

function Barra() {
  const [cerca, setCerca] = useState('');
  const [stato, setStato] = useState('');
  const [esauriti, setEsauriti] = useState(false);
  return (
    <BarraStrumenti
      ricerca={{ etichetta: 'Cerca lotto', valore: cerca, onCambia: setCerca }}
      filtri={
        <>
          <FiltroBarra etichetta="Stato">
            <select
              value={stato}
              onChange={(e) => {
                setStato(e.target.value);
              }}
            >
              <option value="">Tutti</option>
              <option value="aperto">Aperto</option>
            </select>
          </FiltroBarra>
          <FiltroCasella etichetta="Anche esauriti" attivo={esauriti} onCambia={setEsauriti} />
        </>
      }
      filtriAttivi={(stato ? 1 : 0) + (esauriti ? 1 : 0)}
      onTogliFiltri={() => {
        setStato('');
        setEsauriti(false);
      }}
      azioni={[[scaricaCsv]]}
      aiuto={
        <Aiuto argomento="Lotti">
          <p>Spiegazione lunga.</p>
        </Aiuto>
      }
    />
  );
}

describe('BarraStrumenti', () => {
  it('desktop: filtri in linea, azioni a icona con spiegazione, «Togli i filtri» al bisogno', () => {
    schermo(1280);
    render(<Barra />);
    const barra = screen.getByRole('group', { name: 'Strumenti dell’elenco' });
    expect(within(barra).getByRole('searchbox', { name: 'Cerca lotto' })).toBeDefined();
    expect(within(barra).queryByRole('button', { name: 'Filtri' })).toBeNull();
    expect(within(barra).queryByRole('button', { name: 'Togli i filtri' })).toBeNull();
    fireEvent.change(within(barra).getByLabelText('Stato'), { target: { value: 'aperto' } });
    fireEvent.click(within(barra).getByRole('button', { name: 'Togli i filtri' }));
    expect((within(barra).getByLabelText('Stato') as HTMLSelectElement).value).toBe('');
    expect(document.activeElement).toBe(within(barra).getByRole('searchbox'));
    const icona = within(barra).getByRole('button', { name: 'Scarica CSV' });
    expect(document.getElementById(icona.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
      'In un file per Excel.',
    );
    fireEvent.click(icona);
    expect(csv).toHaveBeenCalledTimes(1);
  });

  it('telefono: filtri nel pannellino con il numero, azioni nel menu, bersagli da 48 px', () => {
    schermo(360);
    render(<Barra />);
    expect(screen.queryByLabelText('Stato')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Scarica CSV' })).toBeNull();
    for (const b of screen.getAllByRole('button')) expect(b.className).toContain('size-tocco');
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    const pannellino = screen.getByRole('group', { name: 'Filtri' });
    fireEvent.change(within(pannellino).getByLabelText('Stato'), { target: { value: 'aperto' } });
    fireEvent.click(within(pannellino).getByLabelText('Anche esauriti'));
    const pulsante = screen.getByRole('button', { name: 'Filtri, 2 attivi' });
    expect(pulsante.textContent).toContain('2');
    fireEvent.click(within(pannellino).getByRole('button', { name: 'Togli i filtri' }));
    expect(screen.getByRole('button', { name: 'Filtri' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    expect(screen.getByRole('button', { name: 'Scarica CSV' }).textContent).toBe('Scarica CSV');
  });

  it('F-283: un’azione che compare dopo non rimonta i pulsanti già presenti', () => {
    schermo(1280);
    // Come «Importa» quando arrivano i permessi: entra per prima nello stesso gruppo.
    const importa: Azione = { ...scaricaCsv, id: 'importa', etichetta: 'Importa' };
    const { rerender } = render(<BarraStrumenti azioni={[[scaricaCsv]]} />);
    const prima = screen.getByRole('button', { name: 'Scarica CSV' });
    rerender(<BarraStrumenti azioni={[[importa, scaricaCsv]]} />);
    expect(screen.getByRole('button', { name: 'Importa' })).toBeDefined();
    // Stesso nodo: lo stato del pulsante (un file aperto nel visualizzatore) non si perde.
    expect(screen.getByRole('button', { name: 'Scarica CSV' })).toBe(prima);
  });

  it('`inizio` resta in vista anche sul telefono, fuori dal pannellino dei filtri', () => {
    const prova = (px: number) => {
      schermo(px);
      render(
        <BarraStrumenti
          inizio={<h2>Mozzarella · lotto L123</h2>}
          filtri={<FiltroCasella etichetta="Anche esauriti" attivo onCambia={() => undefined} />}
          azioni={[[scaricaCsv]]}
        />,
      );
      expect(screen.getByRole('heading', { name: 'Mozzarella · lotto L123' })).toBeDefined();
    };
    prova(360);
    expect(screen.queryByLabelText('Anche esauriti')).toBeNull();
    cleanup();
    prova(1280);
    expect(screen.getByLabelText('Anche esauriti')).toBeDefined();
  });

  it('Aiuto: il testo c’è solo da aperto', () => {
    render(<Barra />);
    const pulsante = screen.getByRole('button', { name: 'Aiuto: Lotti' });
    expect(pulsante.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Spiegazione lunga.')).toBeNull();
    fireEvent.click(pulsante);
    expect(pulsante.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Spiegazione lunga.')).toBeDefined();
  });
});

describe('AzioniRiga', () => {
  const stampa = vi.fn();
  const togli = vi.fn();
  const voce = (id: string, extra: Partial<Azione> = {}): Azione => ({
    id,
    Icona: Pencil,
    etichetta: id,
    nome: `${id} di Mozzarella`,
    ...extra,
  });

  it('la principale in vista, le altre nel menu con frecce e nomi completi', async () => {
    render(
      <AzioniRiga
        nome="Mozzarella"
        principali={[voce('Stampa', { Icona: Printer, onScegli: stampa })]}
        altre={[
          voce('Scheda', { collegamento: <a href="/scheda" /> }),
          voce('Togli', { Icona: Trash2, onScegli: togli }),
        ]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Stampa di Mozzarella' }));
    expect(stampa).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Togli di Mozzarella' })).toBeNull();
    const menu = screen.getByRole('button', { name: 'Altre azioni per Mozzarella' });
    fireEvent.click(menu);
    const scheda = screen.getByRole('link', { name: 'Scheda di Mozzarella' });
    const ultima = screen.getByRole('button', { name: 'Togli di Mozzarella' });
    expect(scheda.getAttribute('href')).toBe('/scheda');
    expect(document.activeElement).toBe(scheda);
    fireEvent.keyDown(scheda, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(ultima);
    fireEvent.keyDown(ultima, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(scheda);
    fireEvent.keyDown(scheda, { key: 'End' });
    expect(document.activeElement).toBe(ultima);
    fireEvent.click(ultima);
    expect(togli).toHaveBeenCalledTimes(1);
    // Scelta la voce il menu si chiude e il focus torna al pulsante.
    await waitFor(() => {
      expect(screen.queryByRole('link')).toBeNull();
    });
    expect(document.activeElement).toBe(menu);
  });

  it('con una sola azione in più non c’è il menu', () => {
    render(<AzioniRiga nome="Mozzarella" principali={[voce('Stampa')]} altre={[voce('Togli')]} />);
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      'Stampa di Mozzarella',
      'Togli di Mozzarella',
    ]);
  });
});

describe('TabellaElenco', () => {
  const apri = vi.fn();
  const elenco = () =>
    render(
      <TabellaElenco
        etichetta="Lotti"
        idProva="riga"
        voci={[
          { id: 'a', nome: 'Mozzarella', vecchio: false },
          { id: 'b', nome: 'Ricotta', vecchio: true },
        ]}
        chiave={(v) => v.id}
        colonne={[
          { id: 'nome', titolo: 'Nome', cella: (v) => v.nome },
          { id: 'codice', titolo: 'Codice', cella: (v) => `cod ${v.id}` },
        ]}
        riga={(v) => <span>{v.nome}</span>}
        apri={(v, p) => <a href={`/${v.id}`} {...p} />}
        onApri={apri}
        azioni={(v) => <AzioniRiga nome={v.nome} principali={[{ ...scaricaCsv, id: v.id }]} />}
        divisore={(v, prima) => (v.vecchio && !prima?.vecchio ? 'Scaduti' : null)}
      />,
    );

  it('da 1280 px una tabella vera: la riga apre la voce, i comandi no', () => {
    schermo(1280);
    elenco();
    const tabella = screen.getByRole('table', { name: 'Lotti' });
    expect(
      within(tabella)
        .getAllByRole('rowheader')
        .map((c) => c.textContent),
    ).toEqual(['Mozzarella', 'Ricotta']);
    // Intestazione, una voce, il divisore, l'altra voce.
    expect(within(tabella).getAllByRole('row')).toHaveLength(4);
    expect(screen.getAllByTestId('riga')).toHaveLength(2);
    expect(screen.queryByRole('list')).toBeNull();
    fireEvent.click(screen.getByText('cod b'));
    expect(apri).toHaveBeenLastCalledWith({ id: 'b', nome: 'Ricotta', vecchio: true });
    apri.mockClear();
    fireEvent.click(screen.getAllByRole('button', { name: 'Scarica CSV' })[0] as HTMLElement);
    expect(apri).not.toHaveBeenCalled();
  });

  it('sotto 1280 px righe con collegamento, mai le due forme insieme', () => {
    schermo(1024);
    elenco();
    expect(screen.queryByRole('table')).toBeNull();
    const righe = screen.getAllByTestId('riga');
    expect(righe).toHaveLength(2);
    const collegamento = within(righe[1] as HTMLElement).getByRole('link', { name: 'Ricotta' });
    expect(collegamento.getAttribute('href')).toBe('/b');
    expect(collegamento.className).toContain('min-h-tocco');
    expect(screen.getByText('Scaduti')).toBeDefined();
  });

  it('senza `apri` l’elenco è di sola lettura, in tutte e due le forme', () => {
    const registro = () =>
      render(
        <TabellaElenco
          etichetta="Attività"
          idProva="riga"
          voci={['Accesso']}
          chiave={(v) => v}
          colonne={[{ id: 'nome', titolo: 'Nome', cella: (v) => v }]}
          riga={(v) => <span>{v}</span>}
        />,
      );
    for (const px of [1280, 360]) {
      schermo(px);
      registro();
      const riga = screen.getByTestId('riga');
      expect(riga.textContent).toBe('Accesso');
      expect(riga.className).not.toContain('cursor-pointer');
      expect(riga.querySelector('svg, a, button')).toBeNull();
      cleanup();
    }
  });

  it('una voce che non si apre è solo testo, in tutte e due le forme', () => {
    const sola = vi.fn();
    const una = () =>
      render(
        <TabellaElenco
          etichetta="Persone"
          voci={['Anna', 'Luca']}
          chiave={(v) => v}
          colonne={[{ id: 'nome', titolo: 'Nome', cella: (v) => v }]}
          riga={(v) => <span>{v}</span>}
          apri={(v, p) => <button type="button" aria-label={`Modifica ${v}`} {...p} />}
          onApri={sola}
          apribile={(v) => v === 'Luca'}
        />,
      );
    schermo(360);
    una();
    expect(screen.getByRole('button').getAttribute('aria-label')).toBe('Modifica Luca');
    expect(screen.getByText('Anna')).toBeDefined();
    cleanup();
    schermo(1280);
    una();
    fireEvent.click(screen.getByText('Anna'));
    expect(sola).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Luca'));
    expect(sola).toHaveBeenCalledWith('Luca');
  });
});

describe('PannelloConferma', () => {
  it('dice che cosa succede; conferma o annulla', () => {
    const conferma = vi.fn();
    const chiudi = vi.fn();
    render(
      <PannelloConferma
        titolo="Togli l’accesso"
        descrizione="Ahmed"
        azione="Togli"
        inCorso={false}
        onConferma={conferma}
        onChiudi={chiudi}
      >
        <p>Ahmed non potrà più entrare.</p>
      </PannelloConferma>,
    );
    const pannello = screen.getByRole('dialog', { name: 'Togli l’accesso' });
    expect(within(pannello).getByText('Ahmed non potrà più entrare.')).toBeDefined();
    fireEvent.click(within(pannello).getByRole('button', { name: 'Togli' }));
    expect(conferma).toHaveBeenCalledTimes(1);
    fireEvent.click(within(pannello).getByRole('button', { name: 'Annulla' }));
    expect(chiudi).toHaveBeenCalledTimes(1);
  });
});
