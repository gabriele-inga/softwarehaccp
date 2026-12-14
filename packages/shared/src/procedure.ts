/**
 * Catalogo delle procedure operative (F-231).
 *
 * Fonte dell'elenco: "Linee guida complete HACCP in Italia" (Word), §22 "Le procedure operative da
 * avere" (26 voci); i punti da descrivere di ogni procedura riprendono le sezioni tematiche dello
 * stesso documento (§5 prerequisiti, §6 locali e attrezzature, §7 temperature, §8 ricevimento,
 * §9 fornitori, §10 rintracciabilità, §11 allergeni, §12 contaminazione crociata, §13 infestanti,
 * §14 rifiuti, §15 acqua, §17 formazione, §18 registrazioni, §19 non conformità, §20 verifica).
 * Il §22 elenca solo i titoli: il resto è **struttura** (cosa descrivere), non contenuto normativo.
 *
 * ESEMPIO – testo strutturale da adattare: nessun modello contiene limiti, temperature, tempi,
 * frequenze o dosaggi. Dove servono c'è il segnaposto `[da definire dal consulente HACCP]`.
 * Le tipologie di attività sono un **filtro di partenza** (etichette modificabili sulla procedura
 * adottata), non un'affermazione su cosa sia obbligatorio per una tipologia. La procedura adottata
 * da un'azienda è una copia modificabile, con versioni e approvazione con firma (F-058).
 *
 * Su questo catalogo si appoggiano il manuale per tipologia di attività (F-210) e i pacchetti per
 * tipologia (F-104): vedi `docs/progress/2026-12-11-F-231.md`.
 */
import { z } from 'zod';

/** Versione del catalogo: cambia quando cambiano i testi dei modelli (si salva sull'adozione). */
export const VERSIONE_CATALOGO_PROCEDURE = '2026-12-11';
export const FONTE_CATALOGO_PROCEDURE = 'Linee guida complete HACCP in Italia (Word), §22';

/** Etichette di tipologia di attività (filtro, non normativa). */
export const TIPOLOGIE_ATTIVITA = [
  'ristorante',
  'bar',
  'gastronomia',
  'laboratorio',
  'negozio',
  'produzione',
] as const;
export type TipologiaAttivita = (typeof TIPOLOGIE_ATTIVITA)[number];

/** Sezioni di ogni procedura, in quest'ordine. */
export const SEZIONI_PROCEDURA = [
  'scopo',
  'campo_applicazione',
  'responsabilita',
  'modalita_operative',
  'monitoraggio',
  'azioni_correttive',
  'verifica',
  'documenti_collegati',
] as const;
export type SezioneProcedura = (typeof SEZIONI_PROCEDURA)[number];

/** Titoli delle sezioni per i PDF (F-252; gli stessi dell'interfaccia). */
export const TITOLI_SEZIONI_PROCEDURA: Record<SezioneProcedura, string> = {
  scopo: 'Scopo',
  campo_applicazione: 'Campo di applicazione',
  responsabilita: 'Responsabilità',
  modalita_operative: 'Modalità operative',
  monitoraggio: 'Monitoraggio e registrazioni',
  azioni_correttive: 'Azioni correttive',
  verifica: 'Verifica',
  documenti_collegati: 'Documenti collegati',
};
export type SezioniProcedura = Record<SezioneProcedura, string>;

/** Segnaposto per ogni valore che decide il consulente (mai un numero nel modello). */
export const DA_DEFINIRE = '[da definire dal consulente HACCP]';

export interface ModelloProcedura {
  /** Codice stabile (salvato sulla procedura adottata). */
  codice: string;
  /** Posizione nell'elenco del §22. */
  numero: number;
  titolo: string;
  /** Sezioni del Word da cui vengono i punti da descrivere. */
  paragrafiWord: readonly string[];
  /** Tipologie a cui il modello è proposto (filtro di partenza, modificabile). */
  tipologie: readonly TipologiaAttivita[];
  /** Chiavi delle sezioni del piano HACCP collegate (`SEZIONI_PIANO_PARTENZA`). */
  sezioniPiano: readonly string[];
  /** Codici dei template di registro (`TEMPLATE_REGISTRO`) suggeriti per il monitoraggio. */
  templateRegistro: readonly string[];
  /** Testi strutturali di partenza delle sezioni. */
  sezioni: SezioniProcedura;
}

