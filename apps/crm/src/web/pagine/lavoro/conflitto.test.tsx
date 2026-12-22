// @vitest-environment jsdom
/** F-356: note, promemoria e referenti cambiati da un altro mentre erano aperti. */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queryScheda } from '../../api/query.js';
import { it as testi } from '../../i18n/it.js';
import { lavoro } from '../../i18n/lavoro.js';
import { NON_AUTENTICATO, servizioFinto, SESSIONE } from '../../test/aiuti.js';
import {
  elencoPromemoria,
  ID_ALTRO,
  monta,
  nota,
  note,
  OPERATORI,
  promemoria,
  rifiuto,
} from '../../test/lavoro.js';
import { ID, referente, scheda } from '../../test/scheda.js';
import { Note } from './Note.js';
import { PromemoriaAzienda } from './Promemoria.js';
import { ElencoReferenti } from './Referenti.js';

const t = lavoro.conflitto;
const c = lavoro.comune;
const OGGI = '2026-12-21';
const ALTRO = { id: ID_ALTRO, nome: 'Operatore Due' };
const RISPOSTE = { 'GET /api/sessione': { corpo: SESSIONE }, 'GET /api/operatori': OPERATORI };
const CAMBIATO = rifiuto(409, 'CAMBIATO_NEL_FRATTEMPO');
const NON_TROVATO = rifiuto(404, 'NON_TROVATO');

const pulsante = (nome: string) => screen.queryByRole('button', { name: nome });
const premi = (nome: string) => {
  fireEvent.click(screen.getByRole('button', { name: nome }));
};
/** Dentro la finestra aperta: dietro ci sono pulsanti con lo stesso nome. */
const conferma = (nome: string) => {
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: nome }));
};
const campo = (nome: string) => screen.getByLabelText<HTMLInputElement>(nome);
const scrivi = (nome: string, value: string) => {
  fireEvent.change(campo(nome), { target: { value } });
};
/** L'invio è finito: i pulsanti hanno di nuovo il loro nome. */
const finito = () =>
  waitFor(() => {
    expect(pulsante(c.salvataggio) ?? pulsante(testi.comune.attendere)).toBeNull();
  });
const comparso = async () => {
  const riquadro = await screen.findByRole('group', { name: t.avviso });
  await finito();
  return riquadro;
};
/** Quanto è andato avanti l'orologio della pagina rispetto a quello vero. */
let avantiDi = 0;
const passaUnSecondo = () => {
  avantiDi += 1000;
};
/** L'avviso, quando chi scrive ha avuto il tempo di leggerlo. */
const avviso = async () => {
  const riquadro = await comparso();
  passaUnSecondo();
  return riquadro;
};
beforeEach(() => {
  avantiDi = 0;
  const vero = performance.now.bind(performance);
  vi.spyOn(performance, 'now').mockImplementation(() => vero() + avantiDi);
});
const chiusa = () =>
  waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });

describe('note', () => {
  const LEGGI = `GET /api/aziende/${ID}/note`;
  const CREA = `POST /api/aziende/${ID}/note`;
  const CAMBIA = 'PUT /api/note/n1';
  const TOGLI = 'DELETE /api/note/n1';
  const dellAltro = (campi = {}) =>
    nota({
      testo: 'Testo dell’altro',
      tipo: 'accordo',
      modificataDa: ALTRO,
      modificataIl: '2026-12-21T10:00:00.000Z',
      versione: 2,
      ...campi,
    });
  const pronta = async () => {
    const servizio = servizioFinto({ ...RISPOSTE, [LEGGI]: note([nota()]) });
    const pagina = monta(<Note aziendaId={ID} />);
    await screen.findByText('Ha chiamato il titolare.');
    return { servizio, ...pagina };
  };
  const inConflitto = async () => {
    const p = await pronta();
    p.servizio.imposta(CAMBIA, CAMBIATO);
    p.servizio.imposta(LEGGI, note([dellAltro()]));
    premi(c.modifica);
    scrivi(lavoro.note.testo, 'Il mio testo');
    premi(c.salva);
    return { ...p, riquadro: await avviso() };
  };

  it('prima si vede il testo dell’altro; «Salva lo stesso» manda la versione appena vista', async () => {
    const { servizio, riquadro } = await inConflitto();
    expect(riquadro.textContent).toContain(t.nota.cambiata);
    expect(riquadro.textContent).toContain('modificata da Operatore Due, 21/12/2026, 11:00');
    expect(riquadro.querySelector('bdi')?.textContent).toBe('Testo dell’altro');
    expect(campo(lavoro.note.testo).value).toBe('Il mio testo');
    // Il focus è sull'avviso: un secondo Invio non conferma ciò che non si è ancora letto.
    expect(document.activeElement).toBe(riquadro);
    expect(pulsante(c.salva)).toBeNull();
    servizio.imposta(CAMBIA, { corpo: nota({ testo: 'Il mio testo', versione: 3 }) });
    premi(t.salvaLoStesso);
    await chiusa();
    expect(screen.getByText('Il mio testo')).toBeTruthy();
    expect(servizio.verso(CAMBIA).map((x) => x.corpo)).toEqual([
      { tipo: 'telefonata', testo: 'Il mio testo', versione: 1 },
      { tipo: 'telefonata', testo: 'Il mio testo', versione: 2 },
    ]);
  });

  it('se cambia ancora si mostra di nuovo, e il testo dell’altro resta testo', async () => {
    const { servizio } = await inConflitto();
    const cattivo = '<img src=x onerror=alert(1)>';
    servizio.imposta(LEGGI, note([dellAltro({ testo: cattivo, versione: 3 })]));
    premi(t.salvaLoStesso);
    await waitFor(() => {
      expect(screen.getByRole('group', { name: t.avviso }).textContent).toContain(cattivo);
    });
    expect(screen.getByRole('group', { name: t.avviso }).querySelector('img')).toBeNull();
    await finito();
    passaUnSecondo();
    servizio.imposta(CAMBIA, { corpo: nota({ versione: 4 }) });
    premi(t.salvaLoStesso);
    await chiusa();
    expect(servizio.verso(CAMBIA).map((x) => (x.corpo as { versione: number }).versione)).toEqual([
      1, 2, 3,
    ]);
  });

  it('doppio clic: il secondo non conferma una versione mai letta', async () => {
    const { servizio } = await pronta();
    servizio.imposta(CAMBIA, CAMBIATO);
    servizio.imposta(LEGGI, note([dellAltro()]));
    premi(c.modifica);
    scrivi(lavoro.note.testo, 'Il mio testo');
    premi(c.salva);
    await comparso();
    servizio.imposta(CAMBIA, { corpo: nota({ testo: 'Il mio testo', versione: 3 }) });
    premi(t.salvaLoStesso);
    premi(t.salvaLoStesso);
    await Promise.resolve();
    expect(servizio.verso(CAMBIA)).toHaveLength(1);
    expect(screen.getByRole('group', { name: t.avviso })).toBeTruthy();
    passaUnSecondo();
    premi(t.salvaLoStesso);
    await chiusa();
    expect(servizio.verso(CAMBIA)).toHaveLength(2);
  });

  it('doppio clic su una nota eliminata: il secondo non ne crea una nuova', async () => {
    const { servizio } = await pronta();
    servizio.imposta(CAMBIA, NON_TROVATO);
    servizio.imposta(CREA, { stato: 201, corpo: nota({ id: 'n2' }) });
    premi(c.modifica);
    scrivi(lavoro.note.testo, 'Il mio testo');
    premi(c.salva);
    await comparso();
    premi(t.nota.salvaNuova);
    await Promise.resolve();
    expect(servizio.verso(CREA)).toHaveLength(0);
    passaUnSecondo();
    premi(t.nota.salvaNuova);
    await chiusa();
    expect(servizio.verso(CREA)).toHaveLength(1);
  });

  it('doppio clic su «Elimina»: il secondo non elimina la versione nuova', async () => {
    const { servizio } = await pronta();
    servizio.imposta(TOGLI, CAMBIATO);
    servizio.imposta(LEGGI, note([dellAltro()]));
    premi(c.elimina);
    conferma(c.elimina);
    await comparso();
    servizio.imposta(TOGLI, { stato: 204 });
    conferma(t.eliminaLoStesso);
    await Promise.resolve();
    expect(servizio.verso(TOGLI)).toHaveLength(1);
    passaUnSecondo();
    conferma(t.eliminaLoStesso);
    await chiusa();
    expect(servizio.verso(TOGLI)).toHaveLength(2);
  });

  it('rimettere il testo di partenza dopo il conflitto è una modifica vera', async () => {
    const { servizio } = await inConflitto();
    scrivi(lavoro.note.testo, 'Ha chiamato il titolare.');
    servizio.imposta(CAMBIA, { corpo: nota({ versione: 3 }) });
    premi(t.salvaLoStesso);
    await chiusa();
    expect(servizio.verso(CAMBIA)[1]?.corpo).toEqual({
      tipo: 'telefonata',
      testo: 'Ha chiamato il titolare.',
      versione: 2,
    });
  });

  it('se la rilettura non riesce non si può salvare lo stesso: solo riprovare a leggere', async () => {
    const { servizio } = await pronta();
    servizio.imposta(CAMBIA, CAMBIATO);
    servizio.imposta(LEGGI, rifiuto(503, 'OCCUPATO'));
    premi(c.modifica);
    scrivi(lavoro.note.testo, 'Il mio testo');
    premi(c.salva);
    expect((await avviso()).textContent).toContain(t.daRileggere);
    expect(pulsante(t.salvaLoStesso)).toBeNull();
    servizio.imposta(LEGGI, note([dellAltro()]));
    premi(testi.comune.riprova);
    expect(await screen.findByRole('button', { name: t.salvaLoStesso })).toBeTruthy();
    // «Riprova» ha solo riletto.
    expect(servizio.verso(CAMBIA)).toHaveLength(1);
    expect(campo(lavoro.note.testo).value).toBe('Il mio testo');
  });

  it('chi annulla dopo un conflitto trova nell’elenco il testo dell’altro', async () => {
    await inConflitto();
    conferma(testi.comune.annulla);
    fireEvent.click(await screen.findByRole('button', { name: c.uscita.esci }));
    await chiusa();
    expect(await screen.findByText('Testo dell’altro')).toBeTruthy();
    expect(screen.queryByText('Il mio testo')).toBeNull();
  });

  it('eliminata intanto: il testo resta e si salva come nota nuova', async () => {
    const { servizio } = await pronta();
    servizio.imposta(CAMBIA, NON_TROVATO);
    servizio.imposta(CREA, rifiuto(503, 'OCCUPATO'));
    premi(c.modifica);
    scrivi(lavoro.note.testo, 'Il mio testo');
    premi(c.salva);
    expect((await avviso()).textContent).toContain(t.nota.sparita);
    // L'elenco non si rilegge con il pannello aperto: la riga sparirebbe, e con lei il testo.
    expect(servizio.verso(LEGGI)).toHaveLength(1);
    premi(t.nota.salvaNuova);
    expect((await screen.findByRole('alert')).textContent).toContain(testi.errori.occupato);
    expect(campo(lavoro.note.testo).value).toBe('Il mio testo');
    const nuova = nota({ id: 'n2', testo: 'Il mio testo' });
    servizio.imposta(CREA, { stato: 201, corpo: nuova });
    servizio.imposta(LEGGI, note([nuova]));
    premi(t.nota.salvaNuova);
    await chiusa();
    await waitFor(() => {
      expect(screen.getAllByRole('listitem')).toHaveLength(1);
    });
    expect(screen.getByRole('listitem').textContent).toContain('Il mio testo');
    const [a, b] = servizio.verso(CREA).map((x) => (x.corpo as { chiave: string }).chiave);
    expect(b).toBe(a);
  });

  it('204: era già stata salvata, nessun conflitto e si rilegge', async () => {
    const { servizio } = await pronta();
    servizio.imposta(CAMBIA, { stato: 204 });
    servizio.imposta(LEGGI, note([nota({ testo: 'Il mio testo', versione: 2 })]));
    premi(c.modifica);
    scrivi(lavoro.note.testo, 'Il mio testo');
    premi(c.salva);
    await chiusa();
    expect(await screen.findByText('Il mio testo')).toBeTruthy();
    expect(servizio.verso(LEGGI)).toHaveLength(2);
  });

  it('una nota vecchia si cerca nei pezzi successivi', async () => {
    const { servizio } = await pronta();
    servizio.imposta(CAMBIA, CAMBIATO);
    servizio.imposta(LEGGI, note([nota({ id: 'n9', testo: 'più recente' })], true));
    servizio.imposta(`${LEGGI}?primaDi=n9`, note([dellAltro()]));
    premi(c.modifica);
    scrivi(lavoro.note.testo, 'Il mio testo');
    premi(c.salva);
    expect((await avviso()).textContent).toContain('Testo dell’altro');
  });

  it('elimina: prima il testo nuovo, poi «Elimina lo stesso» con la versione vista', async () => {
    const { servizio } = await pronta();
    servizio.imposta(TOGLI, CAMBIATO);
    servizio.imposta(LEGGI, note([dellAltro()]));
    premi(c.elimina);
    conferma(c.elimina);
    expect((await avviso()).textContent).toContain('Testo dell’altro');
    servizio.imposta(TOGLI, { stato: 204 });
    conferma(t.eliminaLoStesso);
    await chiusa();
    expect(screen.getByText(lavoro.note.vuota)).toBeTruthy();
    expect(servizio.verso(TOGLI).map((x) => x.corpo)).toEqual([{ versione: 1 }, { versione: 2 }]);
  });

  it('elimina una nota già eliminata: lo dice, e si può solo chiudere', async () => {
    const { servizio } = await pronta();
    servizio.imposta(TOGLI, NON_TROVATO);
    servizio.imposta(LEGGI, note([]));
    premi(c.elimina);
    conferma(c.elimina);
    expect((await avviso()).textContent).toContain(t.giaEliminato);
    expect(within(screen.getByRole('dialog')).getAllByRole('button')).toHaveLength(1);
    conferma(testi.comune.chiudi);
    expect(await screen.findByText(lavoro.note.vuota)).toBeTruthy();
  });

  it('sessione finita durante la rilettura: si va all’accesso e il testo sparisce', async () => {
    const { servizio } = await pronta();
    servizio.imposta(CAMBIA, CAMBIATO);
    servizio.imposta(LEGGI, NON_AUTENTICATO);
    premi(c.modifica);
    scrivi(lavoro.note.testo, 'Testo riservato');
    premi(c.salva);
    expect(await screen.findByText('/accedi')).toBeTruthy();
    expect(document.body.innerHTML).not.toContain('riservato');
  });
});

