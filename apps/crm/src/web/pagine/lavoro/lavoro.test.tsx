// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { chiaviQuery, queryScheda } from '../../api/query.js';
import type { SchedaAzienda } from '../../api/schemi.js';
import { it as testi } from '../../i18n/it.js';
import { lavoro as t } from '../../i18n/lavoro.js';
import { controlliBassi, NON_AUTENTICATO, servizioFinto, SESSIONE } from '../../test/aiuti.js';
import {
  elencoPromemoria,
  etichettaUsata,
  ID_ALTRO,
  monta,
  nota,
  note,
  OPERATORI,
  promemoria,
  rifiuto,
} from '../../test/lavoro.js';
import { ID, ID_OPERATORE, NOME, referente, scheda } from '../../test/scheda.js';
import { ModificaCommerciale } from './Commerciale.js';
import { ElencoPromemoria } from './ElencoPromemoria.js';
import { EtichetteDellAzienda } from './EtichetteAzienda.js';
import { gruppoDi, leggiFiltriPromemoria, quandoScade } from './filtri-promemoria.js';
import { GestioneEtichette } from './GestioneEtichette.js';
import { Note } from './Note.js';
import { PromemoriaAzienda } from './Promemoria.js';
import { AggiungiReferente, ElencoReferenti, telefonoValido } from './Referenti.js';

const OGGI = '2026-12-21';
const NOTE = `/api/aziende/${ID}/note`;
const DI_AZIENDA = `GET /api/promemoria?aziendaId=${ID}`;
const io = { corpo: { ...SESSIONE, operatore: { id: ID_OPERATORE, nome: 'Operatore Uno' } } };
const RISPOSTE = { 'GET /api/sessione': io, 'GET /api/operatori': OPERATORI };

const premi = (nome: string) => {
  fireEvent.click(screen.getByRole('button', { name: nome }));
};
const scrivi = (campo: string, valore: string) => {
  fireEvent.change(screen.getByLabelText(campo), { target: { value: valore } });
};
const UUID = /^[0-9a-f-]{36}$/;
const chiaveDi = (c: { corpo: unknown } | undefined) => (c?.corpo as { chiave: string }).chiave;

