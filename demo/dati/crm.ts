/**
 * Dati demo del CRM interno (docs/12-crm.md, parti 2 e 7.6): aziende di esempio con una storia
 * nota, per controllare che i numeri del CRM siano giusti. Nomi palesemente finti, utenti
 * `@crm.example`, partite IVA di prova (codice ufficio `000`, che non esiste). Mai in produzione.
 *
 * Le aziende nascono direttamente nel database, non dall'api: servono date di iscrizione e righe
 * di registro nel passato, e i trigger di `audit_log` e `audit_accessi` mettono sempre l'ora del
 * server. Per questo, e solo qui, le righe di registro si inseriscono in una transazione con
 * `session_replication_role = replica` (trigger sospesi solo in quella transazione e solo per
 * il superutente locale della demo), con progressivo e hash calcolati dalle stesse funzioni dei
 * trigger; alla fine le catene vengono riverificate e, se non tornano, il caricamento fallisce.
 *
 * Non tocca la «Trattoria da Esempio» né i suoi utenti: le aziende del CRM hanno utenti loro.
 * I numeri attesi di ogni profilo sono in `e2e/crm/attesi.ts`, scritti a mano da questa storia.
 */
import { createHash, randomUUID } from 'node:crypto';
import type postgres from 'postgres';
import { dataDemo, giornoDemo, mezzanotteDemo, orarioDemo, type ContestoDemo } from './base.js';

type Sql = postgres.Sql | postgres.TransactionSql;

/** Dominio riservato agli esempi (RFC 2606): nessuna casella vera. */
export const DOMINIO_CRM = 'crm.example';

/** Variabile d'ambiente che aggiunge N aziende generate (prova di velocità dell'elenco). */
export const VARIABILE_VOLUME = 'HACCP_CRM_VOLUME';

/**
 * Testi «segnaposto» messi dove il CRM non deve mai guardare (contenuti del registro, nomi dei
 * dipendenti, nomi dei file, indirizzi): le prove di riservatezza li cercano in ogni risposta.
 */
export const SEGNAPOSTI_CRM = {
  prima: 'SEGNAPOSTO-PRIMA-7731',
  dopo: 'SEGNAPOSTO-DOPO-7731',
  motivo: 'SEGNAPOSTO-MOTIVO-7731',
  ip: '203.0.113.77',
  userAgent: 'SegnapostoUA/7731',
  entitaId: 'eeeeeeee-7731-4eee-8eee-eeeeeeeeeeee',
  nome: 'Zzsegnaposto',
  cognome: 'Dipendente7731',
  file: 'SEGNAPOSTO-FILE-7731',
  indirizzo: 'Via Segnaposto-Indirizzo 7731',
  telefonoSede: '000 7731 7731',
  codiceFiscale: 'SEGNAPOSTO-CF-7731',
} as const;

// ── Nomi delle aziende di esempio (usati anche dalle prove) ──────────────────────────────────

export const AZIENDE_CRM = {
  tuttobene: 'Osteria Tuttobene (esempio) S.r.l.',
  appenaArrivato: 'Bar Appena Arrivato (esempio)',
  scadePresto: 'Pizzeria Scade Presto (esempio)',
  scadeOggi: 'Gelateria Scade Oggi (esempio)',
  provaScaduta: 'Rosticceria Prova Scaduta (esempio)',
  sparita: 'Trattoria Sparita (esempio)',
  cosiCosi: 'Caffè Così Così (esempio)',
  soloLettura: 'Mensa Solo Lettura (esempio)',
  sospeso: 'Ristorante Sospeso (esempio)',
  chiusa: 'Tavola Calda Chiusa (esempio)',
  treSedi: 'Gruppo Tre Sedi (esempio) S.p.A.',
  ancora: 'L\'Òstería dell\'Àncora & Figli — "Da Zoë" (esempio)',
  maiEntrata: 'Locanda Mai Entrata (esempio)',
  mezzanotte: 'Forno Mezzanotte (esempio)',
  // Solo per i testi difficili: nessun numero da controllare.
  formula: '=SOMMA(1;2) Bar Formula (esempio)',
  tag: '<b>Bar</b> Tag; "Virgolette" (esempio)',
  lungo: `Ristorante dal Nome Lunghissimo ${'Molto '.repeat(26)}Lungo (esempio)`,
  senzaPiva: 'Chiosco Senza Partita IVA (esempio)',
} as const;

// ── Modello dei dati ─────────────────────────────────────────────────────────────────────────

type Ruolo = 'admin' | 'responsabile_haccp' | 'dipendente' | 'consulente';

interface Persona {
  /** Chiave unica tra tutte le aziende: la stessa chiave in due aziende è la stessa persona. */
  chiave: string;
  ruolo: Ruolo;
  membership?: 'attivo' | 'invitato' | 'sospeso' | 'revocato';
  utente?: 'attivo' | 'disattivato';
  /** Giorni fa in cui ha finito il giro guidato; assente = mai. */
  giroGiorniFa?: number;
}

interface Tipo {
  azione: string;
  entitaTipo: string;
}

interface Operazione extends Tipo {
  persona: string;
  il: Date;
}

interface Accesso {
  persona: string;
  il: Date;
  azione: 'registrazione' | 'login' | 'login_pin';
}

interface Sede {
  nome: string;
  comune: string;
  archiviata?: boolean;
}

interface Profilo {
  ragioneSociale: string;
  piva: string | null;
  stato: 'prova' | 'attivo' | 'sospeso' | 'disdetto';
  piano: 'base' | 'pro' | 'enterprise';
  iscrittaGiorniFa: number;
  sedi: Sede[];
  persone: Persona[];
  /** Giorni fa in cui è stato accettato un invito (uno per voce). */
  invitiAccettati: number[];
  /** Inviti mandati e mai accettati. */
  invitiInAttesa?: number;
  operazioni: Operazione[];
  accessi: Accesso[];
  /** Dimensione in byte di ogni file. */
  file: number[];
}

const REG: Tipo = { azione: 'crea', entitaTipo: 'registrazione' };
const PULIZIE: Tipo = { azione: 'modifica', entitaTipo: 'voce_piano_pulizie' };
const PRODUZIONE: Tipo = { azione: 'crea', entitaTipo: 'lotto_produzione' };
const NC: Tipo = { azione: 'crea', entitaTipo: 'non_conformita' };
const DOCUMENTI: Tipo = { azione: 'crea', entitaTipo: 'documento' };
const PIANO: Tipo = { azione: 'modifica', entitaTipo: 'piano_versione' };
const AZIENDA: Tipo = { azione: 'crea', entitaTipo: 'azienda' };

const MIB = 1024 * 1024;
const GIORNO_MS = 86_400_000;

/** Partita IVA di prova: cifra di controllo giusta, codice ufficio `000` (inesistente). */
export function pivaFinta(n: number): string {
  const base = `${String(9_000_000 + n).padStart(7, '0')}000`;
  let somma = 0;
  [...base].forEach((c, i) => {
    const cifra = Number(c);
    if (i % 2 === 0) somma += cifra;
    else somma += cifra * 2 > 9 ? cifra * 2 - 9 : cifra * 2;
  });
  return `${base}${String((10 - (somma % 10)) % 10)}`;
}

/** Orologio dei dati: ogni istante si calcola dall'inizio del caricamento, mai da date fisse. */
class Tempo {
  private readonly mezzanotti = new Map<number, number>();

  constructor(readonly adesso: Date) {}

  /** Mezzanotte a Roma del giorno `delta` (0 = oggi), in millisecondi. */
  mezzanotte(delta: number): number {
    let m = this.mezzanotti.get(delta);
    if (m === undefined) {
      m = mezzanotteDemo(delta, this.adesso).getTime();
      this.mezzanotti.set(delta, m);
    }
    return m;
  }

  /**
   * Istante numero `indice` di `totale` nel giorno `delta`: di giorno (8–20) per il passato; per
   * oggi tra mezzanotte e adesso, così cade «oggi» e mai nel futuro anche subito dopo mezzanotte.
   */
  nelGiorno(delta: number, indice = 0, totale = 1): Date {
    const quota = (indice + 1) / (totale + 1);
    if (delta === 0) {
      const inizio = this.mezzanotte(0);
      return new Date(inizio + Math.floor((this.adesso.getTime() - inizio) * quota));
    }
    const otto = orarioDemo(delta, 8, 0, this.adesso).getTime();
    return new Date(otto + Math.floor(12 * 3_600_000 * quota));
  }

  /** Ultimo millisecondo del giorno `delta` a Roma (23:59:59.999). */
  fineGiorno(delta: number): Date {
    return new Date(this.mezzanotte(delta + 1) - 1);
  }

