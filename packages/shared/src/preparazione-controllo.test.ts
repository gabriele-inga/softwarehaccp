/** F-229: stati delle voci di preparazione al controllo calcolati dai dati. */
import { describe, expect, it } from 'vitest';
import {
  STATI_VOCE_AUTOVALUTAZIONE,
  valutaAutovalutazione,
  VOCI_AUTOVALUTAZIONE,
  type DatiAutovalutazione,
  type VoceAutovalutazioneId,
} from './preparazione-controllo.js';

const nessunPermesso: DatiAutovalutazione = {
  piano: null,
  configurazione: null,
  anagrafica: null,
  registri: null,
  manutenzioni: null,
  strumenti: null,
  formazione: null,
  nc: null,
  analisi: null,
  manuale: null,
  verifiche: null,
  riesame: null,
  documenti: null,
};

const completo: DatiAutovalutazione = {
  piano: {
    approvati: 1,
    senzaApprovazione: 0,
    proposteAperte: 0,
    revisioniInCorso: 0,
    ultimaApprovazione: '2026-11-02',
    attivitaCompilata: true,
    diagramma: true,
    pericoli: 4,
    puntiCritici: 2,
    puntiCriticiIncompleti: 0,
  },
  configurazione: { puntiIncompleti: 0, puntiValoriEsempio: 0 },
  anagrafica: { sciaCompilata: true, fornitoriAttivi: 3 },
  registri: {
    attesi: 10,
    mancati: 0,
    eseguiti: 10,
    perTipo: {
      temperatura: { punti: 2, mancati: 0, registrazioni: 8 },
      pulizia: { punti: 3, mancati: 0, registrazioni: 5 },
      infestanti: { punti: 2, mancati: 0, registrazioni: 1 },
    },
    vociPulizie: 3,
    vociPulizieSenzaProdotto: 0,
    planimetriaInfestanti: true,
    ddt: 2,
    lottiInGiacenza: 1,
  },
  manutenzioni: { piani: 2, scaduti: 0, inScadenza: 0 },
  strumenti: { attivi: 2, fuoriTolleranza: 0, scaduti: 0, inScadenza: 0, nonProgrammati: 0 },
  formazione: { addetti: 3, senzaAttestatoValido: 0, scaduti: 0, inScadenza: 0 },
  nc: { nelPeriodo: 1, aperte: 0, aperteSenzaAzione: 0 },
  analisi: {
    voci: 2,
    nonSoddisfacenti: 0,
    daValutare: 0,
    scaduti: 0,
    inScadenza: 0,
    conEsito: 2,
    ultimoIl: '2026-10-05',
  },
  manuale: { presente: true, approvato: true },
  verifiche: { completate: 1, ultima: '2026-11-20' },
  riesame: {
    piani: 1,
    pianoId: '00000000-0000-4000-8000-000000000001',
    scaduti: 0,
    inScadenza: 0,
    nonProgrammati: 0,
    conRiesame: 1,
    ultimoIl: '2026-06-01',
    prossimoIl: '2027-06-01',
  },
  documenti: { scaduti: 0, inScadenza: 0 },
};

const stati = (d: DatiAutovalutazione) =>
  Object.fromEntries(valutaAutovalutazione(d).map((v) => [v.id, v.stato])) as Record<
    VoceAutovalutazioneId,
    string
  >;
const motivo = (d: DatiAutovalutazione, id: VoceAutovalutazioneId) =>
  valutaAutovalutazione(d).find((v) => v.id === id);

/** Voci che il software non può calcolare (oggi). */
const SEMPRE_A_MANO: VoceAutovalutazioneId[] = ['planimetria', 'allergeni', 'procedure_conosciute'];

