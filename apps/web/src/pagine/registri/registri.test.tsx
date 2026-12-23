/** Storico dei registri (F-049): filtri, pagine, dettaglio con versioni e correzione (F-031). */
import { FUNZIONALITA } from '@haccp/shared';
import axe from 'axe-core';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apriPagina } from '../../test/apri.js';

const fetchFinto = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal('fetch', fetchFinto);
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  fetchFinto.mockReset();
  vi.unstubAllGlobals();
});

const T = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const S = '5a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P1 = '8a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const me = {
  utente: {
    id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
    email: 'a@b.it',
    nome: 'Ahmed',
    cognome: null,
    emailVerificata: true,
  },
  membership: [
    {
      id: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
      tenantId: T,
      ragioneSociale: 'Trattoria',
      statoTenant: 'attivo',
      ruolo: 'dipendente',
      tutteLeSedi: false,
      validoAl: null,
    },
  ],
};
const contesto = {
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'dipendente',
  sedi: [S],
  permessi: Object.fromEntries(
    FUNZIONALITA.map((f) => [f, { livello: 'scrittura', approvazione: false }]),
  ),
  capacita: [],
  piano: 'base',
  funzioni: [],
  limiti: { sedi: 1, storageGb: 5 },
};
const sede = {
  id: S,
  nome: 'Via Roma 1',
  indirizzo: null,
  comune: null,
  provincia: null,
  cap: null,
  numeroRegistrazione: null,
  telefono: null,
  sogliaTardivaMinuti: null,
  finestraCorrezioneMinuti: null,
  archiviata: false,
};

