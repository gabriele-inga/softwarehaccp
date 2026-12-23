/** F-432: selettore dell'azienda con ricerca: filtro senza accenti, tastiera, scelta, ARIA, axe. */
import '../i18n/index.js';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  filtraAziende,
  SceltaAziendaConRicerca,
  type VoceAzienda,
} from './SceltaAziendaConRicerca.js';

afterEach(cleanup);

const AZIENDE: VoceAzienda[] = [
  { id: 'a1', nome: 'Trattoria da Esempio S.r.l.', dettaglio: 'Titolare', sigla: 'TE' },
  { id: 'a2', nome: 'Caffè Città', dettaglio: 'Consulente', sigla: 'CC' },
  { id: 'a3', nome: 'Pizzeria del Corso', sigla: 'PC' },
  ...Array.from({ length: 27 }, (_, i) => ({
    id: `b${String(i)}`,
    nome: `Bar Numero ${String(i + 1)}`,
  })),
];

function monta(corrente = 'a1') {
  const onScegli = vi.fn<(id: string) => void>();
  render(<SceltaAziendaConRicerca aziende={AZIENDE} corrente={corrente} onScegli={onScegli} />);
  const pulsante = screen.getByRole('button', { name: /Cambia azienda/ });
  return { onScegli, pulsante };
}

const campo = () => screen.getByRole('combobox', { name: 'Cerca un’azienda per nome' });
const opzioni = () => within(screen.getByRole('listbox')).getAllByRole('option');

describe('filtraAziende', () => {
  it('ignora maiuscole e accenti e vuole tutte le parole', () => {
    expect(filtraAziende(AZIENDE, 'CAFFE citta').map((a) => a.id)).toEqual(['a2']);
    expect(filtraAziende(AZIENDE, 'città').map((a) => a.id)).toEqual(['a2']);
    expect(filtraAziende(AZIENDE, 'corso pizz').map((a) => a.id)).toEqual(['a3']);
    expect(filtraAziende(AZIENDE, 'numero 2')).toHaveLength(10); // 2, 12, 20–27
    expect(filtraAziende(AZIENDE, '  ')).toHaveLength(30);
    expect(filtraAziende(AZIENDE, 'nessuna così')).toEqual([]);
  });
});

describe('SceltaAziendaConRicerca', () => {
  it('chiuso mostra l’azienda attiva; aperto ha campo combobox, elenco e opzione attiva', () => {
    const { pulsante } = monta('a2');
    expect(pulsante.textContent).toContain('Caffè Città');
    expect(pulsante.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(pulsante);
    expect(pulsante.getAttribute('aria-expanded')).toBe('true');
    const c = campo();
    expect(document.activeElement).toBe(c);
    expect(c.getAttribute('aria-autocomplete')).toBe('list');
    expect(c.getAttribute('aria-controls')).toBe(screen.getByRole('listbox').id);
    expect(opzioni()).toHaveLength(30);
    // All'apertura è evidenziata l'azienda attiva, segnata anche per il lettore di schermo.
    const attiva = document.getElementById(c.getAttribute('aria-activedescendant') ?? '');
    expect(attiva?.textContent).toContain('Caffè Città');
    expect(attiva?.getAttribute('aria-selected')).toBe('true');
    expect(attiva?.textContent).toContain('attiva');
  });

  it('filtra mentre si scrive e annuncia quante aziende trova', () => {
    const { pulsante } = monta();
    fireEvent.click(pulsante);
    fireEvent.change(campo(), { target: { value: 'citta' } });
    expect(opzioni()).toHaveLength(1);
    expect(opzioni()[0]?.textContent).toContain('Caffè Città');
    expect(screen.getByRole('status').textContent).toContain('1 azienda');
    fireEvent.change(campo(), { target: { value: 'zzz' } });
    expect(within(screen.getByRole('listbox')).queryAllByRole('option')).toHaveLength(0);
    expect(screen.getByRole('status').textContent).toContain('Nessuna azienda con «zzz».');
    expect(campo().hasAttribute('aria-activedescendant')).toBe(false);
  });

  it('da tastiera: freccia apre, frecce scorrono, Invio sceglie e il focus torna al pulsante', () => {
    const { pulsante, onScegli } = monta();
    pulsante.focus();
    fireEvent.keyDown(pulsante, { key: 'ArrowDown' });
    fireEvent.change(campo(), { target: { value: 'bar numero 1' } });
    // «Bar Numero 1», «… 10» … «… 19», «… 21»: la prima è attiva, la freccia su gira all'ultima.
    const attivaOra = () =>
      document.getElementById(campo().getAttribute('aria-activedescendant') ?? '');
    expect(attivaOra()?.textContent).toContain('Bar Numero 1');
    fireEvent.keyDown(campo(), { key: 'ArrowDown' });
    expect(attivaOra()?.textContent).toContain('Bar Numero 10');
    fireEvent.keyDown(campo(), { key: 'ArrowUp' });
    fireEvent.keyDown(campo(), { key: 'ArrowUp' });
    expect(attivaOra()?.textContent).toContain('Bar Numero 21');
    fireEvent.keyDown(campo(), { key: 'Enter' });
    expect(onScegli).toHaveBeenCalledWith('b20');
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(document.activeElement).toBe(pulsante);
  });

  it('Esc chiude senza scegliere e riporta il focus al pulsante', () => {
    const { pulsante, onScegli } = monta();
    fireEvent.click(pulsante);
    fireEvent.keyDown(campo(), { key: 'Escape' });
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(document.activeElement).toBe(pulsante);
    expect(onScegli).not.toHaveBeenCalled();
  });

  it('con il clic (o il tocco) su una voce sceglie; l’azienda già attiva non riapre nulla', () => {
    const { pulsante, onScegli } = monta();
    fireEvent.click(pulsante);
    fireEvent.change(campo(), { target: { value: 'pizzeria' } });
    fireEvent.click(opzioni()[0] as HTMLElement);
    expect(onScegli).toHaveBeenCalledWith('a3');
    fireEvent.click(pulsante);
    fireEvent.change(campo(), { target: { value: 'trattoria' } });
    fireEvent.click(opzioni()[0] as HTMLElement);
    expect(onScegli).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('nessuna violazione axe con l’elenco aperto', async () => {
    const { pulsante } = monta();
    fireEvent.click(pulsante);
    fireEvent.change(campo(), { target: { value: 'bar' } });
    const esito = await axe.run(document.body, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(esito.violations).toEqual([]);
  });
});