const TUTTE = TIPOLOGIE_ATTIVITA;
const CON_PREPARAZIONE: readonly TipologiaAttivita[] = [
  'ristorante',
  'bar',
  'gastronomia',
  'laboratorio',
  'produzione',
];
const CON_COTTURA: readonly TipologiaAttivita[] = [
  'ristorante',
  'gastronomia',
  'laboratorio',
  'produzione',
];
const CON_SOMMINISTRAZIONE: readonly TipologiaAttivita[] = ['ristorante', 'bar', 'gastronomia'];

interface Bozza {
  codice: string;
  titolo: string;
  paragrafiWord: readonly string[];
  tipologie: readonly TipologiaAttivita[];
  sezioniPiano: readonly string[];
  templateRegistro?: readonly string[];
  /** Completa "Descrivere come l'azienda gestisce …". */
  oggetto: string;
  /** Punti da descrivere nelle modalità operative (dal Word, solo argomenti). */
  punti: readonly string[];
  /** Completa "Descrivere cosa si fa quando …". */
  anomalia: string;
}

/** Testi di partenza: solo cosa descrivere; i valori restano `DA_DEFINIRE`. */
function sezioniDi(b: Bozza): SezioniProcedura {
  return {
    scopo: `Descrivere come l’azienda gestisce ${b.oggetto} e quali pericoli, individuati nell’analisi dei pericoli del piano, la procedura tiene sotto controllo.`,
    campo_applicazione:
      'Indicare sedi, locali, attrezzature, prodotti e fasi di lavoro a cui si applica la procedura.',
    responsabilita:
      'Indicare chi esegue le attività, chi le controlla e chi aggiorna la procedura (ruolo e nome).',
    modalita_operative: [
      'Per ogni punto descrivere chi fa cosa, quando e come:',
      ...b.punti.map((p) => `- ${p}`),
      '',
      `Limiti, frequenze, tempi, temperature e dosaggi: ${DA_DEFINIRE}.`,
    ].join('\n'),
    monitoraggio: `Indicare cosa si controlla, con quale frequenza ${DA_DEFINIRE}, chi controlla e su quale registro si annota (registri collegati alla procedura).`,
    azioni_correttive: `Descrivere cosa si fa quando ${b.anomalia}: rilevazione e registrazione, valutazione dei prodotti coinvolti ed eventuale isolamento, ricerca della causa, intervento, decisione sul prodotto, verifica del ripristino e registrazione della non conformità.`,
    verifica: `Indicare come e ogni quanto ${DA_DEFINIRE} si verifica che la procedura sia applicata ed efficace, e quando va aggiornata (cambi di locali, attrezzature, prodotti, processi, fornitori o personale).`,
    documenti_collegati:
      'Elencare moduli, registri, schede tecniche e istruzioni collegate alla procedura.',
  };
}