  giorno(delta: number): string {
    return giornoDemo(delta, this.adesso);
  }
}

// ── I 14 profili ─────────────────────────────────────────────────────────────────────────────

/** Il consulente in comune tra tre aziende: entra ogni giorno, lavora solo nella prima. */
const CONSULENTE = 'consulente-diprova';

function profili(t: Tempo): Profilo[] {
  const elenco: Profilo[] = [];

  // 1 · Attiva e sana: 5 interni con 4 operazioni al giorno per 30 giorni, più il consulente.
  {
    const interni = [
      'tuttobene-admin',
      'tuttobene-resp',
      'tuttobene-d1',
      'tuttobene-d2',
      'tuttobene-d3',
    ];
    const giornata: Tipo[] = [
      ...Array.from({ length: 12 }, () => REG),
      ...Array.from({ length: 4 }, () => PULIZIE),
      PRODUZIONE,
      PRODUZIONE,
      NC,
      DOCUMENTI,
    ];
    const operazioni: Operazione[] = [];
    const accessi: Accesso[] = [
      { persona: 'tuttobene-admin', il: t.nelGiorno(-200), azione: 'registrazione' },
      { persona: CONSULENTE, il: t.nelGiorno(-210), azione: 'registrazione' },
    ];
    for (let d = 0; d >= -29; d--) {
      giornata.forEach((tipo, i) => {
        operazioni.push({
          ...tipo,
          persona: interni[i % interni.length] ?? '',
          il: t.nelGiorno(d, i, giornata.length + 2),
        });
      });
      operazioni.push({ ...PIANO, persona: CONSULENTE, il: t.nelGiorno(d, 20, 22) });
      // Il consulente entra ogni giorno: non deve far sembrare vive le altre sue aziende.
      accessi.push({ persona: CONSULENTE, il: t.nelGiorno(d, 0, 22), azione: 'login' });
    }
    // Il sesto interno ha lavorato solo 45 giorni fa (è anche la prima registrazione).
    operazioni.push({ ...REG, persona: 'tuttobene-d4', il: t.nelGiorno(-45, 0, 2) });
    operazioni.push({ ...REG, persona: 'tuttobene-d4', il: t.nelGiorno(-45, 1, 2) });
    elenco.push({
      ragioneSociale: AZIENDE_CRM.tuttobene,
      piva: pivaFinta(1),
      stato: 'attivo',
      piano: 'pro',
      iscrittaGiorniFa: 200,
      sedi: [{ nome: 'Sede di prova', comune: 'Borgo Inventato' }],
      persone: [
        { chiave: 'tuttobene-admin', ruolo: 'admin', giroGiorniFa: 200 },
        { chiave: 'tuttobene-resp', ruolo: 'responsabile_haccp' },
        { chiave: 'tuttobene-d1', ruolo: 'dipendente' },
        { chiave: 'tuttobene-d2', ruolo: 'dipendente' },
        { chiave: 'tuttobene-d3', ruolo: 'dipendente' },
        { chiave: 'tuttobene-d4', ruolo: 'dipendente' },
        { chiave: CONSULENTE, ruolo: 'consulente' },
      ],
      invitiAccettati: [199, 198],
      operazioni,
      accessi,
      file: [5 * MIB, 5 * MIB, 2.5 * MIB],
    });
  }

  // 2 · Appena iscritta: solo la registrazione e la riga «crea azienda», due giorni fa.
  elenco.push({
    ragioneSociale: AZIENDE_CRM.appenaArrivato,
    piva: pivaFinta(2),
    stato: 'prova',
    piano: 'base',
    iscrittaGiorniFa: 2,
    sedi: [],
    persone: [{ chiave: 'arrivato-admin', ruolo: 'admin' }],
    invitiAccettati: [],
    operazioni: [{ ...AZIENDA, persona: 'arrivato-admin', il: t.nelGiorno(-2, 1, 2) }],
    accessi: [{ persona: 'arrivato-admin', il: t.nelGiorno(-2, 0, 2), azione: 'registrazione' }],
    file: [],
  });

  // 3 · In prova, scade tra 3 giorni: due utenti, una operazione a testa dal −1 al −20.
  {
    const operazioni: Operazione[] = [];
    for (let d = -1; d >= -20; d--) {
      operazioni.push({ ...REG, persona: 'presto-admin', il: t.nelGiorno(d, 0, 2) });
      operazioni.push({ ...REG, persona: 'presto-d1', il: t.nelGiorno(d, 1, 2) });
    }
    elenco.push({
      ragioneSociale: AZIENDE_CRM.scadePresto,
      piva: pivaFinta(3),
      stato: 'prova',
      piano: 'base',
      iscrittaGiorniFa: 27,
      sedi: [{ nome: 'Sede di prova', comune: 'Villa Esempio' }],
      persone: [
        { chiave: 'presto-admin', ruolo: 'admin', giroGiorniFa: 27 },
        { chiave: 'presto-d1', ruolo: 'dipendente' },
      ],
      invitiAccettati: [26],
      operazioni,
      accessi: [{ persona: 'presto-admin', il: t.nelGiorno(-27), azione: 'registrazione' }],
      file: [],
    });
  }

  // 4 · In prova, scade oggi: una persona, una operazione al giorno da oggi al −29, nessun invito.
  {
    const operazioni: Operazione[] = [];
    for (let d = 0; d >= -29; d--)
      operazioni.push({ ...REG, persona: 'oggi-admin', il: t.nelGiorno(d) });
    elenco.push({
      ragioneSociale: AZIENDE_CRM.scadeOggi,
      piva: pivaFinta(4),
      stato: 'prova',
      piano: 'base',
      iscrittaGiorniFa: 30,
      sedi: [{ nome: 'Sede di prova', comune: 'Finzione Alta' }],
      persone: [{ chiave: 'oggi-admin', ruolo: 'admin', giroGiorniFa: 30 }],
      invitiAccettati: [],
      operazioni,
      accessi: [{ persona: 'oggi-admin', il: t.nelGiorno(-30), azione: 'registrazione' }],
      file: [],
    });
  }

  // 5 · Prova scaduta da 2 giorni e non ancora attivata: 10 operazioni dal −5 al −13.
  {
    const operazioni: Operazione[] = [
      { ...REG, persona: 'scaduta-admin', il: t.nelGiorno(-5, 1, 2) },
    ];
    for (let d = -5; d >= -13; d--)
      operazioni.push({ ...REG, persona: 'scaduta-admin', il: t.nelGiorno(d, 0, 2) });
    elenco.push({
      ragioneSociale: AZIENDE_CRM.provaScaduta,
      piva: pivaFinta(5),
      stato: 'prova',
      piano: 'base',
      iscrittaGiorniFa: 32,
      sedi: [{ nome: 'Sede di prova', comune: 'Castel Fasullo' }],
      persone: [{ chiave: 'scaduta-admin', ruolo: 'admin', giroGiorniFa: 32 }],
      invitiAccettati: [],
      operazioni,
      accessi: [{ persona: 'scaduta-admin', il: t.nelGiorno(-32), azione: 'registrazione' }],
      file: [],
    });
  }

  // 6 · Non entra da 20 giorni: 3 operazioni al giorno dal −20 al −40; il consulente qui non fa niente.
  {
    const operazioni: Operazione[] = [
      { ...REG, persona: 'sparita-d1', il: t.nelGiorno(-60, 0, 2) },
      { ...REG, persona: 'sparita-d1', il: t.nelGiorno(-60, 1, 2) },
    ];
    for (let d = -20; d >= -40; d--) {
      operazioni.push({ ...REG, persona: 'sparita-admin', il: t.nelGiorno(d, 0, 3) });
      operazioni.push({ ...REG, persona: 'sparita-admin', il: t.nelGiorno(d, 1, 3) });
      operazioni.push({ ...REG, persona: 'sparita-resp', il: t.nelGiorno(d, 2, 3) });
    }
    elenco.push({
      ragioneSociale: AZIENDE_CRM.sparita,
      piva: pivaFinta(6),
      stato: 'attivo',
      piano: 'base',
      iscrittaGiorniFa: 120,
      sedi: [
        { nome: 'Sede di prova uno', comune: 'Porto Immaginario' },
        { nome: 'Sede di prova due', comune: 'Monte Campione' },
      ],
      persone: [
        { chiave: 'sparita-admin', ruolo: 'admin', giroGiorniFa: 120 },
        { chiave: 'sparita-resp', ruolo: 'responsabile_haccp' },
        { chiave: 'sparita-d1', ruolo: 'dipendente' },
        { chiave: CONSULENTE, ruolo: 'consulente' },
      ],
      invitiAccettati: [119, 118],
      operazioni,
      accessi: [{ persona: 'sparita-admin', il: t.nelGiorno(-120), azione: 'registrazione' }],
      file: [2 * MIB],
    });
  }

  // 7 · Da seguire: non entra da 9 giorni (2 operazioni al giorno dal −9 al −17, una persona).
  {
    const operazioni: Operazione[] = [];
    for (let d = -9; d >= -17; d--) {
      operazioni.push({ ...REG, persona: 'cosi-admin', il: t.nelGiorno(d, 0, 2) });
      operazioni.push({ ...REG, persona: 'cosi-admin', il: t.nelGiorno(d, 1, 2) });
    }
    elenco.push({
      ragioneSociale: AZIENDE_CRM.cosiCosi,
      piva: pivaFinta(7),
      stato: 'attivo',
      piano: 'base',
      iscrittaGiorniFa: 150,
      sedi: [{ nome: 'Sede di prova', comune: 'San Prova' }],
      persone: [
        { chiave: 'cosi-admin', ruolo: 'admin', giroGiorniFa: 150 },
        { chiave: 'cosi-d1', ruolo: 'dipendente' },
        { chiave: CONSULENTE, ruolo: 'consulente' },
      ],
      invitiAccettati: [149],
      operazioni,
      accessi: [{ persona: 'cosi-admin', il: t.nelGiorno(-150), azione: 'registrazione' }],
      file: [],
    });
  }

  // 8 · Entra ogni giorno ma non registra: accessi fino a oggi, 4 operazioni di un altro al −12.
  {
    const accessi: Accesso[] = [
      { persona: 'lettura-admin', il: t.nelGiorno(-90), azione: 'registrazione' },
    ];
    for (let d = 0; d >= -20; d--)
      accessi.push({ persona: 'lettura-admin', il: t.nelGiorno(d), azione: 'login' });
    elenco.push({
      ragioneSociale: AZIENDE_CRM.soloLettura,
      piva: pivaFinta(8),
      stato: 'attivo',
      piano: 'pro',
      iscrittaGiorniFa: 90,
      sedi: [{ nome: 'Sede di prova', comune: 'Riva Fittizia' }],
      persone: [
        { chiave: 'lettura-admin', ruolo: 'admin', giroGiorniFa: 90 },
        { chiave: 'lettura-d1', ruolo: 'dipendente' },
      ],
      invitiAccettati: [89],
      operazioni: [0, 1, 2, 3].map((i) => ({
        ...REG,
        persona: 'lettura-d1',
        il: t.nelGiorno(-12, i, 4),
      })),
      accessi,
      file: [],
    });
  }

  // 9 · Sospesa: ultima operazione 35 giorni fa, un accesso in sola lettura 3 giorni fa.
  {
    const operazioni: Operazione[] = [];
    for (let d = -35; d >= -40; d--)
      operazioni.push({ ...REG, persona: 'sospeso-admin', il: t.nelGiorno(d) });
    elenco.push({
      ragioneSociale: AZIENDE_CRM.sospeso,
      piva: pivaFinta(9),
      stato: 'sospeso',
      piano: 'pro',
      iscrittaGiorniFa: 300,
      sedi: [{ nome: 'Sede di prova', comune: 'Borgo Inventato' }],
      persone: [
        { chiave: 'sospeso-admin', ruolo: 'admin', giroGiorniFa: 300 },
        // L'invito fu accettato, poi la persona è stata tolta: non conta più tra gli utenti.
        { chiave: 'sospeso-ex', ruolo: 'dipendente', membership: 'revocato' },
      ],
      invitiAccettati: [299],
      operazioni,
      accessi: [
        { persona: 'sospeso-admin', il: t.nelGiorno(-300), azione: 'registrazione' },
        { persona: 'sospeso-admin', il: t.nelGiorno(-3), azione: 'login' },
      ],
      file: [40 * MIB],
    });
  }

  // 10 · Disdetta: 10 operazioni a settimana dal −60 al −116; un accesso di oggi che non deve contare.
  {
    const operazioni: Operazione[] = [];
    for (let d = -60; d >= -116; d -= 7) {
      for (let i = 0; i < 10; i++) {
        operazioni.push({
          ...REG,
          persona: i % 2 === 0 ? 'chiusa-admin' : 'chiusa-d1',
          il: t.nelGiorno(d, i, 10),
        });
      }
    }
    elenco.push({
      ragioneSociale: AZIENDE_CRM.chiusa,
      piva: pivaFinta(10),
      stato: 'disdetto',
      piano: 'base',
      iscrittaGiorniFa: 400,
      sedi: [{ nome: 'Sede di prova', comune: 'Villa Esempio' }],
      persone: [
        { chiave: 'chiusa-admin', ruolo: 'admin', giroGiorniFa: 400 },
        { chiave: 'chiusa-d1', ruolo: 'dipendente' },
      ],
      invitiAccettati: [399],
      operazioni,
      accessi: [
        { persona: 'chiusa-admin', il: t.nelGiorno(-400), azione: 'registrazione' },
        { persona: 'chiusa-admin', il: t.nelGiorno(0), azione: 'login' },
      ],
      file: [5 * MIB],
    });
  }

  // 11 · Tre sedi (più una archiviata) e utenti che non devono contare: disattivato, revocato, sospeso, invitato.
  {
    const quotidiani = [
      'tresedi-admin',
      'tresedi-resp',
      'tresedi-d1',
      'tresedi-d2',
      'tresedi-d3',
      'tresedi-d4',
      'tresedi-d5',
      'tresedi-d6',
    ];
    const tipi: Tipo[] = [REG, REG, REG, REG, REG, REG, PRODUZIONE, DOCUMENTI];
    const operazioni: Operazione[] = [];
    for (let d = 0; d >= -29; d--) {
      quotidiani.forEach((persona, i) => {
        operazioni.push({ ...(tipi[i] ?? REG), persona, il: t.nelGiorno(d, i, quotidiani.length) });
      });
    }
    const aggiungi = (persona: string, delta: number, quante: number) => {
      for (let i = 0; i < quante; i++)
        operazioni.push({ ...REG, persona, il: t.nelGiorno(delta, i, quante) });
    };
    aggiungi('tresedi-e1', -15, 5);
    aggiungi('tresedi-e2', -15, 5);
    aggiungi('tresedi-disattivato', -3, 4);
    aggiungi('tresedi-revocato', -2, 6);
    aggiungi('tresedi-sospeso', -10, 4);
    elenco.push({
      ragioneSociale: AZIENDE_CRM.treSedi,
      piva: pivaFinta(11),
      stato: 'attivo',
      piano: 'enterprise',
      iscrittaGiorniFa: 250,
      sedi: [
        { nome: 'Sede di prova nord', comune: 'Finzione Alta' },
        { nome: 'Sede di prova centro', comune: 'Borgo Inventato' },
        { nome: 'Sede di prova sud', comune: 'Villa Esempio' },
        { nome: 'Sede di prova chiusa', comune: 'Castel Fasullo', archiviata: true },
      ],
      persone: [
        { chiave: 'tresedi-admin', ruolo: 'admin', giroGiorniFa: 250 },
        { chiave: 'tresedi-resp', ruolo: 'responsabile_haccp' },
        ...['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'e1', 'e2'].map((c): Persona => ({
          chiave: `tresedi-${c}`,
          ruolo: 'dipendente',
        })),
        { chiave: 'tresedi-disattivato', ruolo: 'dipendente', utente: 'disattivato' },
        { chiave: 'tresedi-revocato', ruolo: 'dipendente', membership: 'revocato' },
        { chiave: 'tresedi-sospeso', ruolo: 'dipendente', membership: 'sospeso' },
        { chiave: 'tresedi-invitato', ruolo: 'dipendente', membership: 'invitato' },
      ],
      invitiAccettati: [249, 248, 247],
      invitiInAttesa: 1,
      operazioni,
      accessi: [{ persona: 'tresedi-admin', il: t.nelGiorno(-250), azione: 'registrazione' }],
      file: [1024 * MIB, 214_748_364],
    });
  }

  // 12 · Nome con accenti, apostrofi, «&», virgolette e lineetta: 5 operazioni ieri.
  elenco.push({
    ragioneSociale: AZIENDE_CRM.ancora,
    piva: pivaFinta(12),
    stato: 'attivo',
    piano: 'base',
    iscrittaGiorniFa: 45,
    sedi: [{ nome: 'Sede dell\'Àncora "di prova"', comune: "Sant'Esempio d'Adda" }],
    persone: [{ chiave: 'ancora-admin', ruolo: 'admin', giroGiorniFa: 45 }],
    invitiAccettati: [],
    operazioni: [0, 1, 2, 3, 4].map((i) => ({
      ...REG,
      persona: 'ancora-admin',
      il: t.nelGiorno(-1, i, 5),
    })),
    accessi: [{ persona: 'ancora-admin', il: t.nelGiorno(-45), azione: 'registrazione' }],
    file: [],
  });

  // 13 · Mai entrata: creata 10 giorni fa, nessuna riga di registro e nessun accesso.
  elenco.push({
    ragioneSociale: AZIENDE_CRM.maiEntrata,
    piva: pivaFinta(13),
    stato: 'prova',
    piano: 'base',
    iscrittaGiorniFa: 10,
    sedi: [],
    persone: [{ chiave: 'mai-admin', ruolo: 'admin' }],
    invitiAccettati: [],
    operazioni: [],
    accessi: [],
    file: [],
  });

  // 14 · Mezzanotte: righe esattamente sui confini delle finestre a 7 e a 30 giorni.
  elenco.push({
    ragioneSociale: AZIENDE_CRM.mezzanotte,
    piva: pivaFinta(14),
    stato: 'attivo',
    piano: 'base',
    iscrittaGiorniFa: 100,
    sedi: [{ nome: 'Sede di prova', comune: 'Monte Campione' }],
    persone: [
      { chiave: 'mezzanotte-a', ruolo: 'admin', giroGiorniFa: 100 },
      { chiave: 'mezzanotte-b', ruolo: 'dipendente' },
      { chiave: 'mezzanotte-c', ruolo: 'dipendente' },
    ],
    invitiAccettati: [99, 98],
    operazioni: [
      // 00:00:00.000 del giorno −6: dentro i 7 giorni.
      { ...REG, persona: 'mezzanotte-a', il: new Date(t.mezzanotte(-6)) },
      // 23:59:59.999 del giorno −7: fuori dai 7, dentro i 30.
      { ...REG, persona: 'mezzanotte-b', il: t.fineGiorno(-7) },
      // 00:00:00.000 del giorno −29: dentro i 30.
      { ...REG, persona: 'mezzanotte-b', il: new Date(t.mezzanotte(-29)) },
      // 23:59:59.999 del giorno −30: fuori da tutto.
      { ...REG, persona: 'mezzanotte-c', il: t.fineGiorno(-30) },
    ],
    accessi: [],
    file: [],
  });

  // Testi difficili: iscritte ieri, con la sola registrazione, così non entrano nelle viste.
  const testi: [string, string | null, string][] = [
    [AZIENDE_CRM.formula, pivaFinta(15), 'formula-admin'],
    [AZIENDE_CRM.tag, pivaFinta(16), 'tag-admin'],
    [AZIENDE_CRM.lungo, pivaFinta(17), 'lungo-admin'],
    [AZIENDE_CRM.senzaPiva, null, 'senzapiva-admin'],
  ];
  for (const [ragioneSociale, piva, admin] of testi) {
    elenco.push({
      ragioneSociale,
      piva,
      stato: 'prova',
      piano: 'base',
      iscrittaGiorniFa: 1,
      sedi: [],
      persone: [{ chiave: admin, ruolo: 'admin' }],
      invitiAccettati: [],
      operazioni: [{ ...AZIENDA, persona: admin, il: t.nelGiorno(-1, 1, 2) }],
      accessi: [{ persona: admin, il: t.nelGiorno(-1, 0, 2), azione: 'registrazione' }],
      file: [],
    });
  }
  return elenco;
}