describe('promemoria', () => {
  const LEGGI = `GET /api/promemoria?aziendaId=${ID}`;
  const CAMBIA = 'PUT /api/promemoria/p1';
  const apri = async () => {
    const servizio = servizioFinto({ ...RISPOSTE, [LEGGI]: elencoPromemoria([promemoria()]) });
    monta(<PromemoriaAzienda aziendaId={ID} oggi={OGGI} />);
    const modifica = lavoro.promemoria.di(c.modifica, 'Richiamare il titolare');
    fireEvent.click(await screen.findByRole('button', { name: modifica }));
    return servizio;
  };
  const dellAltro = elencoPromemoria([
    promemoria({
      titolo: 'Mandare il listino',
      scadenza: '2027-01-10',
      assegnatario: { ...ALTRO, attivo: true },
      versione: 2,
    }),
  ]);

  it('«Salva lo stesso» manda solo i miei campi, anche se tornano com’erano', async () => {
    const servizio = await apri();
    servizio.imposta(CAMBIA, CAMBIATO);
    servizio.imposta(LEGGI, dellAltro);
    scrivi(lavoro.promemoria.cheCosa, 'Il mio titolo');
    premi(c.salva);
    const testo = (await avviso()).textContent;
    for (const x of ['Mandare il listino', '10/01/2027', 'Operatore Due', t.salvandoCampi]) {
      expect(testo).toContain(x);
    }
    scrivi(lavoro.promemoria.cheCosa, 'Richiamare il titolare');
    servizio.imposta(CAMBIA, { corpo: promemoria({ versione: 3 }) });
    premi(t.salvaLoStesso);
    await chiusa();
    expect(servizio.verso(CAMBIA).map((x) => x.corpo)).toEqual([
      { titolo: 'Il mio titolo', versione: 1 },
      { titolo: 'Richiamare il titolare', versione: 2 },
    ]);
  });

  it('chiuso intanto: quello che ho scritto resta, e non c’è niente da salvare', async () => {
    const servizio = await apri();
    servizio.imposta(CAMBIA, rifiuto(409, 'PROMEMORIA_CHIUSO'));
    scrivi(lavoro.promemoria.cheCosa, 'Il mio titolo');
    premi(c.salva);
    expect((await avviso()).textContent).toContain(t.promemoria.chiusoConTesto);
    expect(campo(lavoro.promemoria.cheCosa).value).toBe('Il mio titolo');
    for (const nome of [c.salva, t.salvaLoStesso, lavoro.promemoria.togli]) {
      expect(pulsante(nome)).toBeNull();
    }
    expect(servizio.verso(LEGGI)).toHaveLength(1);
    servizio.imposta(LEGGI, elencoPromemoria([]));
    conferma(testi.comune.annulla);
    fireEvent.click(await screen.findByRole('button', { name: c.uscita.esci }));
    expect(await screen.findByText(lavoro.promemoria.vuotoAzienda)).toBeTruthy();
  });

  it('chiuso tra il rifiuto e la rilettura: vale lo stesso', async () => {
    const servizio = await apri();
    servizio.imposta(CAMBIA, CAMBIATO);
    servizio.imposta(LEGGI, elencoPromemoria([]));
    scrivi(lavoro.promemoria.cheCosa, 'Il mio titolo');
    premi(c.salva);
    expect((await avviso()).textContent).toContain(t.promemoria.chiusoConTesto);
  });

  it('toglierlo: prima com’è adesso, poi «Togli lo stesso»', async () => {
    const servizio = await apri();
    servizio.imposta(CAMBIA, CAMBIATO);
    servizio.imposta(LEGGI, dellAltro);
    premi(lavoro.promemoria.togli);
    premi(lavoro.promemoria.togliConferma);
    expect((await avviso()).textContent).toContain('Mandare il listino');
    servizio.imposta(CAMBIA, { corpo: promemoria({ stato: 'annullato', versione: 3 }) });
    servizio.imposta(LEGGI, elencoPromemoria([]));
    premi(t.togliLoStesso);
    expect(await screen.findByText(lavoro.promemoria.vuotoAzienda)).toBeTruthy();
    expect(servizio.verso(CAMBIA).map((x) => x.corpo)).toEqual([
      { stato: 'annullato', versione: 1 },
      { stato: 'annullato', versione: 2 },
    ]);
  });
});