const BOZZE: readonly Bozza[] = [
  {
    codice: 'igiene-personale',
    titolo: 'Igiene personale',
    paragrafiWord: ['§5'],
    tipologie: TUTTE,
    sezioniPiano: ['prerequisiti'],
    oggetto: 'l’igiene del personale che manipola gli alimenti',
    punti: [
      'lavaggio delle mani (quando e come)',
      'abbigliamento da lavoro',
      'uso dei guanti, quando utilizzati',
      'capelli raccolti o coperti, quando necessario',
      'comportamento durante la manipolazione',
      'gestione di ferite e lesioni',
      'gestione di sintomi o malattie rilevanti per la sicurezza alimentare',
      'comportamenti non ammessi nelle aree di lavorazione',
    ],
    anomalia:
      'un addetto non segue le regole o presenta ferite o sintomi rilevanti per la sicurezza alimentare',
  },
  {
    codice: 'pulizia-sanificazione',
    titolo: 'Pulizia e sanificazione',
    paragrafiWord: ['§5'],
    tipologie: TUTTE,
    sezioniPiano: ['prerequisiti'],
    templateRegistro: ['pulizia', 'sanificazione'],
    oggetto: 'la pulizia e la sanificazione di locali, superfici e attrezzature',
    punti: [
      'cosa viene pulito',
      'con quale prodotto',
      'concentrazione o dosaggio, quando rilevante',
      'metodo',
      'frequenza',
      'responsabile',
      'eventuale risciacquo',
      'verifica dell’esecuzione',
    ],
    anomalia: 'una pulizia non è eseguita o non risulta efficace',
  },
  {
    codice: 'ricevimento-merci',
    titolo: 'Ricevimento merci',
    paragrafiWord: ['§8'],
    tipologie: TUTTE,
    sezioniPiano: ['prerequisiti', 'processo'],
    templateRegistro: ['ricevimento'],
    oggetto: 'il ricevimento delle materie prime e delle merci',
    punti: [
      'integrità degli imballaggi',
      'temperatura, secondo il prodotto',
      'scadenza o TMC',
      'lotto',
      'etichettatura',
      'condizioni igieniche del mezzo e della merce',
      'caratteristiche organolettiche, quando pertinenti',
      'documentazione di accompagnamento',
      'fornitore previsto e qualificato',
    ],
    anomalia:
      'la merce presenta un’anomalia (decisione documentata: accettazione condizionata, rifiuto, segregazione, restituzione…)',
  },
  {
    codice: 'qualifica-fornitori',
    titolo: 'Qualifica dei fornitori',
    paragrafiWord: ['§9'],
    tipologie: TUTTE,
    sezioniPiano: ['prerequisiti'],
    oggetto: 'la selezione e il controllo dei fornitori',
    punti: [
      'identificazione del fornitore',
      'autorizzazioni e documentazione pertinente',
      'tipologia di prodotti forniti',
      'condizioni di trasporto',
      'affidabilità nel tempo',
      'gestione delle non conformità del fornitore',
    ],
    anomalia: 'un fornitore non rispetta i criteri stabiliti o genera non conformità ripetute',
  },
  {
    codice: 'stoccaggio',
    titolo: 'Stoccaggio',
    paragrafiWord: ['§22', '§12'],
    tipologie: TUTTE,
    sezioniPiano: ['prerequisiti'],
    templateRegistro: ['scadenze'],
    oggetto: 'lo stoccaggio di materie prime, semilavorati e prodotti',
    punti: [
      'organizzazione di magazzino, frigoriferi e congelatori',
      'separazione dei prodotti (per esempio crudo e cotto, prodotti con allergeni)',
      'rotazione delle scorte (per esempio FIFO o FEFO)',
      'controllo delle scadenze',
      'protezione e identificazione dei prodotti aperti',
    ],
    anomalia: 'si trovano prodotti scaduti, non identificati o conservati in modo non corretto',
  },
  {
    codice: 'gestione-frigoriferi',
    titolo: 'Gestione dei frigoriferi',
    paragrafiWord: ['§7'],
    tipologie: TUTTE,
    sezioniPiano: ['prerequisiti', 'punti_critici'],
    templateRegistro: ['temperatura'],
    oggetto: 'i frigoriferi e la catena del freddo',
    punti: [
      'elenco dei frigoriferi e uso di ciascuno',
      'temperatura prevista, secondo la tipologia di alimento',
      'strumento utilizzato',
      'frequenza del controllo',
      'limite o criterio di accettazione',
      'responsabile del controllo',
      'registrazione',
    ],
    anomalia: 'la temperatura di un frigorifero è fuori dal limite previsto',
  },
  {
    codice: 'gestione-congelati',
    titolo: 'Gestione dei congelati',
    paragrafiWord: ['§7'],
    tipologie: TUTTE,
    sezioniPiano: ['prerequisiti', 'punti_critici'],
    templateRegistro: ['temperatura'],
    oggetto: 'i prodotti congelati o surgelati e i congelatori',
    punti: [
      'elenco dei congelatori e uso di ciascuno',
      'prodotti congelati in azienda: come si confezionano e si identificano',
      'temperatura prevista e strumento utilizzato',
      'frequenza del controllo',
      'limite o criterio di accettazione',
      'registrazione',
    ],
    anomalia: 'la temperatura di un congelatore è fuori dal limite previsto',
  },
  {
    codice: 'scongelamento',
    titolo: 'Scongelamento',
    paragrafiWord: ['§7'],
    tipologie: CON_PREPARAZIONE,
    sezioniPiano: ['processo'],
    oggetto: 'lo scongelamento dei prodotti',
    punti: [
      'prodotti che si scongelano',
      'metodo e luogo dello scongelamento',
      'durata e condizioni',
      'identificazione del prodotto in scongelamento e scongelato',
      'tempo di utilizzo dopo lo scongelamento',
    ],
    anomalia: 'lo scongelamento non avviene secondo la procedura',
  },
  {
    codice: 'preparazione',
    titolo: 'Preparazione',
    paragrafiWord: ['§12', '§22'],
    tipologie: CON_PREPARAZIONE,
    sezioniPiano: ['processo', 'pericoli'],
    oggetto: 'la preparazione degli alimenti',
    punti: [
      'organizzazione delle aree e dei tempi di lavoro',
      'separazione tra prodotti crudi e cotti',
      'utensili e contenitori',
      'lavaggio di frutta e verdura, quando previsto',
      'tempo massimo fuori dal freddo',
      'identificazione dei semilavorati',
    ],
    anomalia:
      'una preparazione non segue la procedura o un prodotto resta fuori dal freddo troppo a lungo',
  },
  {
    codice: 'cottura',
    titolo: 'Cottura',
    paragrafiWord: ['§7'],
    tipologie: CON_COTTURA,
    sezioniPiano: ['processo', 'punti_critici'],
    templateRegistro: ['cottura_raffreddamento'],
    oggetto: 'la cottura degli alimenti',
    punti: [
      'prodotti e processi di cottura',
      'parametro controllato (per esempio temperatura al cuore o tempo)',
      'strumento utilizzato',
      'frequenza del controllo',
      'limite o criterio di accettazione',
      'registrazione',
    ],
    anomalia: 'il parametro di cottura non raggiunge il limite previsto',
  },
  {
    codice: 'raffreddamento',
    titolo: 'Raffreddamento',
    paragrafiWord: ['§7'],
    tipologie: CON_COTTURA,
    sezioniPiano: ['processo', 'punti_critici'],
    templateRegistro: ['cottura_raffreddamento', 'abbattimento'],
    oggetto: 'il raffreddamento dei prodotti cotti',
    punti: [
      'prodotti da raffreddare',
      'metodo (per esempio abbattitore)',
      'tempi e temperature da raggiungere',
      'strumento utilizzato',
      'registrazione',
    ],
    anomalia: 'il raffreddamento non si completa entro quanto previsto',
  },
  {
    codice: 'conservazione',
    titolo: 'Conservazione',
    paragrafiWord: ['§7', '§22'],
    tipologie: TUTTE,
    sezioniPiano: ['prerequisiti', 'processo'],
    templateRegistro: ['scadenze', 'temperatura'],
    oggetto: 'la conservazione di preparazioni, semilavorati e prodotti finiti',
    punti: [
      'contenitori e protezione dei prodotti',
      'etichettatura interna (data di preparazione e durata)',
      'durata di conservazione per tipologia di prodotto',
      'condizioni e temperature di conservazione',
      'eliminazione dei prodotti non più utilizzabili',
    ],
    anomalia:
      'si trovano prodotti senza identificazione, oltre la durata prevista o mal conservati',
  },
  {
    codice: 'somministrazione',
    titolo: 'Somministrazione',
    paragrafiWord: ['§7'],
    tipologie: CON_SOMMINISTRAZIONE,
    sezioniPiano: ['processo'],
    oggetto: 'la somministrazione, l’esposizione e il mantenimento a caldo o a freddo',
    punti: [
      'mantenimento caldo',
      'esposizione dei prodotti',
      'trasporto, se presente',
      'tempi di esposizione e di mantenimento',
      'protezione dei prodotti esposti',
      'informazioni al consumatore (per esempio sugli allergeni)',
    ],
    anomalia: 'un prodotto esposto o mantenuto non rispetta le condizioni previste',
  },
  {
    codice: 'gestione-allergeni',
    titolo: 'Gestione degli allergeni',
    paragrafiWord: ['§11'],
    tipologie: TUTTE,
    sezioniPiano: ['pericoli', 'prerequisiti'],
    oggetto: 'gli allergeni presenti nelle materie prime e nelle preparazioni',
    punti: [
      'ingredienti utilizzati',
      'allergeni presenti',
      'eventuali prodotti sostitutivi',
      'contaminazioni crociate possibili',
      'procedure di pulizia',
      'comunicazione al consumatore',
    ],
    anomalia:
      'un allergene non è identificato, un ingrediente cambia o un cliente segnala un problema',
  },
  {
    codice: 'contaminazioni-crociate',
    titolo: 'Prevenzione delle contaminazioni crociate',
    paragrafiWord: ['§12'],
    tipologie: TUTTE,
    sezioniPiano: ['pericoli', 'prerequisiti'],
    oggetto: 'il rischio di trasferire contaminanti da un alimento all’altro',
    punti: [
      'separazione delle lavorazioni',
      'separazione temporale',
      'utensili dedicati',
      'contenitori dedicati',
      'pulizia tra una lavorazione e l’altra',
      'lavaggio delle mani',
      'organizzazione del frigorifero',
      'gestione degli allergeni',
    ],
    anomalia: 'si rileva un possibile contatto tra prodotti che devono restare separati',
  },
  {
    codice: 'controllo-infestanti',
    titolo: 'Controllo degli infestanti',
    paragrafiWord: ['§13'],
    tipologie: TUTTE,
    sezioniPiano: ['prerequisiti'],
    templateRegistro: ['infestanti'],
    oggetto: 'la prevenzione e il controllo degli infestanti',
    punti: [
      'prevenzione',
      'controllo periodico',
      'eventuale monitoraggio con trappole',
      'gestione delle anomalie',
      'interventi di disinfestazione o derattizzazione',
      'documentazione degli interventi (anche della ditta esterna)',
      'verifica dell’efficacia',
    ],
    anomalia: 'si rilevano tracce o attività di infestanti',
  },
  {
    codice: 'gestione-rifiuti',
    titolo: 'Gestione dei rifiuti',
    paragrafiWord: ['§14'],
    tipologie: TUTTE,
    sezioniPiano: ['prerequisiti'],
    oggetto: 'i rifiuti prodotti dall’attività',
    punti: [
      'raccolta',
      'contenitori',
      'frequenza di svuotamento',
      'pulizia dei contenitori',
      'deposito temporaneo',
      'prevenzione dell’accesso di infestanti',
      'separazione dalle aree di lavorazione',
    ],
    anomalia: 'i rifiuti si accumulano o i contenitori non sono gestiti come previsto',
  },
  {
    codice: 'gestione-acqua',
    titolo: 'Gestione dell’acqua',
    paragrafiWord: ['§15'],
    tipologie: TUTTE,
    sezioniPiano: ['prerequisiti'],
    templateRegistro: ['acqua'],
    oggetto: 'la qualità e l’uso dell’acqua a contatto con alimenti, superfici o attrezzature',
    punti: [
      'origine dell’acqua',
      'usi a contatto con alimenti, superfici e attrezzature',
      'controlli o valutazioni specifiche, se previsti dall’analisi dei pericoli',
      'impianti e loro manutenzione',
    ],
    anomalia: 'si sospetta un problema di qualità dell’acqua',
  },
  {
    codice: 'manutenzione',
    titolo: 'Manutenzione',
    paragrafiWord: ['§6'],
    tipologie: TUTTE,
    sezioniPiano: ['prerequisiti'],
    oggetto: 'la manutenzione di locali e attrezzature',
    punti: [
      'elenco di locali, impianti e attrezzature',
      'manutenzione programmata',
      'interventi straordinari',
      'ditte esterne e rapporti di intervento',
      'verifica e pulizia dopo l’intervento',
    ],
    anomalia: 'un locale o un’attrezzatura può diventare fonte di contaminazione',
  },
  {
    codice: 'taratura-strumenti',
    titolo: 'Taratura e verifica degli strumenti',
    paragrafiWord: ['§18'],
    tipologie: TUTTE,
    sezioniPiano: ['verifica'],
    oggetto: 'gli strumenti di misura (termometri, sonde, bilance…)',
    punti: [
      'elenco degli strumenti',
      'verifiche o tarature e loro frequenza',
      'tolleranza accettata',
      'documenti di taratura e rapporti di verifica',
      'identificazione dello strumento usato nelle registrazioni',
    ],
    anomalia: 'uno strumento è scaduto o fuori tolleranza',
  },
  {
    codice: 'rintracciabilita',
    titolo: 'Rintracciabilità',
    paragrafiWord: ['§10'],
    tipologie: TUTTE,
    sezioniPiano: ['prerequisiti', 'registrazioni'],
    oggetto: 'la rintracciabilità di materie prime e prodotti',
    punti: [
      'chi ha fornito il prodotto o la materia prima',
      'quali prodotti e lotti sono stati utilizzati',
      'dove sono stati destinati, quando applicabile',
      'documenti di acquisto e lotti conservati',
    ],
    anomalia: 'non si riesce a ricostruire l’origine o la destinazione di un prodotto',
  },
  {
    codice: 'ritiro-richiamo',
    titolo: 'Ritiro e richiamo del prodotto',
    paragrafiWord: ['§10', '§22'],
    tipologie: TUTTE,
    sezioniPiano: ['prerequisiti'],
    oggetto: 'il ritiro e il richiamo dei prodotti non sicuri',
    punti: [
      'come si individuano i lotti e le destinazioni coinvolte',
      'blocco e segregazione dei prodotti',
      'comunicazioni a fornitori, clienti e autorità, secondo i casi',
      'registrazione e chiusura',
    ],
    anomalia: 'un prodotto risulta o potrebbe risultare non sicuro',
  },
  {
    codice: 'gestione-non-conformita',
    titolo: 'Gestione delle non conformità',
    paragrafiWord: ['§19'],
    tipologie: TUTTE,
    sezioniPiano: ['punti_critici', 'verifica'],
    oggetto: 'le non conformità e le azioni correttive',
    punti: [
      'rilevazione',
      'registrazione',
      'valutazione degli alimenti interessati',
      'eventuale isolamento',
      'verifica della causa',
      'intervento tecnico o organizzativo',
      'decisione sul prodotto',
      'verifica del ripristino',
      'registrazione dell’azione correttiva',
    ],
    anomalia: 'qualcosa non va come previsto',
  },
  {
    codice: 'formazione',
    titolo: 'Formazione',
    paragrafiWord: ['§17'],
    tipologie: TUTTE,
    sezioniPiano: ['gruppo'],
    oggetto: 'la formazione e l’addestramento del personale',
    punti: [
      'argomenti per ruolo (igiene personale, contaminazione, temperature, pulizia, allergeni, conservazione, procedure, non conformità, rintracciabilità, manipolazione)',
      'addestramento sul posto e supervisione',
      'registrazione degli attestati e delle sessioni',
      'requisiti formativi della Regione, da verificare',
    ],
    anomalia: 'un addetto non ha la formazione prevista o non applica le procedure',
  },
  {
    codice: 'verifiche-interne',
    titolo: 'Verifiche interne',
    paragrafiWord: ['§20'],
    tipologie: TUTTE,
    sezioniPiano: ['verifica'],
    oggetto: 'le verifiche interne e l’aggiornamento del manuale',
    punti: [
      'verifica dell’applicazione delle procedure',
      'verifica periodica documentata del manuale e del piano',
      'aggiornamento quando cambiano locali, attrezzature, prodotti, ricette, processi, fornitori, personale, normativa o attività',
    ],
    anomalia: 'una verifica rileva procedure non applicate o non aggiornate',
  },
  {
    codice: 'documenti-registrazioni',
    titolo: 'Gestione dei documenti e delle registrazioni',
    paragrafiWord: ['§18'],
    tipologie: TUTTE,
    sezioniPiano: ['registrazioni'],
    oggetto: 'i documenti del sistema di autocontrollo e le registrazioni',
    punti: [
      'quali registrazioni tenere, coerenti con l’analisi dei pericoli',
      'chi compila e chi controlla',
      'conservazione dei documenti e delle registrazioni',
      'versioni dei documenti e approvazione',
      'correzioni',
    ],
    anomalia: 'una registrazione manca, è incompleta o un documento non è aggiornato',
  },
];

