/**
 * F-237: visualizzatore dei file. Tipi (PDF, immagine, Word, testo, ZIP, non visualizzabile),
 * nessuno scaricamento finché non si sceglie "Scarica", errori (antivirus), accessibilità.
 */
import '../../i18n/index.js';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErroreApi } from '../../api/errori.js';
import { ApriFile } from './ApriFile.js';
import type { SorgenteFile } from './sorgenti.js';

const disegna = vi.fn<(n: number, c: HTMLCanvasElement, scala: number) => Promise<void>>(() =>
  Promise.resolve(),
);
const misura = vi.fn(() => Promise.resolve({ larghezza: 794, altezza: 1123 }));
const apriPdf = vi.fn(() =>
  Promise.resolve({ pagine: 3, misura, disegna, chiudi: () => Promise.resolve() }),
);
vi.mock('./motore-pdf.js', () => ({ apriPdf }));
const wordInHtml = vi.fn<(dati: ArrayBuffer) => Promise<string>>(() => Promise.resolve(''));
vi.mock('./motore-word.js', () => ({ wordInHtml }));

const fetchFinto = vi.fn<typeof fetch>();
const click = vi.fn();
beforeEach(() => {
  vi.stubGlobal('fetch', fetchFinto);
  URL.createObjectURL = vi.fn(() => 'blob:anteprima-1');
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    click(this.href, this.download);
  });
});
afterEach(() => {
  cleanup();
  fetchFinto.mockReset();
  click.mockReset();
  disegna.mockClear();
  apriPdf.mockClear();
  wordInHtml.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const contenuto = (corpo: BodyInit, tipo: string) =>
  new Response(corpo, { status: 200, headers: { 'content-type': tipo } });

function sorgente(nome = 'verbale.pdf'): SorgenteFile & {
  urlAnteprima: ReturnType<typeof vi.fn<() => Promise<string>>>;
  urlScaricamento: ReturnType<typeof vi.fn<() => Promise<string>>>;
} {
  return {
    nome,
    urlAnteprima: vi.fn(() => Promise.resolve('http://localhost/firmato?anteprima')),
    urlScaricamento: vi.fn(() => Promise.resolve('http://localhost/firmato?scarica')),
  };
}

function apri(s: SorgenteFile) {
  render(
    <main>
      <ApriFile sorgente={s}>Apri il file</ApriFile>
    </main>,
  );
  const pulsante = screen.getByRole('button', { name: 'Apri il file' });
  pulsante.focus();
  fireEvent.click(pulsante);
  return pulsante;
}

const pdf = () => contenuto('%PDF-1.7\nprova', 'application/pdf');

describe('AnteprimaFile', () => {
  it('PDF: finestra a schermo intero, nessun download finché non si sceglie "Scarica"', async () => {
    fetchFinto.mockResolvedValue(pdf());
    const s = sorgente();
    const pulsante = apri(s);
    const finestra = screen.getByRole('dialog', { name: 'verbale.pdf' });
    expect(finestra.getAttribute('aria-modal')).toBe('true');
    // Il focus va su "Chiudi"; la pagina sotto è inerte.
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Chiudi' }));
    expect(screen.getByRole('main', { hidden: true }).parentElement?.inert).toBe(true);

    expect(await screen.findByText('Pagina 1 di 3')).toBeDefined();
    expect(s.urlAnteprima).toHaveBeenCalledTimes(1);
    expect(fetchFinto.mock.calls[0]?.[0]).toBe('http://localhost/firmato?anteprima');
    expect(apriPdf).toHaveBeenCalledTimes(1);
    // F-270: tutte le pagine una sotto l'altra, alla dimensione reale.
    await waitFor(() => {
      expect(disegna.mock.calls.map(([n, , scala]) => [n, scala])).toEqual([
        [1, 1],
        [2, 1],
        [3, 1],
      ]);
    });
    expect(screen.getAllByRole('img', { name: /^Pagina \d di 3 di verbale.pdf$/ })).toHaveLength(3);
    expect(s.urlScaricamento).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Pagina successiva' }));
    expect(screen.getByText('Pagina 2 di 3')).toBeDefined();
    // Zoom: si ingrandisce e si rimpicciolisce, anche con Ctrl e rotella o scegliendo dall'elenco.
    const zoom = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Zoom' });
    const ultimaScala = () => disegna.mock.calls.at(-1)?.[2];
    expect(zoom.value).toBe('100');
    fireEvent.click(screen.getByRole('button', { name: 'Ingrandisci' }));
    expect(zoom.value).toBe('125');
    await waitFor(() => {
      expect(ultimaScala()).toBe(1.25);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Riduci' }));
    fireEvent.click(screen.getByRole('button', { name: 'Riduci' }));
    expect(zoom.value).toBe('90');
    fireEvent.change(zoom, { target: { value: '50' } });
    await waitFor(() => {
      expect(ultimaScala()).toBe(0.5);
    });
    const riquadro = zoom.closest('[role="dialog"]')?.querySelector('ol')?.parentElement;
    if (!riquadro) throw new Error('riquadro assente');
    // Solo con Ctrl: la rotella da sola scorre.
    expect(fireEvent.wheel(riquadro, { deltaY: -100 })).toBe(true);
    expect(zoom.value).toBe('50');
    expect(fireEvent.wheel(riquadro, { deltaY: -100, ctrlKey: true })).toBe(false);
    expect(zoom.value).toBe('61');

    fireEvent.click(screen.getByRole('button', { name: 'Scarica' }));
    await waitFor(() => {
      expect(click).toHaveBeenCalledWith('http://localhost/firmato?scarica', '');
    });
    expect(s.urlScaricamento).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog')).toBeDefined();

    // Esc chiude e il focus torna al pulsante che l'ha aperta.
    fireEvent.keyDown(finestra, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(pulsante);
    expect(pulsante.closest('main')?.parentElement?.inert).toBe(false);
  });

  it('accessibile: titolo collegato, Tab resta nella finestra, nessuna violazione grave', async () => {
    fetchFinto.mockResolvedValue(
      contenuto(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/png'),
    );
    apri(sorgente('planimetria.png'));
    const immagine = await screen.findByRole('img', { name: 'Anteprima di planimetria.png' });
    expect(immagine.getAttribute('src')).toBe('blob:anteprima-1');
    const chiudi = screen.getByRole('button', { name: 'Chiudi' });
    const riduci = screen.getByRole('button', { name: 'Riduci' });
    const ingrandisci = screen.getByRole('button', { name: 'Ingrandisci' });
    // Tab dall'ultimo elemento torna al primo, Maiusc+Tab dal primo va all'ultimo.
    chiudi.focus();
    fireEvent.keyDown(chiudi, { key: 'Tab' });
    expect(document.activeElement).toBe(riduci);
    fireEvent.keyDown(riduci, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(chiudi);
    // Lo zoom parte dalla misura vera dell'immagine.
    Object.defineProperties(immagine, {
      naturalWidth: { value: 640 },
      naturalHeight: { value: 480 },
    });
    fireEvent.load(immagine);
    expect(immagine.style.width).toBe('640px');
    fireEvent.click(riduci);
    expect(immagine.style.width).toBe('576px');
    fireEvent.click(ingrandisci);
    fireEvent.click(ingrandisci);
    expect(immagine.style.width).toBe('800px');

    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.click(chiudi);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:anteprima-1');
  });

  it('testo e CSV come testo semplice (mai interpretato come HTML)', async () => {
    fetchFinto.mockResolvedValue(contenuto('nome;nota\nfrigo;<b>attenzione</b>', 'text/csv'));
    apri(sorgente('audit.csv'));
    expect(await screen.findByText(/frigo;<b>attenzione<\/b>/)).toBeDefined();
    expect(screen.getByRole('dialog').querySelector('b')).toBeNull();
  });

  it('Word: convertito e sanificato prima di entrare nella pagina', async () => {
    wordInHtml.mockResolvedValue(
      '<h1>Manuale HACCP</h1><p onclick="x()">Testo</p><script>window.x = 1</script>',
    );
    const docx = new Uint8Array([
      0x50,
      0x4b,
      0x03,
      0x04,
      ...new TextEncoder().encode('word/document.xml'),
    ]);
    fetchFinto.mockResolvedValue(contenuto(docx, 'application/octet-stream'));
    apri(sorgente('manuale.docx'));
    expect(await screen.findByRole('heading', { name: 'Manuale HACCP' })).toBeDefined();
    const word = screen.getByTestId('anteprima-word');
    expect(word.innerHTML).toBe('<h1>Manuale HACCP</h1><p>Testo</p>');
    // Il documento entra nel DOM prima del nuovo render di React: l'avviso va atteso.
    expect(await screen.findByText(/Anteprima semplificata/)).toBeDefined();
  });

  it('ZIP: elenco dei file; tipi non visualizzabili: messaggio e "Scarica"', async () => {
    fetchFinto.mockResolvedValue(
      contenuto(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2]), 'application/zip'),
    );
    apri(sorgente('pacchetto.zip'));
    expect(
      await screen.findByText(/Archivio compresso: l’elenco dei file non è disponibile/),
    ).toBeDefined();
    cleanup();

    const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]);
    fetchFinto.mockResolvedValue(contenuto(ole, 'application/msword'));
    const s = sorgente('vecchio.doc');
    apri(s);
    expect(
      await screen.findByText(/Anteprima non disponibile per questo tipo di file/),
    ).toBeDefined();
    expect(screen.getByText('Dimensione: 10 byte')).toBeDefined();
    expect(click).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Scarica' }));
    await waitFor(() => {
      expect(click).toHaveBeenCalledTimes(1);
    });
  });

  it('antivirus: file non ancora verificato ⇒ avviso; file infetto ⇒ "Scarica" disattivato', async () => {
    const s = sorgente();
    s.urlAnteprima.mockRejectedValue(new ErroreApi(409, 'FILE_NON_VERIFICATO', 'x'));
    apri(s);
    expect(
      await screen.findByText(/controllo antivirus del file non è ancora concluso/),
    ).toBeDefined();
    expect(fetchFinto).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Scarica' }).hasAttribute('disabled')).toBe(false);
    cleanup();

    const infetto = sorgente();
    infetto.urlAnteprima.mockRejectedValue(new ErroreApi(422, 'FILE_INFETTO', 'x'));
    apri(infetto);
    expect(await screen.findByText(/l’antivirus ha rilevato un contenuto dannoso/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Scarica' }).hasAttribute('disabled')).toBe(true);
  });

  it('errore di lettura dallo storage ⇒ messaggio, la finestra resta chiudibile', async () => {
    fetchFinto.mockResolvedValue(new Response('negato', { status: 403 }));
    apri(sorgente());
    expect(await screen.findByRole('alert')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Chiudi' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
