// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { queryEtichetteUsate, queryNote, queryPromemoria } from '../../api/lavoro.js';
import { lavoro as t } from '../../i18n/lavoro.js';
import { servizioFinto, SESSIONE } from '../../test/aiuti.js';
import { OGGI } from '../../test/aziende.js';
import {
  elencoPromemoria,
  etichettaUsata,
  monta,
  nota,
  note,
  OPERATORI,
  promemoria,
} from '../../test/lavoro.js';
import { ID, referente } from '../../test/scheda.js';
import { ElencoPromemoria } from './ElencoPromemoria.js';
import { GestioneEtichette } from './GestioneEtichette.js';
import { Note } from './Note.js';
import { PromemoriaAzienda } from './Promemoria.js';
import { ElencoReferenti } from './Referenti.js';

/**
 * Un modulo aperto non vive nella sua riga: se la riga sparisce dall'elenco (l'altro l'ha chiusa o
 * eliminata), ciò che si sta scrivendo resta. Qui la riga si toglie dalla memoria, come farà
 * l'aggiornamento automatico.
 */
const RISPOSTE = {
  'GET /api/sessione': { corpo: SESSIONE },
  'GET /api/operatori': OPERATORI,
  [`GET /api/aziende/${ID}/note`]: note([nota()]),
  [`GET /api/promemoria?aziendaId=${ID}`]: elencoPromemoria([promemoria()]),
  'GET /api/promemoria': elencoPromemoria([promemoria()]),
  'GET /api/etichette': { corpo: { etichette: [etichettaUsata()] } },
};
const pannello = () => within(screen.getByRole('dialog'));
const premi = (nome: string) => {
  fireEvent.click(screen.getByRole('button', { name: nome }));
};
const scrivi = (campo: string, testo: string) => {
  fireEvent.change(pannello().getByLabelText(campo), { target: { value: testo } });
};
/** Preme come chi usa la tastiera: il focus è sul pulsante. */
const premiConFocus = (nome: string) => {
  screen.getByRole('button', { name: nome }).focus();
  premi(nome);
};
const annulla = () => {
  fireEvent.click(pannello().getByRole('button', { name: 'Annulla' }));
};
const focusSulTitolo = async (titolo: string) => {
  await waitFor(() => {
    expect(document.activeElement?.tagName).toBe('H2');
    expect(document.activeElement?.textContent).toBe(titolo);
  });
  expect(document.activeElement?.getAttribute('tabindex')).toBe('-1');
};
const valore = (campo: string) =>
  pannello().getByLabelText<HTMLInputElement | HTMLTextAreaElement>(campo).value;

describe('un modulo aperto resta anche se la sua riga sparisce', () => {
  it('la nota che si sta modificando', async () => {
    servizioFinto(RISPOSTE);
    const { queryClient } = monta(<Note aziendaId={ID} />);
    await screen.findByText('Ha chiamato il titolare.');
    premi(t.comune.modifica);
    scrivi(t.note.testo, 'Testo a metà');
    act(() => {
      queryClient.setQueryData(
        queryNote(ID).queryKey,
        (d) => d && { ...d, pages: [note([]).corpo] },
      );
    });
    expect(await screen.findByText(t.note.vuota)).toBeTruthy();
    expect(valore(t.note.testo)).toBe('Testo a metà');
  });

  it.each([
    ['nella scheda', <PromemoriaAzienda key="a" aziendaId={ID} oggi={OGGI} />, { aziendaId: ID }],
    [
      'nella pagina Promemoria',
      <ElencoPromemoria key="b" filtri={{}} onFiltri={() => undefined} />,
      {},
    ],
  ])('il promemoria che si sta modificando o chiudendo, %s', async (_dove, pezzo, filtri) => {
    servizioFinto(RISPOSTE);
    const { queryClient } = monta(pezzo);
    const imposta = (elenco: Parameters<typeof elencoPromemoria>[0]) => {
      act(() => {
        queryClient.setQueryData(queryPromemoria(filtri).queryKey, elencoPromemoria(elenco).corpo);
      });
    };
    const titolo = 'Richiamare il titolare';
    const moduli = [
      [t.comune.modifica, t.promemoria.cheCosa],
      [t.promemoria.segnaFatto, t.fatto.comeAndata],
    ] as const;
    await screen.findByText(titolo);
    for (const [azione, campo] of moduli) {
      const pulsante = t.promemoria.di(azione, titolo);
      premi(pulsante);
      scrivi(campo, 'Testo a metà');
      imposta([]);
      await waitFor(() => {
        expect(screen.queryByRole('button', { name: pulsante })).toBeNull();
      });
      expect(valore(campo)).toBe('Testo a metà');
      imposta([promemoria()]);
      await screen.findByRole('button', { name: pulsante });
      fireEvent.click(pannello().getByRole('button', { name: 'Annulla' }));
      fireEvent.click(screen.getByRole('button', { name: t.comune.uscita.esci }));
      expect(screen.queryByRole('dialog')).toBeNull();
    }
  });

  it('il referente che si sta modificando', async () => {
    servizioFinto(RISPOSTE);
    let togli: () => void = () => undefined;
    const Pagina = () => {
      const [referenti, setReferenti] = useState([referente()]);
      togli = () => {
        setReferenti([]);
      };
      return <ElencoReferenti aziendaId={ID} referenti={referenti} />;
    };
    monta(<Pagina />);
    await screen.findByText('Referente Uno');
    premi(t.promemoria.di(t.comune.modifica, 'Referente Uno'));
    scrivi(t.referenti.ruolo, 'Ruolo a metà');
    act(() => {
      togli();
    });
    expect(screen.queryByText('Referente Uno')).toBeNull();
    expect(valore(t.referenti.ruolo)).toBe('Ruolo a metà');
  });

  it('l’etichetta che si sta modificando', async () => {
    servizioFinto(RISPOSTE);
    const { queryClient } = monta(<GestioneEtichette />);
    await screen.findByText('Catena');
    premi(t.promemoria.di(t.comune.modifica, 'Catena'));
    scrivi(t.etichette.nome, 'Nome a metà');
    act(() => {
      queryClient.setQueryData(queryEtichetteUsate.queryKey, { etichette: [] });
    });
    expect(await screen.findByText(t.etichette.nessuna)).toBeTruthy();
    expect(valore(t.etichette.nome)).toBe('Nome a metà');
  });
});