describe('referenti', () => {
  const LEGGI = `GET /api/aziende/${ID}`;
  const CAMBIA = 'PUT /api/referenti/r1';
  const TOGLI = 'DELETE /api/referenti/r1';
  const dellAltro = scheda({
    referenti: [referente({ ruolo: 'Direttore', telefono: null, versione: 2 })],
  });
  const apri = async (azione: string) => {
    const servizio = servizioFinto({ ...RISPOSTE, [LEGGI]: dellAltro });
    const { queryClient } = monta(<ElencoReferenti aziendaId={ID} referenti={[referente()]} />);
    queryClient.setQueryData(queryScheda(ID).queryKey, scheda({ referenti: [referente()] }).corpo);
    const nome = lavoro.promemoria.di(azione, 'Referente Uno');
    fireEvent.click(await screen.findByRole('button', { name: nome }));
    return { servizio, queryClient };
  };

  it('«Salva lo stesso» cambia solo i miei campi', async () => {
    const { servizio } = await apri(c.modifica);
    servizio.imposta(CAMBIA, CAMBIATO);
    scrivi(lavoro.referenti.email, 'due@esempio.invalid');
    premi(c.salva);
    const testo = (await avviso()).textContent;
    expect(testo).toContain('Direttore');
    expect(testo).toContain(`${lavoro.referenti.telefono}: ${testi.comune.nonIndicato}`);
    servizio.imposta(CAMBIA, { corpo: referente({ versione: 3 }) });
    premi(t.salvaLoStesso);
    await chiusa();
    expect(servizio.verso(CAMBIA).map((x) => x.corpo)).toEqual([
      { email: 'due@esempio.invalid', versione: 1 },
      { email: 'due@esempio.invalid', versione: 2 },
    ]);
  });

  it('eliminato intanto: quello che ho scritto resta, senza pulsante per salvare', async () => {
    const { servizio } = await apri(c.modifica);
    servizio.imposta(CAMBIA, NON_TROVATO);
    scrivi(lavoro.referenti.ruolo, 'Titolare unico');
    premi(c.salva);
    expect((await avviso()).textContent).toContain(t.referente.sparito);
    expect(campo(lavoro.referenti.ruolo).value).toBe('Titolare unico');
    expect(pulsante(c.salva)).toBeNull();
  });

  it('elimina: prima com’è adesso, poi «Elimina lo stesso»', async () => {
    const { servizio, queryClient } = await apri(c.elimina);
    servizio.imposta(TOGLI, CAMBIATO);
    conferma(c.elimina);
    expect((await avviso()).textContent).toContain('Direttore');
    servizio.imposta(TOGLI, { stato: 204 });
    conferma(t.eliminaLoStesso);
    await chiusa();
    expect(servizio.verso(TOGLI).map((x) => x.corpo)).toEqual([{ versione: 1 }, { versione: 2 }]);
    expect(queryClient.getQueryData(queryScheda(ID).queryKey)?.referenti).toEqual([]);
  });
});
