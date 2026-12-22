import { FUNZIONI } from '@haccp/shared';
import { describe, expect, it } from 'vitest';
import { TIPI_AVVISO } from '../../../server/avvisi.js';
import { COLORI_ETICHETTA } from '../../../server/etichette/rotte.js';
import { TIPI_NOTA } from '../../../server/lavoro/note.js';
import { VISTE_PROMEMORIA } from '../../../server/lavoro/promemoria.js';
import {
  ATTORI,
  AZIONI,
  AZIONI_AUTOMATICHE,
  CAUSALI,
  CONFRONTI,
  ESITI,
  GRUPPI as DEL_SERVIZIO,
  MODULI,
  MOTIVI_CATENA,
} from '../../../server/registro/voci.js';
import { it as testi } from '../../i18n/it.js';
import { errorePeriodo, GRUPPI, leggiFiltri } from './filtri-registro.js';
import { chi, dettagli, motivoScritto, nomeAzione } from './testi-registro.js';

const ID = '00000000-0000-4000-8000-000000000001';

describe('filtri del registro nell’indirizzo', () => {
  it('tiene i valori ammessi', () => {
    const buoni = {
      gruppo: 'accessi',
      chi: ID,
      dal: '2026-01-01',
      al: '2026-12-31',
      azienda: ID,
      automatiche: 'nascondi',
    };
    expect(leggiFiltri(buoni)).toEqual(buoni);
  });

  it.each([
    ['altro', { gruppo: 'aziende', nome: 'Trattoria', primaDi: '9' }],
    ['automatiche: di partenza si vedono', { automatiche: 'mostra' }],
    ['prototipo', { gruppo: '__proto__', chi: 'constructor' }],
    ['id con coda', { chi: `${ID}x`, azienda: `${ID}${ID}` }],
    ['id ripetuto', { azienda: [ID, ID] }],
    ['percorso', { azienda: '../registro', chi: '%2F..' }],
    ['giorno che non esiste', { dal: '2026-02-30', al: '2026-03-01' }],
    ['una data sola', { dal: '2026-03-01' }],
    ['date rovesciate', { dal: '2026-03-02', al: '2026-03-01' }],
    ['troppi giorni', { dal: '2025-01-01', al: '2026-12-31' }],
  ])('scarta: %s', (_, grezzi) => {
    expect(leggiFiltri(grezzi)).toEqual({});
  });

  it('il periodo più lungo è di 366 giorni compresi', () => {
    expect(errorePeriodo('2026-01-01', '2027-01-01')).toBeNull();
    expect(errorePeriodo('2026-01-01', '2027-01-02')).toBe('lungo');
    expect(errorePeriodo('2026-01-01', '2026-01-01')).toBeNull();
  });
});