describe('alla chiusura del modulo il focus non torna all’inizio della pagina', () => {
  const aperte = async () => {
    const servizio = servizioFinto(RISPOSTE);
    const { queryClient } = monta(<Note aziendaId={ID} />);
    await screen.findByText('Ha chiamato il titolare.');
    const togli = () => {
      act(() => {
        queryClient.setQueryData(
          queryNote(ID).queryKey,
          (d) => d && { ...d, pages: [note([]).corpo] },
        );
      });
    };
    return { servizio, togli };
  };

  it.each([t.comune.modifica, t.comune.elimina])(
    '%s: la riga è sparita mentre era aperto, si va al titolo della sezione',
    async (azione) => {
      const { togli } = await aperte();
      premiConFocus(azione);
      togli();
      await screen.findByText(t.note.vuota);
      annulla();
      await focusSulTitolo(t.note.titolo);
    },
  );

  it('la riga c’è ancora: si torna al pulsante che ha aperto', async () => {
    await aperte();
    premiConFocus(t.comune.modifica);
    annulla();
    await act(() => Promise.resolve());
    expect(document.activeElement).toBe(screen.getByRole('button', { name: t.comune.modifica }));
  });

  it('la nota eliminata da me: la riga sparisce dopo la chiusura, si va al titolo', async () => {
    const { servizio } = await aperte();
    servizio.imposta('DELETE /api/note/n1', { stato: 204 });
    premiConFocus(t.comune.elimina);
    fireEvent.click(pannello().getByRole('button', { name: t.comune.elimina }));
    await screen.findByText(t.note.vuota);
    await focusSulTitolo(t.note.titolo);
  });

  it('chi intanto è andato altrove resta dov’è', async () => {
    const { togli } = await aperte();
    premiConFocus(t.comune.modifica);
    annulla();
    await act(() => Promise.resolve());
    const campo = screen.getByLabelText(t.note.nuova);
    campo.focus();
    togli();
    await screen.findByText(t.note.vuota);
    expect(document.activeElement).toBe(campo);
  });

  it('nella pagina Promemoria, sparito anche il gruppo, si va al primo titolo rimasto', async () => {
    servizioFinto(RISPOSTE);
    const { queryClient } = monta(<ElencoPromemoria filtri={{}} onFiltri={() => undefined} />);
    const pulsante = t.promemoria.di(t.comune.modifica, 'Richiamare il titolare');
    await screen.findByRole('button', { name: pulsante });
    premiConFocus(pulsante);
    act(() => {
      queryClient.setQueryData(queryPromemoria({}).queryKey, elencoPromemoria([]).corpo);
    });
    await screen.findByText(t.promemoria.vuoto.titolo);
    annulla();
    await waitFor(() => {
      expect(document.activeElement?.tagName).toMatch(/^H[12]$/);
    });
  });
});
