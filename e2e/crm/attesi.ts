/**
 * Numeri attesi delle aziende di esempio del CRM, **scritti a mano** dalla storia di ogni profilo
 * (`demo/dati/crm.ts`), senza usare né il codice del CRM né il calcolo di `verifica/calcolo.ts`.
 * Le prove confrontano tre valori: questi, il calcolo indipendente e ciò che il CRM mostra.
 *
 * I giorni sono «giorni fa» rispetto al giorno del caricamento dei dati (a Roma): 0 = oggi,
 * 1 = ieri. Valgono finché caricamento e calcolo cadono nello stesso giorno; se in mezzo passa
 * la mezzanotte si confrontano solo calcolo indipendente e CRM.
 *
 * Definizioni delle misure: docs/12-crm.md, parte 2.
 */

export type Indicatore = 'buono' | 'da_seguire' | 'a_rischio';

export interface AttesoAzienda {
  ragioneSociale: string;
  stato: 'prova' | 'attivo' | 'sospeso' | 'disdetto';
  piano: 'base' | 'pro' | 'enterprise';
  iscrittaGiorniFa: number;
  /** Sedi non archiviate e i loro comuni (in qualunque ordine). */
  sediAttive: number;
  comuni: string[];
  /** Utenti che contano: membership attiva e valida, utente attivo. */
  utentiTotali: number;
  /** Il più recente tra ultima operazione e ultimo accesso attribuibile; `null` = mai. */
  ultimoAccessoGiorniFa: number | null;
  ultimaOperazioneGiorniFa: number | null;
  utentiAttivi7: number;
  utentiAttivi30: number;
  operazioni7: number;
  operazioni30: number;
  /** Operazioni per `entita_tipo` (il modulo si ricava da qui). */
  perTipo7: Record<string, number>;
  perTipo30: Record<string, number>;
  /** Passi di avvio: giorni fa in cui il passo è stato fatto, `null` = non fatto. */
  passi: {
    sede: number | null;
    invito: number | null;
    giro: number | null;
    registrazione: number | null;
  };
  spazioByte: number;
  /** `null` per sospese e disdette (regola 0). */
  indicatore: Indicatore | null;
  /** Regola dell'indicatore che decide (0–7). */
  regola: number;
  /** Fine prova tra N giorni (negativo = già scaduta); `null` = non impostata. */
  fineProvaTraGiorni: number | null;
  inScadenza: boolean;
  daRichiamare: boolean;
}

const MIB = 1024 * 1024;

