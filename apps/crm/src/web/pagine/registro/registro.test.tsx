// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { RigaRegistro } from '../../api/schemi.js';
import { it as testi } from '../../i18n/it.js';
import { apri, controlliBassi, servizioFinto, SESSIONE } from '../../test/aiuti.js';
import { ID, ID_OPERATORE, NOME, registro, voce } from '../../test/scheda.js';

const t = testi.registro;
const R = 'GET /api/registro';
const V = 'GET /api/registro/verifica';
type Rotte = Parameters<typeof servizioFinto>[0];

const servizio = (rotte: Rotte = {}) =>
  servizioFinto({
    'GET /api/sessione': { corpo: SESSIONE },
    'GET /api/operatori': {
      corpo: {
        operatori: [
          { id: ID_OPERATORE, nome: 'Operatore Uno', attivo: true },
          { id: '00000000-0000-4000-8000-0000000000a2', nome: 'Operatore Due', attivo: false },
        ],
      },
    },
    [R]: registro([voce(3), voce(2), voce(1)]),
    ...rotte,
  });

const premi = (nome: string | RegExp) => {
  fireEvent.click(screen.getByRole('button', { name: nome }));
};
const righe = async () =>
  within(await screen.findByRole('list', { name: t.elenco })).getAllByRole('listitem');
const scrivi = (campo: string, value: string) => {
  fireEvent.change(screen.getByLabelText(campo), { target: { value } });
};
const blocco = (da: number, quante: number): RigaRegistro[] =>
  Array.from({ length: quante }, (_, n) => voce(da - n, { azione: 'elenco.consultato' }));