const R1 = 'c10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const R2 = 'c20c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const R3 = 'c30c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const MOD = `${P1}:1`;
const campi = [
  {
    chiave: 'temperatura',
    etichetta: 'Temperatura',
    tipo: 'numero',
    unita: '°C',
    decimali: 1,
    obbligatorio: true,
  },
  { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
];
const voce = (id: string, temperatura: number, extra: object = {}) => ({
  id,
  puntoId: P1,
  puntoNome: 'Frigo carni',
  locale: 'Cucina',
  eseguitaIl: '2026-01-15T07:05:00.000Z',
  eseguitaDa: 'Ahmed',
  esito: temperatura > 4 ? 'non_conforme' : 'conforme',
  valori: { temperatura },
  modello: MOD,
  fuoriLimite: temperatura > 4 ? ['temperatura'] : [],
  azioneCorrettiva: temperatura > 4 ? 'Prodotto spostato' : null,
  versione: 1,
  tardiva: false,
  offline: false,
  ...extra,
});
const versione = (id: string, n: number, temperatura: number, extra: object = {}) => ({
  id,
  versione: n,
  sostituisceId: null,
  sostituita: false,
  puntoId: P1,
  sedeId: S,
  eseguitaIl: '2026-01-15T07:05:00.000Z',
  ricevutaIl: '2026-01-15T07:05:10.000Z',
  eseguitaDa: { id: me.utente.id, nome: 'Ahmed' },
  valori: { temperatura },
  esito: temperatura > 4 ? 'non_conforme' : 'conforme',
  fuoriLimite: temperatura > 4 ? ['temperatura'] : [],
  azioneCorrettiva: temperatura > 4 ? 'Prodotto spostato' : null,
  note: null,
  tardiva: false,
  motivoRitardo: null,
  offline: false,
  motivoCorrezione: null,
  hash: 'a'.repeat(64),
  ...extra,
});
// ESEMPIO – da definire dal consulente HACCP: valori usati solo per provare il meccanismo.
const compilazione = {
  puntoId: P1,
  sedeId: S,
  nome: 'Frigo carni',
  locale: 'Cucina',
  attivo: true,
  configurato: true,
  valoriEsempio: false,
  apreNcAuto: false,
  campi,
  limiti: { temperatura: { max: 4 } },
  azioniCorrettive: ['Prodotto spostato'],
  fornitori: [],
};

let richieste: string[] = [];
let corpi: Record<string, unknown>[] = [];
let versioni: object[] = [];
/** Sede senza alcuna registrazione (archivio vuoto). */
let archivioVuoto = false;
function rispondi() {
  fetchFinto.mockImplementation((url, init) => {
    const percorso = String(url).replace('/api/v1', '').replace(`/t/${T}`, '');
    const [senzaQuery = '', query = ''] = percorso.split('?');
    const k = `${init?.method ?? 'GET'} ${senzaQuery}`;
    richieste.push(`${k}?${query}`);
    const parametri = new URLSearchParams(query);
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      [`GET /sedi/${S}/punti-controllo`]: () => json({ punti: [] }),
      'POST /export': () => {
        const corpo = JSON.parse(String(init?.body)) as Record<string, unknown>;
        corpi.push(corpo);
        return json(
          {
            id: 'e5000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
            tipo: 'registri',
            sedeId: S,
            dal: corpo.dal,
            al: corpo.al,
            versione: null,
            stato: 'in_coda',
            creatoIl: new Date().toISOString(),
            completatoIl: null,
            scadeIl: null,
            impronta: null,
            url: null,
          },
          202,
        );
      },
      [`GET /sedi/${S}/registrazioni`]: () => {
        if (archivioVuoto || parametri.get('dal') === '2030-01-01')
          return json({ voci: [], campi: {}, cursore: null });
        if (parametri.get('cursore') === 'pag2')
          return json({ voci: [voce(R3, 1)], campi: { [MOD]: campi }, cursore: null });
        if (parametri.get('esito') === 'senza_limite')
          return json({
            voci: [voce(R3, 3, { esito: 'senza_limite' })],
            campi: { [MOD]: campi },
            cursore: null,
          });
        const voci =
          parametri.get('esito') === 'non_conforme'
            ? [voce(R2, 9)]
            : [voce(R1, 3, { versione: 2 }), voce(R2, 9)];
        return json({ voci, campi: { [MOD]: campi }, cursore: 'pag2' });
      },
      [`GET /registrazioni/${R1}/versioni`]: () =>
        json({ campi, puntoNome: 'Frigo carni', versioni, correggibile: true, nc: null }),
      [`GET /sedi/${S}/punti-controllo/${P1}/compilazione`]: () => json(compilazione),
      [`POST /registrazioni/${R1}/correzioni`]: () => {
        const corpo = JSON.parse(String(init?.body)) as Record<string, unknown>;
        corpi.push(corpo);
        versioni = [
          ...versioni.map((v) => ({ ...v, sostituita: true })),
          versione(String(corpo.id), 2, 2.5, { sostituisceId: R1, motivoCorrezione: corpo.motivo }),
        ];
        return json(
          {
            id: corpo.id,
            esito: 'conforme',
            fuoriLimite: [],
            tardiva: false,
            controlloAttesoId: null,
            ncId: null,
          },
          201,
        );
      },
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  richieste = [];
  corpi = [];
  versioni = [versione(R1, 1, 3)];
  archivioVuoto = false;
});

describe('storico dei registri', () => {
  it('elenco con valori ed esito, filtro per esito, "Carica altre" con il cursore', async () => {
    rispondi();
    const { router } = await apriPagina(`/t/${T}/registri`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Registri' })).toBeDefined();
    // Righe (telefono) e tabella (da 1280 px) sono entrambe nel DOM: il CSS ne mostra una.
    const tabella = await screen.findByRole('table');
    expect(within(tabella).getAllByRole('row')).toHaveLength(3);
    // F-266: tabella vera, con le colonne nell'ordine atteso e la data come intestazione di riga.
    expect(
      within(tabella)
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Data e ora', 'Punto di controllo', 'Valori', 'Esito', 'Registrata da']);
    expect(within(tabella).getAllByRole('rowheader')).toHaveLength(2);
    expect(screen.getAllByRole('link', { name: /^Apri Frigo carni del / })).toHaveLength(4);
    // Ci sono altre pagine: il conteggio dice che sono le più recenti, e nessun filtro è attivo.
    expect(screen.getByText('Le 2 più recenti')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Togli i filtri' })).toBeNull();
    expect(within(tabella).getByText('3 °C')).toBeDefined();
    expect(within(tabella).getByText('corretta')).toBeDefined();
    expect(within(tabella).getByText('fuori limite')).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Carica altre' }));
    await waitFor(() => {
      expect(within(tabella).getAllByRole('row')).toHaveLength(4);
    });
    expect(richieste).toContain(`GET /sedi/${S}/registrazioni?cursore=pag2`);
    expect(screen.queryByRole('button', { name: 'Carica altre' })).toBeNull();
    expect(screen.getByText('3 registrazioni')).toBeDefined();

    // F-270: in questa larghezza i filtri stanno nel pannellino «Filtri» della barra.
    fireEvent.click(screen.getByRole('button', { name: /^Filtri/ }));
    fireEvent.change(screen.getByLabelText('Esito'), { target: { value: 'non_conforme' } });
    await waitFor(() => {
      expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2);
    });
    expect(richieste).toContain(`GET /sedi/${S}/registrazioni?esito=non_conforme`);
    // Con la lettura della configurazione c'è anche il filtro per punto.
    expect(screen.getByLabelText('Punto di controllo')).toBeDefined();

    // F-266: il filtro finisce nell'URL e «Togli i filtri» riporta all'elenco intero.
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ esito: 'non_conforme' });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Togli i filtri' }));
    await waitFor(() => {
      expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(4);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    expect((screen.getByLabelText('Esito') as HTMLSelectElement).value).toBe('');
    expect(screen.queryByRole('button', { name: 'Togli i filtri' })).toBeNull();
    await waitFor(() => {
      expect(router.state.location.search).toEqual({});
    });
  });

  it('F-274: le registrazioni senza limite hanno un esito neutro e un filtro proprio', async () => {
    rispondi();
    await apriPagina(`/t/${T}/registri?esito=senza_limite`);
    const tabella = await screen.findByRole('table');
    expect(richieste).toContain(`GET /sedi/${S}/registrazioni?esito=senza_limite`);
    expect(within(tabella).getByText('nessun limite impostato')).toBeDefined();
    expect(within(tabella).queryByText('nei limiti')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Filtri/ }));
    expect(screen.getByRole('option', { name: 'Senza limite' })).toBeDefined();
  });

  it('F-266: i filtri partono dall’URL; «nessun risultato» è diverso da «archivio vuoto»', async () => {
    rispondi();
    await apriPagina(`/t/${T}/registri?esito=non_conforme&dal=2026-01-01&tardive=true&altro=x`);
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('button', { name: 'Filtri, 3 attivi' }));
    expect((screen.getByLabelText('Esito') as HTMLSelectElement).value).toBe('non_conforme');
    expect((screen.getByLabelText('Dal') as HTMLInputElement).value).toBe('2026-01-01');
    expect((screen.getByLabelText('Solo inserimenti tardivi') as HTMLInputElement).checked).toBe(
      true,
    );
    expect(richieste).toContain(
      `GET /sedi/${S}/registrazioni?esito=non_conforme&dal=2026-01-01&tardive=true`,
    );

    // Nessun risultato con i filtri: lo dice e invita a cambiarli, senza l'invito a registrare.
    fireEvent.change(screen.getByLabelText('Dal'), { target: { value: '2030-01-01' } });
    expect(await screen.findByText('Nessuna registrazione con questi filtri.')).toBeDefined();
    expect(screen.getByText('Prova a cambiare il periodo o a togliere i filtri.')).toBeDefined();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Registra un controllo' })).toBeNull();
    cleanup();

    // Archivio vuoto: testo diverso e, a chi può registrare, l'azione per cominciare.
    archivioVuoto = true;
    await apriPagina(`/t/${T}/registri`);
    expect(await screen.findByText('Nessuna registrazione in questa sede.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Registra un controllo' }).getAttribute('href')).toBe(
      `/t/${T}/oggi`,
    );
    expect(screen.queryByText('Nessuna registrazione con questi filtri.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Togli i filtri' })).toBeNull();
  });

  it('dettaglio: versioni, correzione con motivo obbligatorio, originale ancora visibile', async () => {
    rispondi();
    await apriPagina(`/t/${T}/registri/${R1}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Frigo carni' })).toBeDefined();
    expect(await screen.findByText('Versione 1 · in vigore')).toBeDefined();
    // F-266: il riepilogo porta esito, chi e quando, e l'azione disponibile.
    const riepilogo = screen.getByRole('region', { name: 'Riepilogo' });
    expect(within(riepilogo).getByText('nei limiti')).toBeDefined();
    expect(within(riepilogo).getByText('Registrata da')).toBeDefined();
    expect(within(riepilogo).getByText(/^15\/01\/2026,? 08:05$/)).toBeDefined();
    expect(within(riepilogo).queryByText('Cronologia')).toBeNull();
    fireEvent.click(within(riepilogo).getByRole('button', { name: 'Correggi' }));
    const campo = (await screen.findByLabelText('Temperatura')) as HTMLInputElement;
    expect(campo.value).toBe('3');
    fireEvent.click(screen.getByRole('button', { name: 'Cancella' }));
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Virgola' }));
    fireEvent.click(screen.getByRole('button', { name: '5' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salva la correzione' }));
    expect(await screen.findByText('Campo obbligatorio')).toBeDefined();
    expect(corpi).toEqual([]);
    fireEvent.change(screen.getByLabelText('Motivo della correzione (obbligatorio)'), {
      target: { value: 'Termometro letto male' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salva la correzione' }));
    expect(await screen.findByText(/Correzione salvata/)).toBeDefined();
    expect(corpi[0]).toMatchObject({
      valori: { temperatura: 2.5 },
      motivo: 'Termometro letto male',
    });
    expect(await screen.findByText('Versione 2 · in vigore')).toBeDefined();
    expect(screen.getByText('Versione 1 · sostituita')).toBeDefined();
    expect(screen.getByText('Termometro letto male')).toBeDefined();
    // F-266: dopo la correzione il riepilogo dice chi ha corretto e mostra la cronologia.
    expect(within(riepilogo).getByText('corretta')).toBeDefined();
    expect(within(riepilogo).getByText('Corretta da')).toBeDefined();
    expect(within(riepilogo).getByRole('heading', { name: 'Cronologia' })).toBeDefined();
    expect(within(riepilogo).getByText('Versione 2')).toBeDefined();
    expect(within(riepilogo).getByText(/^Registrata da Ahmed · 15\/01\/2026/)).toBeDefined();
    expect(within(riepilogo).getByText(/^Corretta da Ahmed · /)).toBeDefined();
  });

  it('esporta in PDF (F-077): periodo dai filtri, richiesta al server', async () => {
    rispondi();
    await apriPagina(`/t/${T}/registri`);
    await screen.findByRole('table');
    fireEvent.click(screen.getByRole('button', { name: 'Filtri' }));
    fireEvent.change(screen.getByLabelText('Dal'), { target: { value: '2026-09-01' } });
    // F-270: il periodo da esportare si sceglie nel pannello laterale.
    fireEvent.click(screen.getByRole('button', { name: 'Altre azioni' }));
    fireEvent.click(screen.getByText('Esporta in PDF'));
    expect((screen.getByLabelText('Dal giorno') as HTMLInputElement).value).toBe('2026-09-01');
    fireEvent.change(screen.getByLabelText('Al giorno (compreso)'), {
      target: { value: '2026-09-30' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Prepara il PDF' }));
    await waitFor(() => {
      expect(corpi).toEqual([{ tipo: 'registri', sedeId: S, dal: '2026-09-01', al: '2026-09-30' }]);
    });
    expect(
      await screen.findByRole('link', { name: 'Lo trovi in Le mie esportazioni' }),
    ).toBeDefined();
  });
});
