import { FUNZIONI } from '@haccp/shared';
import { describe, expect, it } from 'vitest';
import { TIPI_AVVISO } from '../../../server/avvisi.js';
import {
  ATTORI,
  AZIONI,
  CONFRONTI,
  ESITI,
  GRUPPI as DEL_SERVIZIO,
  MODULI,
  MOTIVI_CATENA,
} from '../../../server/registro/voci.js';
import { it as testi } from '../../i18n/it.js';
import { errorePeriodo, GRUPPI, leggiFiltri } from './filtri-registro.js';
import { chi, dettagli, nomeAzione } from './testi-registro.js';

const ID = '00000000-0000-4000-8000-000000000001';

describe('filtri del registro nell’indirizzo', () => {
  it('tiene i valori ammessi', () => {
    const buoni = { gruppo: 'accessi', chi: ID, dal: '2026-01-01', al: '2026-12-31', azienda: ID };
    expect(leggiFiltri(buoni)).toEqual(buoni);
  });

  it.each([
    ['altro', { gruppo: 'aziende', nome: 'Trattoria', primaDi: '9' }],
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
    'azione',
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
    };
    const chiavi = [...new Set(Object.values(AZIONI).flatMap((a) => a.dettagli))];
    const mute = chiavi.filter(
      (k) => dettagli({ [k]: esempi[k], ...(k === 'al' ? { dal: esempi.dal } : {}) }).length === 0,
    );
    // `dal` da solo non fa un periodo: si legge insieme ad `al`.
    expect(mute.sort()).toEqual([...NON_MOSTRATI, 'dal'].sort());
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