describe('preparazione al controllo (F-229)', () => {
  it('una voce per ogni punto della checklist, nell’ordine, con stati ammessi', () => {
    const voci = valutaAutovalutazione(completo);
    expect(voci.map((v) => v.id)).toEqual([...VOCI_AUTOVALUTAZIONE]);
    for (const v of voci) expect(STATI_VOCE_AUTOVALUTAZIONE).toContain(v.stato);
  });

  it('senza permessi: le voci calcolabili sono non visibili, le altre a mano', () => {
    const s = stati(nessunPermesso);
    for (const id of VOCI_AUTOVALUTAZIONE) {
      expect(s[id], id).toBe(SEMPRE_A_MANO.includes(id) ? 'a_mano' : 'non_visibile');
    }
  });

  it('con tutti i dati: dati presenti, salvo ciò che va verificato a mano', () => {
    const s = stati(completo);
    expect(s.manuale_coerente).toBe('a_mano'); // c'è, ma la coerenza col reale non si calcola
    for (const id of VOCI_AUTOVALUTAZIONE) {
      if (SEMPRE_A_MANO.includes(id) || id === 'manuale_coerente') continue;
      expect(s[id], id).toBe('dati_presenti');
    }
    expect(motivo(completo, 'piano_aggiornato')?.valori).toEqual({
      count: 1,
      data: '2026-11-02',
    });
  });

  it('piano: assente, con proposte aperte o con una revisione in corso ⇒ da guardare', () => {
    const base = completo.piano ?? nessunPermesso.piano;
    if (!base) throw new Error('piano di prova');
    const senza = stati({ ...completo, piano: { ...base, approvati: 0, senzaApprovazione: 1 } });
    for (const id of [
      'piano_aggiornato',
      'attivita_descritta',
      'diagrammi_flusso',
      'analisi_pericoli',
      'punti_critici',
      'limiti_monitoraggi',
    ] as const)
      expect(senza[id], id).toBe('da_guardare');
    expect(
      motivo({ ...completo, piano: { ...base, proposteAperte: 2 } }, 'piano_aggiornato'),
    ).toMatchObject({ stato: 'da_guardare', motivo: 'piano_proposte', valori: { count: 2 } });
    expect(
      motivo({ ...completo, piano: { ...base, revisioniInCorso: 1 } }, 'piano_aggiornato'),
    ).toMatchObject({ stato: 'da_guardare', motivo: 'piano_revisione' });
    // Nessun CCP: può essere corretto ("quando presenti"), si verifica a mano.
    expect(
      motivo({ ...completo, piano: { ...base, puntiCritici: 0 } }, 'punti_critici')?.stato,
    ).toBe('a_mano');
    expect(
      motivo({ ...completo, piano: { ...base, puntiCriticiIncompleti: 1 } }, 'limiti_monitoraggi'),
    ).toMatchObject({ stato: 'da_guardare', valori: { count: 1 } });
  });

  it('limiti: i punti di controllo incompleti o con valori di esempio contano', () => {
    expect(
      motivo(
        { ...completo, configurazione: { puntiIncompleti: 1, puntiValoriEsempio: 2 } },
        'limiti_monitoraggi',
      ),
    ).toMatchObject({ stato: 'da_guardare', motivo: 'limiti_incompleti', valori: { count: 3 } });
    // Visibile anche con la sola configurazione dei registri.
    expect(motivo({ ...completo, piano: null }, 'limiti_monitoraggi')?.stato).toBe('dati_presenti');
  });

  it('registri: mancati, nessun punto di temperatura, pulizie senza prodotto', () => {
    const r = completo.registri;
    if (!r) throw new Error('registri di prova');
    const conMancati: DatiAutovalutazione = {
      ...completo,
      registri: {
        ...r,
        mancati: 3,
        perTipo: { ...r.perTipo, temperatura: { punti: 2, mancati: 2, registrazioni: 6 } },
        vociPulizieSenzaProdotto: 1,
      },
    };
    expect(motivo(conMancati, 'controlli_registrati')).toMatchObject({
      stato: 'da_guardare',
      valori: { count: 3, attesi: 10 },
    });
    expect(motivo(conMancati, 'registro_temperature')).toMatchObject({
      stato: 'da_guardare',
      motivo: 'temperature_mancati',
      valori: { count: 2 },
    });
    expect(motivo(conMancati, 'detergenti')?.stato).toBe('da_guardare');
    const vuoto: DatiAutovalutazione = {
      ...completo,
      registri: {
        attesi: 0,
        mancati: 0,
        eseguiti: 0,
        perTipo: {},
        vociPulizie: 0,
        vociPulizieSenzaProdotto: 0,
        planimetriaInfestanti: false,
        ddt: 0,
        lottiInGiacenza: 0,
      },
    };
    const s = stati(vuoto);
    expect(s.controlli_registrati).toBe('a_mano');
    expect(s.registro_temperature).toBe('a_mano'); // "se previsto"
    expect(s.piano_pulizia).toBe('da_guardare');
    expect(s.detergenti).toBe('a_mano');
    expect(s.piano_infestanti).toBe('da_guardare');
    expect(s.rintracciabilita).toBe('a_mano');
  });

  it('scadenze, formazione, NC, manuale e verifiche', () => {
    const s = stati({
      ...completo,
      manutenzioni: { piani: 2, scaduti: 1, inScadenza: 0 },
      formazione: { addetti: 3, senzaAttestatoValido: 1, scaduti: 0, inScadenza: 0 },
      nc: { nelPeriodo: 2, aperte: 2, aperteSenzaAzione: 1 },
      manuale: { presente: true, approvato: false },
      verifiche: { completate: 0, ultima: null },
      documenti: { scaduti: 0, inScadenza: 1 },
      anagrafica: { sciaCompilata: false, fornitoriAttivi: 0 },
    });
    for (const id of [
      'manutenzioni',
      'personale_formato',
      'nc_registrate',
      'azioni_correttive',
      'manuale_coerente',
      'verifica_periodica',
      'documentazione_aggiornata',
      'dati_impresa',
      'fornitori',
    ] as const)
      expect(s[id], id).toBe('da_guardare');
    expect(stati({ ...completo, verifiche: 'non_attive' }).verifica_periodica).toBe('a_mano');
    expect(
      stati({ ...completo, manutenzioni: { piani: 0, scaduti: 0, inScadenza: 0 } }).manutenzioni,
    ).toBe('a_mano');
    expect(
      stati({ ...completo, manuale: { presente: false, approvato: false } }).manuale_coerente,
    ).toBe('da_guardare');
  });

  it('strumenti di misura (F-221): nessuno ⇒ a mano; scaduti, fuori tolleranza o in scadenza ⇒ da guardare', () => {
    const base = { attivi: 3, fuoriTolleranza: 0, scaduti: 0, inScadenza: 0, nonProgrammati: 0 };
    expect(
      motivo({ ...completo, strumenti: { ...base, attivi: 0 } }, 'strumenti_misura'),
    ).toMatchObject({ stato: 'a_mano', motivo: 'strumenti_assenti' });
    expect(
      motivo(
        { ...completo, strumenti: { ...base, fuoriTolleranza: 1, inScadenza: 1 } },
        'strumenti_misura',
      ),
    ).toMatchObject({
      stato: 'da_guardare',
      motivo: 'strumenti_da_guardare',
      valori: { fuori: 1, scaduti: 0, inScadenza: 1 },
    });
    expect(
      motivo({ ...completo, strumenti: { ...base, scaduti: 2 } }, 'strumenti_misura'),
    ).toMatchObject({ stato: 'da_guardare', valori: { scaduti: 2 } });
    expect(
      motivo({ ...completo, strumenti: { ...base, inScadenza: 1 } }, 'strumenti_misura'),
    ).toMatchObject({
      stato: 'da_guardare',
      motivo: 'strumenti_in_scadenza',
      valori: { count: 1 },
    });
    expect(
      motivo({ ...completo, strumenti: { ...base, nonProgrammati: 1 } }, 'strumenti_misura'),
    ).toMatchObject({
      stato: 'dati_presenti',
      motivo: 'strumenti_presenti_non_programmati',
      valori: { count: 3, nonProgrammati: 1 },
    });
  });

  it('analisi di laboratorio (F-222): nessun piano ⇒ a mano; esiti da gestire o scaduti ⇒ da guardare', () => {
    const a = completo.analisi;
    if (!a) throw new Error('analisi di prova');
    expect(motivo(completo, 'analisi_microbiologiche')).toMatchObject({
      stato: 'dati_presenti',
      motivo: 'analisi_presenti',
      valori: { count: 2, data: '2026-10-05' },
    });
    expect(
      motivo({ ...completo, analisi: { ...a, voci: 0 } }, 'analisi_microbiologiche'),
    ).toMatchObject({ stato: 'a_mano', motivo: 'analisi_assenti' });
    expect(
      motivo(
        { ...completo, analisi: { ...a, nonSoddisfacenti: 1, scaduti: 1 } },
        'analisi_microbiologiche',
      ),
    ).toMatchObject({
      stato: 'da_guardare',
      motivo: 'analisi_da_guardare',
      valori: { nonSoddisfacenti: 1, daValutare: 0, scaduti: 1 },
    });
    expect(
      motivo({ ...completo, analisi: { ...a, inScadenza: 2 } }, 'analisi_microbiologiche'),
    ).toMatchObject({ stato: 'da_guardare', motivo: 'analisi_in_scadenza', valori: { count: 2 } });
    expect(
      motivo(
        { ...completo, analisi: { ...a, conEsito: 0, ultimoIl: null } },
        'analisi_microbiologiche',
      ),
    ).toMatchObject({ stato: 'a_mano', motivo: 'analisi_senza_esiti' });
  });

  it('riesame del piano (F-228): scaduto o in scadenza ⇒ da guardare, non programmato ⇒ a mano', () => {
    const r = completo.riesame;
    if (!r) throw new Error('riesame di prova');
    expect(motivo(completo, 'riesame_piano')).toMatchObject({
      stato: 'dati_presenti',
      motivo: 'riesame_presente',
      valori: { data: '2026-06-01', prossimo: '2027-06-01', pianoId: r.pianoId },
    });
    expect(motivo({ ...completo, riesame: { ...r, scaduti: 1 } }, 'riesame_piano')).toMatchObject({
      stato: 'da_guardare',
      motivo: 'riesame_scaduto',
      valori: { count: 1 },
    });
    expect(
      motivo(
        { ...completo, riesame: { ...r, inScadenza: 1, prossimoIl: '2026-12-20' } },
        'riesame_piano',
      ),
    ).toMatchObject({
      stato: 'da_guardare',
      motivo: 'riesame_in_scadenza',
      valori: { count: 1, data: '2026-12-20' },
    });
    // Nessun intervallo predefinito: senza data programmata si verifica a mano.
    expect(
      motivo(
        { ...completo, riesame: { ...r, nonProgrammati: 1, prossimoIl: null } },
        'riesame_piano',
      ),
    ).toMatchObject({ stato: 'a_mano', motivo: 'riesame_non_programmato' });
    expect(
      motivo({ ...completo, riesame: { ...r, conRiesame: 0, ultimoIl: null } }, 'riesame_piano'),
    ).toMatchObject({ stato: 'a_mano', motivo: 'riesame_assente' });
    expect(
      motivo({ ...completo, riesame: { ...r, piani: 0, pianoId: null } }, 'riesame_piano'),
    ).toMatchObject({ stato: 'da_guardare', motivo: 'piano_assente' });
    // Più piani: niente `pianoId` (il collegamento va all'elenco dei piani).
    expect(
      motivo(
        { ...completo, riesame: { ...r, piani: 2, conRiesame: 2, pianoId: null } },
        'riesame_piano',
      )?.valori,
    ).not.toHaveProperty('pianoId');
  });
});