/** I 26 modelli del §22 del Word, in quell'ordine. */
export const CATALOGO_PROCEDURE: readonly ModelloProcedura[] = BOZZE.map((b, i) => ({
  codice: b.codice,
  numero: i + 1,
  titolo: b.titolo,
  paragrafiWord: b.paragrafiWord,
  tipologie: b.tipologie,
  sezioniPiano: b.sezioniPiano,
  templateRegistro: b.templateRegistro ?? [],
  sezioni: sezioniDi(b),
}));

export const CODICI_MODELLO_PROCEDURA = CATALOGO_PROCEDURE.map((m) => m.codice);

export function modelloProcedura(codice: string): ModelloProcedura | undefined {
  return CATALOGO_PROCEDURE.find((m) => m.codice === codice);
}

/** Modelli proposti a una tipologia (tutti se `tipologia` manca). */
export function modelliPerTipologia(tipologia?: TipologiaAttivita): ModelloProcedura[] {
  return CATALOGO_PROCEDURE.filter((m) => !tipologia || m.tipologie.includes(tipologia));
}

export const sezioniVuote = (): SezioniProcedura => ({
  scopo: '',
  campo_applicazione: '',
  responsabilita: '',
  modalita_operative: '',
  monitoraggio: '',
  azioni_correttive: '',
  verifica: '',
  documenti_collegati: '',
});

