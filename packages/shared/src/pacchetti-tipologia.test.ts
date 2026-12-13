import { describe, expect, it } from 'vitest';
import {
  PRP_COMUNICAZIONE_2022,
  pacchettoTipologia,
} from './dati-normativi/pacchetti-tipologia.js';
import { modelloProcedura, TIPOLOGIE_ATTIVITA } from './procedure.js';
import { TEMPLATE_REGISTRO } from './registri.js';

describe('pacchetti per tipologia (F-104)', () => {
  const codiciTemplate = new Set(TEMPLATE_REGISTRO.map((t) => t.codice));

  it('usa solo procedure e registri esistenti', () => {
    for (const t of TIPOLOGIE_ATTIVITA) {
      const p = pacchettoTipologia(t);
      expect(p.procedure.length).toBeGreaterThan(0);
      for (const c of p.procedure) expect(modelloProcedura(c)?.tipologie).toContain(t);
      for (const c of p.templateRegistro) expect(codiciTemplate.has(c)).toBe(true);
    }
  });

  it('include i registri usati dalle procedure del pacchetto', () => {
    for (const t of TIPOLOGIE_ATTIVITA) {
      const p = pacchettoTipologia(t);
      for (const c of p.procedure)
        for (const r of modelloProcedura(c)?.templateRegistro ?? [])
          expect(p.templateRegistro).toContain(r);
    }
  });

  it('copre ogni PRP della Comunicazione 2022/C 355/01 con almeno una procedura', () => {
    for (const prp of PRP_COMUNICAZIONE_2022)
      for (const c of prp.procedure) expect(modelloProcedura(c)).toBeDefined();
    for (const t of TIPOLOGIE_ATTIVITA) {
      const p = pacchettoTipologia(t);
      for (const prp of PRP_COMUNICAZIONE_2022)
        expect(
          prp.procedure.some((c) => p.procedure.includes(c)),
          `${t}: ${prp.codice}`,
        ).toBe(true);
    }
  });

  it('segue le fasi: il negozio non riceve cottura né somministrazione', () => {
    const negozio = pacchettoTipologia('negozio');
    expect(negozio.procedure).not.toContain('cottura');
    expect(negozio.procedure).not.toContain('somministrazione');
    expect(negozio.templateRegistro).not.toContain('cottura_raffreddamento');
    const ristorante = pacchettoTipologia('ristorante');
    expect(ristorante.procedure).toContain('cottura');
    expect(ristorante.templateRegistro).toContain('cottura_raffreddamento');
  });
});