// ── Generatore per la prova di velocità ──────────────────────────────────────────────────────

const SEME_VOLUME = 20_261_220;
const INSEGNE = [
  'Trattoria Finta',
  'Bar Prova',
  'Pizzeria Inventata',
  'Osteria Immaginaria',
  'Mensa Fasulla',
  'Gelateria Fittizia',
  'Forno Simulato',
  'Rosticceria Campione',
];
const COMUNI_FINTI = [
  'Borgo Inventato',
  'Villa Esempio',
  'Finzione Alta',
  'Castel Fasullo',
  'Porto Immaginario',
  'Monte Campione',
  'San Prova',
  'Riva Fittizia',
];
const TIPI_VOLUME: Tipo[] = [REG, REG, REG, REG, PULIZIE, PRODUZIONE, NC, DOCUMENTI, PIANO];

/** Nome di un'azienda generata: «Trattoria Finta 0001 (esempio)». */
export function nomeVolume(n: number): string {
  return `${INSEGNE[n % INSEGNE.length] ?? 'Azienda Finta'} ${String(n).padStart(4, '0')} (esempio)`;
}

/** SQL di un numero tra 0 e 1 (escluso) che dipende solo dal seme e da `chiave`. */
const casoSql = (nome: string, chiave: string): string =>
  `(('x' || left(md5('${String(SEME_VOLUME)}:${nome}:' || ${chiave}), 8))::bit(32)::bigint / 4294967296.0)`;

