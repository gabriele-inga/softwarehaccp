/** Modelli di documento (F-164). */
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

const MOD = 'e1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const CAT = 'e2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const sezioni = [
  {
    titolo: 'Identificazione del prodotto',
    testo: null,
    campi: [{ id: 'denominazione', etichetta: 'Denominazione', tipo: 'testo', obbligatorio: true }],
  },
];
const esempio = {
  id: 'scheda-tecnica-prodotto',
  origine: 'piattaforma',
  daModello: null,
  titolo: 'Scheda tecnica di prodotto (esempio)',
  descrizione: 'Struttura di esempio.',
  categoriaId: null,
  categoriaSuggerita: 'Schede tecniche',
  sezioni,
  attivo: true,
};
const copia = {
  ...esempio,
  id: MOD,
  origine: 'azienda',
  daModello: 'scheda-tecnica-prodotto',
  categoriaId: CAT,
  categoriaSuggerita: null,
};
const EXP = 'e4000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const DOC = 'e5000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
let compilaModello = false;
const copiaCompleta = {
  ...copia,
  sezioni: [
    {
      titolo: 'Prodotto',
      testo: null,
      campi: [
        { id: 'nome', etichetta: 'Denominazione', tipo: 'testo', obbligatorio: true },
        { id: 'qta', etichetta: 'Quantità', tipo: 'numero', obbligatorio: false },
        { id: 'sds', etichetta: 'Scheda di sicurezza', tipo: 'si_no', obbligatorio: false },
        {
          id: 'righe',
          etichetta: 'Fornitori',
          tipo: 'tabella',
          obbligatorio: false,
          colonne: ['Nome', 'Contatti'],
        },
      ],
    },
  ],
};
const dettaglioDocumento = {
  documento: {
    id: DOC,
    sedeId: S,
    categoria: { id: CAT, nome: 'Schede tecniche' },
    titolo: 'Scheda Ragù',
    descrizione: null,
    scadenza: null,
    statoScadenza: 'nessuna',
    stato: 'attivo',
    versioneCorrente: null,
    modificabile: true,
  },
  versioni: [],
  approvabile: false,
};
let corpi: { k: string; corpo: unknown }[] = [];
function rispondi(livello = 'scrittura') {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const ctx = {
      ...contesto,
      permessi: { ...contesto.permessi, documenti: { livello, approvazione: false } },
    };
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json(ctx),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /modelli-documento': () => json({ modelli: [esempio] }),
      'GET /modelli-documento/scheda-tecnica-prodotto': () => json(esempio),
      'POST /modelli-documento/scheda-tecnica-prodotto/copia': () => json(copia, 201),
      [`GET /modelli-documento/${MOD}`]: () => json(compilaModello ? copiaCompleta : copia),
      [`PATCH /modelli-documento/${MOD}`]: () =>
        json({ ...copia, ...(corpi.at(-1)?.corpo as object) }),
      'POST /compilazioni': () =>
        json(
          {
            id: 'e3000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
            modelloId: MOD,
            sedeId: S,
            titolo: 'Ragù',
            sezioni: copiaCompleta.sezioni,
            valori: {},
            compilatoDa: 'Ahmed',
            compilatoIl: new Date().toISOString(),
            exportId: EXP,
            archivia: true,
            categoriaId: CAT,
            documentoId: null,
          },
          201,
        ),
      [`GET /export/${EXP}`]: () =>
        json({
          id: EXP,
          tipo: 'documento_compilato',
          sedeId: S,
          dal: null,
          al: null,
          versione: null,
          stato: 'completato',
          creatoIl: new Date().toISOString(),
          completatoIl: new Date().toISOString(),
          scadeIl: null,
          impronta: 'a'.repeat(64),
          url: 'http://storage.test/ragu.pdf',
        }),
      [`GET /compilazioni?documentoId=${DOC}`]: () =>
        json({
          compilazioni: [
            {
              id: 'e6000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
              modelloId: MOD,
              sedeId: S,
              titolo: 'Scheda Ragù',
              sezioni: copiaCompleta.sezioni,
              valori: { nome: 'Ragù', qta: 2.5 },
              compilatoDa: 'Ahmed',
              compilatoIl: new Date().toISOString(),
              exportId: null,
              archivia: true,
              categoriaId: CAT,
              documentoId: DOC,
            },
          ],
        }),
      [`GET /documenti/${DOC}`]: () => json(dettaglioDocumento),
      'GET /categorie-documento': () =>
        json({
          categorie: [
            {
              id: CAT,
              nome: 'Schede tecniche',
              richiedeApprovazione: false,
              preavvisoScadenzaGiorni: null,
              visibileDipendenti: true,
              attiva: true,
            },
          ],
        }),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  compilaModello = false;
});

