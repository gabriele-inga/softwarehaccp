import { FUNZIONALITA, type Funzionalita } from '@haccp/shared';
import { describe, expect, it } from 'vitest';
import {
  GRUPPI_IMPOSTAZIONI,
  gruppiVisibili,
  percorsoPagina,
  SEZIONI_MENU,
  sezioniVisibili,
  voceDelPercorso,
  type ContestoMenu,
  type VoceMenu,
} from './menu.js';

const T = '3f0c1d2e-4b5a-4c6d-8e7f-9a0b1c2d3e4f';

function contesto(
  livelli: Partial<Record<Funzionalita, string>>,
  extra: Partial<Pick<ContestoMenu, 'capacita' | 'funzioni'>> = {},
): ContestoMenu {
  return {
    permessi: Object.fromEntries(
      FUNZIONALITA.map((f) => [f, { livello: livelli[f] ?? 'nessuno' }]),
    ) as ContestoMenu['permessi'],
    capacita: extra.capacita ?? [],
    funzioni: extra.funzioni ?? [],
  };
}

const TUTTO = contesto(Object.fromEntries(FUNZIONALITA.map((f) => [f, 'gestione'])), {
  capacita: ['export_completo'],
  funzioni: ['calendario_attivita', 'audit_interni', 'report_avanzati'],
});

const voci = (c: ContestoMenu | undefined) =>
  sezioniVisibili(c).flatMap((s) => s.voci.map((v) => v.voce.id));

describe('menu dell’azienda (F-261)', () => {
  it('cinque sezioni e ogni pagina compare una volta sola', () => {
    expect(SEZIONI_MENU.map((s) => s.id)).toEqual([
      'oggi',
      'produzione',
      'prodotti',
      'piano',
      'verifiche',
    ]);
    const percorsi = [
      ...SEZIONI_MENU.flatMap((s) => s.voci.flatMap((v) => v.pagine.map((p) => p.to))),
      ...GRUPPI_IMPOSTAZIONI.flatMap((g) => g.pagine.map((p) => p.to)),
    ];
    expect(new Set(percorsi).size).toBe(percorsi.length);
  });

  it('senza contesto non mostra nulla', () => {
    expect(sezioniVisibili(undefined)).toEqual([]);
    expect(gruppiVisibili(undefined)).toEqual([]);
  });

  it('con tutti i permessi mostra tutte le voci e tutti i gruppi', () => {
    expect(voci(TUTTO)).toHaveLength(SEZIONI_MENU.reduce((n, s) => n + s.voci.length, 0));
    expect(gruppiVisibili(TUTTO)).toHaveLength(GRUPPI_IMPOSTAZIONI.length);
  });

  it('Dipendente: controlli, registri e non conformità; tra le impostazioni solo ciò che legge', () => {
    const dipendente = contesto({
      registri: 'scrittura',
      nc: 'scrittura',
      documenti: 'lettura',
      piano: 'lettura',
      formazione: 'lettura',
      manutenzioni: 'scrittura',
      produzione: 'scrittura',
      spedizioni: 'scrittura',
      richiami: 'scrittura',
      report: 'lettura',
    });
    expect(voci(dipendente)).toEqual(expect.arrayContaining(['controlli', 'registri', 'nc']));
    expect(voci(dipendente)).not.toContain('foodCost');
    expect(voci(dipendente)).not.toContain('ricette');
    // Come in «Altro»: la Regione (formazione) e le planimetrie (registri) si possono leggere.
    expect(gruppiVisibili(dipendente).flatMap((g) => g.pagine.map((p) => p.etichetta))).toEqual([
      'altro:regione',
      'altro:planimetrie',
    ]);
  });

  it('chi legge soltanto i registri non ha i controlli di oggi (il server li negherebbe)', () => {
    const lettore = contesto({ registri: 'lettura' });
    expect(voci(lettore)).toContain('registri');
    expect(voci(lettore)).not.toContain('controlli');
  });

  it('una voce apre la prima pagina consentita', () => {
    const soloRichiami = contesto({ richiami: 'lettura' });
    const tracciabilita = sezioniVisibili(soloRichiami)
      .flatMap((s) => s.voci)
      .find((v) => v.voce.id === 'tracciabilita');
    expect(tracciabilita?.pagine[0]?.to).toBe('/t/$tenantId/tracciabilita/clienti');
  });

  it('le funzioni del piano e le capacità filtrano le loro pagine', () => {
    const senzaFunzioni = contesto(Object.fromEntries(FUNZIONALITA.map((f) => [f, 'gestione'])));
    expect(voci(senzaFunzioni)).not.toContain('calendario');
    const azienda = gruppiVisibili(senzaFunzioni).find((g) => g.gruppo.id === 'azienda');
    expect(azienda?.pagine.map((p) => p.etichetta)).not.toContain('altro:conservazione');
  });

  it('riconosce la voce dal percorso, scegliendo la pagina più specifica', () => {
    const sezioni = sezioniVisibili(TUTTO);
    const voce = (percorso: string) => voceDelPercorso(percorso, T, sezioni)?.voce.id;
    expect(voce(`/t/${T}/documenti`)).toBe('documenti');
    expect(voce(`/t/${T}/documenti/manuale`)).toBe('manuale');
    expect(voce(`/t/${T}/documenti/manuale/autocontrollo`)).toBe('manuale');
    expect(voce(`/t/${T}/nc/nuova`)).toBe('nc');
    expect(voce(`/t/${T}/statistiche`)).toBe('statistiche');
    expect(voce(`/t/${T}/altro`)).toBeUndefined();
    expect(voce(`/t/${T}`)).toBeUndefined();
  });

  it('«Statistiche e report» apre le statistiche (lo usano i test E2E)', () => {
    const tutte: VoceMenu[] = [];
    for (const sezione of SEZIONI_MENU) tutte.push(...sezione.voci);
    const statistiche = tutte.find((v) => v.id === 'statistiche');
    expect(statistiche && percorsoPagina(statistiche.pagine[0], T)).toBe(`/t/${T}/statistiche`);
  });
});
