/** Test di matrice dei permessi (docs/08): ogni ruolo × funzionalità × requisito. */
import { describe, expect, it } from 'vitest';
import {
  can,
  FUNZIONALITA,
  haCapacita,
  MATRICE_DEFAULT,
  permessiAziendali,
  permessoEffettivo,
  RUOLI,
  TETTI,
  verificaPermesso,
  type ContestoPermessi,
  type Funzionalita,
  type OverridePermesso,
  type Permesso,
  type Requisito,
  type Ruolo,
  applicaProfilo,
  PROFILI_PERMESSI,
  VOCI_PROFILI_PERMESSI,
} from './permessi.js';

type Riga = readonly [string, string, string, string, string];

/** Trascrizione letterale delle tabelle di docs/08 (— / L / S / G, `+A` = approvazione). */
const ATTESO_DEFAULT: Record<Funzionalita, Riga> = {
  //               admin   resp   dip   consul auditor
  anagrafica: ['G', 'L', '—', 'S', 'L'],
  utenti: ['G', 'L', '—', 'L', '—'],
  piano: ['G+A', 'S+A', 'L', 'G', 'L'],
  config_registri: ['G', 'S', '—', 'G', 'L'],
  registri: ['G+A', 'S+A', 'S', 'L', 'L'],
  nc: ['G+A', 'G+A', 'S', 'S', 'L'],
  documenti: ['G+A', 'S+A', 'L', 'S', 'L'],
  formazione: ['G', 'S', 'L', 'L', 'L'],
  manutenzioni: ['G', 'S', 'S', 'L', 'L'],
  notifiche: ['G', 'G', '—', 'S', '—'],
  dashboard: ['L', 'L', '—', 'L', 'L'],
  export: ['S', 'S', '—', 'S', 'S'],
  audit: ['L', 'L', '—', 'L', '—'],
  // F-248: come `registri` (produzione, spedizioni, richiami) e `anagrafica` (food cost).
  produzione: ['G+A', 'S+A', 'S', 'L', 'L'],
  spedizioni: ['G+A', 'S+A', 'S', 'L', 'L'],
  richiami: ['G+A', 'S+A', 'S', 'L', 'L'],
  food_cost: ['G', 'L', '—', 'S', 'L'],
  report: ['L', 'L', 'L', 'L', 'L'],
};

const ATTESO_TETTO: Record<Funzionalita, Riga> = {
  anagrafica: ['G+A', 'G+A', 'S', 'G+A', 'L'],
  utenti: ['G+A', 'L', '—', 'S', '—'],
  piano: ['G+A', 'G+A', 'S', 'G+A', 'L'],
  config_registri: ['G+A', 'G+A', '—', 'G+A', 'L'],
  registri: ['G+A', 'G+A', 'S', 'G+A', 'L'],
  nc: ['G+A', 'G+A', 'S', 'G+A', 'L'],
  documenti: ['G+A', 'G+A', 'S', 'G+A', 'L'],
  formazione: ['G+A', 'G+A', 'S', 'G+A', 'L'],
  manutenzioni: ['G+A', 'G+A', 'S', 'G+A', 'L'],
  notifiche: ['G+A', 'G+A', 'S', 'G+A', 'L'],
  dashboard: ['G+A', 'G+A', 'S', 'G+A', 'L'],
  export: ['G+A', 'G+A', 'S', 'G+A', 'S'],
  audit: ['G+A', 'G+A', '—', 'G+A', '—'],
  produzione: ['G+A', 'G+A', 'S', 'G+A', 'L'],
  spedizioni: ['G+A', 'G+A', 'S', 'G+A', 'L'],
  richiami: ['G+A', 'G+A', 'S', 'G+A', 'L'],
  food_cost: ['G+A', 'G+A', 'S', 'G+A', 'L'],
  report: ['G+A', 'G+A', 'S', 'G+A', 'L'],
};

const SIGLA = { nessuno: '—', lettura: 'L', scrittura: 'S', gestione: 'G' } as const;
const sigla = (p: Permesso) => `${SIGLA[p.livello]}${p.approvazione ? '+A' : ''}`;

const REQUISITI: readonly Requisito[] = ['lettura', 'scrittura', 'gestione', 'approvazione'];
const ORDINE = ['—', 'L', 'S', 'G'];
/** Da sigla attesa a esito atteso di `can`. */
function consentitoDaSigla(s: string, r: Requisito): boolean {
  if (r === 'approvazione') return s.endsWith('+A');
  return ORDINE.indexOf(s.replace('+A', '')) >= ORDINE.indexOf(SIGLA[r]);
}