describe('note', () => {
  const pronte = async (elenco = [nota()], altre = false) => {
    const servizio = servizioFinto({ ...RISPOSTE, [`GET ${NOTE}`]: note(elenco, altre) });
    const pagina = monta(<Note aziendaId={ID} />);
    await screen.findByLabelText(t.note.nuova);
    await waitFor(() => {
      expect(screen.queryByText(testi.comune.caricamento)).toBeNull();
    });
    return { servizio, ...pagina };
  };

  it('una nota nuova va in cima, il campo si svuota e la chiave cambia', async () => {
    const { servizio } = await pronte();
    servizio.imposta(`POST ${NOTE}`, ({ corpo }) => ({
      stato: 201,
      corpo: nota({ id: 'n2', testo: (corpo as { testo: string }).testo }),
    }));
    scrivi(t.note.nuova, '  Vuole il piano Pro.\nRichiama lui.  ');
    fireEvent.change(screen.getByLabelText(t.note.tipo), { target: { value: 'accordo' } });
    premi(t.note.salva);
    await waitFor(() => {
      expect(screen.getAllByRole('listitem')).toHaveLength(2);
    });
    expect(screen.getAllByRole('listitem')[0]?.textContent).toContain('Vuole il piano Pro.');
    expect(screen.getByLabelText<HTMLTextAreaElement>(t.note.nuova).value).toBe('');
    scrivi(t.note.nuova, 'Seconda');
    premi(t.note.salva);
    await waitFor(() => {
      expect(servizio.verso(`POST ${NOTE}`)).toHaveLength(2);
    });
    const [prima, seconda] = servizio.verso(`POST ${NOTE}`);
    expect(prima?.corpo).toMatchObject({
      tipo: 'accordo',
      testo: 'Vuole il piano Pro.\nRichiama lui.',
    });
    expect(chiaveDi(prima)).toMatch(UUID);
    expect(chiaveDi(seconda)).not.toBe(chiaveDi(prima));
    // Nessuna rilettura: basta la risposta.
    expect(servizio.verso(`GET ${NOTE}`)).toHaveLength(1);
  });

  it('se l’invio fallisce il testo resta e si riprova con la stessa chiave', async () => {
    const { servizio } = await pronte();
    servizio.imposta(`POST ${NOTE}`, rifiuto(503, 'OCCUPATO'));
    scrivi(t.note.nuova, 'Da non perdere');
    premi(t.note.salva);
    expect((await screen.findByRole('alert')).textContent).toContain(testi.errori.occupato);
    expect(screen.getByLabelText<HTMLTextAreaElement>(t.note.nuova).value).toBe('Da non perdere');
    premi(t.note.salva);
    await waitFor(() => {
      expect(servizio.verso(`POST ${NOTE}`)).toHaveLength(2);
    });
    const [a, b] = servizio.verso(`POST ${NOTE}`);
    expect(chiaveDi(b)).toBe(chiaveDi(a));
  });

  it('chiave già usata: si rilegge l’elenco e il prossimo invio è una nota nuova', async () => {
    const { servizio } = await pronte();
    servizio.imposta(`POST ${NOTE}`, rifiuto(409, 'CHIAVE_GIA_USATA'));
    scrivi(t.note.nuova, 'Cambiata dopo un invio perso');
    premi(t.note.salva);
    expect((await screen.findByRole('alert')).textContent).toContain(t.errori.chiaveGiaUsata);
    await waitFor(() => {
      expect(servizio.verso(`GET ${NOTE}`)).toHaveLength(2);
    });
    // Niente parte da solo: il testo resta lì e decide l'operatore.
    expect(servizio.verso(`POST ${NOTE}`)).toHaveLength(1);
    expect(screen.getByLabelText<HTMLTextAreaElement>(t.note.nuova).value).toBe(
      'Cambiata dopo un invio perso',
    );
    premi(t.note.salva);
    await waitFor(() => {
      expect(servizio.verso(`POST ${NOTE}`)).toHaveLength(2);
    });
    const [a, b] = servizio.verso(`POST ${NOTE}`);
    expect(chiaveDi(b)).not.toBe(chiaveDi(a));
  });

  it('vuota o troppo lunga non parte; doppio clic manda una volta sola', async () => {
    const { servizio } = await pronte([]);
    expect(screen.getByText(t.note.vuota)).toBeTruthy();
    premi(t.note.salva);
    expect(screen.getByRole('alert').textContent).toBe(testi.campi.obbligatorio);
    scrivi(t.note.nuova, 'x'.repeat(5002));
    premi(t.note.salva);
    expect(screen.getByRole('alert').textContent).toBe(t.note.troppoLunga(2));
    expect(servizio.verso(`POST ${NOTE}`)).toHaveLength(0);
    servizio.imposta(`POST ${NOTE}`, { stato: 201, corpo: nota() });
    scrivi(t.note.nuova, 'Una');
    const modulo = screen.getByLabelText(t.note.nuova).closest('form');
    if (!modulo) throw new Error('manca il modulo');
    await act(async () => {
      fireEvent.submit(modulo);
      await Promise.resolve();
      fireEvent.submit(modulo);
    });
    await screen.findByText('Ha chiamato il titolare.');
    expect(servizio.verso(`POST ${NOTE}`)).toHaveLength(1);
  });

  it('F-356: ognuno può modificare ed eliminare ogni nota, anche quelle dell’altro', async () => {
    await pronte([
      nota({ id: 'a', testo: 'mia' }),
      nota({ id: 'b', testo: 'di altri', autore: { id: ID_ALTRO, nome: 'Operatore Due' } }),
    ]);
    const pulsanti = screen.getAllByRole('listitem').map((r) =>
      within(r)
        .queryAllByRole('button')
        .map((b) => b.textContent),
    );
    const tutti = [t.comune.modifica, t.comune.elimina];
    expect(pulsanti).toEqual([tutti, tutti]);
  });

  it('modifica: senza cambi non manda niente; il rifiuto si legge nel pannello', async () => {
    const { servizio } = await pronte();
    premi(t.comune.modifica);
    premi(t.comune.salva);
    expect(screen.queryByRole('dialog')).toBeNull();
    premi(t.comune.modifica);
    scrivi(t.note.testo, 'Corretta');
    servizio.imposta('PUT /api/note/n1', rifiuto(503, 'OCCUPATO'));
    premi(t.comune.salva);
    expect((await screen.findByRole('alert')).textContent).toContain(testi.errori.occupato);
    servizio.imposta('PUT /api/note/n1', {
      corpo: nota({
        testo: 'Corretta',
        modificataIl: '2026-12-21T10:00:00.000Z',
        modificataDa: { id: ID_ALTRO, nome: 'Operatore Due' },
        versione: 2,
      }),
    });
    premi(t.comune.salva);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(screen.getByText('Corretta')).toBeTruthy();
    // L'autore resta chi l'ha scritta; sotto c'è chi l'ha cambiata.
    expect(screen.getByRole('listitem').textContent).toContain('Operatore Uno, 20/12/2026');
    expect(screen.getByText('modificata da Operatore Due, 21/12/2026, 11:00')).toBeTruthy();
    expect(servizio.verso('PUT /api/note/n1').map((c) => c.corpo)).toEqual([
      { tipo: 'telefonata', testo: 'Corretta', versione: 1 },
      { tipo: 'telefonata', testo: 'Corretta', versione: 1 },
    ]);
  });

  it('elimina dopo la conferma, che non promette «per sempre»', async () => {
    const { servizio } = await pronte();
    servizio.imposta('DELETE /api/note/n1', { stato: 204 });
    premi(t.comune.elimina);
    const finestra = screen.getByRole('dialog');
    expect(finestra.textContent).toMatch(/non si può annullare.*30 giorni.*copie di sicurezza/);
    expect(finestra.textContent).not.toMatch(/per sempre|non esiste più/);
    expect(servizio.verso('DELETE /api/note/n1')).toHaveLength(0);
    fireEvent.click(within(finestra).getByRole('button', { name: t.comune.elimina }));
    expect(await screen.findByText(t.note.vuota)).toBeTruthy();
    expect(servizio.verso('DELETE /api/note/n1')[0]?.corpo).toEqual({ versione: 1 });
  });

  it('le precedenti partono dall’ultima in pagina, anche dopo averla eliminata', async () => {
    const { servizio } = await pronte(
      [nota({ id: 'a' }), nota({ id: 'b', testo: 'ultima' })],
      true,
    );
    servizio.imposta('DELETE /api/note/b', { stato: 204 });
    fireEvent.click(screen.getAllByRole('button', { name: t.comune.elimina })[1] as HTMLElement);
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: t.comune.elimina }),
    );
    await waitFor(() => {
      expect(screen.queryByText('ultima')).toBeNull();
    });
    servizio.imposta(`GET ${NOTE}?primaDi=a`, note([nota({ id: 'c', testo: 'vecchia' })]));
    premi(t.note.precedenti);
    expect(await screen.findByText('vecchia')).toBeTruthy();
    expect(screen.getByText(testi.mostraAltre.fine).hidden).toBe(false);
  });

  it('se stanno tutte in pagina non dice «non c’è altro»', async () => {
    await pronte();
    expect(screen.queryByText(testi.mostraAltre.fine)).toBeNull();
  });

  it('il testo resta testo, a capo compresi', async () => {
    const testo = '<img src=x onerror=alert(1)>\nhttps://esempio.invalid javascript:alert(1)';
    await pronte([nota({ testo })]);
    const riga = screen.getByRole('listitem');
    expect(riga.textContent).toContain(testo);
    expect(riga.querySelector('img, a')).toBeNull();
    // Isolato: caratteri che invertono la lettura non toccano autore e data.
    expect(riga.querySelector('bdi')?.textContent).toBe(testo);
  });

  it.each(['nuova', 'modifica'])(
    'sessione finita con il testo a metà (%s): chi entra dopo non lo ritrova',
    async (quale) => {
      const { servizio, queryClient, vai } = await pronte();
      if (quale === 'modifica') premi(t.comune.modifica);
      scrivi(quale === 'modifica' ? t.note.testo : t.note.nuova, 'Testo riservato');
      servizio.imposta(`POST ${NOTE}`, NON_AUTENTICATO);
      servizio.imposta('PUT /api/note/n1', NON_AUTENTICATO);
      premi(quale === 'modifica' ? t.comune.salva : t.note.salva);
      expect(await screen.findByText('/accedi')).toBeTruthy();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(JSON.stringify(queryClient.getMutationCache().getAll())).not.toContain('riservato');
      await act(() => vai(`/aziende/${ID}`));
      expect((await screen.findByLabelText<HTMLTextAreaElement>(t.note.nuova)).value).toBe('');
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.body.innerHTML).not.toContain('riservato');
    },
  );

  it('con una nota a metà si chiede prima di cambiare pagina, ma non verso l’accesso', async () => {
    const { vai } = await pronte();
    scrivi(t.note.nuova, 'A metà');
    void act(() => void vai('/'));
    const domanda = await screen.findByRole('dialog', { name: t.comune.uscita.conferma });
    fireEvent.click(within(domanda).getByRole('button', { name: testi.comune.annulla }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(screen.getByLabelText<HTMLTextAreaElement>(t.note.nuova).value).toBe('A metà');
    void act(() => void vai('/accedi'));
    expect(await screen.findByText('/accedi')).toBeTruthy();
  });
});

