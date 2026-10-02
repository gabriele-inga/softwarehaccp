import { describe, expect, it } from 'vitest';
import { sanitizzaMarkdown, schemaModificaSezione, SEZIONI_PIANO_PARTENZA } from './piano-haccp.js';

describe('piano HACCP (F-060)', () => {
  it('il markdown si salva senza HTML né caratteri di controllo', () => {
    expect(sanitizzaMarkdown('# Titolo\r\n<script>alert(1)</script>**ok**\u0007')).toBe(
      '# Titolo\nalert(1)**ok**',
    );
    expect(schemaModificaSezione.parse({ contenuto: '<b>x</b>' })).toEqual({ contenuto: 'x' });
  });

  it('le sezioni di partenza sono solo titoli, senza contenuti', () => {
    expect(SEZIONI_PIANO_PARTENZA.length).toBeGreaterThan(0);
    for (const s of SEZIONI_PIANO_PARTENZA) expect(Object.keys(s)).toEqual(['chiave', 'titolo']);
    expect(new Set(SEZIONI_PIANO_PARTENZA.map((s) => s.chiave)).size).toBe(
      SEZIONI_PIANO_PARTENZA.length,
    );
  });
});
