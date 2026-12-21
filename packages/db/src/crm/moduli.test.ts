/** F-346: ogni tipo di entità scritto dal programma ha un modulo (docs/12-crm.md §2.3). */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MODULI_CRM, moduloCrm, TIPI_PER_MODULO_CRM } from './moduli.js';

const RADICE = join(import.meta.dirname, '../../../..');

/** Valori letterali di `entitaTipo` nel codice, anche dopo un `? … : …`. */
function tipiNelCodice(): Set<string> {
  const tipi = new Set<string>();
  for (const cartella of ['apps/api/src', 'apps/worker/src', 'packages/db/src']) {
    for (const f of readdirSync(join(RADICE, cartella), { recursive: true, encoding: 'utf8' })) {
      if (!f.endsWith('.ts') || f.endsWith('.test.ts')) continue;
      const testo = readFileSync(join(RADICE, cartella, f), 'utf8');
      for (const [, valore = ''] of testo.matchAll(/\bentitaTipo:([^\n]*)/g)) {
        for (const [, tipo = ''] of valore.matchAll(/(?:^|[?:])\s*'([a-z][a-z0-9_.]*)'/g)) {
          tipi.add(tipo);
        }
      }
    }
  }
  return tipi;
}

describe('moduli del CRM', () => {
  it('ogni tipo scritto nel codice ha un modulo', () => {
    const tipi = tipiNelCodice();
    // La ricerca funziona: trova i tipi più comuni e il ramo di un `? … : …`.
    expect(tipi.size).toBeGreaterThan(90);
    for (const t of ['registrazione', 'lotto_produzione']) expect(tipi).toContain(t);
    expect([...tipi].filter((t) => moduloCrm(t) === 'altro').sort()).toEqual([]);
  });

  it('nessun tipo in due moduli; un tipo sconosciuto va in «altro»', () => {
    const tutti = Object.values(TIPI_PER_MODULO_CRM).flat();
    expect(new Set(tutti).size).toBe(tutti.length);
    expect(moduloCrm('tipo_che_non_esiste')).toBe('altro');
    expect(moduloCrm('constructor')).toBe('altro');
  });

  it('i nomi rispettano il vincolo di crm.utilizzo_giornaliero', () => {
    for (const m of MODULI_CRM) expect(m).toMatch(/^[a-z][a-z0-9_]{0,39}$/);
  });
});