/** SQL di un intero tra `min` e `max` compresi. */
const traSql = (nome: string, chiave: string, min: string | number, max: string | number): string =>
  `(${String(min)} + floor(${casoSql(nome, chiave)} * (${String(max)} - ${String(min)} + 1))::int)`;

const elencoSql = (voci: string[]): string => `(array[${voci.map((v) => `'${v}'`).join(', ')}])`;

/** SQL: l'amministratore dell'azienda generata `n` ha finito il giro guidato. */
const giroFinitoSql = (n: string): string =>
  `(${n} % 20 <> 0 and ${casoSql('giro', `${n}::text`)} < 0.8)`;

/**
 * `quante` aziende generate dal database stesso, a blocchi (`insert … select`): 15% in prova, 70%
 * attive, 5% sospese, 10% disdette; da 1 a 5 sedi, da 1 a 15 utenti, 50 consulenti in comune, una
 * su venti senza nessuna riga, una su 400 (le prime) molto grande, con 20.000 operazioni, le altre
 * tra 20 e 280 negli ultimi 90 giorni. Sempre le stesse a parità di giorno. Vincoli, chiavi
 * esterne e catene del registro sono quelli di ogni altra riga: stesse tabelle, stessi controlli.
 */
async function seminaVolume(sql: Sql, t: Tempo, quante: number): Promise<void> {
  const oggi = `'${t.giorno(0)}'::date`;
  const adesso = `'${t.adesso.toISOString()}'::timestamptz`;
  /** Come `Tempo.nelGiorno`: di giorno (8–20) per il passato, tra mezzanotte e adesso per oggi. */
  const istante = (giorniFa: string, quota: string): string => `
    (case when ${giorniFa} <= 0
      then (${oggi}::timestamp at time zone 'Europe/Rome')
        + (${adesso} - (${oggi}::timestamp at time zone 'Europe/Rome')) * ${quota}
      else ((${oggi} - ${giorniFa}) + time '08:00') at time zone 'Europe/Rome'
        + interval '12 hours' * ${quota} end)`;
  const numeri = Array.from({ length: quante }, (_, i) => i + 1);

  await sql`create temporary table crm_volume_nome on commit drop as
    select n::int as n, nome, piva
    from unnest(${sql.array(numeri.map(nomeVolume))}::text[],
                ${sql.array(numeri.map((n) => pivaFinta(1000 + n)))}::text[])
      with ordinality as v(nome, piva, n)`;
  await sql.unsafe(`
    create temporary table crm_volume on commit drop as
    select a.*, ${istante('a.eta', '0.2')} as iscritta,
      -- Mai prima dell'iscrizione.
      least(a.ferma_da, a.eta - 1) as ferma,
      least(90, a.eta - least(a.ferma_da, a.eta - 1)) as ampiezza,
      case when a.vuota then 0
        when a.n <= ${String(Math.floor(quante / 400))} then 20000
        else ${traSql('operazioni', 'a.n::text', 20, 280)} end as operazioni
    from (
      select b.*, gen_random_uuid() as id, b.n % 20 = 0 as vuota,
        case when b.stato = 'prova' then ${traSql('eta', 'b.n::text', 1, 40)}
          else ${traSql('eta', 'b.n::text', 30, 900)} end as eta,
        -- Una su cinque è ferma da un po': le operazioni finiscono allora giorni fa.
        case when b.stato = 'disdetto' then ${traSql('ferma', 'b.n::text', 30, 200)}
          when ${casoSql('si-ferma', 'b.n::text')} < 0.2
            then ${traSql('ferma', 'b.n::text', 1, 60)}
          else 0 end as ferma_da
      from (
        select v.n, v.nome, v.piva,
          case when v.s < 0.15 then 'prova' when v.s < 0.85 then 'attivo'
            when v.s < 0.9 then 'sospeso' else 'disdetto' end as stato,
          case when v.p < 0.7 then 'base' when v.p < 0.95 then 'pro' else 'enterprise' end as piano
        from (select c.*, ${casoSql('stato', 'c.n::text')} as s,
                ${casoSql('piano', 'c.n::text')} as p
              from crm_volume_nome c) v
      ) b
    ) a;

    -- Persone: la 0 è l'amministratore; l'ultima, in un'azienda su sette circa, è un consulente.
    create temporary table crm_volume_persona on commit drop as
    select p.n, p.i, p.chiave, p.consulente, null::uuid as utente_id
    from (
      select a.n, g.i, 'v' || a.n || '-' || g.i as chiave, false as consulente
      from crm_volume a
        cross join lateral generate_series(0, ${traSql('persone', 'a.n::text', 0, 14)}) as g(i)
      union all
      select a.n, ${traSql('persone', 'a.n::text', 0, 14)} + 1,
        'v-consulente-' || ${traSql('consulente', 'a.n::text', 1, 50)}, true
      from crm_volume a where ${casoSql('ha-consulente', 'a.n::text')} < 0.15
    ) p;

    insert into utente (email, nome, cognome, email_verificata, stato, giro_iniziale_il, creato_il)
    select '${SEGNAPOSTI_CRM.nome.toLowerCase()}-' || p.chiave || '@${DOMINIO_CRM}',
      '${SEGNAPOSTI_CRM.nome}', '${SEGNAPOSTI_CRM.cognome} ' || p.chiave, true, 'attivo',
      case when bool_or(p.i = 0 and ${giroFinitoSql('p.n')}) then min(a.iscritta) end,
      min(a.iscritta)
    from crm_volume_persona p join crm_volume a on a.n = p.n
    group by p.chiave;
    update crm_volume_persona p set utente_id = u.id from utente u
    where u.email = ('${SEGNAPOSTI_CRM.nome.toLowerCase()}-' || p.chiave || '@${DOMINIO_CRM}')::citext;

    insert into tenant (id, ragione_sociale, piva, codice_fiscale, tipologia_attivita, piano,
      stato, creato_il)
    select id, nome, piva, '${SEGNAPOSTI_CRM.codiceFiscale}', 'Ristorazione', piano,
      stato::stato_tenant, iscritta
    from crm_volume;

    insert into sede (tenant_id, nome, indirizzo, comune, provincia, telefono, creato_il)
    select a.id, 'Sede di prova ' || g.i, '${SEGNAPOSTI_CRM.indirizzo}',
      ${elencoSql(COMUNI_FINTI)}[${traSql('comune', "a.n || '-' || g.i", 1, COMUNI_FINTI.length)}],
      'XX', '${SEGNAPOSTI_CRM.telefonoSede}', a.iscritta
    from crm_volume a cross join lateral generate_series(1,
      case when ${casoSql('una-sede', 'a.n::text')} < 0.7 then 1
        else ${traSql('sedi', 'a.n::text', 2, 5)} end) as g(i);

    insert into membership (utente_id, tenant_id, ruolo, stato, tutte_le_sedi, valido_dal, creato_il)
    select p.utente_id, a.id,
      (case when p.consulente then 'consulente' when p.i = 0 then 'admin'
        else 'dipendente' end)::ruolo_membership,
      'attivo', true, a.iscritta, a.iscritta
    from crm_volume_persona p join crm_volume a on a.n = p.n;

    insert into invito (tenant_id, email, ruolo, tutte_le_sedi, token_hash, scade_il, invitato_da,
      accettato_il, accettato_da, creato_il)
    select a.id, '${SEGNAPOSTI_CRM.nome.toLowerCase()}-invito-v' || a.n || '@${DOMINIO_CRM}',
      'dipendente', true, encode(sha256(gen_random_uuid()::text::bytea), 'hex'),
      ${istante('a.eta - 1', '0.4')} + interval '7 days', p.utente_id,
      ${istante('a.eta - 1', '0.6')}, p.utente_id, ${istante('a.eta - 1', '0.4')}
    from crm_volume a join crm_volume_persona p on p.n = a.n and p.i = 0
    where ${casoSql('invito', 'a.n::text')} < 0.6
      and exists (select 1 from crm_volume_persona altra where altra.n = a.n and altra.i > 0);

    insert into file (tenant_id, funzionalita, chiave_storage, nome_originale, mime, dimensione,
      sha256, stato, caricato_da, caricato_il, creato_il)
    select a.id, 'documenti', 'demo-crm/' || gen_random_uuid(),
      '${SEGNAPOSTI_CRM.file}-' || g.i || '.pdf', 'application/pdf',
      ${traSql('dimensione', "a.n || '-' || g.i", 1, 50 * MIB)},
      encode(sha256((a.n || '-' || g.i)::bytea), 'hex'), 'caricato', p.utente_id, a.iscritta,
      a.iscritta
    from crm_volume a join crm_volume_persona p on p.n = a.n and p.i = 0
      cross join lateral generate_series(1, ${traSql('file', 'a.n::text', 1, 5)}) as g(i)
    where ${casoSql('ha-file', 'a.n::text')} < 0.3;`);

  const aziende = await sql<{ id: string }[]>`select id from crm_volume`;
  await scriviRegistro(
    sql,
    aziende.map((a) => a.id),
    () =>
      sql.unsafe(`
        analyze crm_volume;
        analyze crm_volume_persona;
        insert into crm_demo_audit (tenant_id, il, utente_id, azione, entita_tipo)
        select o.id,
          -- Oggi: tra mezzanotte e adesso. Prima: nelle prime 23 ore del giorno a Roma.
          case when o.giorni_fa = 0
            then (${oggi}::timestamp at time zone 'Europe/Rome')
              + (${adesso} - (${oggi}::timestamp at time zone 'Europe/Rome')) * o.quota
            else ((${oggi} - o.giorni_fa)::timestamp at time zone 'Europe/Rome')
              + interval '23 hours' * o.quota end,
          p.utente_id,
          ${elencoSql(TIPI_VOLUME.map((x) => x.azione))}[o.tipo],
          ${elencoSql(TIPI_VOLUME.map((x) => x.entitaTipo))}[o.tipo]
        from (
          select a.id, a.n,
            a.ferma + floor(${casoSql('giorno', "a.n || '-' || g.i")} * a.ampiezza)::int as giorni_fa,
            ${casoSql('ora', "a.n || '-' || g.i")} as quota,
            ${traSql('tipo', "a.n || '-' || g.i", 1, TIPI_VOLUME.length)} as tipo,
            floor(${casoSql('persona', "a.n || '-' || g.i")} * c.persone)::int as persona
          from crm_volume a
            join (select n, count(*) as persone from crm_volume_persona group by n) c on c.n = a.n
            cross join lateral generate_series(1, a.operazioni) as g(i)
        ) o join crm_volume_persona p on p.n = o.n and p.i = o.persona;

        insert into crm_demo_accessi (il, utente_id, azione)
        select ${istante('a.eta', '0.5')}, p.utente_id, 'registrazione'
        from crm_volume a join crm_volume_persona p on p.n = a.n and p.i = 0
        where not a.vuota
        union all
        select ${istante(`least(a.eta, ${traSql('accesso', "a.n || '-' || g.i", 0, 60)})`, '(g.i + 1) / 13.0')},
          p.utente_id, 'login'
        from crm_volume a join crm_volume_persona p on p.n = a.n and p.i = 0
          cross join lateral generate_series(1, ${traSql('accessi', 'a.n::text', 0, 10)}) as g(i)
        where not a.vuota;`),
  );
}