describe('modelli di documento', () => {
  it('F-270: «Nuovo modello» apre il pannello e chiede il titolo', async () => {
    rispondi();
    await apriPagina(`/t/${T}/documenti/modelli`);
    fireEvent.click(await screen.findByRole('button', { name: 'Nuovo modello' }));
    const modulo = screen.getByRole('form', { name: 'Nuovo modello' });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Crea il modello' }));
    expect(within(modulo).getByText('Scrivi il titolo del modello')).toBeDefined();
    fireEvent.click(within(modulo).getByRole('button', { name: 'Annulla' }));
    expect(screen.queryByRole('form', { name: 'Nuovo modello' })).toBeNull();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Cerca un modello' }), {
      target: { value: 'nessuno così' },
    });
    expect(screen.getAllByText('Nessun modello trovato con questa ricerca.')).toHaveLength(2);
  });

  it('usa come base un esempio, poi aggiunge un campo e salva', async () => {
    rispondi();
    await apriPagina(`/t/${T}/documenti/modelli`);
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Usa come base Scheda tecnica di prodotto (esempio)',
      }),
    );
    const titolo = (await screen.findByLabelText('Titolo')) as HTMLInputElement;
    expect(titolo.value).toBe('Scheda tecnica di prodotto (esempio)');
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    // F-270: una sola azione principale, «Salva» quando c'è qualcosa da salvare.
    const primario = (nome: string, ruolo = 'link') =>
      screen.getByRole(ruolo, { name: nome }).className.includes('bg-primario ');
    expect(primario('Compila e genera il PDF')).toBe(true);
    expect(primario('Salva il modello', 'button')).toBe(false);
    fireEvent.change(titolo, { target: { value: 'Scheda tecnica — Ragù' } });
    expect(screen.getByText('Modifiche non salvate')).toBeDefined();
    expect(primario('Compila e genera il PDF')).toBe(false);
    expect(primario('Salva il modello', 'button')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi un campo' }));
    fireEvent.change(screen.getByLabelText('Etichetta del campo 1.2'), {
      target: { value: 'Lotto' },
    });
    fireEvent.change(screen.getByLabelText('Tipo del campo 1.2'), {
      target: { value: 'scelta' },
    });
    const opzioni = screen.getByLabelText('Opzioni separate da virgola (campo 1.2)');
    fireEvent.change(opzioni, { target: { value: 'A, B ,' } });
    fireEvent.blur(opzioni);
    fireEvent.click(screen.getByRole('button', { name: 'Salva il modello' }));
    expect(await screen.findByText('Modello salvato.')).toBeDefined();
    expect(screen.queryByText('Modifiche non salvate')).toBeNull();
    const corpo = corpi.find((c) => c.k === `PATCH /modelli-documento/${MOD}`)?.corpo as {
      titolo: string;
      categoriaId: string;
      sezioni: { campi: { etichetta: string; tipo: string; opzioni?: string[]; id: string }[] }[];
    };
    expect(corpo.titolo).toBe('Scheda tecnica — Ragù');
    expect(corpo.categoriaId).toBe(CAT);
    expect(corpo.sezioni[0]?.campi[1]).toMatchObject({
      etichetta: 'Lotto',
      tipo: 'scelta',
      opzioni: ['A', 'B'],
    });
    expect(corpo.sezioni[0]?.campi[1]?.id).toMatch(/^c-[0-9a-f]{8}$/);
  });

  it('sola lettura: anteprima senza comandi', async () => {
    rispondi('lettura');
    await apriPagina(`/t/${T}/documenti/modelli/scheda-tecnica-prodotto`);
    expect(await screen.findByText('Denominazione · Testo breve · obbligatorio')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Usa come base' })).toBeNull();
    const riepilogo = screen.getByRole('region', { name: 'Riepilogo' });
    expect(within(riepilogo).getByText('Modello di esempio')).toBeDefined();
    expect(within(riepilogo).queryByRole('link')).toBeNull();
  });

  it('F-270: disattivare il modello non tocca le modifiche ancora da salvare', async () => {
    rispondi();
    await apriPagina(`/t/${T}/documenti/modelli/${MOD}`);
    fireEvent.change(await screen.findByLabelText('Titolo'), { target: { value: 'In corso' } });
    fireEvent.click(screen.getByRole('button', { name: 'Disattiva il modello' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `PATCH /modelli-documento/${MOD}`)?.corpo).toEqual({
        attivo: false,
      });
    });
    expect((screen.getByLabelText('Titolo') as HTMLInputElement).value).toBe('In corso');
    expect(screen.getByText('Modifiche non salvate')).toBeDefined();
  });

  it('F-166: compila il modello, segnala gli obbligatori e apre il PDF generato', async () => {
    rispondi();
    compilaModello = true;
    await apriPagina(`/t/${T}/documenti/modelli/${MOD}/compila`);
    fireEvent.click(await screen.findByRole('button', { name: 'Genera il PDF' }));
    expect(await screen.findByText('Campo obbligatorio')).toBeDefined();
    const riepilogo = screen.getByRole('region', { name: 'Riepilogo' });
    expect(within(riepilogo).getByText('0 di 1 compilati')).toBeDefined();
    expect(corpi.some((c) => c.k === 'POST /compilazioni')).toBe(false);
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    fireEvent.change(screen.getByLabelText('Denominazione *'), { target: { value: 'Ragù' } });
    expect(within(riepilogo).getByText('1 di 1 compilati')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Quantità'), { target: { value: '2,5' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Sì' }));
    fireEvent.change(screen.getByLabelText('Nome (riga 1)'), { target: { value: 'Latteria' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi una riga' }));
    fireEvent.change(screen.getByLabelText('Contatti (riga 2)'), { target: { value: '0123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Genera il PDF' }));
    // F-237: il PDF si apre nel visualizzatore.
    expect(await screen.findByRole('button', { name: 'Apri il PDF' })).toBeDefined();
    expect(corpi.find((c) => c.k === 'POST /compilazioni')?.corpo).toEqual({
      modelloId: MOD,
      sedeId: S,
      titolo: 'Scheda tecnica di prodotto (esempio)',
      valori: {
        nome: 'Ragù',
        qta: 2.5,
        sds: true,
        righe: [
          ['Latteria', ''],
          ['', '0123'],
        ],
      },
      archivio: { categoriaId: CAT },
    });
    expect(screen.getByRole('link', { name: 'Vai all’archivio documenti' })).toBeDefined();
  });

  it('F-167: ricompila un documento dell’archivio partendo dagli ultimi valori', async () => {
    rispondi();
    compilaModello = true;
    await apriPagina(`/t/${T}/documenti/modelli/${MOD}/compila?documento=${DOC}`);
    expect(
      await screen.findByText('Il PDF diventerà una nuova versione del documento «Scheda Ragù».'),
    ).toBeDefined();
    expect((screen.getByLabelText('Denominazione *') as HTMLInputElement).value).toBe('Ragù');
    expect((screen.getByLabelText('Quantità') as HTMLInputElement).value).toBe('2,5');
    expect(screen.queryByText('Salva il PDF nell’archivio documenti')).toBeNull();
    fireEvent.change(screen.getByLabelText('Quantità'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Genera il PDF' }));
    await screen.findByRole('button', { name: 'Apri il PDF' });
    expect(corpi.find((c) => c.k === 'POST /compilazioni')?.corpo).toMatchObject({
      sedeId: S,
      titolo: 'Scheda Ragù',
      valori: { nome: 'Ragù', qta: 3 },
      archivio: { documentoId: DOC },
    });
  });

  it('F-167: dal documento compilato si apre la ricompilazione', async () => {
    rispondi();
    await apriPagina(`/t/${T}/documenti/${DOC}`);
    const link = await screen.findByRole('link', { name: 'Ricompila dal modello' });
    expect(link.getAttribute('href')).toBe(
      `/t/${T}/documenti/modelli/${MOD}/compila?documento=${DOC}`,
    );
  });
});