describe('promemoria', () => {
  const nellaScheda = async (elenco = [promemoria()]) => {
    const servizio = servizioFinto({ ...RISPOSTE, [DI_AZIENDA]: elencoPromemoria(elenco) });
    const pagina = monta(<PromemoriaAzienda aziendaId={ID} oggi={OGGI} />);
    await screen.findByText(elenco[0]?.titolo ?? t.promemoria.vuotoAzienda);
    return { servizio, ...pagina };
  };
  const FATTO = t.promemoria.di(t.promemoria.segnaFatto, 'Richiamare il titolare');
  const COMPLETA = 'POST /api/promemoria/p1/completa';
  const CREA = `POST /api/aziende/${ID}/promemoria`;
  const completato = (n = false) => ({
    corpo: { promemoria: promemoria({ stato: 'completato' }), nota: n ? nota() : null },
  });

  it('date e gruppi: scaduti, oggi, entro 7 giorni, dopo', () => {
    expect(
      ['2026-12-20', OGGI, '2026-12-22', '2026-12-28', '2026-12-29'].map((d) => gruppoDi(d, OGGI)),
    ).toEqual(['scaduti', 'oggi', 'prossimi', 'prossimi', 'piuAvanti']);
    expect(quandoScade('2026-12-20', OGGI)).toBe('Scaduto da 1 giorno (20/12/2026)');
    expect(quandoScade(OGGI, OGGI)).toBe('Oggi');
    expect(quandoScade('2026-12-22', OGGI)).toBe('Domani');
    expect(quandoScade('2027-01-02', OGGI)).toBe('Per il 02/01/2027');
  });

  it('nell’indirizzo valgono solo la vista fissa e un UUID', () => {
    expect(leggiFiltriPromemoria({ vista: 'fatti', chi: ID, nome: 'x' })).toEqual({
      vista: 'fatti',
      chi: ID,
    });
    expect(leggiFiltriPromemoria({ vista: 'oggi', chi: `${ID}<b>` })).toEqual({});
  });

  /** «Salva» si accende quando si sa chi è entrato: il promemoria di partenza è suo. */
  const salvaAcceso = () =>
    waitFor(() => {
      const salva = screen.getByRole<HTMLButtonElement>('button', { name: t.comune.salva });
      expect(salva.disabled).toBe(false);
    });

  it('nuovo: finché non si sa chi è entrato «Salva» è spento, e non dice che sta salvando', async () => {
    const { servizio, queryClient } = await nellaScheda([]);
    let arriva: () => void = () => undefined;
    const sessione = new Promise<{ corpo: typeof SESSIONE }>((fatto) => {
      arriva = () => {
        fatto({ corpo: SESSIONE });
      };
    });
    servizio.imposta('GET /api/sessione', () => sessione);
    queryClient.removeQueries({ queryKey: chiaviQuery.sessione });
    premi(t.promemoria.nuovo);
    scrivi(t.promemoria.cheCosa, 'Mandare il listino');
    const salva = screen.getByRole<HTMLButtonElement>('button', { name: t.comune.salva });
    expect(salva.disabled).toBe(true);
    expect(screen.queryByText(t.comune.salvataggio)).toBeNull();
    // Anche con Invio non parte niente.
    fireEvent.submit(salva.closest('form') as HTMLFormElement);
    expect(servizio.verso(CREA)).toHaveLength(0);
    act(() => {
      arriva();
    });
    await salvaAcceso();
  });

  it('nuovo: parte da domani e da chi è entrato, e poi si rilegge', async () => {
    const { servizio } = await nellaScheda([]);
    premi(t.promemoria.nuovo);
    await screen.findByRole('option', { name: 'Operatore Due' });
    expect(screen.queryByRole('option', { name: /Operatore Tre/ })).toBeNull();
    await salvaAcceso();
    premi(t.comune.salva);
    expect(screen.getByRole('alert').textContent).toBe(testi.campi.obbligatorio);
    scrivi(t.promemoria.cheCosa, ' Mandare il listino ');
    servizio.imposta(CREA, { stato: 201, corpo: promemoria() });
    premi(t.comune.salva);
    await waitFor(() => {
      expect(servizio.verso(DI_AZIENDA)).toHaveLength(2);
    });
    expect(servizio.verso(CREA)[0]?.corpo).toEqual({
      titolo: 'Mandare il listino',
      scadenza: '2026-12-22',
      assegnatarioId: ID_OPERATORE,
      chiave: expect.stringMatching(UUID) as string,
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('fatto senza dire com’è andata: nessun esito vuoto', async () => {
    const { servizio } = await nellaScheda();
    servizio.imposta(COMPLETA, completato());
    premi(FATTO);
    scrivi(t.fatto.comeAndata, '   ');
    premi(t.fatto.conferma);
    await waitFor(() => {
      expect(servizio.verso(DI_AZIENDA)).toHaveLength(2);
    });
    expect(servizio.verso(COMPLETA).map((c) => c.corpo)).toEqual([{}]);
    expect(servizio.verso(CREA)).toHaveLength(0);
  });

  it('per risentirlo: se fallisce solo il secondo invio, si riprova solo quello', async () => {
    const { servizio } = await nellaScheda();
    servizio.imposta(COMPLETA, completato(true));
    servizio.imposta(CREA, rifiuto(500, 'ERRORE'));
    premi(FATTO);
    scrivi(t.fatto.comeAndata, 'Bene, ci pensa');
    fireEvent.change(screen.getByLabelText(t.note.tipo), { target: { value: 'demo' } });
    fireEvent.click(screen.getByLabelText(t.fatto.risentirlo));
    expect(screen.getByLabelText<HTMLInputElement>(t.promemoria.quando).value).toBe('2026-12-28');
    premi(t.fatto.conferma);
    expect(await screen.findByText(t.fatto.soloMeta)).toBeTruthy();
    servizio.imposta(CREA, { stato: 201, corpo: promemoria({ id: 'p2' }) });
    premi(t.fatto.riprovaNuovo);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(servizio.verso(COMPLETA).map((c) => c.corpo)).toEqual([
      { esito: { tipo: 'demo', testo: 'Bene, ci pensa' } },
    ]);
    const [a, b] = servizio.verso(CREA);
    expect(chiaveDi(b)).toBe(chiaveDi(a));
  });

  it('per risentirlo, chiave già usata: niente parte da solo, poi vale come nuovo', async () => {
    const { servizio } = await nellaScheda();
    servizio.imposta(COMPLETA, completato());
    servizio.imposta(CREA, rifiuto(409, 'CHIAVE_GIA_USATA'));
    premi(FATTO);
    fireEvent.click(screen.getByLabelText(t.fatto.risentirlo));
    premi(t.fatto.conferma);
    expect((await screen.findByRole('alert')).textContent).toContain(t.errori.chiaveGiaUsata);
    expect(servizio.verso(CREA)).toHaveLength(1);
    premi(t.fatto.riprovaNuovo);
    await waitFor(() => {
      expect(servizio.verso(CREA)).toHaveLength(2);
    });
    const [a, b] = servizio.verso(CREA);
    expect(chiaveDi(b)).not.toBe(chiaveDi(a));
  });

  it('se fallisce il primo invio il secondo non parte', async () => {
    const { servizio } = await nellaScheda();
    servizio.imposta(COMPLETA, rifiuto(409, 'PROMEMORIA_CHIUSO'));
    premi(FATTO);
    fireEvent.click(screen.getByLabelText(t.fatto.risentirlo));
    premi(t.fatto.conferma);
    expect((await screen.findByRole('alert')).textContent).toContain(t.fatto.giaChiuso);
    expect(screen.queryByText(t.fatto.soloMeta)).toBeNull();
    expect(servizio.verso(CREA)).toHaveLength(0);
  });

  it('già chiuso da altri: l’esito scritto resta, e alla chiusura si rilegge tutto', async () => {
    const servizio = servizioFinto({
      ...RISPOSTE,
      [DI_AZIENDA]: elencoPromemoria([promemoria()]),
      [`GET ${NOTE}`]: note([]),
      [COMPLETA]: rifiuto(409, 'PROMEMORIA_CHIUSO'),
    });
    monta(
      <>
        <PromemoriaAzienda aziendaId={ID} oggi={OGGI} />
        <Note aziendaId={ID} />
      </>,
    );
    await screen.findByText(t.note.vuota);
    fireEvent.click(await screen.findByRole('button', { name: FATTO }));
    scrivi(t.fatto.comeAndata, 'Esito da non perdere');
    premi(t.fatto.conferma);
    expect((await screen.findByRole('alert')).textContent).toContain(t.fatto.giaChiusoConTesto);
    expect(screen.getByLabelText<HTMLTextAreaElement>(t.fatto.comeAndata).value).toBe(
      'Esito da non perdere',
    );
    // Finché il pannello è aperto non si rilegge: la riga sparirebbe, e con lei il testo.
    expect(servizio.verso(DI_AZIENDA)).toHaveLength(1);
    servizio.imposta(DI_AZIENDA, elencoPromemoria([]));
    const pannello = screen.getByRole('dialog');
    fireEvent.click(within(pannello).getByRole('button', { name: testi.comune.annulla }));
    // Il testo non è salvato: prima di perderlo si chiede.
    expect(servizio.verso(DI_AZIENDA)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: t.comune.uscita.esci }));
    expect(await screen.findByText(t.promemoria.vuotoAzienda)).toBeTruthy();
    await waitFor(() => {
      expect(servizio.verso(`GET ${NOTE}`)).toHaveLength(2);
    });
  });

  it('modifica: manda solo i campi cambiati; toglierlo chiede conferma', async () => {
    const { servizio } = await nellaScheda();
    const MODIFICA = 'PUT /api/promemoria/p1';
    servizio.imposta(MODIFICA, { corpo: promemoria() });
    const apri = t.promemoria.di(t.comune.modifica, 'Richiamare il titolare');
    premi(apri);
    scrivi(t.promemoria.quando, '2027-01-08');
    premi(t.comune.salva);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    premi(apri);
    premi(t.promemoria.togli);
    expect(servizio.verso(MODIFICA)).toHaveLength(1);
    premi(t.promemoria.togliConferma);
    await waitFor(() => {
      expect(servizio.verso(MODIFICA)).toHaveLength(2);
    });
    expect(servizio.verso(MODIFICA).map((c) => c.corpo)).toEqual([
      { scadenza: '2027-01-08', versione: 1 },
      { stato: 'annullato', versione: 1 },
    ]);
  });

  // L'elenco dei clienti mostra il promemoria più vicino: tornando lì deve essere quello nuovo.
  const daRileggere = (p: ReturnType<typeof monta>) =>
    p.queryClient.getQueryState(chiaviQuery.aziende)?.isInvalidated;

  it('creare, modificare, togliere e chiudere fanno rileggere l’elenco dei clienti', async () => {
    const { servizio, ...pagina } = await nellaScheda();
    servizio.imposta(CREA, { stato: 201, corpo: promemoria({ id: 'p2' }) });
    servizio.imposta('PUT /api/promemoria/p1', { corpo: promemoria() });
    servizio.imposta(COMPLETA, completato());
    const modifica = t.promemoria.di(t.comune.modifica, 'Richiamare il titolare');
    const gesti: (() => void | Promise<void>)[] = [
      async () => {
        premi(t.promemoria.nuovo);
        scrivi(t.promemoria.cheCosa, 'Mandare il listino');
        await salvaAcceso();
        premi(t.comune.salva);
      },
      () => {
        premi(modifica);
        scrivi(t.promemoria.quando, '2027-01-08');
        premi(t.comune.salva);
      },
      () => {
        premi(modifica);
        premi(t.promemoria.togli);
        premi(t.promemoria.togliConferma);
      },
      () => {
        premi(FATTO);
        premi(t.fatto.conferma);
      },
    ];
    for (const gesto of gesti) {
      pagina.queryClient.setQueryData(chiaviQuery.aziende, {});
      expect(daRileggere(pagina)).toBe(false);
      await gesto();
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
      });
      expect(daRileggere(pagina)).toBe(true);
    }
  });

  it('pagina: divisi per urgenza, con l’azienda e chi non è più attivo', async () => {
    servizioFinto({
      ...RISPOSTE,
      'GET /api/promemoria': elencoPromemoria(
        [
          promemoria({ id: 'a', titolo: 'Vecchio', scadenza: '2026-12-01' }),
          promemoria({
            id: 'b',
            titolo: 'Senza azienda',
            azienda: { id: ID, nome: null },
            assegnatario: { id: 'x', nome: 'Operatore Tre', attivo: false },
          }),
          promemoria({ id: 'c', titolo: 'Lontano', scadenza: '2027-03-01' }),
        ],
        true,
      ),
    });
    const onFiltri = vi.fn();
    monta(<ElencoPromemoria filtri={{}} onFiltri={onFiltri} />);
    await screen.findByText('Vecchio');
    const g = t.promemoria.gruppi;
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      g.scaduti,
      g.oggi,
      g.piuAvanti,
    ]);
    expect(within(screen.getByRole('list', { name: g.scaduti })).getByText(NOME)).toBeTruthy();
    const oggi = within(screen.getByRole('list', { name: g.oggi }));
    expect(oggi.getByText(t.comune.aziendaTolta)).toBeTruthy();
    expect(oggi.queryByRole('link')).toBeNull();
    expect(oggi.getByText(t.comune.nonAttivo('Operatore Tre'))).toBeTruthy();
    expect(screen.getByText(t.promemoria.tagliato)).toBeTruthy();
    fireEvent.change(await screen.findByLabelText(t.promemoria.diChi), {
      target: { value: ID_ALTRO },
    });
    expect(onFiltri).toHaveBeenLastCalledWith({ chi: ID_ALTRO });
    premi(t.promemoria.viste.fatti);
    expect(onFiltri).toHaveBeenLastCalledWith({ vista: 'fatti' });
    expect(controlliBassi()).toEqual([]);
  });

  it('pagina: i fatti si riaprono', async () => {
    const FATTI = 'GET /api/promemoria?vista=fatti';
    const servizio = servizioFinto({
      ...RISPOSTE,
      [FATTI]: elencoPromemoria([
        promemoria({
          stato: 'completato',
          completatoIl: '2026-12-20T10:00:00.000Z',
          completatoDa: { id: ID_ALTRO, nome: 'Operatore Due' },
        }),
      ]),
      'POST /api/promemoria/p1/riapri': { corpo: { promemoria: promemoria() } },
    });
    const pagina = monta(
      <ElencoPromemoria filtri={{ vista: 'fatti' }} onFiltri={() => undefined} />,
    );
    await screen.findByText(t.promemoria.fattoDa('Operatore Due', '20/12/2026, 11:00'));
    pagina.queryClient.setQueryData(chiaviQuery.aziende, {});
    servizio.imposta(FATTI, elencoPromemoria([]));
    premi(t.promemoria.di(t.promemoria.riapri, 'Richiamare il titolare'));
    expect(await screen.findByText(t.promemoria.vuotoFatti)).toBeTruthy();
    expect(daRileggere(pagina)).toBe(true);
  });
});