describe('registro', () => {
  it('ogni riga dice chi, quando, che cosa, esito, azienda e da dove', async () => {
    servizio({
      [R]: registro([
        voce(2),
        voce(1, {
          azione: 'accesso.fallito',
          esito: 'negato',
          attore: 'sistema',
          operatore: null,
          azienda: null,
          dettagli: { passo: 'password' },
        }),
      ]),
    });
    apri('/registro');
    const [prima, seconda] = await righe();
    const p = within(prima as HTMLElement);
    expect(p.getByText('Ha aperto la scheda')).toBeTruthy();
    expect(p.getByText('Riuscito')).toBeTruthy();
    expect(p.getByText('Operatore Uno, 21/12/2026, 10:30')).toBeTruthy();
    expect(p.getByText('Chrome su Windows · 192.0.2.10')).toBeTruthy();
    expect(p.getByRole('link', { name: NOME }).getAttribute('href')).toBe(`/aziende/${ID}`);
    const s = within(seconda as HTMLElement);
    expect(s.getByText('Negato')).toBeTruthy();
    expect(s.getByText('passo della password')).toBeTruthy();
    expect(s.getByText(/^Nessun operatore riconosciuto/)).toBeTruthy();
  });

  it('un’azienda che non c’è più resta nella riga, senza collegamento', async () => {
    servizio({ [R]: registro([voce(1, { azienda: { id: ID, nome: null } })]) });
    apri('/registro');
    await righe();
    expect(screen.getByText(t.aziendaTolta)).toBeTruthy();
    expect(document.querySelector(`main a[href*="${ID}"]`)).toBeNull();
  });

  it('il titolo con il numero di righe ha un nome: l’annuncio sta fuori dal titolo', async () => {
    servizio();
    apri('/registro');
    await righe();
    // Uno `status` dentro il titolo gli toglie il nome in Chromium (P-011).
    const titolo = screen.getByRole('heading', { level: 2, name: t.quante(3, false) });
    expect(titolo.querySelector('[role]')).toBeNull();
    expect(titolo.parentElement?.getAttribute('role')).toBe('status');
  });

  it('prima → dopo con il nome dell’operatore, senza identificativi e con una richiesta sola', async () => {
    const ignoto = '00000000-0000-4000-8000-0000000000ff';
    const cambio = (dopo: string) => ({
      azione: 'azienda.commerciale_modificata',
      dettagli: {
        campi: ['assegnatarioId'],
        prima: { assegnatarioId: ID_OPERATORE },
        dopo: { assegnatarioId: dopo },
      },
    });
    const s = servizio({
      [R]: registro([
        voce(2, cambio('00000000-0000-4000-8000-0000000000a2')),
        voce(1, cambio(ignoto)),
      ]),
    });
    apri('/registro');
    expect(await screen.findByText('Chi lo segue: Operatore Uno → Operatore Due')).toBeTruthy();
    expect(screen.getByText(t.dettagli.assegnatarioCambiato)).toBeTruthy();
    expect(document.body.textContent).not.toContain('00000000-');
    expect(s.verso('GET /api/operatori')).toHaveLength(1);
  });

  it.each([
    ['fallito', { stato: 500, corpo: {} }],
    ['senza quella persona', { corpo: { operatori: [] } }],
  ])('elenco degli operatori %s: «un operatore», mai un identificativo', async (_, risposta) => {
    servizio({
      'GET /api/operatori': risposta,
      [R]: registro([voce(1, { azione: 'nota.eliminata', dettagli: { autoreId: ID_OPERATORE } })]),
    });
    apri('/registro');
    expect(await screen.findByText('scritta da un operatore')).toBeTruthy();
    expect(document.body.textContent).not.toContain('00000000-');
  });

  it('su computer è una tabella con le stesse informazioni', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    servizio();
    apri('/registro');
    const tabella = within(await screen.findByRole('table', { name: t.elenco }));
    expect(tabella.getAllByRole('columnheader').map((c) => c.textContent)).toEqual(
      Object.values(t.colonne),
    );
    expect(tabella.getAllByRole('row')).toHaveLength(4);
  });

  it('si legge soltanto: nessun comando per modificare o cancellare', async () => {
    const s = servizio();
    apri('/registro');
    await righe();
    const comandi = within(screen.getByRole('main'))
      .getAllByRole('button')
      .map((b) => b.textContent);
    expect(comandi).toEqual([t.aggiorna, t.applica, t.verifica.avvia]);
    expect(s.chiamate.every((c) => c.metodo === 'GET')).toBe(true);
    expect(controlliBassi()).toEqual([]);
  });

  it('F-353: il motivo è testo isolato, in un elemento suo, e solo per i tre cambi', async () => {
    const motivo = `<img src=x onerror=alert(1)> a\ncapo ${'x'.repeat(480)}`;
    const cambio = {
      prima: { stato: 'attivo' },
      dopo: { stato: 'sospeso' },
      causale: 'sospensione',
      motivo,
    };
    servizio({
      [R]: registro([
        voce(2, { azione: 'azienda.stato_cambiato', dettagli: cambio }),
        voce(1, { azione: 'azienda.aperta', dettagli: { motivo: 'Libero ma fuori posto' } }),
      ]),
    });
    const { router } = apri('/registro');
    const [prima] = await righe();
    expect(
      within(prima as HTMLElement).getByText('Stato: attivo → sospeso, sospensione'),
    ).toBeTruthy();
    const isolato = (prima as HTMLElement).querySelector('bdi');
    expect(isolato?.textContent).toBe(motivo);
    expect(isolato?.parentElement?.textContent).toBe(`${t.dettagli.motivoScritto} ${motivo}`);
    expect(document.querySelector('main img')).toBeNull();
    expect(screen.queryByText(/fuori posto/)).toBeNull();
    expect(document.title).not.toContain('img');
    expect(router.state.location.href).toBe('/registro');
  });

  it('azioni, esiti e dettagli sconosciuti o ostili non rompono la riga', async () => {
    servizio({
      [R]: registro([
        voce(1, {
          azione: '<script>x</script>',
          esito: 'constructor',
          dettagli: { nuova: '<img src=x>' },
          browser: '<img src=x onerror=alert(1)>',
          indirizzo: '<b>1</b>',
          azienda: { id: ID, nome: '<img src=x> & Figli' },
        }),
      ]),
    });
    apri('/registro');
    await righe();
    expect(screen.getByText(t.altraAzione)).toBeTruthy();
    expect(screen.getByText(t.esiti.altro)).toBeTruthy();
    expect(screen.getByRole('link', { name: '<img src=x> & Figli' })).toBeTruthy();
    expect(document.querySelector('main img, main script')).toBeNull();
    expect(document.body.textContent).not.toContain('alert(1)');
  });

  it('va indietro dal progressivo dell’ultima riga: niente salti né doppi se intanto cresce', async () => {
    const s = servizio({
      [R]: registro(blocco(100, 50), { altre: true }),
      [`${R}?primaDi=51`]: registro(blocco(50, 50)),
    });
    apri('/registro');
    expect(await righe()).toHaveLength(50);
    expect(screen.getByText(t.quante(50, true))).toBeTruthy();
    // Intanto arrivano righe nuove: il pezzo dopo riparte comunque dalla 51.
    s.imposta(R, registro(blocco(103, 50), { altre: true }));
    premi(t.piuVecchie);
    await screen.findByText('100 righe');
    expect(await righe()).toHaveLength(100);
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe(testi.mostraAltre.fine);
    });
    expect(s.verso(`${R}?primaDi=51`)).toHaveLength(1);
  });

  it('«Aggiorna» riparte dalle righe più recenti con una richiesta sola', async () => {
    const s = servizio({
      [R]: registro(blocco(100, 50), { altre: true }),
      [`${R}?primaDi=51`]: registro(blocco(50, 50)),
    });
    apri('/registro');
    await righe();
    premi(t.piuVecchie);
    await screen.findByText('100 righe');
    const prima = s.chiamate.length;
    s.imposta(R, registro(blocco(103, 50), { altre: true }));
    premi(t.aggiorna);
    await screen.findByText(t.quante(50, true));
    expect(await righe()).toHaveLength(50);
    expect(s.chiamate.slice(prima).map((c) => c.percorso)).toEqual(['/api/registro']);
  });

  it('tipo, persona e date vanno nell’indirizzo e al servizio', async () => {
    const chiave = `${R}?dal=2026-12-01&al=2026-12-21&operatoreId=${ID_OPERATORE}&gruppo=accessi`;
    const s = servizio({
      [`${R}?gruppo=accessi`]: registro([]),
      [`${R}?operatoreId=${ID_OPERATORE}&gruppo=accessi`]: registro([]),
      [chiave]: registro([voce(9)]),
    });
    const { router } = apri('/registro');
    await righe();
    scrivi(t.tipo, 'accessi');
    await screen.findByText(t.vuoto.conFiltri);
    expect(
      [...screen.getByLabelText<HTMLSelectElement>(t.chi).options].map((o) => o.textContent),
    ).toEqual([t.tutti, 'Operatore Uno', 'Operatore Due (non attivo)']);
    scrivi(t.chi, ID_OPERATORE);
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ gruppo: 'accessi', chi: ID_OPERATORE });
    });
    scrivi(t.dal, '2026-12-01');
    scrivi(t.al, '2026-12-21');
    // Scrivere le date non chiede niente: ogni consultazione resta nel registro.
    expect(s.verso(chiave)).toHaveLength(0);
    premi(t.applica);
    await screen.findByText('1 riga');
    expect(await righe()).toHaveLength(1);
    expect(s.verso(chiave)).toHaveLength(1);
    premi(t.togliFiltri);
    await waitFor(() => {
      expect(router.state.location.href).toBe('/registro');
    });
    expect(screen.getByLabelText<HTMLInputElement>(t.dal).value).toBe('');
  });

  it.each([
    ['2026-12-01', '', 'incompleto'],
    ['2026-12-21', '2026-12-01', 'rovesciato'],
    ['2025-01-01', '2026-12-21', 'lungo'],
  ] as const)('date %s – %s: spiega che cosa non va e non chiede', async (dal, al, errore) => {
    const s = servizio();
    const { router } = apri('/registro');
    await righe();
    const prima = s.chiamate.length;
    scrivi(t.dal, dal);
    scrivi(t.al, al);
    premi(t.applica);
    expect((await screen.findByRole('alert')).textContent).toBe(t.erroriPeriodo[errore]);
    expect(router.state.location.href).toBe('/registro');
    expect(s.chiamate.slice(prima)).toEqual([]);
  });

  it('dalla scheda: solo quell’azienda, con il nome della risposta e mai dell’indirizzo', async () => {
    const s = servizio({
      [`${R}?aziendaId=${ID}`]: registro([], { azienda: { id: ID, nome: NOME } }),
    });
    const { router } = apri(`/registro?azienda=${ID}&nome=Falso&nomeAzienda=Falso`);
    await screen.findByText(t.soloAzienda(NOME));
    expect(document.body.textContent).not.toContain('Falso');
    premi(new RegExp(t.togliAzienda));
    expect(await righe()).toHaveLength(3);
    expect(router.state.location.href).toBe('/registro');
    expect(s.verso(`${R}?aziendaId=${ID}`)).toHaveLength(1);
  });

  it('F-358: gli aggiornamenti automatici si vedono; nasconderli si dice e si annulla', async () => {
    const s = servizio({
      [R]: registro([voce(2, { dettagli: { automatica: true } }), voce(1)]),
      [`${R}?automatiche=nascondi`]: registro([voce(1)]),
    });
    const { router } = apri('/registro');
    expect((await righe())[0]?.textContent).toContain('La pagina si è aggiornata da sola: scheda');
    expect(screen.queryByText(t.automatiche.nascosti)).toBeNull();
    scrivi(t.automatiche.nome, 'nascondi');
    await screen.findByText(t.automatiche.nascosti);
    await waitFor(() => {
      expect(s.verso(`${R}?automatiche=nascondi`)).toHaveLength(1);
    });
    expect(router.state.location.search).toEqual({ automatiche: 'nascondi' });
    premi(t.automatiche.mostrali);
    await waitFor(() => {
      expect(router.state.location.href).toBe('/registro');
    });
    expect(screen.queryByText(t.automatiche.nascosti)).toBeNull();
  });

  it('se gli operatori non arrivano il registro funziona lo stesso', async () => {
    servizio({
      'GET /api/operatori': { stato: 503 },
      [`${R}?operatoreId=${ID_OPERATORE}`]: registro([voce(1)]),
    });
    apri(`/registro?chi=${ID_OPERATORE}`);
    expect(await righe()).toHaveLength(1);
    expect(screen.getByRole('option', { name: t.operatoreScelto })).toBeTruthy();
  });

  it('errore: «Riprova»', async () => {
    const s = servizio({ [R]: { stato: 500 } });
    apri('/registro');
    await screen.findByText(testi.errori.servizio);
    s.imposta(R, registro([voce(1)]));
    premi(testi.comune.riprova);
    expect(await righe()).toHaveLength(1);
  });

  it('il vecchio indirizzo delle impostazioni porta qui, senza altri parametri', async () => {
    servizio();
    const { router } = apri(`/impostazioni?parte=registro&azienda=${ID}&gruppo=accessi`);
    await screen.findByRole('heading', { level: 1, name: t.titolo });
    expect(router.state.location.href).toBe('/registro');
  });
});