export const ATTESI: AttesoAzienda[] = [
  {
    // 5 interni × 4 operazioni × 30 giorni = 600, più 1 al giorno del consulente = 630.
    ragioneSociale: 'Osteria Tuttobene (esempio) S.r.l.',
    stato: 'attivo',
    piano: 'pro',
    iscrittaGiorniFa: 200,
    sediAttive: 1,
    comuni: ['Borgo Inventato'],
    utentiTotali: 7,
    ultimoAccessoGiorniFa: 0,
    ultimaOperazioneGiorniFa: 0,
    utentiAttivi7: 6,
    utentiAttivi30: 6,
    operazioni7: 147,
    operazioni30: 630,
    perTipo7: {
      registrazione: 84,
      voce_piano_pulizie: 28,
      lotto_produzione: 14,
      non_conformita: 7,
      documento: 7,
      piano_versione: 7,
    },
    perTipo30: {
      registrazione: 360,
      voce_piano_pulizie: 120,
      lotto_produzione: 60,
      non_conformita: 30,
      documento: 30,
      piano_versione: 30,
    },
    passi: { sede: 200, invito: 199, giro: 200, registrazione: 45 },
    spazioByte: 12.5 * MIB,
    indicatore: 'buono',
    regola: 7,
    fineProvaTraGiorni: null,
    inScadenza: false,
    daRichiamare: false,
  },
  {
    ragioneSociale: 'Bar Appena Arrivato (esempio)',
    stato: 'prova',
    piano: 'base',
    iscrittaGiorniFa: 2,
    sediAttive: 0,
    comuni: [],
    utentiTotali: 1,
    ultimoAccessoGiorniFa: 2,
    ultimaOperazioneGiorniFa: 2,
    utentiAttivi7: 1,
    utentiAttivi30: 1,
    operazioni7: 1,
    operazioni30: 1,
    perTipo7: { azienda: 1 },
    perTipo30: { azienda: 1 },
    passi: { sede: null, invito: null, giro: null, registrazione: null },
    spazioByte: 0,
    indicatore: 'da_seguire',
    regola: 6,
    fineProvaTraGiorni: 28,
    inScadenza: false,
    daRichiamare: false,
  },
  {
    // 2 operazioni al giorno dal −1 al −20: nei 7 giorni cadono −1…−6 (12), nei 30 tutte (40).
    ragioneSociale: 'Pizzeria Scade Presto (esempio)',
    stato: 'prova',
    piano: 'base',
    iscrittaGiorniFa: 27,
    sediAttive: 1,
    comuni: ['Villa Esempio'],
    utentiTotali: 2,
    ultimoAccessoGiorniFa: 1,
    ultimaOperazioneGiorniFa: 1,
    utentiAttivi7: 2,
    utentiAttivi30: 2,
    operazioni7: 12,
    operazioni30: 40,
    perTipo7: { registrazione: 12 },
    perTipo30: { registrazione: 40 },
    passi: { sede: 27, invito: 26, giro: 27, registrazione: 20 },
    spazioByte: 0,
    indicatore: 'buono',
    regola: 7,
    fineProvaTraGiorni: 3,
    inScadenza: true,
    daRichiamare: false,
  },
  {
    // Nessun invito: 3 passi su 4 a 30 giorni dall'iscrizione ⇒ regola 6.
    ragioneSociale: 'Gelateria Scade Oggi (esempio)',
    stato: 'prova',
    piano: 'base',
    iscrittaGiorniFa: 30,
    sediAttive: 1,
    comuni: ['Finzione Alta'],
    utentiTotali: 1,
    ultimoAccessoGiorniFa: 0,
    ultimaOperazioneGiorniFa: 0,
    utentiAttivi7: 1,
    utentiAttivi30: 1,
    operazioni7: 7,
    operazioni30: 30,
    perTipo7: { registrazione: 7 },
    perTipo30: { registrazione: 30 },
    passi: { sede: 30, invito: null, giro: 30, registrazione: 29 },
    spazioByte: 0,
    indicatore: 'da_seguire',
    regola: 6,
    fineProvaTraGiorni: 0,
    inScadenza: true,
    daRichiamare: false,
  },
  {
    // 10 operazioni: due al −5, una al giorno dal −6 al −13. A 32 giorni la regola 6 non vale più.
    ragioneSociale: 'Rosticceria Prova Scaduta (esempio)',
    stato: 'prova',
    piano: 'base',
    iscrittaGiorniFa: 32,
    sediAttive: 1,
    comuni: ['Castel Fasullo'],
    utentiTotali: 1,
    ultimoAccessoGiorniFa: 5,
    ultimaOperazioneGiorniFa: 5,
    utentiAttivi7: 1,
    utentiAttivi30: 1,
    operazioni7: 3,
    operazioni30: 10,
    perTipo7: { registrazione: 3 },
    perTipo30: { registrazione: 10 },
    passi: { sede: 32, invito: null, giro: 32, registrazione: 13 },
    spazioByte: 0,
    indicatore: 'buono',
    regola: 7,
    fineProvaTraGiorni: -2,
    inScadenza: true,
    daRichiamare: false,
  },
  {
    // 3 operazioni al giorno dal −20 al −40: nei 30 giorni cadono −20…−29 (30). Il consulente,
    // che entra ogni giorno, qui non lavora e non deve farla sembrare viva.
    ragioneSociale: 'Trattoria Sparita (esempio)',
    stato: 'attivo',
    piano: 'base',
    iscrittaGiorniFa: 120,
    sediAttive: 2,
    comuni: ['Porto Immaginario', 'Monte Campione'],
    utentiTotali: 4,
    ultimoAccessoGiorniFa: 20,
    ultimaOperazioneGiorniFa: 20,
    utentiAttivi7: 0,
    utentiAttivi30: 2,
    operazioni7: 0,
    operazioni30: 30,
    perTipo7: {},
    perTipo30: { registrazione: 30 },
    passi: { sede: 120, invito: 119, giro: 120, registrazione: 60 },
    spazioByte: 2 * MIB,
    indicatore: 'a_rischio',
    regola: 2,
    fineProvaTraGiorni: null,
    inScadenza: false,
    daRichiamare: true,
  },
  {
    // 2 operazioni al giorno dal −9 al −17, di una sola persona.
    ragioneSociale: 'Caffè Così Così (esempio)',
    stato: 'attivo',
    piano: 'base',
    iscrittaGiorniFa: 150,
    sediAttive: 1,
    comuni: ['San Prova'],
    utentiTotali: 3,
    ultimoAccessoGiorniFa: 9,
    ultimaOperazioneGiorniFa: 9,
    utentiAttivi7: 0,
    utentiAttivi30: 1,
    operazioni7: 0,
    operazioni30: 18,
    perTipo7: {},
    perTipo30: { registrazione: 18 },
    passi: { sede: 150, invito: 149, giro: 150, registrazione: 17 },
    spazioByte: 0,
    indicatore: 'da_seguire',
    regola: 4,
    fineProvaTraGiorni: null,
    inScadenza: false,
    daRichiamare: false,
  },
  {
    // L'amministratore entra ogni giorno e non scrive; l'altro ha fatto 4 operazioni al −12.
    ragioneSociale: 'Mensa Solo Lettura (esempio)',
    stato: 'attivo',
    piano: 'pro',
    iscrittaGiorniFa: 90,
    sediAttive: 1,
    comuni: ['Riva Fittizia'],
    utentiTotali: 2,
    ultimoAccessoGiorniFa: 0,
    ultimaOperazioneGiorniFa: 12,
    utentiAttivi7: 1,
    utentiAttivi30: 2,
    operazioni7: 0,
    operazioni30: 4,
    perTipo7: {},
    perTipo30: { registrazione: 4 },
    passi: { sede: 90, invito: 89, giro: 90, registrazione: 12 },
    spazioByte: 0,
    indicatore: 'da_seguire',
    regola: 5,
    fineProvaTraGiorni: null,
    inScadenza: false,
    daRichiamare: false,
  },
  {
    // Sospesa: un accesso in sola lettura 3 giorni fa, operazioni ferme dal −35.
    ragioneSociale: 'Ristorante Sospeso (esempio)',
    stato: 'sospeso',
    piano: 'pro',
    iscrittaGiorniFa: 300,
    sediAttive: 1,
    comuni: ['Borgo Inventato'],
    utentiTotali: 1,
    ultimoAccessoGiorniFa: 3,
    ultimaOperazioneGiorniFa: 35,
    utentiAttivi7: 1,
    utentiAttivi30: 1,
    operazioni7: 0,
    operazioni30: 0,
    perTipo7: {},
    perTipo30: {},
    passi: { sede: 300, invito: 299, giro: 300, registrazione: 40 },
    spazioByte: 40 * MIB,
    indicatore: null,
    regola: 0,
    fineProvaTraGiorni: null,
    inScadenza: false,
    daRichiamare: false,
  },
  {
    // Disdetta: conta solo l'ultima operazione (−60); l'accesso di oggi non la riguarda più.
    ragioneSociale: 'Tavola Calda Chiusa (esempio)',
    stato: 'disdetto',
    piano: 'base',
    iscrittaGiorniFa: 400,
    sediAttive: 1,
    comuni: ['Villa Esempio'],
    utentiTotali: 2,
    ultimoAccessoGiorniFa: 60,
    ultimaOperazioneGiorniFa: 60,
    utentiAttivi7: 0,
    utentiAttivi30: 0,
    operazioni7: 0,
    operazioni30: 0,
    perTipo7: {},
    perTipo30: {},
    passi: { sede: 400, invito: 399, giro: 400, registrazione: 116 },
    spazioByte: 5 * MIB,
    indicatore: null,
    regola: 0,
    fineProvaTraGiorni: null,
    inScadenza: false,
    daRichiamare: false,
  },
  {
    // 8 utenti × 1 al giorno × 30 = 240 (56 nei 7 giorni); 2 utenti × 5 al −15 = 10.
    // Non contano tra gli utenti ma le loro operazioni sì: disattivato 4 al −3, revocato 6 al −2,
    // sospeso 4 al −10. 7 giorni: 56 + 4 + 6 = 66. 30 giorni: 240 + 10 + 4 + 6 + 4 = 264.
    ragioneSociale: 'Gruppo Tre Sedi (esempio) S.p.A.',
    stato: 'attivo',
    piano: 'enterprise',
    iscrittaGiorniFa: 250,
    sediAttive: 3,
    comuni: ['Finzione Alta', 'Borgo Inventato', 'Villa Esempio'],
    utentiTotali: 10,
    ultimoAccessoGiorniFa: 0,
    ultimaOperazioneGiorniFa: 0,
    utentiAttivi7: 8,
    utentiAttivi30: 10,
    operazioni7: 66,
    operazioni30: 264,
    perTipo7: { registrazione: 52, lotto_produzione: 7, documento: 7 },
    perTipo30: { registrazione: 204, lotto_produzione: 30, documento: 30 },
    passi: { sede: 250, invito: 249, giro: 250, registrazione: 29 },
    spazioByte: 1_288_490_188,
    indicatore: 'buono',
    regola: 7,
    fineProvaTraGiorni: null,
    inScadenza: false,
    daRichiamare: false,
  },
  {
    ragioneSociale: 'L\'Òstería dell\'Àncora & Figli — "Da Zoë" (esempio)',
    stato: 'attivo',
    piano: 'base',
    iscrittaGiorniFa: 45,
    sediAttive: 1,
    comuni: ["Sant'Esempio d'Adda"],
    utentiTotali: 1,
    ultimoAccessoGiorniFa: 1,
    ultimaOperazioneGiorniFa: 1,
    utentiAttivi7: 1,
    utentiAttivi30: 1,
    operazioni7: 5,
    operazioni30: 5,
    perTipo7: { registrazione: 5 },
    perTipo30: { registrazione: 5 },
    passi: { sede: 45, invito: null, giro: 45, registrazione: 1 },
    spazioByte: 0,
    indicatore: 'buono',
    regola: 7,
    fineProvaTraGiorni: null,
    inScadenza: false,
    daRichiamare: false,
  },
  {
    // Nessuna riga di registro e nessun accesso, a 10 giorni dall'iscrizione ⇒ regola 1.
    ragioneSociale: 'Locanda Mai Entrata (esempio)',
    stato: 'prova',
    piano: 'base',
    iscrittaGiorniFa: 10,
    sediAttive: 0,
    comuni: [],
    utentiTotali: 1,
    ultimoAccessoGiorniFa: null,
    ultimaOperazioneGiorniFa: null,
    utentiAttivi7: 0,
    utentiAttivi30: 0,
    operazioni7: 0,
    operazioni30: 0,
    perTipo7: {},
    perTipo30: {},
    passi: { sede: null, invito: null, giro: null, registrazione: null },
    spazioByte: 0,
    indicatore: 'a_rischio',
    regola: 1,
    fineProvaTraGiorni: null,
    inScadenza: false,
    daRichiamare: true,
  },
  {
    // Righe sui confini: 00:00 del −6 (dentro i 7), 23:59:59.999 del −7 (fuori dai 7, dentro i
    // 30), 00:00 del −29 (dentro i 30), 23:59:59.999 del −30 (fuori da tutto).
    ragioneSociale: 'Forno Mezzanotte (esempio)',
    stato: 'attivo',
    piano: 'base',
    iscrittaGiorniFa: 100,
    sediAttive: 1,
    comuni: ['Monte Campione'],
    utentiTotali: 3,
    ultimoAccessoGiorniFa: 6,
    ultimaOperazioneGiorniFa: 6,
    utentiAttivi7: 1,
    utentiAttivi30: 2,
    operazioni7: 1,
    operazioni30: 3,
    perTipo7: { registrazione: 1 },
    perTipo30: { registrazione: 3 },
    passi: { sede: 100, invito: 99, giro: 100, registrazione: 30 },
    spazioByte: 0,
    indicatore: 'buono',
    regola: 7,
    fineProvaTraGiorni: null,
    inScadenza: false,
    daRichiamare: false,
  },
];