// ── Scrittura nel database ───────────────────────────────────────────────────────────────────

/** Inserisce a blocchi: PostgreSQL accetta al massimo 65.534 parametri per istruzione. */
async function inserisci(
  sql: Sql,
  tabella: string,
  righe: Record<string, string | number | boolean | Date | null>[],
): Promise<void> {
  const prima = righe[0];
  if (!prima) return;
  const colonne = Object.keys(prima);
  const perBlocco = Math.floor(60_000 / colonne.length);
  for (let i = 0; i < righe.length; i += perBlocco) {
    await sql`insert into ${sql(tabella)} ${sql(righe.slice(i, i + perBlocco), colonne)}`;
  }
}

function emailDi(chiave: string): string {
  return `${SEGNAPOSTI_CRM.nome.toLowerCase()}-${chiave}@${DOMINIO_CRM}`;
}

/**
 * Il caricamento con i trigger sospesi è ammesso solo sul database locale della demo, con il suo
 * superutente (docs/12-crm.md §7.6, condizioni 2 e 3).
 */
async function soloDemoLocale(sql: Sql): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('I dati demo del CRM non si caricano con NODE_ENV=production');
  }
  const [r] = await sql<{ indirizzo: string | null; superutente: string }[]>`
    select host(inet_server_addr()) as indirizzo, current_setting('is_superuser') as superutente`;
  const locale = !r?.indirizzo || r.indirizzo === '127.0.0.1' || r.indirizzo === '::1';
  if (!locale) throw new Error('I dati demo del CRM si caricano solo su un database locale');
  if (r?.superutente !== 'on') {
    throw new Error('I dati demo del CRM richiedono il superutente locale della demo');
  }
}