describe('dati commerciali, referenti ed etichette', () => {
  const dati = scheda({ referenti: [referente()] }).corpo;
  const inMemoria = (p: ReturnType<typeof monta>) =>
    p.queryClient.getQueryData<SchedaAzienda>(queryScheda(ID).queryKey);
  const conScheda = (pezzo: Parameters<typeof monta>[0]) => {
    const p = monta(pezzo);
    p.queryClient.setQueryData(queryScheda(ID).queryKey, dati);
    return p;
  };

  it('rapporto: solo il campo cambiato, e `null` per svuotare', async () => {
    const PUT = `PUT /api/aziende/${ID}/commerciale`;
    const servizio = servizioFinto({
      ...RISPOSTE,
      [PUT]: { corpo: { ...dati.commerciale, statoCommerciale: 'perso' } },
    });
    const conProva = scheda({
      commerciale: {
        fineProva: '2027-01-31',
        assegnatario: { id: 'fuori', nome: 'Operatore Tre', attivo: false },
      },
    }).corpo;
    const pagina = conScheda(<ModificaCommerciale scheda={conProva} />);
    fireEvent.click(await screen.findByRole('button', { name: t.commerciale.modifica }));
    // Chi non è più attivo resta scritto, e si può lasciare.
    await screen.findByRole('option', { name: t.comune.nonAttivo('Operatore Tre') });
    scrivi(t.commerciale.stato, 'perso');
    premi(t.comune.salva);
    await waitFor(() => {
      expect(inMemoria(pagina)?.commerciale.statoCommerciale).toBe('perso');
    });
    premi(t.commerciale.modifica);
    scrivi(t.commerciale.fineProva, '');
    scrivi(t.commerciale.assegnatario, '');
    premi(t.comune.salva);
    await waitFor(() => {
      expect(servizio.verso(PUT)).toHaveLength(2);
    });
    expect(servizio.verso(PUT).map((c) => c.corpo)).toEqual([
      { statoCommerciale: 'perso' },
      { fineProva: null, assegnatarioId: null },
    ]);
  });

  const PUT_RAPPORTO = `PUT /api/aziende/${ID}/commerciale`;
  const apriRapporto = async (azienda: Partial<SchedaAzienda['azienda']>, fineProva?: string) => {
    const servizio = servizioFinto({
      ...RISPOSTE,
      [PUT_RAPPORTO]: { corpo: dati.commerciale },
    });
    conScheda(
      <ModificaCommerciale
        scheda={scheda({ azienda, commerciale: { fineProva: fineProva ?? null } }).corpo}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: t.commerciale.modifica }));
    return servizio;
  };
  const campoData = () => screen.getByLabelText<HTMLInputElement>(t.commerciale.fineProva);
  const proposteViste = () => screen.queryAllByRole('button', { name: /^Metti / });

  it('fine prova: la data a 21 giorni entra solo premendo, e si salva solo con «Salva»', async () => {
    const servizio = await apriRapporto({ stato: 'prova', iscrittaIl: '2026-12-20' });
    // Il campo resta vuoto: chi cambia solo il rapporto non salva una data che non ha scelto.
    expect(campoData().value).toBe('');
    expect(proposteViste()).toHaveLength(1);
    premi('Metti 10/01/2027 (21 giorni dall’iscrizione)');
    expect(campoData().value).toBe('2027-01-10');
    expect(document.activeElement).toBe(campoData());
    expect(proposteViste()).toEqual([]);
    expect(servizio.verso(PUT_RAPPORTO)).toEqual([]);
    premi(t.comune.salva);
    await waitFor(() => {
      expect(servizio.verso(PUT_RAPPORTO).map((c) => c.corpo)).toEqual([
        { fineProva: '2027-01-10' },
      ]);
    });
  });

  it('fine prova: senza premere la proposta la data non parte', async () => {
    const servizio = await apriRapporto({ stato: 'prova', iscrittaIl: '2026-12-20' });
    scrivi(t.commerciale.stato, 'perso');
    premi(t.comune.salva);
    await waitFor(() => {
      expect(servizio.verso(PUT_RAPPORTO).map((c) => c.corpo)).toEqual([
        { statoCommerciale: 'perso' },
      ]);
    });
  });

  it('fine prova: se la data è già passata lo dice e propone anche da oggi', async () => {
    await apriRapporto({ stato: 'prova', iscrittaIl: '2026-11-29' });
    expect(proposteViste().map((p) => p.textContent)).toEqual([
      'Metti 20/12/2026 (21 giorni dall’iscrizione, già passata)',
      'Metti 11/01/2027 (21 giorni da oggi)',
    ]);
    expect(campoData().value).toBe('');
  });

  it('fine prova: se scade oggi non è ancora passata', async () => {
    await apriRapporto({ stato: 'prova', iscrittaIl: '2026-11-30' });
    expect(proposteViste().map((p) => p.textContent)).toEqual([
      'Metti 21/12/2026 (21 giorni dall’iscrizione)',
    ]);
  });

  it.each([
    ['non è in prova', 'attivo', undefined],
    ['ha già una data', 'prova', '2027-01-31'],
  ] as const)('fine prova: nessuna proposta se %s', async (_, stato, data) => {
    await apriRapporto({ stato, iscrittaIl: '2026-12-20' }, data);
    expect(campoData().value).toBe(data ?? '');
    expect(proposteViste()).toEqual([]);
  });

  it('referente nuovo: telefono ed email controllati, il principale passa per primo', async () => {
    const POST = `POST /api/aziende/${ID}/referenti`;
    const nuovo = referente({ id: 'r2', nome: 'Referente Due', telefono: null, email: null });
    const servizio = servizioFinto({ ...RISPOSTE, [POST]: { stato: 201, corpo: nuovo } });
    const pagina = conScheda(<AggiungiReferente aziendaId={ID} primo={false} />);
    fireEvent.click(await screen.findByRole('button', { name: t.referenti.aggiungi }));
    scrivi(t.referenti.telefono, 'chiamare la sera');
    scrivi(t.referenti.email, 'non-una-email');
    premi(t.comune.salva);
    expect(screen.getAllByRole('alert').map((a) => a.textContent)).toEqual([
      testi.campi.obbligatorio,
      t.referenti.telefonoNonValido,
      testi.campi.emailNonValida,
    ]);
    scrivi(t.referenti.nome, ' Referente Due ');
    scrivi(t.referenti.telefono, '');
    scrivi(t.referenti.email, ' ');
    fireEvent.click(screen.getByLabelText(t.referenti.principale));
    premi(t.comune.salva);
    await waitFor(() => {
      expect(inMemoria(pagina)?.referenti.map((r) => [r.id, r.principale])).toEqual([
        ['r2', true],
        ['r1', false],
      ]);
    });
    expect(servizio.verso(POST)[0]?.corpo).toEqual({
      nome: 'Referente Due',
      ruolo: null,
      telefono: null,
      email: null,
      principale: true,
    });
    expect(['055 12', '+39 (055) 1/2.3-4'].map(telefonoValido)).toEqual([true, true]);
    expect(['12', '055 int. 3', ''].map(telefonoValido)).toEqual([false, false, false]);
  });

  it('referente: modifica solo ciò che cambia, elimina dopo la conferma', async () => {
    const servizio = servizioFinto({
      ...RISPOSTE,
      'PUT /api/referenti/r1': { corpo: referente({ ruolo: null }) },
      'DELETE /api/referenti/r1': { stato: 204 },
    });
    const pagina = conScheda(<ElencoReferenti aziendaId={ID} referenti={[referente()]} />);
    const di = (azione: string) => t.promemoria.di(azione, 'Referente Uno');
    fireEvent.click(await screen.findByRole('button', { name: di(t.comune.modifica) }));
    scrivi(t.referenti.ruolo, '');
    premi(t.comune.salva);
    await waitFor(() => {
      expect(inMemoria(pagina)?.referenti[0]?.ruolo).toBeNull();
    });
    expect(servizio.verso('PUT /api/referenti/r1')[0]?.corpo).toEqual({
      ruolo: null,
      versione: 1,
    });
    premi(di(t.comune.elimina));
    premi(t.comune.elimina);
    await waitFor(() => {
      expect(inMemoria(pagina)?.referenti).toEqual([]);
    });
  });

  it('etichette dell’azienda: manda solo quelle messe e tolte', async () => {
    const PUT = `PUT /api/aziende/${ID}/etichette`;
    const tutte = ['e1', 'e2', 'e3'].map((id) => etichettaUsata({ id, nome: `Etichetta ${id}` }));
    const servizio = servizioFinto({
      ...RISPOSTE,
      'GET /api/etichette': { corpo: { etichette: tutte } },
      [PUT]: { corpo: { etichette: [tutte[1]] } },
    });
    const messe = tutte.slice(0, 1);
    const pagina = conScheda(<EtichetteDellAzienda aziendaId={ID} etichette={messe} />);
    fireEvent.click(await screen.findByRole('button', { name: t.etichette.scegli }));
    fireEvent.click(await screen.findByLabelText('Etichetta e1'));
    fireEvent.click(screen.getByLabelText('Etichetta e2'));
    premi(t.comune.salva);
    await waitFor(() => {
      expect(inMemoria(pagina)?.etichette.map((e) => e.id)).toEqual(['e2']);
    });
    expect(servizio.verso(PUT)[0]?.corpo).toEqual({ aggiungi: ['e2'], togli: ['e1'] });
  });

  it('gestione: nome doppio, e la conferma dice quante aziende la usano', async () => {
    const servizio = servizioFinto({
      ...RISPOSTE,
      'GET /api/etichette': { corpo: { etichette: [etichettaUsata()] } },
      'POST /api/etichette': rifiuto(409, 'ETICHETTA_DOPPIA'),
      'DELETE /api/etichette/e1': { stato: 204 },
    });
    monta(<GestioneEtichette />);
    await screen.findByText(t.etichette.usata(3));
    premi(t.etichette.nuova);
    scrivi(t.etichette.nome, 'catena');
    premi(t.comune.salva);
    expect((await screen.findByRole('alert')).textContent).toContain(t.errori.etichettaDoppia);
    servizio.imposta('POST /api/etichette', { stato: 201, corpo: etichettaUsata() });
    premi(t.comune.salva);
    await waitFor(() => {
      expect(servizio.verso('GET /api/etichette')).toHaveLength(2);
    });
    premi(t.promemoria.di(t.comune.elimina, 'Catena'));
    expect(screen.getByRole('dialog').textContent).toContain('Si toglie da 3 aziende.');
    servizio.imposta('GET /api/etichette', { corpo: { etichette: [] } });
    premi(t.comune.elimina);
    expect(await screen.findByText(t.etichette.nessuna)).toBeTruthy();
  });
});
