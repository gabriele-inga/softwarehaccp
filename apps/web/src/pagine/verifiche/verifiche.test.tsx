/** Audit interni con checklist (F-098). */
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

const CK = 'd1000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const VER = 'd2000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const V1 = 'd3000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const V2 = 'd4000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const NC = 'd5000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f';
const voci = [
  { id: V1, testo: 'Pavimenti puliti', sezione: 'Locali' },
  { id: V2, testo: 'Zanzariere integre', sezione: 'Locali' },
];
const verifica = (o: Record<string, unknown> = {}) => ({
  id: VER,
  sedeId: S,
  checklistId: CK,
  titolo: 'Igiene generale',
  voci,
  pianificataIl: '2026-10-15',
  stato: 'pianificata',
  auditore: 'Anna Rossi',
  esiti: {},
  note: null,
  eseguitaIl: null,
  completataDa: null,
  ...o,
});
let corpi: { k: string; corpo: unknown }[] = [];
let checklist: Record<string, unknown>[] = [];
let verifiche: Record<string, unknown>[] = [];
function rispondi() {
  fetchFinto.mockImplementation((url, init) => {
    const k = `${init?.method ?? 'GET'} ${String(url).replace('/api/v1', '').replace(`/t/${T}`, '')}`;
    if (init?.body && typeof init.body === 'string')
      corpi.push({ k, corpo: JSON.parse(init.body) as unknown });
    const mappa: Record<string, () => Response> = {
      'GET /me': () => json(me),
      'GET /contesto': () => json({ ...contesto, funzioni: ['audit_interni'] }),
      'GET /sedi': () => json({ sedi: [sede] }),
      'GET /notifiche?nonLette=true': () => json({ notifiche: [], nonLette: 0 }),
      'GET /checklist-verifica?tutte=true': () => json({ checklist }),
      'GET /checklist-verifica': () => json({ checklist }),
      'POST /checklist-verifica': () => {
        const c = corpi.at(-1)?.corpo as { nome: string; voci: object[] };
        const r = { id: CK, descrizione: null, attiva: true, ...c, voci };
        checklist = [r];
        return json(r, 201);
      },
      [`GET /sedi/${S}/verifiche`]: () => json({ verifiche }),
      [`POST /sedi/${S}/verifiche`]: () => {
        verifiche = [verifica()];
        return json(verifica(), 201);
      },
      [`GET /sedi/${S}/verifiche/${VER}`]: () => json(verifiche[0] ?? verifica()),
      [`POST /sedi/${S}/verifiche/${VER}/annulla`]: () => {
        verifiche = [verifica({ stato: 'annullata' })];
        return json(verifica({ stato: 'annullata' }));
      },
      [`PUT /sedi/${S}/verifiche/${VER}`]: () => {
        const r = verifica({
          stato: 'completata',
          eseguitaIl: '2026-10-15T09:00:00.000Z',
          completataDa: 'Ahmed',
          esiti: {
            [V1]: { esito: 'conforme', note: null, ncId: null },
            [V2]: { esito: 'non_conforme', note: 'Rete strappata', ncId: NC },
          },
        });
        verifiche = [r];
        return json(r);
      },
      'POST /export': () =>
        json(
          {
            id: 'd6000000-4b5a-4c6d-8e7f-9a0b1c2d3e4f',
            tipo: 'verifica_interna',
            sedeId: S,
            dal: null,
            al: null,
            versione: null,
            stato: 'in_coda',
            creatoIl: new Date().toISOString(),
            completatoIl: null,
            scadeIl: null,
            impronta: null,
            url: null,
          },
          202,
        ),
    };
    const g = mappa[k];
    return g ? Promise.resolve(g()) : Promise.reject(new TypeError(`non previsto: ${k}`));
  });
}
beforeEach(() => {
  corpi = [];
  checklist = [];
  verifiche = [];
});