describe('frasi del registro', () => {
  it('ogni azione del servizio ha un nome italiano e nessun nome è di troppo', () => {
    expect(Object.keys(testi.registro.azioni).sort()).toEqual(Object.keys(AZIONI).sort());
  });

  it('F-358: una lettura rifatta dalla pagina lo dice, e non sembra un’apertura', () => {
    expect(Object.keys(testi.registro.riletture).sort()).toEqual([...AZIONI_AUTOMATICHE].sort());
    for (const azione of AZIONI_AUTOMATICHE) {
      expect(nomeAzione(azione, { automatica: true })).toMatch(
        /^La pagina si è aggiornata da sola: /,
      );
      expect(nomeAzione(azione, {})).toBe(nomeAzione(azione));
    }
    expect(nomeAzione('azienda.aperta', { automatica: 'sì' })).toBe('Ha aperto la scheda');
    expect(nomeAzione('nuova.azione', { automatica: true })).toBe(
      'La pagina si è aggiornata da sola',
    );
  });

  it('gruppi, esiti, attori, motivi e confronti sono quelli del servizio', () => {
    expect([...GRUPPI]).toEqual([...DEL_SERVIZIO]);
    // «Altro» è per un esito che la pagina non conosce.
    expect(Object.keys(testi.registro.esiti).sort()).toEqual([...ESITI, 'altro'].sort());
    expect(['operatore', ...Object.keys(testi.registro.attori)].sort()).toEqual([...ATTORI].sort());
    const { motivi, confronto } = testi.registro.verifica;
    expect(Object.keys(motivi).sort()).toEqual([...MOTIVI_CATENA].sort());
    // Questi tre hanno un esito loro nella pagina.
    expect([...Object.keys(confronto), 'torna', 'non_torna', 'scomparsa'].sort()).toEqual(
      [...CONFRONTI].sort(),
    );
    expect(Object.keys(testi.registro.dettagli.tipo).sort()).toEqual(
      Object.keys(TIPI_AVVISO).sort(),
    );
  });

  /** Dettagli che il servizio manda e che nella riga non aiutano: una scelta, non una svista. */
  const NON_MOSTRATI = [
    'attivazioni',
    // Cambia il nome dell'azione: vedi «una lettura rifatta dalla pagina».
    'automatica',
    'colonne',
    'destinatari',
    'giorni',
    'operazioniDal',
    'pagina',
    'processoUtente',
    'progressivo',
    'provvisori',
    'sessioni',
    'sfide',
  ];

  it('ogni dettaglio che il servizio manda si mostra, oppure è tra quelli lasciati fuori', () => {
    // Per ogni chiave, un valore che nella pagina deve produrre una frase.
    const esempi: Record<string, unknown> = {
      conRecupero: true,
      passo: 'password',
      motivo: 'bloccato',
      esiste: false,
      chiuse: 2,
      sessioniChiuse: 2,
      altreSessioniChiuse: 2,
      tutte: true,
      tolti: 1,
      scopo: 'attivazione',
      sessioneChiusa: true,
      filtri: { stato: 'attivo' },
      righe: 3,
      aziende: 3,
      periodo: 30,
      dal: '2026-12-01',
      al: '2026-12-02',
      modulo: 'pulizie',
      gruppo: 'accessi',
      integra: false,
      confronto: 'assente',
      ancora: 'assente',
      primoAnelloRotto: 4,
      sha256: 'abc',
      lanciatoDa: 'qualcuno',
      comando: 'crm:sblocca',
      tipo: 'accesso',
      tentativi: 3,
      origine: 'comando',
      codice: '57014',
      campi: ['titolo'],
      scadenza: '2026-12-21',
      assegnatarioId: ID,
      autoreId: ID,
      conEsito: true,
      aggiunte: [ID],
      tolte: [ID],
      colore: 'info',
      vista: 'tutti',
      note: 2,
      referenti: 2,
      causale: 'sospensione',
      azione: 'cambia_stato',
      automatiche: 'nascondi',
    };
    const chiavi = [...new Set(Object.values(AZIONI).flatMap((a) => a.dettagli))];
    const mute = chiavi.filter(
      (k) => dettagli({ [k]: esempi[k], ...(k === 'al' ? { dal: esempi.dal } : {}) }).length === 0,
    );
    // Da soli non dicono niente: `dal` si legge con `al`, `prima` e `dopo` con `campi`.
    expect(mute.sort()).toEqual([...NON_MOSTRATI, 'dal', 'prima', 'dopo'].sort());
  });

  it('i moduli e le funzioni sono quelli del programma', () => {
    expect(Object.keys(testi.azienda.moduli).sort()).toEqual([...MODULI].sort());
    expect(Object.keys(testi.azienda.funzioni).sort()).toEqual([...FUNZIONI].sort());
  });

  it('un’azione sconosciuta, anche ostile, ha una frase generica', () => {
    for (const a of ['futura.azione', '__proto__', 'toString', '<b>x</b>']) {
      expect(nomeAzione(a)).toBe(testi.registro.altraAzione);
    }
  });

  it('chi: operatore, comando, servizio o nessuno', () => {
    const operatore = { id: ID, nome: 'Operatore Uno' };
    const azione = 'azienda.aperta';
    expect(chi({ attore: 'operatore', operatore, azione })).toBe('Operatore Uno');
    // La persona toccata dal comando non è chi l'ha lanciato.
    expect(chi({ attore: 'comando', operatore, azione })).toBe(testi.registro.attori.comando);
    expect(chi({ attore: 'sistema', operatore: null, azione: 'pulizia.eseguita' })).toBe(
      testi.registro.attori.sistema,
    );
    // Un'email sconosciuta all'accesso: non è stato il CRM.
    expect(chi({ attore: 'sistema', operatore: null, azione: 'accesso.fallito' })).toBe(
      testi.registro.senzaOperatore,
    );
    expect(chi({ attore: 'operatore', operatore: null, azione })).toBe(
      testi.registro.senzaOperatore,
    );
  });

  it('L-22: l’esito del confronto si legge anche dal comando, che lo chiama `ancora`', () => {
    const d = testi.registro.dettagli;
    const attese = {
      torna: [],
      non_torna: [d.motivo.non_torna],
      scomparsa: [d.motivo.scomparsa],
      assente: [d.senzaConferma],
      illeggibile: [d.senzaConferma],
      non_configurata: [d.senzaConferma],
    };
    expect(Object.keys(attese).sort()).toEqual([...CONFRONTI].sort());
    for (const chiave of ['ancora', 'confronto']) {
      for (const [esito, frasi] of Object.entries(attese)) {
        expect(dettagli({ [chiave]: esito }), `${chiave} ${esito}`).toEqual(frasi);
      }
      expect(dettagli({ [chiave]: 'futuro' })).toEqual([d.senzaConferma]);
    }
    // Nell'allarme `ancora` è il numero di una riga, e il motivo c'è già.
    expect(dettagli({ motivo: 'non_torna', ancora: 12 })).toEqual([d.motivo.non_torna]);
  });

  describe('lavoro commerciale: prima → dopo', () => {
    const f = testi.registro.dettagli;
    const ALTRO = '00000000-0000-4000-8000-000000000002';
    const nome = (id: string) =>
      new Map([
        [ID, 'Operatore Uno'],
        [ALTRO, 'Operatore Due'],
      ]).get(id);
    const cambio = (prima: object, dopo: object) =>
      dettagli({ campi: Object.keys(dopo), prima, dopo }, nome);

    it('stati, date e chi lo segue', () => {
      expect(cambio({ scadenza: '2026-12-21' }, { scadenza: '2026-12-28' })).toEqual([
        'Scadenza: 21/12/2026 → 28/12/2026',
      ]);
      expect(
        cambio(
          { statoCommerciale: 'nuovo', fineProva: null, assegnatarioId: ID },
          { statoCommerciale: 'in_trattativa', fineProva: '2027-01-31', assegnatarioId: ALTRO },
        ),
      ).toEqual([
        'Rapporto: nuovo → in trattativa',
        'Fine della prova: nessuna → 31/01/2027',
        'Chi lo segue: Operatore Uno → Operatore Due',
      ]);
      expect(cambio({ assegnatarioId: ID }, { assegnatarioId: null })).toEqual([
        'Chi lo segue: Operatore Uno → nessuno',
      ]);
      expect(cambio({ stato: 'aperto' }, { stato: 'annullato' })).toEqual([
        'Stato: da fare → tolto',
      ]);
    });

    it('un operatore fuori dall’elenco: frase generica, mai l’id', () => {
      const ignoto = '00000000-0000-4000-8000-0000000000ff';
      expect(cambio({ assegnatarioId: ID }, { assegnatarioId: ignoto })).toEqual([
        f.assegnatarioCambiato,
      ]);
      for (const chiave of ['assegnatarioId', 'autoreId']) {
        const frasi = dettagli({ [chiave]: ignoto }, nome).join();
        expect(frasi).toContain(f.unOperatore);
        expect(frasi).not.toContain(ignoto);
      }
      expect(dettagli({ autoreId: ID }, nome)).toEqual([f.scrittaDa('Operatore Uno')]);
      // F-356: una nota modificata dall'altro dice che cosa è cambiato e di chi era.
      expect(
        dettagli({ campi: ['tipo', 'testo'], autoreId: ID }, nome, 'nota.modificata').join(', '),
      ).toBe('cambiato: tipo, testo, scritta da Operatore Uno');
    });

    it('di titoli, testi e recapiti solo il nome del campo, anche se arrivasse il valore', () => {
      expect(
        dettagli({
          campi: ['titolo', 'email', 'futuro', 'constructor'],
          prima: { titolo: 'segreto', email: 'segreto', futuro: 'segreto' },
          dopo: { titolo: 'segreto', email: 'segreto', futuro: 'segreto' },
        }),
      ).toEqual(['cambiato: titolo, email, altri dati']);
    });

    it('valori sconosciuti o ostili: resta solo il nome del campo', () => {
      expect(cambio({ scadenza: '<img>' }, { scadenza: '2026-02-30' })).toEqual([
        'cambiato: scadenza',
      ]);
      expect(cambio({ stato: '__proto__' }, { stato: 'aperto' })).toEqual(['cambiato: stato']);
      expect(dettagli({ campi: ['scadenza'], prima: {}, dopo: {} })).toEqual([
        'cambiato: scadenza',
      ]);
      expect(dettagli({ campi: 'segreto', prima: 1, dopo: null })).toEqual([]);
    });

    it('ogni valore che il servizio può scrivere ha un nome, e nessuno è di troppo', () => {
      const uguali = (nomi: object, valori: readonly string[]) => {
        expect(Object.keys(nomi).sort()).toEqual([...valori].sort());
      };
      uguali(f.tipoNota, TIPI_NOTA);
      uguali(f.colore, COLORI_ETICHETTA);
      uguali(f.statiPromemoria, ['aperto', 'completato', 'annullato']);
      uguali(f.vista, VISTE_PROMEMORIA);
      // `tipo` si legge da due elenchi: non devono confondersi.
      expect(Object.keys(f.tipo).filter((k) => k in f.tipoNota)).toEqual([]);
    });
  });

  describe('F-353: cambi di stato, piano e funzioni', () => {
    const f = testi.registro.dettagli;
    const CAMBI = Object.keys(AZIONI).filter((a) => AZIONI[a]?.dettagli.includes('causale'));
    const frasi = (azione: string, d: Record<string, unknown>) => dettagli(d, undefined, azione);

    it('prima → dopo e causale, in italiano', () => {
      expect(CAMBI).toHaveLength(3);
      expect(
        frasi('azienda.stato_cambiato', {
          prima: { stato: 'attivo' },
          dopo: { stato: 'sospeso' },
          causale: 'sospensione',
        }),
      ).toEqual(['Stato: attivo → sospeso', 'sospensione']);
      expect(
        frasi('azienda.piano_cambiato', {
          prima: { piano: 'base' },
          dopo: { piano: 'pro' },
          causale: 'correzione',
        }),
      ).toEqual(['Piano: Base → Pro', 'correzione di un errore']);
      expect(
        frasi('azienda.eccezioni_cambiate', {
          prima: { sso: true, white_label: null },
          dopo: { sso: null, white_label: true },
          causale: 'cambio_funzioni',
        }),
      ).toEqual([
        'Marchio del cliente: come da piano → inclusa',
        'Accesso unico aziendale (SSO): inclusa → come da piano',
        'cambio di funzioni',
      ]);
    });

    it('le causali sono quelle del servizio', () => {
      expect(Object.keys(f.causali).sort()).toEqual([...CAUSALI].sort());
    });

    it('valori strani non si mostrano', () => {
      for (const azione of CAMBI) {
        expect(
          frasi(azione, {
            prima: { stato: '__proto__', piano: '<b>', sso: 'segreto' },
            dopo: { stato: 'attivo', piano: 'pro', sso: true, nuova: 'segreto' },
            causale: 'constructor',
          }),
        ).toEqual([]);
      }
    });

    it('il motivo libero solo per i tre cambi; mai tra le altre frasi', () => {
      const d = { motivo: 'Testo scritto da qualcuno' };
      for (const azione of Object.keys(AZIONI)) {
        const atteso = CAMBI.includes(azione) ? d.motivo : undefined;
        expect(motivoScritto({ azione, dettagli: d })).toBe(atteso);
        expect(frasi(azione, d).join()).not.toContain('Testo');
      }
      // Lo stesso testo di un codice resta un motivo, non diventa la sua frase.
      expect(frasi('azienda.stato_cambiato', { motivo: 'bloccato' })).toEqual([]);
      for (const motivo of [undefined, null, 1, {}, ' ']) {
        const azione = 'azienda.stato_cambiato';
        expect(motivoScritto({ azione, dettagli: { motivo } })).toBeUndefined();
      }
    });
  });

  it('dei dettagli mostra solo chiavi conosciute e della forma attesa', () => {
    expect(dettagli(null)).toEqual([]);
    expect(dettagli({ righe: 1, filtri: { stato: 'attivo', ricerca: true } })).toEqual([
      '1 riga',
      'con filtri',
      'con un testo cercato',
    ]);
    expect(dettagli({ righe: 3, filtri: { ricerca: false } })).toEqual(['3 righe']);
    expect(
      dettagli({
        sessione: 'segreto',
        impronta: 'segreto',
        nuova: 'segreto',
        righe: '<img>',
        motivo: 'constructor',
        passo: { x: 1 },
        filtri: 'segreto',
      }),
    ).toEqual([]);
  });
});