/** Vista «In prova in scadenza», nell'ordine atteso (fine prova crescente). */
export const ATTESE_IN_SCADENZA = [
  'Rosticceria Prova Scaduta (esempio)',
  'Gelateria Scade Oggi (esempio)',
  'Pizzeria Scade Presto (esempio)',
];

/** Vista «Da richiamare» (tra le aziende di esempio). */
export const ATTESE_DA_RICHIAMARE = [
  'Trattoria Sparita (esempio)',
  'Locanda Mai Entrata (esempio)',
];

/**
 * Aziende con nomi difficili (formule, HTML, 200 caratteri, senza partita IVA): devono comparire
 * come testo, in nessuna delle due viste. Iscritte ieri, con la sola registrazione.
 */
export const AZIENDE_TESTI_DIFFICILI = [
  '=SOMMA(1;2) Bar Formula (esempio)',
  '<b>Bar</b> Tag; "Virgolette" (esempio)',
  `Ristorante dal Nome Lunghissimo ${'Molto '.repeat(26)}Lungo (esempio)`,
  'Chiosco Senza Partita IVA (esempio)',
];

/**
 * Testi messi dove il CRM non deve mai guardare (contenuti del registro, nomi dei dipendenti,
 * nomi dei file, indirizzi): non devono comparire in nessuna risposta, pagina o file esportato.
 */
export const SEGNAPOSTI_VIETATI = [
  'SEGNAPOSTO-PRIMA-7731',
  'SEGNAPOSTO-DOPO-7731',
  'SEGNAPOSTO-MOTIVO-7731',
  '203.0.113.77',
  'SegnapostoUA/7731',
  'eeeeeeee-7731-4eee-8eee-eeeeeeeeeeee',
  'Zzsegnaposto',
  'zzsegnaposto',
  'Dipendente7731',
  'SEGNAPOSTO-FILE-7731',
  'Segnaposto-Indirizzo',
  '000 7731 7731',
  'SEGNAPOSTO-CF-7731',
];
