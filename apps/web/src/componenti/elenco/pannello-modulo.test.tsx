/** F-270: la domanda «Chiudere senza salvare?» vale anche per righe tolte, aggiunte o spostate. */
import '../../i18n/index.js';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PannelloModulo } from './PannelloModulo.js';

afterEach(cleanup);

const chiudi = vi.fn();

function Righe() {
  const [righe, setRighe] = useState(['Lavare', 'Asciugare']);
  const [dettagli, setDettagli] = useState(false);
  return (
    <PannelloModulo
      titolo="Nuova procedura"
      azione="Salva"
      azioneInCorso="Salvo…"
      inCorso={false}
      onChiudi={chiudi}
      onInvia={() => undefined}
    >
      {righe.map((riga) => (
        <input key={riga} aria-label={riga} defaultValue={riga} />
      ))}
      <button type="button" onClick={() => setRighe((r) => [...r].reverse())}>
        Sposta giù
      </button>
      <button type="button" onClick={() => setRighe((r) => r.slice(1))}>
        Togli
      </button>
      <button type="button" onClick={() => setRighe((r) => [...r, 'Riporre'])}>
        Aggiungi
      </button>
      <button type="button" onClick={() => setDettagli(!dettagli)}>
        Dettagli
      </button>
      {dettagli ? <p>Spiegazione</p> : null}
    </PannelloModulo>
  );
}

/** Preme il pulsante e aspetta il disegno che ne segue, quando si confronta il modulo. */
async function premi(nome: string) {
  fireEvent.click(screen.getByRole('button', { name: nome }));
  await act(() => new Promise((fatto) => requestAnimationFrame(() => fatto(undefined))));
}

describe('PannelloModulo (F-270)', () => {
  it.each(['Sposta giù', 'Togli', 'Aggiungi'])('«%s» conta come una modifica', async (nome) => {
    chiudi.mockReset();
    render(<Righe />);
    await premi(nome);
    fireEvent.click(screen.getByRole('button', { name: 'Annulla' }));
    expect(screen.getByRole('alertdialog')).toBeDefined();
    expect(chiudi).not.toHaveBeenCalled();
  });

  it('un pulsante che non cambia i dati non fa comparire la domanda', async () => {
    chiudi.mockReset();
    render(<Righe />);
    await premi('Dettagli');
    expect(screen.getByText('Spiegazione')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Annulla' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(chiudi).toHaveBeenCalledTimes(1);
  });
});
