/** F-270: pezzi comuni delle pagine di dettaglio a due colonne. */
import '../../i18n/index.js';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Dato, DueColonne, IndiceSezioni, Riepilogo } from './Dettaglio.js';

afterEach(cleanup);

/** Vero se `a` viene prima di `b` nel documento. */
const prima = (a: HTMLElement, b: HTMLElement) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('pagina di dettaglio a due colonne', () => {
  it('il riepilogo viene prima del contenuto, o dopo quando salva ciò che si compila in pagina', () => {
    const { rerender } = render(<DueColonne lato={<p>lato</p>}>contenuto</DueColonne>);
    expect(prima(screen.getByText('lato'), screen.getByText('contenuto'))).toBe(true);
    rerender(
      <DueColonne latoInFondo lato={<p>lato</p>}>
        contenuto
      </DueColonne>,
    );
    expect(prima(screen.getByText('contenuto'), screen.getByText('lato'))).toBe(true);
  });

  it('il riepilogo è una regione con le sue voci; senza azioni non lascia un blocco vuoto', () => {
    render(
      <Riepilogo stato={<span>Attivo</span>}>
        <Dato etichetta="Matricola">SN-1</Dato>
      </Riepilogo>,
    );
    const riepilogo = screen.getByRole('region', { name: 'Riepilogo' });
    expect(within(riepilogo).getByText('Matricola').nextElementSibling?.textContent).toBe('SN-1');
    expect(within(riepilogo).queryByRole('button')).toBeNull();
  });

  it('l’indice porta alle sezioni con un collegamento per voce', () => {
    render(
      <IndiceSezioni
        voci={[
          { id: 'a', etichetta: 'Fasi', conteggio: 3 },
          { id: 'b', etichetta: 'Cottura', sotto: true },
        ]}
      />,
    );
    const voci = within(screen.getByRole('navigation', { name: 'In questa pagina' })).getAllByRole(
      'link',
    );
    expect(voci.map((v) => [v.getAttribute('href'), v.textContent.trim()])).toEqual([
      ['#a', 'Fasi 3'],
      ['#b', 'Cottura'],
    ]);
  });
});