interface Scritti {
  /** Id dell'azienda per ragione sociale. */
  aziende: Map<string, string>;
  operazioni: number;
  accessi: number;
}

async function scrivi(sql: Sql, t: Tempo, elenco: Profilo[]): Promise<Scritti> {
  const giorniFa = (n: number, indice = 0, totale = 1) => t.nelGiorno(-n, indice, totale);
  const utenti = new Map<string, string>();
  const righeUtente: Record<string, string | boolean | Date | null>[] = [];
  const righeTenant: Record<string, string | Date | null>[] = [];
  const righeSede: Record<string, string | Date | null>[] = [];
  const righeMembership: Record<string, string | boolean | Date>[] = [];
  const righeInvito: Record<string, string | boolean | Date | null>[] = [];
  const righeFile: Record<string, string | number | Date>[] = [];
  const righeAudit: Record<string, string | Date>[] = [];
  const righeAccessi: Record<string, string | Date>[] = [];
  const aziende = new Map<string, string>();

  for (const p of elenco) {
    const tenantId = randomUUID();
    const iscritta = giorniFa(p.iscrittaGiorniFa, 0, 4);
    aziende.set(p.ragioneSociale, tenantId);
    righeTenant.push({
      id: tenantId,
      ragione_sociale: p.ragioneSociale,
      piva: p.piva,
      codice_fiscale: SEGNAPOSTI_CRM.codiceFiscale,
      tipologia_attivita: 'Ristorazione',
      piano: p.piano,
      stato: p.stato,
      creato_il: iscritta,
    });
    for (const s of p.sedi) {
      righeSede.push({
        id: randomUUID(),
        tenant_id: tenantId,
        nome: s.nome,
        indirizzo: SEGNAPOSTI_CRM.indirizzo,
        comune: s.comune,
        provincia: 'XX',
        telefono: SEGNAPOSTI_CRM.telefonoSede,
        archiviata_il: s.archiviata ? giorniFa(Math.min(30, p.iscrittaGiorniFa)) : null,
        creato_il: iscritta,
      });
    }
    let admin = '';
    for (const persona of p.persone) {
      let utenteId = utenti.get(persona.chiave);
      if (!utenteId) {
        utenteId = randomUUID();
        utenti.set(persona.chiave, utenteId);
        righeUtente.push({
          id: utenteId,
          email: emailDi(persona.chiave),
          nome: SEGNAPOSTI_CRM.nome,
          cognome: `${SEGNAPOSTI_CRM.cognome} ${persona.chiave}`,
          email_verificata: true,
          stato: persona.utente ?? 'attivo',
          // Il giro si finisce il giorno dell'iscrizione: stesso istante di `creato_il`, così
          // `ripristinaGiroCrm` lo sa rimettere.
          giro_iniziale_il: persona.giroGiorniFa === undefined ? null : iscritta,
          creato_il: iscritta,
        });
      }
      if (persona.ruolo === 'admin' && !admin) admin = utenteId;
      righeMembership.push({
        utente_id: utenteId,
        tenant_id: tenantId,
        ruolo: persona.ruolo,
        stato: persona.membership ?? 'attivo',
        tutte_le_sedi: true,
        valido_dal: iscritta,
        creato_il: iscritta,
      });
    }
    const invito = (accettatoIl: Date | null, creatoIl: Date) => {
      righeInvito.push({
        tenant_id: tenantId,
        email: `${SEGNAPOSTI_CRM.nome.toLowerCase()}-invito-${randomUUID().slice(0, 8)}@${DOMINIO_CRM}`,
        ruolo: 'dipendente',
        tutte_le_sedi: true,
        token_hash: createHash('sha256').update(randomUUID()).digest('hex'),
        scade_il: new Date(creatoIl.getTime() + 7 * GIORNO_MS),
        invitato_da: admin,
        accettato_il: accettatoIl,
        accettato_da: accettatoIl ? admin : null,
        creato_il: creatoIl,
      });
    };
    for (const n of p.invitiAccettati) invito(giorniFa(n, 2, 4), giorniFa(n, 1, 4));
    for (let i = 0; i < (p.invitiInAttesa ?? 0); i++) invito(null, giorniFa(1));
    p.file.forEach((dimensione, i) => {
      const chiave = randomUUID();
      righeFile.push({
        tenant_id: tenantId,
        funzionalita: 'documenti',
        chiave_storage: `demo-crm/${chiave}`,
        nome_originale: `${SEGNAPOSTI_CRM.file}-${String(i + 1)}.pdf`,
        mime: 'application/pdf',
        dimensione: Math.floor(dimensione),
        sha256: createHash('sha256').update(chiave).digest('hex'),
        stato: 'caricato',
        caricato_da: admin,
        caricato_il: iscritta,
        creato_il: iscritta,
      });
    });
    for (const o of p.operazioni) {
      righeAudit.push({
        tenant_id: tenantId,
        il: o.il,
        utente_id: utenti.get(o.persona) ?? '',
        azione: o.azione,
        entita_tipo: o.entitaTipo,
      });
    }
    for (const a of p.accessi) {
      righeAccessi.push({ il: a.il, utente_id: utenti.get(a.persona) ?? '', azione: a.azione });
    }
  }

  await inserisci(sql, 'utente', righeUtente);
  await inserisci(sql, 'tenant', righeTenant);
  await inserisci(sql, 'sede', righeSede);
  await inserisci(sql, 'membership', righeMembership);
  await inserisci(sql, 'invito', righeInvito);
  await inserisci(sql, 'file', righeFile);
  await scriviRegistro(sql, [...aziende.values()], async () => {
    await inserisci(sql, 'crm_demo_audit', righeAudit);
    await inserisci(sql, 'crm_demo_accessi', righeAccessi);
  });
  return { aziende, operazioni: righeAudit.length, accessi: righeAccessi.length };
}

/**
 * Righe di `audit_log` e `audit_accessi` con la data nel passato (docs/12-crm.md §7.6). I trigger
 * sono sospesi solo dentro la transazione in corso; progressivo, `hash_prec` e `hash` si calcolano
 * in ordine con `audit_hash()` e `audit_accessi_hash()`, le stesse funzioni dei trigger, e le
 * teste delle catene si aggiornano. Poi i trigger tornano attivi e le catene vengono riverificate.
 * `riempi` scrive le righe nelle tabelle di appoggio `crm_demo_audit` e `crm_demo_accessi`.
 */
