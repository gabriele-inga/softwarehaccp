import { describe, expect, it } from 'vitest';
import {
  CHECKLIST_CULTURA_ESEMPIO,
  CHIAVE_SEZIONE_CULTURA,
  COMPONENTI_CULTURA,
  INDICATORI_CULTURA,
  PUNTI_SEZIONE_CULTURA,
  TIPI_EVIDENZA_ESEMPIO,
  contenutoSezioneCultura,
  riepilogoCultura,
  schemaDatiChecklistVerifica,
  schemaDatiComunicazione,
  schemaDatiEvidenzaCultura,
  schemaGestioneSegnalazione,
  type DatiRiepilogoCultura,
} from './index.js';

const vuoti = Object.fromEntries(INDICATORI_CULTURA.map((k) => [k, 0])) as Record<
  (typeof INDICATORI_CULTURA)[number],
  number | string | null
>;

describe('cultura della sicurezza alimentare (F-233)', () => {
  it('chiave della sezione stabile e struttura sulle lettere del cap. XI bis', () => {
    expect(CHIAVE_SEZIONE_CULTURA).toBe('cultura_sicurezza');
    expect(PUNTI_SEZIONE_CULTURA).toHaveLength(9);
    // Ogni componente compare in un solo punto.
    const usate = PUNTI_SEZIONE_CULTURA.flatMap((p) => [...p.componenti]);
    expect([...usate].sort()).toEqual([...COMPONENTI_CULTURA].sort());
    for (const p of PUNTI_SEZIONE_CULTURA) expect(p.riferimento).toMatch(/^XI bis, /);
  });

  it('contenuto di partenza: solo titoli e riferimento, nessun testo normativo né giudizio', () => {
    const testo = contenutoSezioneCultura();
    for (const p of PUNTI_SEZIONE_CULTURA)
      expect(testo).toContain(`## ${p.titolo} (${p.riferimento})`);
    const righe = testo.split('\n').filter((r) => r.trim() !== '');
    expect(righe).toHaveLength(PUNTI_SEZIONE_CULTURA.length + 1);
    expect(testo).not.toMatch(/conform|certificat|a norma|adeguat|obbligatori/i);
  });

  it('esempi: tipi validi, checklist senza frequenza e accettata dagli audit interni', () => {
    for (const e of TIPI_EVIDENZA_ESEMPIO) expect(COMPONENTI_CULTURA).toContain(e.componente);
    expect(schemaDatiChecklistVerifica.safeParse(CHECKLIST_CULTURA_ESEMPIO).success).toBe(true);
    expect(CHECKLIST_CULTURA_ESEMPIO.nome).toMatch(/esempio/i);
    expect(JSON.stringify(CHECKLIST_CULTURA_ESEMPIO)).not.toMatch(
      /frequenz|ogni \d|mensil|annual/i,
    );
  });

  it('riepilogo: conteggi e ultime date per punto, nessuno stato di giudizio', () => {
    const d: DatiRiepilogoCultura = {
      evidenze: {
        consapevolezza: { n: 2, ultimaIl: '2026-10-01' },
        formazione_supervisione: { n: 1, ultimaIl: '2026-11-15' },
      },
      indicatori: { ...vuoti, addettiAttivi: 4, ultimoRiesameIl: '2026-09-01' },
    };
    const r = riepilogoCultura(d);
    expect(r.map((p) => p.chiave)).toEqual(PUNTI_SEZIONE_CULTURA.map((p) => p.chiave));
    expect(r.find((p) => p.chiave === 'consapevolezza')).toMatchObject({
      evidenze: 3,
      ultimaEvidenzaIl: '2026-11-15',
      indicatori: [
        { chiave: 'addettiAttivi', valore: 4 },
        { chiave: 'addettiConAttestato', valore: 0 },
        { chiave: 'attestatiScaduti', valore: 0 },
      ],
    });
    expect(r.find((p) => p.chiave === 'impegno')).toMatchObject({
      evidenze: 0,
      ultimaEvidenzaIl: null,
    });
    expect(r.find((p) => p.chiave === 'miglioramento')?.indicatori).toEqual([
      { chiave: 'ultimoRiesameIl', valore: '2026-09-01' },
    ]);
    for (const p of r) expect(Object.keys(p)).not.toContain('stato');
  });

  it('schemi: medie 1–5 facoltative, destinatari senza ripetizioni, gestione', () => {
    const base = { data: '2026-12-01', componente: 'risorse', tipo: 'X', descrizione: 'Y' };
    expect(schemaDatiEvidenzaCultura.safeParse(base).success).toBe(true);
    expect(schemaDatiEvidenzaCultura.safeParse({ ...base, componente: 'altro' }).success).toBe(
      false,
    );
    expect(schemaDatiEvidenzaCultura.safeParse({ ...base, medie: { impegno: 3 } }).success).toBe(
      true,
    );
    expect(schemaDatiEvidenzaCultura.safeParse({ ...base, medie: { impegno: 0 } }).success).toBe(
      false,
    );
    expect(schemaDatiEvidenzaCultura.safeParse({ ...base, medie: {} }).success).toBe(false);
    expect(schemaDatiEvidenzaCultura.safeParse({ ...base, medie: { modifiche: 3 } }).success).toBe(
      false,
    );
    const c = { titolo: 'T', testo: 'X' };
    expect(schemaDatiComunicazione.parse(c)).toEqual(c);
    expect(
      schemaDatiComunicazione.safeParse({ ...c, destinatariRuoli: ['admin', 'admin'] }).success,
    ).toBe(false);
    expect(schemaGestioneSegnalazione.safeParse({ azione: 'nc' }).success).toBe(true);
    expect(schemaGestioneSegnalazione.safeParse({ azione: 'chiudi' }).success).toBe(false);
  });
});