describe('audit interni', () => {
  it('checklist: una voce per riga, # apre una sezione', async () => {
    rispondi();
    await apriPagina(`/t/${T}/impostazioni/checklist-verifica`);
    expect(await screen.findByText('Nessuna checklist.')).toBeDefined();
    // F-270: il modulo si apre da «Nuova checklist».
    expect(screen.queryByRole('form')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Nuova checklist' }));
    const modulo = await screen.findByRole('form', { name: 'Nuova checklist' });
    fireEvent.click(within(modulo).getByRole('button', { name: 'Aggiungi la checklist' }));
    expect(within(modulo).getByText('Scrivi almeno una voce.')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Nome della checklist'), {
      target: { value: 'Igiene generale' },
    });
    fireEvent.change(screen.getByLabelText('Voci (una per riga)'), {
      target: { value: '# Locali\nPavimenti puliti\n\nZanzariere integre\n# Documenti\nRegistri' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi la checklist' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === 'POST /checklist-verifica')?.corpo).toEqual({
        nome: 'Igiene generale',
        voci: [
          { testo: 'Pavimenti puliti', sezione: 'Locali' },
          { testo: 'Zanzariere integre', sezione: 'Locali' },
          { testo: 'Registri', sezione: 'Documenti' },
        ],
      });
    });
    expect(await screen.findByRole('button', { name: 'Disattiva Igiene generale' })).toBeDefined();
  });

  it('pianifica, compila con esito per voce, completa e chiede il report', async () => {
    rispondi();
    checklist = [{ id: CK, nome: 'Igiene generale', descrizione: null, voci, attiva: true }];
    await apriPagina(`/t/${T}/verifiche`);
    expect(await screen.findByText('Nessun audit interno.')).toBeDefined();
    // F-270: il modulo si apre dal pulsante, nel pannello laterale.
    expect(screen.queryByLabelText('Checklist')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pianifica un audit' }));
    await screen.findByRole('option', { name: 'Igiene generale' });
    fireEvent.click(screen.getByRole('button', { name: 'Pianifica' }));
    expect(screen.getByText('Scegli una checklist')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Checklist'), { target: { value: CK } });
    fireEvent.change(screen.getByLabelText('Data prevista'), { target: { value: '2026-10-15' } });
    fireEvent.change(screen.getByLabelText('Auditore (facoltativo)'), {
      target: { value: 'Anna Rossi' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Pianifica' }));
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `POST /sedi/${S}/verifiche`)?.corpo).toEqual({
        checklistId: CK,
        pianificataIl: '2026-10-15',
        auditore: 'Anna Rossi',
      });
    });
    expect(await screen.findByText('Audit pianificato.')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(
      await screen.findByRole('link', { name: 'Apri l’audit Igiene generale del 15/10/2026' }),
    );
    expect(await screen.findByRole('heading', { name: 'Locali' })).toBeDefined();
    const completa = screen.getByRole('button', { name: 'Completa l’audit' });
    expect((completa as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Manca l’esito di 2 voci.')).toBeDefined();
    expect(screen.getByText('0 di 2')).toBeDefined();
    const esito = await axe.run(document.documentElement, {
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      esito.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
    const gruppi = screen.getAllByRole('group');
    const pavimenti = gruppi.find((g) => g.textContent.includes('Pavimenti puliti'));
    const zanzariere = gruppi.find((g) => g.textContent.includes('Zanzariere integre'));
    if (!pavimenti || !zanzariere) throw new Error('voci mancanti');
    fireEvent.click(within(pavimenti).getByRole('radio', { name: 'Conforme' }));
    fireEvent.click(within(zanzariere).getByRole('radio', { name: 'Non conforme' }));
    fireEvent.change(screen.getByLabelText('Note: Zanzariere integre'), {
      target: { value: 'Rete strappata' },
    });
    fireEvent.click(completa);
    await waitFor(() => {
      expect(corpi.find((c) => c.k === `PUT /sedi/${S}/verifiche/${VER}`)?.corpo).toEqual({
        esiti: {
          [V1]: { esito: 'conforme', note: null },
          [V2]: { esito: 'non_conforme', note: 'Rete strappata' },
        },
        note: null,
        completa: true,
      });
    });
    expect(
      (await screen.findByRole('link', { name: 'Apri la non conformità' })).getAttribute('href'),
    ).toBe(`/t/${T}/nc/${NC}`);
    expect(screen.getByText('Non conforme · Rete strappata')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Prepara il report PDF' }));
    expect(await screen.findByText(/Report in preparazione/)).toBeDefined();
    expect(corpi.find((c) => c.k === 'POST /export')?.corpo).toEqual({
      tipo: 'verifica_interna',
      sedeId: S,
      verificaId: VER,
    });
  });

  it('annullare un audit chiede conferma nel pannello', async () => {
    rispondi();
    verifiche = [verifica()];
    await apriPagina(`/t/${T}/verifiche/${VER}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Annulla l’audit' }));
    expect(corpi).toEqual([]);
    const pannello = screen.getByRole('dialog', { name: 'Annullare l’audit?' });
    expect(within(pannello).getByText(/non si può più compilare/)).toBeDefined();
    fireEvent.click(within(pannello).getByRole('button', { name: 'Annulla l’audit' }));
    expect(await screen.findByText('annullato')).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
  });
});