/** La procedura contiene ancora segnaposto da completare? (solo avviso, non blocca) */
export function haSegnaposto(sezioni: SezioniProcedura): boolean {
  return SEZIONI_PROCEDURA.some((s) => sezioni[s].includes(DA_DEFINIRE));
}

// ── Schemi dell'api ──

export const STATI_PROCEDURA = ['bozza', 'approvata'] as const;
export type StatoProcedura = (typeof STATI_PROCEDURA)[number];

/** Limiti tecnici. */
export const MAX_TESTO_SEZIONE_PROCEDURA = 20_000;
export const MAX_COLLEGAMENTI_PROCEDURA = 100;

const testoSezione = z.string().max(MAX_TESTO_SEZIONE_PROCEDURA);
export const schemaSezioniProcedura = z.object({
  scopo: testoSezione,
  campo_applicazione: testoSezione,
  responsabilita: testoSezione,
  modalita_operative: testoSezione,
  monitoraggio: testoSezione,
  azioni_correttive: testoSezione,
  verifica: testoSezione,
  documenti_collegati: testoSezione,
});

const chiaveSezionePiano = z
  .string()
  .trim()
  .regex(/^[a-z0-9_]{1,60}$/);

export const schemaNuovaProcedura = z.object({
  /** Modello del catalogo da adottare; senza modello la procedura nasce vuota. */
  modelloCodice: z
    .string()
    .refine((c) => modelloProcedura(c) !== undefined, { error: 'Modello inesistente' })
    .optional(),
  /** Titolo (obbligatorio senza modello; altrimenti quello del modello). */
  titolo: z.string().trim().min(1).max(200).optional(),
  /** Sede della procedura; `null` = procedura aziendale (tutte le sedi). */
  sedeId: z.uuid().nullable(),
});
export type NuovaProcedura = z.input<typeof schemaNuovaProcedura>;