const SEDE_A = '00000000-0000-4000-8000-00000000000a';
const SEDE_B = '00000000-0000-4000-8000-00000000000b';
const ctx = (
  ruolo: Ruolo,
  override: OverridePermesso[] = [],
  sedi: ContestoPermessi['sedi'] = '*',
): ContestoPermessi => ({ ruolo, sedi, override });
const ov = (
  funzionalita: Funzionalita,
  livello: Permesso['livello'],
  approvazione = false,
  sedeId: string | null = null,
): OverridePermesso => ({ funzionalita, sedeId, permesso: { livello, approvazione } });

describe('matrice default (docs/08)', () => {
  for (const [i, ruolo] of RUOLI.entries()) {
    for (const f of FUNZIONALITA) {
      const atteso = ATTESO_DEFAULT[f][i] ?? '';
      it(`${ruolo} × ${f} = ${atteso}`, () => {
        expect(sigla(MATRICE_DEFAULT[ruolo][f])).toBe(atteso);
        expect(sigla(permessoEffettivo(ruolo, f, null))).toBe(atteso);
        for (const r of REQUISITI) {
          expect(can(ctx(ruolo), f, r), r).toBe(consentitoDaSigla(atteso, r));
          expect(can(ctx(ruolo), f, r, SEDE_A), `${r} su sede`).toBe(consentitoDaSigla(atteso, r));
        }
      });
    }
  }
});

describe('tetti per ruolo', () => {
  for (const [i, ruolo] of RUOLI.entries()) {
    for (const f of FUNZIONALITA) {
      const atteso = ATTESO_TETTO[f][i] ?? '';
      it(`${ruolo} × ${f}: un override G+A viene ridotto a ${atteso}`, () => {
        expect(sigla(TETTI[ruolo][f])).toBe(atteso);
        expect(sigla(permessoEffettivo(ruolo, f, null, [ov(f, 'gestione', true)]))).toBe(atteso);
        expect(sigla(permessoEffettivo(ruolo, f, SEDE_A, [ov(f, 'gestione', true, SEDE_A)]))).toBe(
          atteso,
        );
      });
    }
  }

  it('il default non supera mai il tetto', () => {
    for (const ruolo of RUOLI) {
      for (const f of FUNZIONALITA) {
        expect(permessoEffettivo(ruolo, f, null)).toEqual(MATRICE_DEFAULT[ruolo][f]);
      }
    }
  });

  it('auditor: nessuna scrittura né approvazione anche con override (export a parte)', () => {
    const tutto = FUNZIONALITA.map((f) => ov(f, 'gestione', true));
    for (const f of FUNZIONALITA) {
      if (f !== 'export') expect(can(ctx('auditor', tutto), f, 'scrittura')).toBe(false);
      expect(can(ctx('auditor', tutto), f, 'approvazione')).toBe(false);
    }
  });

  it('consulente: A sul piano solo se concessa esplicitamente', () => {
    expect(can(ctx('consulente'), 'piano', 'approvazione')).toBe(false);
    expect(can(ctx('consulente', [ov('piano', 'gestione', true)]), 'piano', 'approvazione')).toBe(
      true,
    );
  });
});

describe('override', () => {
  it('riduce il permesso', () => {
    const c = ctx('responsabile_haccp', [ov('registri', 'lettura')]);
    expect(can(c, 'registri', 'lettura')).toBe(true);
    expect(can(c, 'registri', 'scrittura')).toBe(false);
    expect(can(c, 'registri', 'approvazione')).toBe(false);
  });

  it('amplia il permesso entro il tetto', () => {
    const c = ctx('dipendente', [ov('anagrafica', 'scrittura')]);
    expect(can(c, 'anagrafica', 'scrittura')).toBe(true);
    expect(can(c, 'anagrafica', 'gestione')).toBe(false);
  });

  it("l'override di sede prevale su quello per tutte le sedi, che prevale sul default", () => {
    const c = ctx('dipendente', [
      ov('registri', 'lettura'),
      ov('registri', 'nessuno', false, SEDE_B),
    ]);
    expect(can(c, 'registri', 'scrittura', SEDE_A)).toBe(false);
    expect(can(c, 'registri', 'lettura', SEDE_A)).toBe(true);
    expect(can(c, 'registri', 'lettura', SEDE_B)).toBe(false);
  });

  it('i permessi aziendali per la UI applicano override e tetti', () => {
    const permessi = permessiAziendali(ctx('dipendente', [ov('utenti', 'gestione')]));
    expect(permessi.utenti.livello).toBe('nessuno');
    expect(permessi.registri).toEqual({ livello: 'scrittura', approvazione: false });
  });
});

