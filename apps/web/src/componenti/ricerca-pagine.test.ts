/** F-404 (collaudo B-10): la ricerca delle pagine trova anche le parole dei clienti. */
import { describe, expect, it } from 'vitest';
import { it as testi } from '../i18n/it.js';
import { corrispondePagina, PAGINE_RICERCA, SINONIMI_PAGINA } from './ricerca-pagine.js';

const nomi: Record<string, string> = {
  '/t/$tenantId/oggi': testi.menu.pagine.controlliOggi,
  '/t/$tenantId/pulizie': testi.menu.pagine.pulizie,
  '/t/$tenantId/ddt': testi.altro.ddt,
  '/t/$tenantId/ispezione': testi.menu.pagine.ispezione,
  '/t/$tenantId/etichette-interne': testi.altro.etichetteInterne,
  '/t/$tenantId/lotti': testi.altro.lotti,
  '/t/$tenantId/ricevi-merce': testi.lotti.riceviMerce.titolo,
};

/** Percorsi delle pagine (fra quelle sopra) che il testo cercato trova. */
function trovate(cercato: string): string[] {
  return Object.entries(nomi)
    .filter(([to, nome]) => {
      const chiave = SINONIMI_PAGINA[to];
      return corrispondePagina(nome, chiave ? testi.ricerca.sinonimi[chiave] : '', cercato);
    })
    .map(([to]) => to);
}

describe('corrispondePagina', () => {
  it('trova le pagine con le parole dei clienti', () => {
    expect(trovate('frigo')).toContain('/t/$tenantId/oggi');
    expect(trovate('temperatura frigo')).toContain('/t/$tenantId/oggi');
    expect(trovate('bolla')).toContain('/t/$tenantId/ddt');
    expect(trovate('ASL')).toContain('/t/$tenantId/ispezione');
    expect(trovate('ispezione')).toContain('/t/$tenantId/ispezione');
    expect(trovate('merce')).toContain('/t/$tenantId/ricevi-merce');
    expect(trovate('scadenza')).toContain('/t/$tenantId/lotti');
    expect(trovate('pulire')).toEqual(['/t/$tenantId/pulizie']);
  });

  it('confronta la radice: singolare e plurale', () => {
    expect(trovate('etichetta')).toContain('/t/$tenantId/etichette-interne');
    expect(trovate('controllo')).toContain('/t/$tenantId/oggi');
    expect(trovate('Controlli di oggi')).toEqual(['/t/$tenantId/oggi']);
  });

  it('ogni parola cercata deve trovarsi', () => {
    expect(trovate('frigo bolla')).toEqual([]);
    expect(trovate('zzzz')).toEqual([]);
    expect(corrispondePagina('Registri', '', '')).toBe(true);
  });

  it('Controlli di oggi e Pulizie sono tra le pagine cercabili', () => {
    const percorsi = PAGINE_RICERCA.map((p) => p.to);
    expect(percorsi).toContain('/t/$tenantId/oggi');
    expect(percorsi).toContain('/t/$tenantId/pulizie');
    // Ogni sinonimo rimanda a un gruppo di parole che esiste.
    for (const chiave of Object.values(SINONIMI_PAGINA)) {
      expect(chiave && testi.ricerca.sinonimi[chiave]).toBeTruthy();
    }
  });
});