export const schemaDatiProcedura = z.object({
  titolo: z.string().trim().min(1, { error: 'Campo obbligatorio' }).max(200),
  tipologie: z.array(z.enum(TIPOLOGIE_ATTIVITA)).max(TIPOLOGIE_ATTIVITA.length),
  sezioni: schemaSezioniProcedura,
  /** Chiavi delle sezioni del piano HACCP collegate. */
  sezioniPiano: z.array(chiaveSezionePiano).max(MAX_COLLEGAMENTI_PROCEDURA),
  /** Modelli di registro dell'azienda usati per il monitoraggio. */
  modelliRegistro: z.array(z.uuid()).max(MAX_COLLEGAMENTI_PROCEDURA),
  /** Punti di controllo (della sede della procedura; aziendale ⇒ di qualsiasi sede). */
  puntiControllo: z.array(z.uuid()).max(MAX_COLLEGAMENTI_PROCEDURA),
});
export type DatiProcedura = z.input<typeof schemaDatiProcedura>;

export const schemaApprovaProcedura = z.object({ firmaId: z.uuid() });
export const schemaArchiviaProcedura = z.object({ archiviata: z.boolean() });

export const schemaFiltroProcedure = z.object({
  /** Solo le procedure di questa sede e quelle aziendali. */
  sede: z.uuid().optional(),
  tipologia: z.enum(TIPOLOGIE_ATTIVITA).optional(),
  /** Solo quelle con una versione approvata (manuale, ispezione). */
  inVigore: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  archiviate: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export const schemaParametriProcedura = z.object({ tenantId: z.uuid(), proceduraId: z.uuid() });

/** Contenuto di una procedura con i collegamenti risolti (nome visibile). */
export const schemaContenutoProcedura = z.object({
  titolo: z.string(),
  tipologie: z.array(z.enum(TIPOLOGIE_ATTIVITA)),
  sezioni: schemaSezioniProcedura,
  sezioniPiano: z.array(z.object({ chiave: z.string(), titolo: z.string() })),
  modelliRegistro: z.array(z.object({ id: z.uuid(), nome: z.string() })),
  puntiControllo: z.array(z.object({ id: z.uuid(), nome: z.string(), sedeId: z.uuid() })),
});
export type ContenutoProcedura = z.infer<typeof schemaContenutoProcedura>;

/**
 * Contenuto di una versione come è salvato in `procedura_versione.contenuto` (e firmato): chiavi
 * delle sezioni del piano e id dei collegamenti, non ancora risolti. Per mostrarlo o stamparlo si
 * passa da `risolviContenutoProcedura` (api, worker e vista dell'ispettore: issue #186).
 */
export const schemaContenutoProceduraGrezzo = z.object({
  titolo: z.string(),
  tipologie: z.array(z.string()),
  sezioni: schemaSezioniProcedura,
  sezioniPiano: z.array(z.string()),
  modelliRegistro: z.array(z.uuid()),
  puntiControllo: z.array(z.uuid()),
});
export type ContenutoProceduraGrezzo = z.infer<typeof schemaContenutoProceduraGrezzo>;

export const schemaVersioneProcedura = z.object({
  id: z.uuid(),
  numero: z.number().int(),
  approvataIl: z.iso.datetime({ offset: true }),
  approvataDa: z.string(),
  metodoFirma: z.enum(['conferma_autenticata', 'grafometrica']),
  contenuto: schemaContenutoProcedura,
});
export type VersioneProcedura = z.infer<typeof schemaVersioneProcedura>;

export const schemaRiepilogoProcedura = z
  .object({
    id: z.uuid(),
    titolo: z.string(),
    sedeId: z.uuid().nullable(),
    modelloCodice: z.string().nullable(),
    tipologie: z.array(z.enum(TIPOLOGIE_ATTIVITA)),
    stato: z.enum(STATI_PROCEDURA),
    archiviata: z.boolean(),
    /** Versione approvata in vigore (numero e data), se c'è. */
    inVigore: z
      .object({
        numero: z.number().int(),
        titolo: z.string(),
        approvataIl: z.iso.datetime({ offset: true }),
      })
      .nullable(),
    aggiornataIl: z.iso.datetime({ offset: true }),
  })
  .meta({ id: 'RiepilogoProcedura' });
export type RiepilogoProcedura = z.infer<typeof schemaRiepilogoProcedura>;

export const schemaElencoProcedure = z
  .object({
    procedure: z.array(schemaRiepilogoProcedura),
    /** Chi chiede può adottare un modello (`piano` in scrittura su almeno una sede). */
    puoScrivere: z.boolean(),
  })
  .meta({ id: 'ElencoProcedure' });
export type ElencoProcedure = z.infer<typeof schemaElencoProcedure>;

export const schemaProcedura = z
  .object({
    id: z.uuid(),
    sedeId: z.uuid().nullable(),
    modello: z
      .object({ codice: z.string(), titolo: z.string(), versioneCatalogo: z.string() })
      .nullable(),
    stato: z.enum(STATI_PROCEDURA),
    archiviata: z.boolean(),
    /**
     * Testo di lavoro (bozza o uguale alla versione in vigore). Per chi vede solo la versione
     * in vigore (Dipendente) è quello della versione approvata.
     */
    contenuto: schemaContenutoProcedura,
    inVigore: schemaVersioneProcedura.nullable(),
    /** Versioni approvate, dalla più recente. */
    versioni: z.array(schemaVersioneProcedura),
    creataDa: z.string(),
    aggiornataIl: z.iso.datetime({ offset: true }),
    puoScrivere: z.boolean(),
    puoApprovare: z.boolean(),
  })
  .meta({ id: 'Procedura' });
export type Procedura = z.infer<typeof schemaProcedura>;
