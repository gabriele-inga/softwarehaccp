/** Compilazione rapida (F-033): tastierino, esito immediato, azione correttiva obbligatoria. */
import { FUNZIONALITA } from '@haccp/shared';
import axe from 'axe-core';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { archivioInMemoria, coda, usaArchivio } from '../../offline/coda.js';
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
const NC = 'b10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const FOTO = 'b20c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const P1 = '8a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const C1 = 'aa0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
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

// ESEMPIO – da definire dal consulente HACCP: valori usati solo per provare il meccanismo.
const compilazione = {
  puntoId: P1,
  sedeId: S,
  nome: 'Frigo carni',
  locale: 'Cucina',
  attivo: true,
  configurato: true,
  valoriEsempio: true,
  apreNcAuto: true,
  campi: [
    {
      chiave: 'temperatura',
      etichetta: 'Temperatura',
      tipo: 'numero',
      unita: '°C',
      decimali: 1,
      obbligatorio: true,
    },
    { chiave: 'note', etichetta: 'Note', tipo: 'testo', obbligatorio: false },
    { chiave: 'foto', etichetta: 'Foto', tipo: 'foto', obbligatorio: false },
  ],
  limiti: { temperatura: { min: 0, max: 4 } },
  azioniCorrettive: ['Prodotto spostato in altro frigo', 'Termostato regolato'],
  fornitori: [],
};

let inviate: Record<string, unknown>[] = [];
function rispondi(dati: Record<string, unknown> & { limiti: object } = compilazione) {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      [`GET /sedi/${S}/punti-controllo/${P1}/compilazione`]: () => json(dati),
      [`GET /sedi/${S}/infestanti/planimetria`]: () =>
        json({
          fileId: FOTO,
          url: 'http://storage.test/pianta.png',
          scadeIl: new Date().toISOString(),
        }),
      'POST /file/upload-url': () =>
        json(
          {
            fileId: FOTO,
            url: 'http://storage.test/put',
            headers: { 'content-type': 'image/jpeg' },
            scadeIl: new Date().toISOString(),
          },
          201,
        ),
      'PUT http://storage.test/put': () => new Response(null, { status: 200 }),
      [`POST /file/${FOTO}/conferma`]: () =>
        json({
          id: FOTO,
          sedeId: S,
          funzionalita: 'registri',
          nome: 'frigo.jpg',
          mime: 'image/jpeg',
          dimensione: 4,
          sha256: 'a'.repeat(64),
          caricatoIl: new Date().toISOString(),
        }),
      [`GET /file/${FOTO}/download`]: () =>
        json({ url: 'http://storage.test/frigo.jpg', scadeIl: new Date().toISOString() }),
      [`POST /sedi/${S}/registrazioni`]: () => {
        const corpo = JSON.parse(String(init?.body)) as Record<string, unknown>;
        inviate.push(corpo);
        const fuori = (corpo.valori as { temperatura: number }).temperatura > 4;
        return json(
          {
            id: corpo.id,
            // Come il server (F-274): senza limiti sul punto nessuna valutazione.
            esito: fuori
              ? 'non_conforme'
              : Object.keys(dati.limiti).length === 0
                ? 'senza_limite'
                : 'conforme',
            fuoriLimite: fuori ? ['temperatura'] : [],
            tardiva: false,
            controlloAttesoId: C1,
            ncId: fuori ? NC : null,
          },
          201,
        );
      },
    };
    // F-139: materie prime e lotti del ricevimento.
    mappa['GET /materie-prime'] = () =>
      json({
        materie: [
          {
            id: MP,
            nome: 'Mozzarella',
            categoria: null,
            unita: 'kg',
            fornitori: [],
            attiva: true,
          },
        ],
      });
    if (k === `POST /sedi/${S}/ddt`) {
      const corpo = JSON.parse(String(init?.body)) as Record<string, unknown>;
      ddtInviati.push(corpo);
      return Promise.resolve(
        json(
          {
            id: 'd1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
            sedeId: S,
            fornitoreId: null,
            fornitore: null,
            note: null,
            ...corpo,
          },
          201,
        ),
      );
    }
    if (/^POST \/sedi\/[^/]+\/registrazioni\/[^/]+\/lotti$/.test(k)) {
      const corpo = JSON.parse(String(init?.body)) as { righe: Record<string, unknown>[] };
      lottiInviati.push(...corpo.righe);
      return Promise.resolve(
        json(
          {
            lotti: corpo.righe.map((r, i) => ({
              id: `a${String(i)}000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f`,
              sedeId: S,
              materiaPrimaId: MP,
              materia: 'Mozzarella',
              codice: r.codice,
              scadenza: r.scadenza ?? null,
              tipoScadenza: r.tipoScadenza ?? null,
              quantita: r.quantita ?? null,
              unita: 'kg',
              fornitoreId: null,
              fornitore: null,
              registrazioneId: null,
              ricevutoIl: new Date().toISOString(),
              esaurito: false,
              bloccato: false,
              codiceInterno: null,
              motivoBlocco: null,
            })),
          },
          201,
        ),
      );
    }
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
const MP = 'c0c0c1d2-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
let lottiInviati: Record<string, unknown>[] = [];
let ddtInviati: Record<string, unknown>[] = [];
beforeEach(() => {
  inviate = [];
  lottiInviati = [];
  ddtInviati = [];
});

