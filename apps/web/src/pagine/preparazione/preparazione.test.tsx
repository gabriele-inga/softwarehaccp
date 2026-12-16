/** Preparazione al controllo (F-229): voci, stati neutri, link secondo i permessi. */
import {
  FUNZIONALITA,
  valutaAutovalutazione,
  VOCI_AUTOVALUTAZIONE,
  type DatiAutovalutazione,
} from '@haccp/shared';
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
const P = '7a0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const me = {
  utente: {
    id: '0b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
    email: 'a@b.it',
    nome: 'Rosa',
    cognome: null,
    emailVerificata: true,
  },
  membership: [
    {
      id: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
      tenantId: T,
      ragioneSociale: 'Trattoria',
      statoTenant: 'attivo',
      ruolo: 'responsabile_haccp',
      tutteLeSedi: false,
      validoAl: null,
    },
  ],
};
/** Responsabile senza lettura delle NC (override): le voci NC sono non visibili, senza link. */
const contesto = {
  membershipId: '1b6f1c2e-8a4b-4f1e-9c61-1f2b3c4d5e6f',
  statoTenant: 'attivo',
  soloLettura: false,
  ruolo: 'responsabile_haccp',
  sedi: [S],
  permessi: Object.fromEntries(
    FUNZIONALITA.map((f) => [
      f,
      { livello: f === 'nc' ? 'nessuno' : 'lettura', approvazione: false },
    ]),
  ),
  capacita: [],
  piano: 'pro',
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

const dati: DatiAutovalutazione = {
  piano: {
    approvati: 1,
    senzaApprovazione: 0,
    proposteAperte: 2,
    revisioniInCorso: 0,
    ultimaApprovazione: '2026-11-02',
    attivitaCompilata: true,
    diagramma: true,
    pericoli: 4,
    puntiCritici: 1,
    puntiCriticiIncompleti: 0,
  },
  configurazione: { puntiIncompleti: 0, puntiValoriEsempio: 0 },
  anagrafica: { sciaCompilata: true, fornitoriAttivi: 3 },
  registri: {
    attesi: 10,
    mancati: 1,
    eseguiti: 9,
    perTipo: { temperatura: { punti: 2, mancati: 1, registrazioni: 8 } },
    vociPulizie: 2,
    vociPulizieSenzaProdotto: 0,
    planimetriaInfestanti: false,
    ddt: 1,
    lottiInGiacenza: 0,
  },
  manutenzioni: { piani: 1, scaduti: 0, inScadenza: 0 },
  strumenti: { attivi: 3, fuoriTolleranza: 1, scaduti: 0, inScadenza: 1, nonProgrammati: 1 },
  formazione: { addetti: 2, senzaAttestatoValido: 0, scaduti: 0, inScadenza: 0 },
  nc: null,
  manuale: { presente: true, approvato: true },
  verifiche: 'non_attive',
  riesame: {
    piani: 1,
    pianoId: P,
    scaduti: 0,
    inScadenza: 1,
    nonProgrammati: 0,
    conRiesame: 1,
    ultimoIl: '2025-12-20',
    prossimoIl: '2026-12-20',
  },
  documenti: { scaduti: 1, inScadenza: 0 },
  analisi: null,
};

function rispondi() {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(contesto),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      [`GET /sedi/${S}/preparazione-controllo`]: () =>
        json({
          sedeId: S,
          dal: '2026-11-12',
          al: '2026-12-11',
          voci: valutaAutovalutazione(dati),
        }),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}

const riga = (titolo: string) => {
  const h = screen.getByRole('heading', { name: titolo });
  const li = h.closest('li');
  if (!li) throw new Error(`riga ${titolo}`);
  return within(li);
};

describe('preparazione al controllo', () => {
  it('voci con stato neutro, motivo e link alla pagina su cui agire', async () => {
    rispondi();
    await apriPagina(`/t/${T}/preparazione-controllo`);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Preparazione al controllo' }),
    ).toBeDefined();
    expect(await screen.findByText(/Non è una valutazione di conformità/)).toBeDefined();
    expect(
      screen.getByText(
        'Registri e non conformità del periodo dal 12/11/2026 al 11/12/2026 (lo stesso della modalità ispezione della sede).',
      ),
    ).toBeDefined();

    // F-270: tutte le voci, divise in quattro argomenti; in ogni argomento prima ciò che è da
    // guardare, poi nell'ordine della checklist.
    const ordine = ['da_guardare', 'a_mano', 'dati_presenti', 'non_visibile'];
    const elenchi = [...document.querySelectorAll('ul:has(> li[data-voce])')].map((ul) =>
      [...ul.querySelectorAll<HTMLElement>('li[data-voce]')].map((li) => ({
        voce: li.dataset['voce'] ?? '',
        posto: ordine.indexOf(li.dataset['stato'] ?? ''),
      })),
    );
    expect(elenchi).toHaveLength(4);
    expect(
      elenchi
        .flat()
        .map((x) => x.voce)
        .sort(),
    ).toEqual([...VOCI_AUTOVALUTAZIONE].sort());
    const posto = (v: string) => VOCI_AUTOVALUTAZIONE.findIndex((x) => x === v);
    for (const elenco of elenchi) {
      expect(elenco).toEqual(
        [...elenco].sort((a, b) => a.posto - b.posto || posto(a.voce) - posto(b.voce)),
      );
    }
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Piano e impresa',
      'Controlli, pulizie e attrezzature',
      'Acquisti, allergeni e personale',
      'Non conformità, verifiche e documenti',
    ]);
    // L'ispezione si apre dalle schede sopra la pagina, non da un collegamento nel contenuto.
    expect(screen.queryByRole('link', { name: 'Apri la modalità ispezione' })).toBeNull();

    const piano = riga('Piano HACCP aggiornato');
    expect(piano.getByText('Da guardare')).toBeDefined();
    expect(
      piano.getByText('Ci sono 2 proposte di aggiornamento del piano ancora da valutare.'),
    ).toBeDefined();
    expect(
      piano.getByRole('link', { name: 'Apri: Piano HACCP aggiornato' }).getAttribute('href'),
    ).toBe(`/t/${T}/piano`);

    const temperature = riga('Registro temperature aggiornato, se previsto');
    expect(temperature.getByText('1 controllo di temperatura mancato nel periodo.')).toBeDefined();

    const fornitori = riga('Fornitori identificati');
    expect(fornitori.getByText('Dati presenti')).toBeDefined();
    expect(fornitori.getByText('3 fornitori attivi in anagrafica.')).toBeDefined();

    // Strumenti di misura (F-221): uno fuori tolleranza ⇒ da guardare, link agli strumenti.
    const strumenti = riga('Strumenti di misura verificati secondo necessità');
    expect(strumenti.getByText('Da guardare')).toBeDefined();
    expect(
      strumenti.getByText(
        'Strumenti fuori tolleranza all’ultima verifica: 1 · con la verifica scaduta: 0 · in scadenza: 1.',
      ),
    ).toBeDefined();
    expect(strumenti.getByRole('link').getAttribute('href')).toBe(`/t/${T}/impostazioni/strumenti`);

    // Riesame del piano (F-228): in scadenza ⇒ da guardare, link al riesame dell'unico piano.
    const riesame = riga('Riesame periodico del piano HACCP');
    expect(riesame.getByText('Da guardare')).toBeDefined();
    expect(
      riesame.getByText(
        'Il riesame periodico di 1 piano è in scadenza (il prossimo il 20/12/2026).',
      ),
    ).toBeDefined();
    expect(riesame.getByRole('link').getAttribute('href')).toBe(`/t/${T}/piano/${P}/riesame`);

    // Piano pulizia: con `registri` in sola lettura (come Consulente e Auditor) il link porta al
    // piano delle pulizie, leggibile, e non a «Pulizie da fare», che dava 403 (issue #186).
    expect(riga('Piano pulizia aggiornato').getByRole('link').getAttribute('href')).toBe(
      `/t/${T}/impostazioni/piano-pulizie`,
    );

    // Non calcolabile: da verificare a mano, senza link.
    const allergeni = riga('Allergeni gestiti');
    expect(allergeni.getByText('Da verificare a mano')).toBeDefined();
    expect(allergeni.queryByRole('link')).toBeNull();

    // Senza lettura delle NC: non visibile e nessun link.
    const nc = riga('Non conformità registrate');
    expect(nc.getByText('Non visibile')).toBeDefined();
    expect(nc.getByText('Non visibile con i tuoi permessi.')).toBeDefined();
    expect(nc.queryByRole('link')).toBeNull();

    expect(riga('Documentazione aggiornata').getByText(/Documenti scaduti: 1/)).toBeDefined();

    // Mai diciture di conformità come stato.
    const testo = document.body.textContent ?? '';
    expect(testo).not.toMatch(/\bconforme\b|\ba norma\b|superat|certificat|garantit/i);
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });

  it('F-270: i riquadri in testa contano le voci e filtrano la pagina', async () => {
    rispondi();
    const { router } = await apriPagina(`/t/${T}/preparazione-controllo`);
    const riepilogo = within(await screen.findByRole('group', { name: /Riepilogo/ }));
    const voci = () => [...document.querySelectorAll<HTMLElement>('li[data-voce]')];
    const guardare = voci().filter((li) => li.dataset['stato'] === 'da_guardare').length;
    expect(guardare).toBeGreaterThan(0);
    const pulsante = riepilogo.getByRole('button', {
      name: new RegExp(`^${guardare}\\b.*guardare`),
    });
    expect(pulsante.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(pulsante);
    expect(pulsante.getAttribute('aria-pressed')).toBe('true');
    expect(voci()).toHaveLength(guardare);
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ stato: 'da_guardare' });
    });
    fireEvent.click(pulsante);
    expect(voci()).toHaveLength(VOCI_AUTOVALUTAZIONE.length);
  });
});