describe('verifica del registro', () => {
  const esito = (campi: object) => ({
    corpo: {
      integra: true,
      righe: 1234,
      primoAnelloRotto: null,
      motivo: null,
      confronto: 'torna',
      ancora: null,
      ...campi,
    },
  });

  it('parte solo premendo', async () => {
    const s = servizio({ [V]: esito({}) });
    apri('/registro');
    await righe();
    expect(s.verso(V)).toHaveLength(0);
    premi(t.verifica.avvia);
    expect(await screen.findByText(t.verifica.integro('1.234'))).toBeTruthy();
    expect(s.verso(V)).toHaveLength(1);
  });

  it.each([
    [
      { integra: false, primoAnelloRotto: 17, motivo: 'riga_alterata' },
      [t.verifica.rotto, 'Una riga è stata cambiata.', 'alla riga 17', t.verifica.cheFare],
    ],
    [{ integra: false, motivo: 'motivo_nuovo' }, [t.verifica.rotto, t.verifica.cheFare]],
    [{ confronto: 'non_torna' }, [t.verifica.nonTorna, t.verifica.cheFare]],
    [{ confronto: 'scomparsa' }, [t.verifica.scomparsa, t.verifica.cheFare]],
  ])('%j è un allarme', async (campi, attese) => {
    servizio({ [V]: esito(campi) });
    apri('/registro');
    await righe();
    premi(t.verifica.avvia);
    const allarme = await screen.findByRole('alert');
    for (const a of attese) expect(allarme.textContent).toContain(a);
  });

  it.each(['assente', 'illeggibile', 'non_configurata', 'valore_nuovo'])(
    'confronto «%s»: non dice mai che è tutto a posto',
    async (confronto) => {
      servizio({ [V]: esito({ confronto }) });
      apri('/registro');
      await righe();
      premi(t.verifica.avvia);
      expect(await screen.findByText(/manca una prova/)).toBeTruthy();
      expect(screen.queryByText(/la copia torna/)).toBeNull();
    },
  );

  it('una al minuto: lo dice senza parlare di «troppi tentativi»', async () => {
    servizio({ [V]: { stato: 429, intestazioni: { 'retry-after': '40' } } });
    apri('/registro');
    await righe();
    premi(t.verifica.avvia);
    expect(await screen.findByText(t.verifica.troppoPresto)).toBeTruthy();
    expect(screen.queryByText(/Troppi tentativi/)).toBeNull();
  });
});