const tasto = (nome: string) => {
  fireEvent.click(screen.getByRole('button', { name: nome }));
};

describe('compilazione rapida', () => {
  it('temperatura nei limiti: tasto e conferma, con esito e limiti di esempio', async () => {
    rispondi();
    await apriPagina(`/t/${T}/compila/${P1}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Frigo carni' })).toBeDefined();
    expect(screen.getByText(/min 0 °C · max 4 °C/)).toBeDefined();
    // F-409: chi non può cambiare i limiti non vede l'avviso sui valori di esempio.
    expect(screen.queryByText(/Limiti di ESEMPIO/)).toBeNull();
    tasto('3');
    tasto('Virgola');
    tasto('5');
    expect((screen.getByLabelText('Temperatura') as HTMLInputElement).value).toBe('3,5');
    expect(screen.getByText('Nei limiti')).toBeDefined();
    tasto('Conferma');
    expect(await screen.findByText('Fatto! Valori nei limiti.')).toBeDefined();
    expect(inviate).toEqual([
      expect.objectContaining({
        puntoId: P1,
        valori: { temperatura: 3.5 },
        azioneCorrettiva: null,
      }),
    ]);
    expect(screen.getAllByRole('link', { name: 'Torna ai controlli di oggi' })).toHaveLength(2);
  });

  it('F-409: l’avviso sui valori di esempio lo vede solo chi può cambiare i limiti', async () => {
    const prima = contesto.permessi.config_registri;
    contesto.permessi.config_registri = { livello: 'gestione', approvazione: false };
    try {
      rispondi();
      await apriPagina(`/t/${T}/compila/${P1}`);
      expect(
        await screen.findByText(
          'Limiti di ESEMPIO: controllali e confermali in Punti di controllo.',
        ),
      ).toBeDefined();
    } finally {
      if (prima) contesto.permessi.config_registri = prima;
    }
  });

  it('strumento di misura (F-221): obbligatorio se richiesto, avviso se scaduto', async () => {
    const ST1 = 'f1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
    const ST2 = 'f2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
    rispondi({
      ...compilazione,
      strumenti: [
        { id: ST1, nome: 'Sonda 1', stato: 'in_corso' },
        { id: ST2, nome: 'Termometro 2', stato: 'scaduto' },
      ],
      strumentoObbligatorio: true,
    });
    await apriPagina(`/t/${T}/compila/${P1}`);
    const scelta = await screen.findByLabelText('Strumento di misura usato');
    expect(screen.getByRole('option', { name: 'Termometro 2 — Verifica scaduta' })).toBeDefined();
    tasto('3');
    tasto('Conferma');
    expect(await screen.findByText('Indica lo strumento usato.')).toBeDefined();
    expect(inviate).toEqual([]);
    fireEvent.change(scelta, { target: { value: ST2 } });
    expect(screen.getByText(/Lo strumento scelto risulta “Verifica scaduta”/)).toBeDefined();
    fireEvent.change(scelta, { target: { value: ST1 } });
    tasto('Conferma');
    expect(await screen.findByText('Fatto! Valori nei limiti.')).toBeDefined();
    expect(inviate).toEqual([
      expect.objectContaining({ valori: { temperatura: 3 }, strumentoId: ST1 }),
    ]);
  });

  it('controllo mancato (F-169): ora nella finestra e motivo oltre la soglia della sede', async () => {
    // Finestra di tre ore fa, soglia di 60 minuti: serve il motivo.
    const inizio = new Date(Math.floor((Date.now() - 3 * 3_600_000) / 60_000) * 60_000);
    const fine = new Date(inizio.getTime() + 3_600_000);
    rispondi({ ...compilazione, sogliaTardivaMinuti: 60 });
    await apriPagina(
      `/t/${T}/compila/${P1}?inizio=${encodeURIComponent(inizio.toISOString())}&fine=${encodeURIComponent(fine.toISOString())}`,
    );
    expect(
      await screen.findByRole('heading', { name: 'Controllo mancato: inserimento tardivo' }),
    ).toBeDefined();
    const ora = screen.getByLabelText('Ora in cui è stato fatto il controllo') as HTMLInputElement;
    expect(new Date(ora.value).getTime()).toBe(inizio.getTime());
    tasto('3');
    tasto('Conferma');
    expect(await screen.findByText('Indica il motivo del ritardo.')).toBeDefined();
    expect(inviate).toEqual([]);
    // Fuori dalla finestra: errore anche sull'ora.
    fireEvent.change(ora, { target: { value: '2020-01-01T08:00' } });
    fireEvent.change(screen.getByLabelText('Motivo del ritardo (obbligatorio)'), {
      target: { value: 'Dimenticato a fine turno' },
    });
    tasto('Conferma');
    expect(await screen.findByText(/L’ora deve essere tra/)).toBeDefined();
    expect(inviate).toEqual([]);
    const dieciMinutiDopo = new Date(inizio.getTime() + 10 * 60_000);
    const due = (n: number) => String(n).padStart(2, '0');
    fireEvent.change(ora, {
      target: {
        value: `${String(dieciMinutiDopo.getFullYear())}-${due(dieciMinutiDopo.getMonth() + 1)}-${due(dieciMinutiDopo.getDate())}T${due(dieciMinutiDopo.getHours())}:${due(dieciMinutiDopo.getMinutes())}`,
      },
    });
    tasto('Conferma');
    expect(await screen.findByText('Fatto! Valori nei limiti.')).toBeDefined();
    expect(inviate).toEqual([
      expect.objectContaining({
        eseguitaIl: dieciMinutiDopo.toISOString(),
        motivoRitardo: 'Dimenticato a fine turno',
      }),
    ]);
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });

  it('fuori limite: azione correttiva obbligatoria (predefinita o "Altro") e avviso di NC', async () => {
    rispondi();
    await apriPagina(`/t/${T}/compila/${P1}`);
    await screen.findByRole('heading', { level: 1, name: 'Frigo carni' });
    tasto('8');
    expect(screen.getByText('Fuori limite (min 0 °C · max 4 °C)')).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    const azione = screen.getByRole('group', {
      name: 'Che cosa hai fatto per sistemare? (obbligatorio)',
    });
    expect(within(azione).getByText(/Verrà aperta una non conformità/)).toBeDefined();
    tasto('Conferma');
    expect(await within(azione).findByText('Campo obbligatorio')).toBeDefined();
    expect(inviate).toEqual([]);
    fireEvent.click(within(azione).getByLabelText('Altro'));
    fireEvent.change(screen.getByLabelText('Descrivi che cosa hai fatto'), {
      target: { value: 'Merce eliminata' },
    });
    tasto('Conferma');
    expect(
      await screen.findByText('Registrazione salvata: fuori limite, azione correttiva registrata.'),
    ).toBeDefined();
    // F-052: la NC automatica è stata aperta.
    expect(screen.getByText('È stata aperta una non conformità.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Vedi la non conformità' }).getAttribute('href')).toBe(
      `/t/${T}/nc/${NC}`,
    );
    expect(inviate[0]).toMatchObject({
      valori: { temperatura: 8 },
      azioneCorrettiva: 'Merce eliminata',
    });

    // Nuova registrazione: form vuoto con un nuovo id.
    tasto('Nuova registrazione');
    tasto('2');
    fireEvent.click(screen.getByRole('button', { name: 'Conferma' }));
    await waitFor(() => {
      expect(inviate).toHaveLength(2);
    });
    expect(inviate[1]?.id).not.toBe(inviate[0]?.id);
  });

  it('campo obbligatorio vuoto e punto non configurato', async () => {
    rispondi();
    await apriPagina(`/t/${T}/compila/${P1}`);
    await screen.findByRole('heading', { level: 1, name: 'Frigo carni' });
    tasto('Conferma');
    expect(await screen.findByText('Campo obbligatorio')).toBeDefined();
    expect(inviate).toEqual([]);
    cleanup();

    rispondi({ ...compilazione, configurato: false });
    await apriPagina(`/t/${T}/compila/${P1}`);
    expect(
      await screen.findByText(
        /non ha ancora limiti e frequenza, quindi per ora non si può registrare/,
      ),
    ).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Conferma' })).toBeNull();
  });

  it('F-400: numero scritto male, valore impossibile e valore insolito da confermare', async () => {
    // Come nel collaudo: il punto ha solo il massimo. ESEMPIO – valore dimostrativo
    rispondi({ ...compilazione, template: 'temperatura', limiti: { temperatura: { max: 4 } } });
    await apriPagina(`/t/${T}/compila/${P1}`);
    const campo = (await screen.findByLabelText('Temperatura')) as HTMLInputElement;
    // Dalla tastiera fisica il testo resta com'è: «1e3» non diventa 13, si spiega perché.
    fireEvent.change(campo, { target: { value: '1e3' } });
    expect(campo.value).toBe('1e3');
    expect(screen.getByText(/senza «e»/)).toBeDefined();
    fireEvent.change(campo, { target: { value: '4,25' } });
    expect(screen.getByText('Al massimo 1 decimale.')).toBeDefined();
    // «4,» vale 4, non è «Campo obbligatorio».
    fireEvent.change(campo, { target: { value: '4,' } });
    expect(screen.getByText('Nei limiti')).toBeDefined();
    // Sotto lo zero assoluto: impossibile, non si salva.
    fireEvent.change(campo, { target: { value: '-273,2' } });
    tasto('Conferma');
    expect(await screen.findByText(/sotto lo zero assoluto/)).toBeDefined();
    expect(screen.queryByText('Campo obbligatorio')).toBeNull();
    expect(inviate).toEqual([]);
    // −40 °C in un frigo: nei limiti del punto (solo massimo) ma poco plausibile.
    fireEvent.change(campo, { target: { value: '-40' } });
    expect(screen.getByText(/Valore poco plausibile per questa misura/)).toBeDefined();
    expect(screen.queryByText('Nei limiti')).toBeNull();
    tasto('Conferma');
    expect(
      await screen.findByText('Ricontrolla i valori evidenziati e conferma, oppure correggili.'),
    ).toBeDefined();
    expect(inviate).toEqual([]);
    fireEvent.click(screen.getByLabelText('Ho ricontrollato: i valori sono giusti'));
    tasto('Conferma');
    await waitFor(() => {
      expect(inviate).toEqual([expect.objectContaining({ valori: { temperatura: -40 } })]);
    });
  });

  it('foto (F-034): avviso, caricamento, anteprima, rimozione e invio con la registrazione', async () => {
    rispondi();
    await apriPagina(`/t/${T}/compila/${P1}`);
    await screen.findByRole('heading', { level: 1, name: 'Frigo carni' });
    expect(screen.getByText(/non fotografare persone/)).toBeDefined();
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'frigo.jpg', {
      type: 'image/jpeg',
    });
    fireEvent.change(screen.getByLabelText('Dalla galleria'), { target: { files: [file] } });
    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'Foto 1' }).getAttribute('src')).toBe(
        'http://storage.test/frigo.jpg',
      );
    });
    fireEvent.click(screen.getByRole('button', { name: 'Togli la foto 1' }));
    expect(screen.queryByRole('img', { name: 'Foto 1' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Scatta foto'), { target: { files: [file] } });
    await screen.findByRole('img', { name: 'Foto 1' });
    tasto('3');
    tasto('Conferma');
    expect(await screen.findByText('Fatto! Valori nei limiti.')).toBeDefined();
    expect(inviate[0]).toMatchObject({ valori: { temperatura: 3, foto: [FOTO] } });
  });

  it('fornitore (F-038): scelta dall’anagrafica, obbligatoria', async () => {
    const FORN = 'f0f0c1d2-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
    rispondi({
      ...compilazione,
      nome: 'Ricevimento merci',
      campi: [
        { chiave: 'fornitore', etichetta: 'Fornitore', tipo: 'fornitore', obbligatorio: true },
      ],
      limiti: {},
      fornitori: [{ id: FORN, nome: 'Latteria Rossi' }],
    });
    await apriPagina(`/t/${T}/compila/${P1}`);
    const scelta = await screen.findByLabelText('Fornitore');
    tasto('Conferma');
    expect(inviate).toEqual([]);
    fireEvent.change(scelta, { target: { value: FORN } });
    tasto('Conferma');
    await waitFor(() => {
      expect(inviate).toEqual([
        expect.objectContaining({ valori: { fornitore: { id: FORN, nome: '' } } }),
      ]);
    });
  });

  it('postazione infestanti (F-156): planimetria della sede a richiesta', async () => {
    rispondi({
      ...compilazione,
      nome: 'Postazione 1',
      template: 'infestanti',
      campi: [
        {
          chiave: 'esito',
          etichetta: 'Esito della postazione',
          tipo: 'scelta_singola',
          opzioni: ['Nessuna attività', 'Attività rilevata'],
          obbligatorio: true,
        },
      ],
      limiti: { esito: { ammessi: ['Nessuna attività'] } },
    });
    await apriPagina(`/t/${T}/compila/${P1}`);
    fireEvent.click(await screen.findByText('Planimetria delle postazioni'));
    const img = screen.getByRole('img', { name: 'Planimetria con le postazioni di monitoraggio' });
    expect(img.getAttribute('src')).toBe('http://storage.test/pianta.png');
    cleanup();
    // Gli altri registri non la mostrano.
    rispondi();
    await apriPagina(`/t/${T}/compila/${P1}`);
    await screen.findByRole('heading', { level: 1, name: 'Frigo carni' });
    expect(screen.queryByText('Planimetria delle postazioni')).toBeNull();
  });

  it('cottura e raffreddamento (F-045): orari, durata calcolata e fuori limite', async () => {
    rispondi({
      ...compilazione,
      nome: 'Abbattitore',
      campi: [
        { chiave: 'ora_inizio', etichetta: 'Ora di inizio', tipo: 'ora', obbligatorio: true },
        { chiave: 'ora_fine', etichetta: 'Ora di fine', tipo: 'ora', obbligatorio: true },
        {
          chiave: 'durata',
          etichetta: 'Durata',
          tipo: 'durata',
          da: 'ora_inizio',
          a: 'ora_fine',
          obbligatorio: false,
        },
      ],
      // ESEMPIO – da definire dal consulente HACCP
      limiti: { durata: { max: 120 } },
    });
    await apriPagina(`/t/${T}/compila/${P1}`);
    const durata = await screen.findByRole('status', { name: 'Durata' });
    expect(durata.textContent).toBe('Calcolata dagli orari di inizio e fine');
    fireEvent.change(screen.getByLabelText('Ora di inizio'), { target: { value: '22:30' } });
    fireEvent.change(screen.getByLabelText('Ora di fine'), { target: { value: '01:00' } });
    expect(durata.textContent).toBe('2 h 30 min');
    expect(screen.getByText('max 120 min', { exact: false })).toBeDefined();
    expect(screen.getAllByText('Fuori limite').length).toBeGreaterThan(0);
  });

  it('allegato (F-046): PDF caricato senza compressione e inviato con la registrazione', async () => {
    rispondi({
      ...compilazione,
      nome: 'Acqua',
      campi: [
        {
          chiave: 'data_prelievo',
          etichetta: 'Data del prelievo',
          tipo: 'data',
          obbligatorio: true,
        },
        { chiave: 'referto', etichetta: 'Referto', tipo: 'allegato', obbligatorio: true },
      ],
      limiti: {},
    });
    await apriPagina(`/t/${T}/compila/${P1}`);
    fireEvent.change(await screen.findByLabelText('Data del prelievo'), {
      target: { value: '2026-09-28' },
    });
    const pdf = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'referto.pdf', {
      type: 'application/pdf',
    });
    fireEvent.change(screen.getByLabelText('Allega PDF o foto'), { target: { files: [pdf] } });
    expect(await screen.findByRole('button', { name: 'referto.pdf' })).toBeDefined();
    tasto('Conferma');
    await waitFor(() => {
      expect(inviate).toEqual([
        expect.objectContaining({ valori: { data_prelievo: '2026-09-28', referto: [FOTO] } }),
      ]);
    });
    // F-274 (collaudo M-02): senza limiti l’esito è neutro, mai «nei limiti» con la spunta verde.
    expect(
      await screen.findByText(/^Registrazione salvata\. Nessun limite impostato:/),
    ).toBeDefined();
    expect(screen.queryByText('Fatto! Valori nei limiti.')).toBeNull();
  });

  it('ricevimento (collaudo M-04): avviso se la scadenza del prodotto è già passata', async () => {
    rispondi({
      ...compilazione,
      nome: 'Ricevimento merci',
      campi: [
        {
          chiave: 'scadenza_prodotto',
          etichetta: 'Scadenza del prodotto',
          tipo: 'data',
          obbligatorio: false,
        },
      ],
      limiti: {},
    });
    await apriPagina(`/t/${T}/compila/${P1}`);
    const campo = await screen.findByLabelText(/Scadenza del prodotto/);
    fireEvent.change(campo, { target: { value: '2099-01-01' } });
    expect(screen.queryByText(/scadenza del prodotto è già passata/)).toBeNull();
    fireEvent.change(campo, { target: { value: '2020-01-01' } });
    expect(screen.getByText(/scadenza del prodotto è già passata/)).toBeDefined();
  });

  it('abbattimento (F-147): data e ora di inizio e fine, durata oltre le 24 ore', async () => {
    rispondi({
      ...compilazione,
      nome: 'Abbattitore',
      campi: [
        { chiave: 'inizio', etichetta: 'Inizio', tipo: 'data_ora', obbligatorio: true },
        { chiave: 'fine', etichetta: 'Fine', tipo: 'data_ora', obbligatorio: true },
        {
          chiave: 'durata',
          etichetta: 'Durata',
          tipo: 'durata',
          da: 'inizio',
          a: 'fine',
          obbligatorio: false,
        },
      ],
      limiti: {},
    });
    await apriPagina(`/t/${T}/compila/${P1}`);
    const inizio = await screen.findByLabelText('Inizio');
    expect(inizio.getAttribute('type')).toBe('datetime-local');
    fireEvent.change(inizio, { target: { value: '2026-09-30T10:00' } });
    fireEvent.change(screen.getByLabelText('Fine'), { target: { value: '2026-10-01T12:30' } });
    expect(screen.getByRole('status', { name: 'Durata' }).textContent).toBe('26 h 30 min');
    tasto('Conferma');
    await waitFor(() => {
      expect(inviate).toEqual([
        expect.objectContaining({
          valori: { inizio: '2026-09-30T10:00', fine: '2026-10-01T12:30' },
        }),
      ]);
    });
  });

  it('scongelamento (F-223): lotto o preparazione della sede, durata calcolata', async () => {
    const LOTTO = 'c10c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
    const PREP = 'c20c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
    rispondi({
      ...compilazione,
      nome: 'Scongelamento',
      template: 'scongelamento',
      campi: [
        {
          chiave: 'lotto_origine',
          etichetta: 'Lotto o preparazione',
          tipo: 'lotto',
          obbligatorio: false,
        },
        { chiave: 'inizio', etichetta: 'Inizio', tipo: 'data_ora', obbligatorio: true },
        { chiave: 'fine', etichetta: 'Fine', tipo: 'data_ora', obbligatorio: true },
        {
          chiave: 'durata',
          etichetta: 'Durata',
          tipo: 'durata',
          da: 'inizio',
          a: 'fine',
          obbligatorio: false,
        },
      ],
      limiti: {},
      lotti: [
        { id: LOTTO, origine: 'lotto', codice: 'S-1', nome: 'Salmone' },
        { id: PREP, origine: 'preparazione', codice: '20261210-1', nome: 'Lasagne' },
      ],
    });
    await apriPagina(`/t/${T}/compila/${P1}`);
    const scelta = await screen.findByLabelText('Lotto o preparazione (facoltativo)');
    expect(within(scelta).getByRole('group', { name: 'Lotti in giacenza' })).toBeTruthy();
    expect(within(scelta).getByRole('option', { name: '20261210-1 – Lasagne' })).toBeTruthy();
    fireEvent.change(scelta, { target: { value: `preparazione:${PREP}` } });
    fireEvent.change(screen.getByLabelText('Inizio'), { target: { value: '2026-12-09T18:00' } });
    fireEvent.change(screen.getByLabelText('Fine'), { target: { value: '2026-12-10T08:30' } });
    expect(screen.getByRole('status', { name: 'Durata' }).textContent).toBe('14 h 30 min');
    tasto('Conferma');
    await waitFor(() => {
      expect(inviate).toEqual([
        expect.objectContaining({
          valori: {
            lotto_origine: { id: PREP, origine: 'preparazione', codice: '', nome: '' },
            inizio: '2026-12-09T18:00',
            fine: '2026-12-10T08:30',
          },
        }),
      ]);
    });
  });

  it('ricevimento (F-139): dopo il salvataggio, righe dei lotti ricevuti', async () => {
    const FORN = 'f0f0c1d2-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
    rispondi({
      ...compilazione,
      nome: 'Ricevimento merci',
      template: 'ricevimento',
      campi: [
        { chiave: 'fornitore', etichetta: 'Fornitore', tipo: 'fornitore', obbligatorio: true },
      ],
      limiti: {},
      fornitori: [{ id: FORN, nome: 'Latteria Rossi' }],
    });
    await apriPagina(`/t/${T}/compila/${P1}`);
    fireEvent.change(await screen.findByLabelText('Fornitore'), { target: { value: FORN } });
    tasto('Conferma');
    const modulo = await screen.findByRole('form', { name: 'Lotti ricevuti con questa consegna' });
    await within(modulo).findByRole('option', { name: 'Mozzarella' });
    fireEvent.change(within(modulo).getByLabelText('Materia prima'), { target: { value: MP } });
    fireEvent.change(within(modulo).getByLabelText('Lotto'), { target: { value: 'L123' } });
    fireEvent.change(within(modulo).getByLabelText('Scadenza (facoltativa)'), {
      target: { value: '2026-10-15' },
    });
    fireEvent.change(within(modulo).getByLabelText('Quantità (facoltativa)'), {
      target: { value: '2,5' },
    });
    // F-207: costo d'acquisto per kg.
    fireEvent.change(within(modulo).getByLabelText('Costo d’acquisto (€)', { exact: false }), {
      target: { value: '11,8' },
    });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Salva i lotti' }));
    await waitFor(() => {
      expect(lottiInviati).toEqual([
        {
          materiaPrimaId: MP,
          codice: 'L123',
          codiceInterno: null,
          scadenza: '2026-10-15',
          tipoScadenza: 'scadenza',
          quantita: 2.5,
          costo: { costoUnitario: 11.8, unita: 'kg' },
        },
      ]);
    });
    expect(await screen.findByText('Mozzarella · lotto L123')).toBeDefined();
  });

  it('ricevimento (F-140): foto del DDT collegata alla registrazione', async () => {
    const FORN = 'f0f0c1d2-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
    rispondi({
      ...compilazione,
      nome: 'Ricevimento merci',
      template: 'ricevimento',
      campi: [
        { chiave: 'fornitore', etichetta: 'Fornitore', tipo: 'fornitore', obbligatorio: true },
      ],
      limiti: {},
      fornitori: [{ id: FORN, nome: 'Latteria Rossi' }],
    });
    await apriPagina(`/t/${T}/compila/${P1}`);
    fireEvent.change(await screen.findByLabelText('Fornitore'), { target: { value: FORN } });
    tasto('Conferma');
    const modulo = await screen.findByRole('form', { name: 'Documento di trasporto (DDT)' });
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'ddt.jpg', {
      type: 'image/jpeg',
    });
    fireEvent.change(within(modulo).getByLabelText('Dalla galleria'), {
      target: { files: [file] },
    });
    await within(modulo).findByRole('img', { name: 'Foto 1' });
    fireEvent.change(within(modulo).getByLabelText('Numero del documento'), {
      target: { value: 'DDT 145' },
    });
    fireEvent.change(within(modulo).getByLabelText('Data del documento'), {
      target: { value: '2026-10-02' },
    });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Archivia il DDT' }));
    expect(await screen.findByText('DDT DDT 145 archiviato (1 pagina).')).toBeDefined();
    expect(ddtInviati).toEqual([
      {
        numero: 'DDT 145',
        data: '2026-10-02',
        pagine: [FOTO],
        registrazioneId: inviate[0]?.id,
      },
    ]);
  });
});

describe('sessione scaduta e uscita a metà (F-401)', () => {
  it('sessione scaduta alla conferma: la registrazione va in coda e l’accesso lo dice', async () => {
    await usaArchivio(archivioInMemoria());
    rispondi();
    const base = fetchFinto.getMockImplementation();
    fetchFinto.mockImplementation((url, init) =>
      init?.method === 'POST' && String(url).endsWith(`/sedi/${S}/registrazioni`)
        ? Promise.resolve(
            json({ errore: { codice: 'NON_AUTENTICATO', messaggio: 'Sessione assente' } }, 401),
          )
        : (base?.(url, init) ?? Promise.reject(new Error('mock'))),
    );
    const { router } = await apriPagina(`/t/${T}/compila/${P1}`);
    await screen.findByRole('heading', { level: 1, name: 'Frigo carni' });
    tasto('3');
    tasto('Conferma');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/accedi');
    });
    expect(
      await screen.findByText('La sessione è scaduta: accedi di nuovo per continuare.'),
    ).toBeDefined();
    expect(screen.getByText(/è stato tenuto da parte su questo dispositivo/)).toBeDefined();
    expect(coda.voci()).toEqual([
      expect.objectContaining({ corpo: expect.objectContaining({ puntoId: P1 }) as unknown }),
    ]);
  });

  it('«Indietro» a metà compilazione chiede prima conferma', async () => {
    rispondi();
    const { router } = await apriPagina(`/t/${T}/compila/${P1}`);
    await screen.findByRole('heading', { level: 1, name: 'Frigo carni' });
    tasto('3');
    fireEvent.click(screen.getByRole('link', { name: 'Torna ai controlli di oggi' }));
    expect(await screen.findByRole('alertdialog', { name: 'Uscire senza salvare?' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Continua a compilare' }));
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    expect(router.state.location.pathname).toBe(`/t/${T}/compila/${P1}`);
    expect((screen.getByLabelText('Temperatura') as HTMLInputElement).value).toBe('3');
    fireEvent.click(screen.getByRole('link', { name: 'Torna ai controlli di oggi' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Esci senza salvare' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/t/${T}`);
    });
  });
});
