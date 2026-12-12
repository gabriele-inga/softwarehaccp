/**
 * F-314 (corsia B): regressioni di sicurezza su e-label e import CSV. Il token della pagina
 * pubblica non finisce nei log (sta nella query, che il logger toglie); limite di frequenza
 * per IP; nessun cookie; corpo dell'import oltre il limite rifiutato con un errore leggibile.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';
import { opzioniLog } from '../osservabilita.js';

const righeLog: string[] = [];
const appTest = creaAppTest({
  fastify: opzioniLog('info', {
    write: (r: string) => {
      righeLog.push(r);
    },
  }),
});
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);

const DATI = {
  denominazione: 'Pane',
  quantitaNetta: null,
  unitaQuantita: null,
  tipoData: null,
  giorniDurata: null,
  conservazione: null,
  istruzioniUso: null,
  operatore: 'Forno',
  origine: null,
  quid: [],
  mostraNutrizione: false,
  mostraTracce: false,
};

describe('sicurezza dei moduli della corsia B (F-314)', () => {
  it('e-label: token fuori dai log, intestazioni, limite per IP', async () => {
    const { t, amministratore } = await azienda();
    const pane = (await chiama('POST', `${t}/ricette`, amministratore, { nome: 'Pane' })).json<{
      id: string;
    }>().id;
    await chiama('PUT', `${t}/ricette/${pane}/etichetta`, amministratore, DATI);
    const token = (
      await chiama('POST', `${t}/ricette/${pane}/etichetta/pubblica`, amministratore, {
        attiva: true,
      })
    ).json<{ pubblica: { token: string } }>().pubblica.token;
    righeLog.length = 0;
    const leggi = () => appTest.app.inject({ method: 'GET', url: `/api/v1/e?t=${token}` });
    const r = await leggi();
    expect(r.statusCode).toBe(200);
    expect(righeLog.some((l) => l.includes('/api/v1/e'))).toBe(true);
    expect(righeLog.join('\n')).not.toContain(token);
    expect(r.headers['set-cookie']).toBeUndefined();
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.headers['content-security-policy']).toContain("default-src 'none'");
    // Il vecchio percorso con il token non esiste.
    expect(
      (await appTest.app.inject({ method: 'GET', url: `/api/v1/e/${token}` })).statusCode,
    ).toBe(404);
    // Limite per IP (120 al minuto, parametro tecnico): oltre, 429 con retry-after.
    let ultima = r;
    for (let i = 0; i < 120; i++) ultima = await leggi();
    expect(ultima.statusCode).toBe(429);
    expect(ultima.headers['retry-after']).toBeDefined();
  });

  it('import CSV: oltre il limite di caratteri errore di validazione, non 413', async () => {
    const { t, amministratore } = await azienda();
    const grande = `nome\n${'à'.repeat(1_000_001)}\n`;
    const r = await chiama('POST', `${t}/materie-prime/importa`, amministratore, { csv: grande });
    expect(r.statusCode).toBe(400);
    expect(codiceErrore(r)).toBe('VALIDAZIONE');
  });

  it('mass assignment: campi extra nel corpo dell’etichetta ignorati', async () => {
    const a = await azienda();
    const b = await azienda();
    const pane = (await chiama('POST', `${a.t}/ricette`, a.amministratore, { nome: 'Pane' })).json<{
      id: string;
    }>().id;
    const r = await chiama('PUT', `${a.t}/ricette/${pane}/etichetta`, a.amministratore, {
      ...DATI,
      tokenPubblico: 'f'.repeat(64),
      pubblicataIl: '2026-01-01T00:00:00Z',
      tenantId: b.tenantId,
      ricettaId: '00000000-0000-4000-8000-000000000000',
      aggiornatoDa: '00000000-0000-4000-8000-000000000000',
    });
    expect(r.statusCode).toBe(200);
    expect(r.json<{ pubblica: unknown; ricettaId: string }>()).toMatchObject({
      pubblica: null,
      ricettaId: pane,
    });
    expect(
      // Altro indirizzo: il limite del test precedente vale per 127.0.0.1.
      (
        await appTest.app.inject({
          method: 'GET',
          url: `/api/v1/e?t=${'f'.repeat(64)}`,
          remoteAddress: '10.0.0.9',
        })
      ).statusCode,
    ).toBe(404);
  });
});