describe('ambito sede', () => {
  it('sede fuori ambito → fuori_ambito, anche con il permesso', () => {
    const c = ctx('admin', [], [SEDE_A]);
    expect(verificaPermesso(c, 'registri', 'lettura', SEDE_A)).toBe('consentito');
    expect(verificaPermesso(c, 'registri', 'lettura', SEDE_B)).toBe('fuori_ambito');
  });

  it('permesso insufficiente in una sede in ambito → negato', () => {
    expect(verificaPermesso(ctx('dipendente', [], [SEDE_A]), 'audit', 'lettura', SEDE_A)).toBe(
      'negato',
    );
  });

  it('`*` copre qualunque sede, presente o futura', () => {
    expect(can(ctx('responsabile_haccp'), 'registri', 'scrittura', SEDE_B)).toBe(true);
  });

  it('membership senza sedi: nessun accesso, nemmeno ai dati aziendali', () => {
    expect(verificaPermesso(ctx('admin', [], []), 'anagrafica', 'lettura')).toBe('fuori_ambito');
  });

  it('dati aziendali: basta la lettura in una sede in ambito; la scrittura no', () => {
    const c = ctx('dipendente', [ov('anagrafica', 'scrittura', false, SEDE_A)], [SEDE_A]);
    expect(can(c, 'anagrafica', 'lettura')).toBe(true);
    expect(can(c, 'anagrafica', 'scrittura')).toBe(false);
    expect(can(c, 'anagrafica', 'scrittura', SEDE_A)).toBe(true);
    // Un override su una sede fuori ambito non conta.
    const fuori = ctx('dipendente', [ov('anagrafica', 'lettura', false, SEDE_B)], [SEDE_A]);
    expect(can(fuori, 'anagrafica', 'lettura')).toBe(false);
  });
});

describe('capacità', () => {
  it('export completo solo Admin; reset PIN dipendenti Admin e Responsabile', () => {
    expect(RUOLI.filter((r) => haCapacita({ ruolo: r }, 'export_completo'))).toEqual(['admin']);
    expect(RUOLI.filter((r) => haCapacita({ ruolo: r }, 'reset_pin_dipendenti'))).toEqual([
      'admin',
      'responsabile_haccp',
    ]);
  });
});

describe('profili di permesso (F-248)', () => {
  it('ogni profilo resta entro il tetto del Dipendente', () => {
    for (const profilo of PROFILI_PERMESSI) {
      for (const [f, p] of Object.entries(VOCI_PROFILI_PERMESSI[profilo])) {
        const tetto = TETTI.dipendente[f as Funzionalita];
        expect(sigla(p), `${profilo} × ${f}`).toBe(
          sigla(
            permessoEffettivo('dipendente', f as Funzionalita, null, [
              ov(f as Funzionalita, p.livello),
            ]),
          ),
        );
        expect(['—', 'L', 'S']).toContain(sigla(tetto).replace('+A', ''));
      }
    }
  });

  it('applicare un profilo sostituisce le voci dello stesso ambito e le riduce al tetto', () => {
    const esistenti = [
      {
        funzionalita: 'produzione' as const,
        sedeId: null,
        livello: 'nessuno' as const,
        approvazione: false,
      },
      {
        funzionalita: 'produzione' as const,
        sedeId: SEDE_A,
        livello: 'lettura' as const,
        approvazione: false,
      },
      {
        funzionalita: 'nc' as const,
        sedeId: null,
        livello: 'lettura' as const,
        approvazione: false,
      },
    ];
    const voci = applicaProfilo(esistenti, 'produzione', null, TETTI.auditor);
    // La voce di sede e quella di un'altra funzione restano; le altre arrivano dal profilo.
    expect(voci).toContainEqual(esistenti[1]);
    expect(voci).toContainEqual(esistenti[2]);
    const produzione = voci.filter((v) => v.funzionalita === 'produzione' && v.sedeId === null);
    // Auditor: tetto L, quindi la scrittura del profilo scende a lettura.
    expect(produzione).toEqual([
      { funzionalita: 'produzione', sedeId: null, livello: 'lettura', approvazione: false },
    ]);
    const magazzino = applicaProfilo([], 'magazzino', SEDE_B, TETTI.dipendente);
    expect(magazzino.find((v) => v.funzionalita === 'spedizioni')).toEqual({
      funzionalita: 'spedizioni',
      sedeId: SEDE_B,
      livello: 'scrittura',
      approvazione: false,
    });
    expect(magazzino.find((v) => v.funzionalita === 'food_cost')?.livello).toBe('nessuno');
  });
});
