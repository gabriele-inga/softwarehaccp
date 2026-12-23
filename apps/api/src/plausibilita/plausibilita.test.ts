/**
 * F-407 su PostgreSQL reale: intervalli «valore poco plausibile» dell'azienda. Esempi finché
 * nessuno li cambia, modifica solo con la configurazione dei registri (Amministratore,
 * Consulente), ritorno all'esempio, validazione, audit della modifica e isolamento tra aziende.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { creaAppTest } from '../../test/app-test.js';
import { codiceErrore, scenario } from '../../test/scenario.js';

const appTest = creaAppTest();
afterAll(appTest.chiudi);
const { chiama, azienda } = scenario(appTest);
const { admin } = appTest;

interface Voce {
  chiave: string;
  esempio: { min: number; max: number };
  azienda: { min: number; max: number } | null;
  aggiornatoIl: string | null;
}
interface Plausibilita {
  voci: Voce[];
}
const voce = (p: Plausibilita, chiave: string) => p.voci.find((v) => v.chiave === chiave);

describe('intervalli «valore poco plausibile» dell’azienda', () => {
  it('esempi, modifica con permesso, ritorno all’esempio, audit', async () => {
    const { t, tenantId, amministratore, membro } = await azienda();
    const url = `${t}/plausibilita`;

    // Nulla scelto: valgono gli esempi di F-400 per tutte le chiavi.
    let res = await chiama('GET', url, amministratore);
    expect(res.statusCode).toBe(200);
    let p = res.json<Plausibilita>();
    expect(p.voci.map((v) => v.chiave)).toEqual([
      'temperatura',
      'ricevimento',
      'cottura_raffreddamento',
      'abbattimento',
      'scongelamento',
      'mantenimento',
      'trasporto',
      'altri',
      'date',
    ]);
    expect(p.voci.every((v) => v.azienda === null && v.aggiornatoIl === null)).toBe(true);
    expect(voce(p, 'temperatura')?.esempio).toEqual({ min: -35, max: 30 });
    expect(voce(p, 'date')?.esempio).toEqual({ min: -730, max: 1825 });

    // La consulente stringe l'intervallo dei frigoriferi e delle date.
    // ESEMPIO – valore dimostrativo (valori di prova, non limiti HACCP).
    const consulente = await membro('consulente', '*');
    res = await chiama('PUT', url, consulente, {
      voci: [
        { chiave: 'temperatura', min: -25.5, max: 15 },
        { chiave: 'date', min: -365, max: 1095 },
      ],
    });
    expect(res.statusCode).toBe(200);
    p = res.json<Plausibilita>();
    expect(voce(p, 'temperatura')?.azienda).toEqual({ min: -25.5, max: 15 });
    expect(voce(p, 'date')?.azienda).toEqual({ min: -365, max: 1095 });
    expect(voce(p, 'ricevimento')?.azienda).toBeNull();

    // Chi compila (dipendente) legge gli intervalli dell'azienda ma non li cambia.
    const dipendente = await membro('dipendente', '*');
    res = await chiama('GET', url, dipendente);
    expect(res.statusCode).toBe(200);
    expect(voce(res.json<Plausibilita>(), 'temperatura')?.azienda).toEqual({ min: -25.5, max: 15 });
    for (const ruolo of ['responsabile_haccp', 'dipendente', 'auditor']) {
      const u = await membro(ruolo, '*');
      res = await chiama('PUT', url, u, { voci: [{ chiave: 'altri', min: 0, max: 100 }] });
      expect(res.statusCode).toBe(403);
      expect(codiceErrore(res)).toBe('PERMESSO_NEGATO');
    }

    // Validazione: un solo estremo, minimo non sotto il massimo, sotto lo zero assoluto,
    // troppi decimali, giorni non interi o dal lato sbagliato, chiave ripetuta o sconosciuta.
    for (const voci of [
      [{ chiave: 'temperatura', min: -20, max: null }],
      [{ chiave: 'temperatura', min: 10, max: 10 }],
      [{ chiave: 'altri', min: -300, max: 100 }],
      [{ chiave: 'altri', min: -10.25, max: 100 }],
      [{ chiave: 'date', min: -10.5, max: 30 }],
      [{ chiave: 'date', min: 10, max: 30 }],
      [
        { chiave: 'trasporto', min: 0, max: 10 },
        { chiave: 'trasporto', min: 0, max: 20 },
      ],
      [{ chiave: 'forno', min: 0, max: 400 }],
    ])
      expect((await chiama('PUT', url, amministratore, { voci })).statusCode).toBe(400);

    // L'amministratore riporta le temperature all'esempio; un invio uguale non lascia traccia.
    res = await chiama('PUT', url, amministratore, {
      voci: [
        { chiave: 'temperatura', min: null, max: null },
        { chiave: 'date', min: -365, max: 1095 },
      ],
    });
    expect(res.statusCode).toBe(200);
    p = res.json<Plausibilita>();
    expect(voce(p, 'temperatura')?.azienda).toBeNull();
    expect(voce(p, 'temperatura')?.aggiornatoIl).not.toBeNull();
    expect(voce(p, 'date')?.azienda).toEqual({ min: -365, max: 1095 });

    // Audit: solo le chiavi cambiate, prima → dopo; i PUT respinti non lasciano traccia.
    const voci = await admin<{ azione: string; prima: unknown; dopo: unknown }[]>`
      select azione, prima, dopo from audit_log
      where tenant_id = ${tenantId} and entita_tipo = 'intervallo_plausibilita'
      order by progressivo`;
    expect(voci.map((v) => v.azione)).toEqual(['modifica', 'modifica']);
    expect(voci[0]).toMatchObject({
      prima: { temperatura: null, date: null },
      dopo: { temperatura: { min: -25.5, max: 15 }, date: { min: -365, max: 1095 } },
    });
    expect(voci[1]).toEqual({
      azione: 'modifica',
      prima: { temperatura: { min: -25.5, max: 15 } },
      dopo: { temperatura: null },
    });
  });

  it('ogni azienda vede solo i propri intervalli', async () => {
    const a = await azienda();
    const b = await azienda();
    const res = await chiama('PUT', `${a.t}/plausibilita`, a.amministratore, {
      voci: [{ chiave: 'abbattimento', min: -50, max: 90 }],
    });
    expect(res.statusCode).toBe(200);
    const pb = (await chiama('GET', `${b.t}/plausibilita`, b.amministratore)).json<Plausibilita>();
    expect(voce(pb, 'abbattimento')?.azienda).toBeNull();
    // B non legge né cambia gli intervalli di A: per lui l'azienda non esiste.
    expect((await chiama('GET', `${a.t}/plausibilita`, b.amministratore)).statusCode).toBe(404);
    expect(
      (
        await chiama('PUT', `${a.t}/plausibilita`, b.amministratore, {
          voci: [{ chiave: 'abbattimento', min: null, max: null }],
        })
      ).statusCode,
    ).toBe(404);
  });
});