async function scriviRegistro(
  sql: Sql,
  tenantIds: string[],
  riempi: () => PromiseLike<unknown>,
): Promise<void> {
  // Tabelle di appoggio della transazione: profili e aziende generate le usano una dopo l'altra.
  await sql`create temporary table if not exists crm_demo_audit (
    n bigserial primary key, tenant_id uuid not null, il timestamptz not null,
    utente_id uuid not null, azione text not null, entita_tipo text not null) on commit drop`;
  await sql`create temporary table if not exists crm_demo_accessi (
    n bigserial primary key, il timestamptz not null, utente_id uuid not null,
    azione text not null) on commit drop`;
  await sql`truncate crm_demo_audit, crm_demo_accessi`;
  await riempi();

  await sql`set local session_replication_role = replica`;
  await sql.unsafe(`
    do $$
    declare
      s record;
      r public.audit_log%rowtype;
      v_tenant uuid := null;
      v_progressivo bigint := 0;
      v_hash text := null;
    begin
      for s in select * from crm_demo_audit order by tenant_id, il, n loop
        if v_tenant is distinct from s.tenant_id then
          if v_tenant is not null then
            insert into public.audit_catena (tenant_id, progressivo, hash)
              values (v_tenant, v_progressivo, v_hash)
              on conflict (tenant_id)
              do update set progressivo = excluded.progressivo, hash = excluded.hash;
          end if;
          perform pg_advisory_xact_lock(hashtextextended('audit_log:' || s.tenant_id::text, 0));
          v_progressivo := 0;
          v_hash := null;
          select c.progressivo, c.hash into v_progressivo, v_hash
            from public.audit_catena c where c.tenant_id = s.tenant_id;
          v_progressivo := coalesce(v_progressivo, 0);
          v_tenant := s.tenant_id;
        end if;
        r := null;
        r.id := nextval(pg_get_serial_sequence('public.audit_log', 'id'));
        r.tenant_id := s.tenant_id;
        r.progressivo := v_progressivo + 1;
        r.il := s.il;
        r.utente_id := s.utente_id;
        r.attore := 'utente';
        r.azione := s.azione;
        r.entita_tipo := s.entita_tipo;
        r.entita_id := '${SEGNAPOSTI_CRM.entitaId}';
        r.prima := '{"valore": "${SEGNAPOSTI_CRM.prima}"}';
        r.dopo := '{"valore": "${SEGNAPOSTI_CRM.dopo}"}';
        r.motivo := '${SEGNAPOSTI_CRM.motivo}';
        r.ip := '${SEGNAPOSTI_CRM.ip}';
        r.user_agent := '${SEGNAPOSTI_CRM.userAgent}';
        r.hash_prec := v_hash;
        r.hash := public.audit_hash(r);
        insert into public.audit_log values (r.*);
        v_progressivo := r.progressivo;
        v_hash := r.hash;
      end loop;
      if v_tenant is not null then
        insert into public.audit_catena (tenant_id, progressivo, hash)
          values (v_tenant, v_progressivo, v_hash)
          on conflict (tenant_id)
          do update set progressivo = excluded.progressivo, hash = excluded.hash;
      end if;
    end $$`);
  await sql.unsafe(`
    do $$
    declare
      s record;
      r public.audit_accessi%rowtype;
      v_progressivo bigint := 0;
      v_hash text := null;
      v_righe bigint := 0;
    begin
      perform pg_advisory_xact_lock(hashtextextended('audit_accessi', 0));
      select t.progressivo, t.hash into v_progressivo, v_hash from public.audit_accessi_testa t;
      v_progressivo := coalesce(v_progressivo, 0);
      for s in select * from crm_demo_accessi order by il, n loop
        r := null;
        r.id := nextval(pg_get_serial_sequence('public.audit_accessi', 'id'));
        r.progressivo := v_progressivo + 1;
        r.il := s.il;
        r.utente_id := s.utente_id;
        r.azione := s.azione;
        r.ip := '${SEGNAPOSTI_CRM.ip}';
        r.user_agent := '${SEGNAPOSTI_CRM.userAgent}';
        r.hash_prec := v_hash;
        r.hash := public.audit_accessi_hash(r);
        insert into public.audit_accessi values (r.*);
        v_progressivo := r.progressivo;
        v_hash := r.hash;
        v_righe := v_righe + 1;
      end loop;
      if v_righe > 0 then
        insert into public.audit_accessi_testa (unica, progressivo, hash)
          values (true, v_progressivo, v_hash)
          on conflict (unica)
          do update set progressivo = excluded.progressivo, hash = excluded.hash;
      end if;
    end $$`);
  await sql`set local session_replication_role = origin`;

  // Con i trigger sospesi non valgono nemmeno le chiavi esterne: nessuna riga deve restare orfana.
  const [orfane] = await sql<{ n: number }[]>`
    select (select count(*) from audit_log a
              where a.tenant_id in ${sql(tenantIds)}
                and (not exists (select 1 from utente u where u.id = a.utente_id)
                  or not exists (select 1 from tenant t where t.id = a.tenant_id)))::int
         + (select count(*) from audit_accessi a
              where a.utente_id is not null
                and not exists (select 1 from utente u where u.id = a.utente_id))::int as n`;
  if (orfane?.n) throw new Error(`Dati demo del CRM: ${String(orfane.n)} righe di registro orfane`);

  // Stessa verifica di `verificaCatenaAudit`: hash ricalcolato, anelli consecutivi, testa uguale.
  const rotte = await sql<{ tenant_id: string; progressivo: string }[]>`
    select v.tenant_id, v.progressivo::text
    from (
      select a.tenant_id, a.progressivo, a.hash, a.hash_prec, audit_hash(a) as ricalcolato,
             lag(a.progressivo) over w as progressivo_prec, lag(a.hash) over w as hash_atteso,
             lead(a.progressivo) over w as progressivo_succ
      from audit_log a where a.tenant_id in ${sql(tenantIds)}
      window w as (partition by a.tenant_id order by a.progressivo)
    ) v
    left join audit_catena c on c.tenant_id = v.tenant_id
    where v.hash <> v.ricalcolato
       or v.progressivo <> coalesce(v.progressivo_prec, 0) + 1
       or v.hash_prec is distinct from v.hash_atteso
       or (v.progressivo_succ is null
           and (c.progressivo is distinct from v.progressivo or c.hash is distinct from v.hash))
    limit 1`;
  if (rotte[0]) {
    throw new Error(
      `Dati demo del CRM: catena del registro rotta (azienda ${rotte[0].tenant_id}, riga ${rotte[0].progressivo})`,
    );
  }
  const [accessi] = await sql<{ motivo: string | null }[]>`
    select motivo from audit_accessi_verifica()`;
  if (accessi?.motivo) {
    throw new Error(`Dati demo del CRM: catena degli accessi rotta (${accessi.motivo})`);
  }
}

function volumeRichiesto(env: NodeJS.ProcessEnv = process.env): number {
  const grezzo = env[VARIABILE_VOLUME]?.trim();
  if (!grezzo) return 0;
  const n = Number(grezzo);
  if (!Number.isInteger(n) || n < 1 || n > 5000) {
    throw new Error(`${VARIABILE_VOLUME}=${grezzo} non valido: usa un numero intero da 1 a 5000.`);
  }
  return n;
}

/**
 * Aziende di esempio del CRM. Chiamata dal blocco della corsia B, una sola volta per database
 * (il caricamento dei dati demo è protetto a monte). Con `HACCP_CRM_VOLUME=2000` aggiunge le
 * aziende generate per la prova di velocità.
 *
 * Sospende i trigger dell'audit: si rifiuta se chi chiama non dichiara che il database l'ha
 * avviato la demo. L'indirizzo locale non basta, su un server lo è anche il database vero (S-72).
 */
export async function seminaCrm(ctx: ContestoDemo): Promise<void> {
  if (ctx.databaseDellaDemo !== true) {
    throw new Error(
      'Le aziende di esempio del CRM si caricano solo sul database avviato dalla demo',
    );
  }
  await soloDemoLocale(ctx.sql);
  const t = new Tempo(ctx.adesso);
  const volume = volumeRichiesto();
  await ctx.sql.begin(async (tx) => {
    const [gia] = await tx`select 1 from tenant where ragione_sociale = ${AZIENDE_CRM.tuttobene}`;
    if (gia) return;
    await scrivi(tx, t, profili(t));
    if (volume > 0) await seminaVolume(tx, t, volume);
  });
}

/**
 * Le prove end-to-end segnano il giro guidato come già visto per tutti gli utenti
 * (`e2e/server.ts`): questa funzione rimette com'erano gli utenti delle aziende del CRM, cioè
 * il giorno dell'iscrizione per chi l'ha finito e vuoto per gli altri. Va richiamata dopo
 * quell'aggiornamento (in alternativa basta che l'aggiornamento escluda gli utenti
 * `@crm.example`).
 */
export async function ripristinaGiroCrm(sql: Sql): Promise<void> {
  const t = new Tempo(new Date());
  const finito = new Map<string, boolean>();
  for (const p of profili(t)) {
    for (const persona of p.persone) {
      const email = emailDi(persona.chiave);
      finito.set(email, (finito.get(email) ?? false) || persona.giroGiorniFa !== undefined);
    }
  }
  await sql`
    update utente u set giro_iniziale_il = case when v.finito then u.creato_il else null end
    from unnest(${sql.array([...finito.keys()])}::text[],
                ${sql.array([...finito.values()])}::boolean[]) as v(email, finito)
    where u.email = v.email`;
  // Aziende generate: l'amministratore è `v<numero>-0`, tutti gli altri non hanno fatto il giro.
  const email = `^${SEGNAPOSTI_CRM.nome.toLowerCase()}-v([0-9]+)-0@`;
  await sql.unsafe(`
    update utente set giro_iniziale_il = case
      when ${giroFinitoSql(`substring(email::text from '${email}')::int`)} then creato_il end
    where email::text ~ '^${SEGNAPOSTI_CRM.nome.toLowerCase()}-v(-consulente)?-?[0-9]+(-[0-9]+)?@'`);
}

// ── Dati commerciali dello schema `crm` ──────────────────────────────────────────────────────

/** Etichetta data a tutti i profili: le prove dell'elenco filtrano su questa. */
export const ETICHETTA_COLLAUDO = 'Collaudo (esempio)';

/**
 * Dati nostri sulle aziende di esempio: fine prova, stato commerciale, referenti, note,
 * promemoria, etichette. Va chiamata **dopo** la creazione dell'operatore di prova (autore di
 * note e promemoria), con la connessione di amministratore della demo. Non scrive nel registro
 * del CRM, che accetta righe solo dal servizio. Non fa niente se i dati ci sono già.
 */
export async function seminaCrmCommerciale(
  sql: Sql,
  operatoreId: string,
  adesso: Date = new Date(),
): Promise<void> {
  await soloDemoLocale(sql);
  const t = new Tempo(adesso);
  const nomi = Object.values(AZIENDE_CRM);
  const righe = await sql<{ id: string; ragione_sociale: string }[]>`
    select id, ragione_sociale from tenant where ragione_sociale in ${sql(nomi)}`;
  const id = new Map(righe.map((r) => [r.ragione_sociale, r.id]));
  const di = (nome: string): string => {
    const trovato = id.get(nome);
    if (!trovato) throw new Error(`Azienda di esempio non trovata: ${nome}`);
    return trovato;
  };
  const [gia] = await sql`
    select 1 from crm.azienda_scheda where azienda_id = ${di(AZIENDE_CRM.scadePresto)}`;
  if (gia) return;

  // Fine prova (data a Roma) e stato commerciale. La «mai entrata» resta senza data.
  const schede: [string, string, number | null][] = [
    [AZIENDE_CRM.tuttobene, 'cliente', null],
    [AZIENDE_CRM.appenaArrivato, 'nuovo', 28],
    [AZIENDE_CRM.scadePresto, 'in_trattativa', 3],
    [AZIENDE_CRM.scadeOggi, 'contattato', 0],
    [AZIENDE_CRM.provaScaduta, 'da_richiamare', -2],
    [AZIENDE_CRM.sparita, 'da_richiamare', null],
    [AZIENDE_CRM.chiusa, 'perso', null],
  ];
  await inserisci(
    sql,
    'crm.azienda_scheda',
    schede.map(([nome, stato, fine]) => ({
      azienda_id: di(nome),
      stato_commerciale: stato,
      fine_prova: fine === null ? null : t.giorno(fine),
      aggiornato_da: operatoreId,
    })),
  );
  // Aziende generate in prova: metà scade entro 7 giorni, metà più avanti.
  await sql`
    insert into crm.azienda_scheda (azienda_id, fine_prova, aggiornato_da)
    select v.id, ${dataDemo(adesso)}::date + case when v.n % 2 = 0 then v.n % 8 else 8 + v.n % 30 end,
           ${operatoreId}
    from (select id, substring(ragione_sociale from ' (\\d{4}) \\(esempio\\)$')::int as n
          from tenant where stato = 'prova') v
    where v.n is not null
    on conflict (azienda_id) do nothing`;

  await inserisci(sql, 'crm.referente', [
    {
      azienda_id: di(AZIENDE_CRM.tuttobene),
      nome: 'Referente Diprova (esempio)',
      ruolo: 'Titolare',
      telefono: '000 0000001',
      email: `referente-tuttobene@${DOMINIO_CRM}`,
      principale: true,
      creato_da: operatoreId,
    },
    {
      azienda_id: di(AZIENDE_CRM.treSedi),
      nome: 'Referente Principale (esempio)',
      ruolo: 'Responsabile qualità',
      telefono: '000 0000002',
      email: `referente-tresedi@${DOMINIO_CRM}`,
      principale: true,
      creato_da: operatoreId,
    },
    {
      azienda_id: di(AZIENDE_CRM.treSedi),
      nome: 'Secondo Referente (esempio)',
      ruolo: 'Amministrazione',
      telefono: '000 0000003',
      email: null,
      principale: false,
      creato_da: operatoreId,
    },
    {
      azienda_id: di(AZIENDE_CRM.ancora),
      nome: 'Zoë D\'Esempio — "la titolare"',
      ruolo: 'Titolare',
      telefono: '000 0000004',
      email: `referente-ancora@${DOMINIO_CRM}`,
      principale: true,
      creato_da: operatoreId,
    },
  ]);

  await inserisci(sql, 'crm.nota', [
    {
      azienda_id: di(AZIENDE_CRM.sparita),
      tipo: 'telefonata',
      testo: 'Chiamata di prova: non ha risposto.\nRiprovare giovedì, è più libero dopo le 15.',
      autore_id: operatoreId,
      creato_il: t.nelGiorno(-12),
    },
    {
      azienda_id: di(AZIENDE_CRM.sparita),
      tipo: 'email',
      testo: "Mandata un'email di esempio con la guida «Primi passi»: perché non c'è più attività?",
      autore_id: operatoreId,
      creato_il: t.nelGiorno(-5),
    },
    {
      azienda_id: di(AZIENDE_CRM.tuttobene),
      tipo: 'demo',
      testo: 'Demo di esempio fatta con il titolare: tutto chiaro, nessuna richiesta.',
      autore_id: operatoreId,
      creato_il: t.nelGiorno(-190),
    },
  ]);
  const [esito] = await sql<{ id: string }[]>`
    insert into crm.nota (azienda_id, tipo, testo, autore_id, creato_il)
    values (${di(AZIENDE_CRM.tuttobene)}, 'telefonata',
      'Sentito il titolare (esempio): confermano il piano Pro.', ${operatoreId}, ${t.nelGiorno(-3)})
    returning id`;

  await inserisci(sql, 'crm.promemoria', [
    {
      azienda_id: di(AZIENDE_CRM.sparita),
      titolo: 'Richiamare: fermi da tre settimane (esempio)',
      scadenza: t.giorno(0),
      assegnatario_id: operatoreId,
      creato_da: operatoreId,
      stato: 'aperto',
      completato_il: null,
      completato_da: null,
      nota_esito_id: null,
    },
    {
      azienda_id: di(AZIENDE_CRM.provaScaduta),
      titolo: 'Prova scaduta: attivare o chiudere (esempio)',
      scadenza: t.giorno(-1),
      assegnatario_id: operatoreId,
      creato_da: operatoreId,
      stato: 'aperto',
      completato_il: null,
      completato_da: null,
      nota_esito_id: null,
    },
    {
      azienda_id: di(AZIENDE_CRM.scadePresto),
      titolo: 'Sentire prima della fine della prova (esempio)',
      scadenza: t.giorno(2),
      assegnatario_id: operatoreId,
      creato_da: operatoreId,
      stato: 'aperto',
      completato_il: null,
      completato_da: null,
      nota_esito_id: null,
    },
    {
      azienda_id: di(AZIENDE_CRM.tuttobene),
      titolo: 'Conferma del piano (esempio)',
      scadenza: t.giorno(-3),
      assegnatario_id: operatoreId,
      creato_da: operatoreId,
      stato: 'completato',
      completato_il: t.nelGiorno(-3),
      completato_da: operatoreId,
      nota_esito_id: esito?.id ?? null,
    },
  ]);

  // I colori sono nomi del tema (`Tono` di packages/ui).
  const etichette = await sql<{ id: string; nome: string }[]>`
    insert into crm.etichetta ${sql([
      { nome: ETICHETTA_COLLAUDO, colore: 'neutro' },
      { nome: 'Catena (esempio)', colore: 'info' },
      { nome: "Da formare — «l'avvio»", colore: 'attenzione' },
    ])} returning id, nome`;
  const etichetta = new Map(etichette.map((e) => [e.nome, e.id]));
  await inserisci(sql, 'crm.azienda_etichetta', [
    ...nomi.map((nome) => ({
      azienda_id: di(nome),
      etichetta_id: etichetta.get(ETICHETTA_COLLAUDO) ?? '',
    })),
    { azienda_id: di(AZIENDE_CRM.treSedi), etichetta_id: etichetta.get('Catena (esempio)') ?? '' },
    {
      azienda_id: di(AZIENDE_CRM.appenaArrivato),
      etichetta_id: etichetta.get("Da formare — «l'avvio»") ?? '',
    },
  ]);
}
