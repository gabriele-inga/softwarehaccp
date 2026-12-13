/**
 * Manuale di autocontrollo per tipologia di attività (F-210).
 *
 * Struttura dei capitoli ricavata dalle "Linee guida complete HACCP in Italia" (Word): §21 "Cosa
 * dovrebbe contenere un manuale HACCP completo" (A dati dell'impresa, B descrizione dell'attività,
 * C planimetria, D organigramma, E descrizione dei prodotti, F diagramma di flusso, G analisi dei
 * pericoli), le sezioni tematiche §5–§19 per i prerequisiti e §20 per la verifica. Gli argomenti
 * di ogni capitolo sono gli elenchi del Word: **struttura** (cosa descrivere), non contenuto
 * normativo.
 *
 * ESEMPIO – testo strutturale da adattare: nessun capitolo contiene limiti, temperature, tempi,
 * frequenze o dosaggi; dove servono c'è il segnaposto `[da definire dal consulente HACCP]`.
 * La **tipologia di attività** è un'etichetta di partenza (la stessa delle procedure, F-231) che
 * sceglie quali modelli di procedura proporre in ogni capitolo: non dice cosa sia obbligatorio per
 * quella tipologia (i pacchetti per tipologia con contenuti verificati sono F-104).
 *
 * Il manuale si **compone dai dati del sistema** (anagrafica e dati legali, sede, locali,
 * attrezzature, addetti, schede dei prodotti finiti, piano HACCP approvato, procedure in vigore, registri, piano di pulizia,
 * strumenti, campionamento, formazione, fornitori, riesame) più il testo libero dei capitoli.
 * Ciò che manca non si inventa: compare come voce "Da completare".
 */
import { z } from 'zod';
import type { DatiGrafoRicette } from './allergeni.js';
import { ALLERGENI_UE } from './dati-normativi/allergeni-ue.js';
import { datiEtichettaDaRiga, TIPI_DATA_ETICHETTA } from './etichetta.js';
import {
  CAMPI_SCHEDA_PRODOTTO,
  componiSchedaProdotto,
  type CampiSchedaProdotto,
} from './scheda-prodotto.js';
import {
  DA_DEFINIRE,
  modelloProcedura,
  TIPOLOGIE_ATTIVITA,
  type TipologiaAttivita,
} from './procedure.js';

/** Versione dello scheletro dei capitoli (si salva sulla bozza del manuale). */
export const VERSIONE_MODELLO_MANUALE = '2026-12-12';
export const FONTE_MODELLO_MANUALE =
  'Linee guida complete HACCP in Italia (Word), §21 (struttura) e §5–§20 (argomenti)';
/** Titolo del PDF generato. */
export const TITOLO_MANUALE_AUTOCONTROLLO = 'Manuale di autocontrollo';

/** Etichette delle tipologie nel PDF (la UI usa le sue in `i18n`). */
export const ETICHETTE_TIPOLOGIA_MANUALE: Readonly<Record<TipologiaAttivita, string>> = {
  ristorante: 'Ristorante',
  bar: 'Bar',
  gastronomia: 'Gastronomia',
  laboratorio: 'Laboratorio',
  negozio: 'Negozio',
  produzione: 'Produzione',
};

/** Blocchi di dati del sistema che un capitolo riporta. */
export const BLOCCHI_DATI_MANUALE = [
  'impresa',
  'locali',
  'organigramma',
  'prodotti',
  'diagramma',
  'pericoli',
  'pulizie',
  'strumenti',
  'fornitori',
  'analisi',
  'formazione',
  'procedure',
  'registri',
  'riesame',
] as const;
export type BloccoDatiManuale = (typeof BLOCCHI_DATI_MANUALE)[number];

export const PARTI_MANUALE = [
  { chiave: 'inquadramento', titolo: 'Inquadramento dell’impresa' },
  { chiave: 'piano', titolo: 'Piano HACCP' },
  { chiave: 'prerequisiti', titolo: 'Prerequisiti e procedure' },
  { chiave: 'sistema', titolo: 'Documentazione e verifica' },
] as const;
export type ParteManuale = (typeof PARTI_MANUALE)[number]['chiave'];

export interface CapitoloManuale {
  /** Chiave stabile (salvata con il testo nella bozza). */
  chiave: string;
  parte: ParteManuale;
  titolo: string;
  /** Sezioni del Word da cui vengono gli argomenti. */
  paragrafiWord: readonly string[];
  /** Dati del sistema riportati nel capitolo, se ci sono. */
  dati: BloccoDatiManuale | null;
  /** Modelli di procedura del catalogo (F-231) collegati: filtrati per tipologia. */
  procedure: readonly string[];
  /** Testo di partenza: cosa descrivere (strutturale, con segnaposto). */
  guida: string;
}

const valori = `Limiti, frequenze, tempi, temperature e dosaggi, dove servono: ${DA_DEFINIRE}.`;

/** "Descrivere …:" con gli argomenti del Word come elenco puntato. */
function guida(intro: string, punti: readonly string[], conValori = true, chiusura?: string) {
  return [
    intro,
    ...punti.map((p) => `- ${p}`),
    ...(chiusura ? ['', chiusura] : []),
    ...(conValori ? ['', valori] : []),
  ].join('\n');
}

const CAPITOLI: readonly CapitoloManuale[] = [
  {
    chiave: 'dati_impresa',
    parte: 'inquadramento',
    titolo: 'Dati dell’impresa',
    paragrafiWord: ['§21 A'],
    dati: 'impresa',
    procedure: [],
    guida: guida(
      'I dati qui sotto vengono dall’anagrafica, dai dati legali e dalla SCIA della sede. Indicare solo quanto manca:',
      [
        'contatti utili per l’autocontrollo',
        'eventuali altre registrazioni o notifiche pertinenti',
      ],
      false,
    ),
  },
  {
    chiave: 'descrizione_attivita',
    parte: 'inquadramento',
    titolo: 'Descrizione dell’attività',
    paragrafiWord: ['§21 B'],
    dati: null,
    procedure: [],
    guida: guida(
      'Descrivere l’attività svolta nella sede:',
      ['prodotti', 'processi', 'clienti', 'modalità di vendita o somministrazione'],
      false,
    ),
  },
  {
    chiave: 'planimetria',
    parte: 'inquadramento',
    titolo: 'Planimetria, locali e attrezzature',
    paragrafiWord: ['§21 C', '§6'],
    dati: 'locali',
    procedure: [],
    guida: guida(
      'Descrivere i locali e allegare la planimetria nell’archivio documenti:',
      ['locali', 'attrezzature', 'flussi', 'servizi', 'depositi', 'aree di lavorazione'],
      false,
    ),
  },
  {
    chiave: 'organigramma',
    parte: 'inquadramento',
    titolo: 'Organigramma e responsabilità',
    paragrafiWord: ['§21 D'],
    dati: 'organigramma',
    procedure: [],
    guida: guida(
      'Descrivere chi fa cosa nell’autocontrollo:',
      ['titolare / operatore del settore alimentare', 'responsabili', 'addetti', 'mansioni'],
      false,
    ),
  },
  {
    chiave: 'prodotti',
    parte: 'inquadramento',
    titolo: 'Descrizione dei prodotti',
    paragrafiWord: ['§21 E'],
    dati: 'prodotti',
    procedure: [],
    guida: guida('Per ciascun prodotto o gruppo di prodotti indicare:', [
      'ingredienti',
      'processo',
      'confezionamento',
      'conservazione',
      'destinazione d’uso',
      'eventuali allergeni',
      'durata, TMC o scadenza quando pertinente',
    ]),
  },
  {
    chiave: 'diagramma_flusso',
    parte: 'piano',
    titolo: 'Diagramma di flusso',
    paragrafiWord: ['§21 F'],
    dati: 'diagramma',
    procedure: [],
    guida: guida(
      'Le fasi vengono dal piano HACCP approvato. Verificare che corrispondano a ciò che avviene realmente e indicare:',
      ['eventuali fasi non ancora riportate nel piano', 'variazioni stagionali o occasionali'],
      false,
    ),
  },
  {
    chiave: 'analisi_pericoli',
    parte: 'piano',
    titolo: 'Analisi dei pericoli e punti critici',
    paragrafiWord: ['§21 G', '§4'],
    dati: 'pericoli',
    procedure: [],
    guida: guida(
      'L’analisi dei pericoli e i CCP vengono dal piano HACCP approvato: i CCP risultano dall’analisi dei pericoli, non si aggiungono per completezza. Indicare:',
      ['criteri di valutazione usati', 'motivazione delle scelte sui CCP'],
      false,
    ),
  },
  {
    chiave: 'igiene_personale',
    parte: 'prerequisiti',
    titolo: 'Igiene del personale',
    paragrafiWord: ['§5'],
    dati: null,
    procedure: ['igiene-personale'],
    guida: guida(
      'Descrivere le regole di igiene del personale:',
      [
        'lavaggio delle mani',
        'abbigliamento da lavoro',
        'uso dei guanti, quando utilizzati',
        'capelli raccolti o coperti quando necessario',
        'comportamento durante la manipolazione',
        'gestione di ferite e lesioni',
        'gestione di sintomi o malattie rilevanti per la sicurezza alimentare',
      ],
      false,
    ),
  },
  {
    chiave: 'pulizia',
    parte: 'prerequisiti',
    titolo: 'Pulizia e sanificazione',
    paragrafiWord: ['§5'],
    dati: 'pulizie',
    procedure: ['pulizia-sanificazione'],
    guida: guida('Il piano di pulizia della sede è riportato qui sotto. Per ogni voce indicare:', [
      'cosa viene pulito',
      'con quale prodotto',
      'concentrazione o dosaggio quando rilevante',
      'metodo',
      'frequenza',
      'responsabile',
      'eventuale risciacquo',
      'verifica',
    ]),
  },
  {
    chiave: 'locali_attrezzature',
    parte: 'prerequisiti',
    titolo: 'Manutenzione di locali, attrezzature e strumenti',
    paragrafiWord: ['§6', '§18'],
    dati: 'strumenti',
    procedure: ['manutenzione', 'taratura-strumenti'],
    guida: guida('Descrivere stato e manutenzione di:', [
      'pavimenti, pareti, soffitti, porte e finestre',
      'illuminazione e ventilazione',
      'lavelli, servizi igienici e spogliatoi se presenti',
      'superfici a contatto con alimenti',
      'frigoriferi, congelatori, forni, abbattitori',
      'utensili, macchinari e contenitori',
      'taratura e verifica degli strumenti di misura',
    ]),
  },
  {
    chiave: 'temperature',
    parte: 'prerequisiti',
    titolo: 'Gestione delle temperature',
    paragrafiWord: ['§7'],
    dati: null,
    procedure: [
      'gestione-frigoriferi',
      'gestione-congelati',
      'scongelamento',
      'cottura',
      'raffreddamento',
      'conservazione',
      'somministrazione',
    ],
    guida: guida(
      'Per ogni fase rilevante (refrigerazione, congelamento, scongelamento, cottura, raffreddamento, mantenimento caldo, trasporto, esposizione) indicare:',
      [
        'temperatura prevista',
        'strumento utilizzato',
        'frequenza di controllo',
        'limite o criterio di accettazione',
        'responsabile',
        'azione correttiva',
        'registrazione',
      ],
    ),
  },
  {
    chiave: 'ricevimento_fornitori',
    parte: 'prerequisiti',
    titolo: 'Ricevimento delle materie prime e fornitori',
    paragrafiWord: ['§8', '§9'],
    dati: 'fornitori',
    procedure: ['ricevimento-merci', 'qualifica-fornitori', 'stoccaggio'],
    guida: guida('Descrivere i controlli al ricevimento e come si selezionano i fornitori:', [
      'integrità degli imballaggi, temperatura, scadenza o TMC, lotto, etichettatura',
      'condizioni igieniche e documentazione',
      'decisione documentata sulle anomalie (accettazione condizionata, rifiuto, segregazione, restituzione)',
      'criteri di selezione e controllo dei fornitori',
    ]),
  },
  {
    chiave: 'rintracciabilita',
    parte: 'prerequisiti',
    titolo: 'Rintracciabilità, ritiro e richiamo',
    paragrafiWord: ['§10'],
    dati: null,
    procedure: ['rintracciabilita', 'ritiro-richiamo'],
    guida: guida(
      'Descrivere come l’azienda identifica:',
      [
        'chi ha fornito il prodotto o la materia prima',
        'quali prodotti e lotti sono stati utilizzati',
        'dove sono stati destinati, quando applicabile',
        'come si ritira o richiama un prodotto',
      ],
      false,
    ),
  },
  {
    chiave: 'allergeni',
    parte: 'prerequisiti',
    titolo: 'Gestione degli allergeni',
    paragrafiWord: ['§11'],
    dati: null,
    procedure: ['gestione-allergeni'],
    guida: guida(
      'Descrivere come si conoscono e si gestiscono:',
      [
        'ingredienti utilizzati',
        'allergeni presenti',
        'eventuali prodotti sostitutivi',
        'contaminazioni crociate possibili',
        'procedure di pulizia',
        'comunicazione al consumatore',
      ],
      false,
    ),
  },
  {
    chiave: 'contaminazione_crociata',
    parte: 'prerequisiti',
    titolo: 'Prevenzione delle contaminazioni crociate',
    paragrafiWord: ['§12'],
    dati: null,
    procedure: ['contaminazioni-crociate', 'preparazione'],
    guida: guida(
      'Descrivere le misure adottate:',
      [
        'separazione delle lavorazioni o separazione temporale',
        'utensili e contenitori dedicati',
        'pulizia e lavaggio delle mani',
        'organizzazione del frigorifero',
        'gestione degli allergeni',
      ],
      false,
    ),
  },
  {
    chiave: 'infestanti',
    parte: 'prerequisiti',
    titolo: 'Gestione degli infestanti',
    paragrafiWord: ['§13'],
    dati: null,
    procedure: ['controllo-infestanti'],
    guida: guida(
      'Descrivere:',
      [
        'prevenzione',
        'controllo periodico',
        'eventuale monitoraggio con trappole',
        'gestione delle anomalie',
        'interventi e loro documentazione (anche della ditta esterna)',
        'verifica dell’efficacia',
      ],
      true,
    ),
  },
  {
    chiave: 'rifiuti',
    parte: 'prerequisiti',
    titolo: 'Gestione dei rifiuti',
    paragrafiWord: ['§14'],
    dati: null,
    procedure: ['gestione-rifiuti'],
    guida: guida('Descrivere:', [
      'raccolta e contenitori',
      'frequenza di svuotamento',
      'pulizia',
      'deposito temporaneo',
      'prevenzione dell’accesso di infestanti',
      'separazione dalle aree di lavorazione',
    ]),
  },
  {
    chiave: 'acqua',
    parte: 'prerequisiti',
    titolo: 'Acqua',
    paragrafiWord: ['§15'],
    dati: null,
    procedure: ['gestione-acqua'],
    guida: guida('Descrivere:', [
      'provenienza e utilizzo dell’acqua a contatto con alimenti, superfici o attrezzature',
      'eventuali controlli o valutazioni specifiche, se previsti dall’analisi dei pericoli',
    ]),
  },
  {
    chiave: 'analisi_laboratorio',
    parte: 'prerequisiti',
    titolo: 'Analisi di laboratorio',
    paragrafiWord: ['§16'],
    dati: 'analisi',
    procedure: [],
    guida: guida(
      'Il piano di campionamento della sede è riportato qui sotto. Indicare perché è stato scelto (deve essere motivato dall’analisi dei pericoli):',
      [
        'analisi degli alimenti',
        'tamponi superficiali',
        'analisi dell’acqua',
        'analisi ambientali',
        'verifiche di processo',
      ],
    ),
  },
  {
    chiave: 'formazione',
    parte: 'prerequisiti',
    titolo: 'Formazione del personale',
    paragrafiWord: ['§17'],
    dati: 'formazione',
    procedure: ['formazione'],
    guida: guida(
      'Descrivere la formazione e l’addestramento per mansione, secondo il ruolo, su:',
      [
        'igiene personale e corretta manipolazione',
        'contaminazione, temperature, pulizia, conservazione',
        'allergeni',
        'procedure HACCP, non conformità e rintracciabilità',
      ],
      false,
      `Modalità e requisiti formativi possono dipendere dalla Regione: ${DA_DEFINIRE}.`,
    ),
  },
  {
    chiave: 'procedure',
    parte: 'sistema',
    titolo: 'Procedure operative',
    paragrafiWord: ['§22'],
    dati: 'procedure',
    procedure: [],
    guida: guida(
      'Le procedure in vigore sono riportate qui sotto (testo completo nella sezione Procedure). Indicare:',
      ['come vengono distribuite al personale', 'chi le aggiorna'],
      false,
    ),
  },
  {
    chiave: 'registrazioni',
    parte: 'sistema',
    titolo: 'Registrazioni',
    paragrafiWord: ['§18'],
    dati: 'registri',
    procedure: ['documenti-registrazioni'],
    guida: guida(
      'I registri e i punti di controllo della sede sono riportati qui sotto: devono essere coerenti con l’analisi dei pericoli e con le procedure adottate. Indicare:',
      ['dove si conservano le registrazioni', 'chi le controlla'],
      false,
    ),
  },
  {
    chiave: 'non_conformita',
    parte: 'sistema',
    titolo: 'Non conformità e azioni correttive',
    paragrafiWord: ['§19'],
    dati: null,
    procedure: ['gestione-non-conformita'],
    guida: guida(
      'Descrivere cosa si fa quando qualcosa va storto:',
      [
        'rilevazione e registrazione',
        'valutazione degli alimenti interessati ed eventuale isolamento',
        'verifica della causa',
        'intervento tecnico o organizzativo',
        'decisione sul prodotto',
        'verifica del ripristino e registrazione dell’azione correttiva',
      ],
      false,
    ),
  },
  {
    chiave: 'verifica',
    parte: 'sistema',
    titolo: 'Verifica e aggiornamento del manuale',
    paragrafiWord: ['§20'],
    dati: 'riesame',
    procedure: ['verifiche-interne'],
    guida: guida(
      'Il manuale si aggiorna quando cambiano, ad esempio:',
      [
        'locali, layout e attrezzature',
        'prodotti, ricette e processi',
        'fornitori e modalità di conservazione',
        'personale e responsabilità',
        'normativa e attività',
      ],
      false,
      `Anche senza modifiche è opportuna una verifica periodica documentata (frequenza: ${DA_DEFINIRE}).`,
    ),
  },
];

/** Tutti i capitoli, nell'ordine del manuale. */
export const CAPITOLI_MANUALE: readonly CapitoloManuale[] = CAPITOLI;
export const CHIAVI_CAPITOLI_MANUALE = CAPITOLI.map((c) => c.chiave);

export function capitoloManuale(chiave: string): CapitoloManuale | undefined {
  return CAPITOLI.find((c) => c.chiave === chiave);
}

/** Modelli di procedura di un capitolo proposti alla tipologia (filtro di partenza). */
export function procedureDelCapitolo(c: CapitoloManuale, tipologia: TipologiaAttivita): string[] {
  return c.procedure.filter((k) => modelloProcedura(k)?.tipologie.includes(tipologia));
}

/**
 * Capitoli del manuale di una tipologia: quelli senza procedure collegate valgono per tutte, gli
 * altri se almeno un modello collegato è proposto alla tipologia.
 */
export function capitoliPerTipologia(tipologia: TipologiaAttivita): CapitoloManuale[] {
  return CAPITOLI.filter(
    (c) => c.procedure.length === 0 || procedureDelCapitolo(c, tipologia).length > 0,
  );
}

/** Testi di partenza dei capitoli di una tipologia. */
export function testiDiPartenza(tipologia: TipologiaAttivita): Record<string, string> {
  return Object.fromEntries(capitoliPerTipologia(tipologia).map((c) => [c.chiave, c.guida]));
}

// ── Dati del sistema riportati nel manuale ──

const testo = z.string();
const nullo = z.string().nullable();

export const schemaDatiManuale = z
  .object({
    impresa: z.object({
      ragioneSociale: testo,
      piva: nullo,
      codiceFiscale: nullo,
      sedeLegale: nullo,
      numeroRea: nullo,
      cameraCommercio: nullo,
      pec: nullo,
      /** Titolare o legale rappresentante (nome, cognome e qualifica: nessun altro dato). */
      titolare: nullo,
      sede: z.object({
        nome: testo,
        indirizzo: nullo,
        numeroRegistrazione: nullo,
        telefono: nullo,
      }),
      scia: z
        .object({
          numeroProtocollo: nullo,
          dataPresentazione: nullo,
          comuneSuap: nullo,
          attivitaDichiarate: nullo,
          riconoscimentoNumero: nullo,
        })
        .nullable(),
    }),
    locali: z.array(testo),
    attrezzature: z.array(z.object({ nome: testo, tipo: nullo, locale: nullo })),
    organigramma: z.object({
      responsabili: z.array(z.object({ nome: testo, aziendale: z.boolean(), dal: testo })),
      addetti: z.array(z.object({ nome: testo, mansione: nullo })),
    }),
    piano: z
      .object({
        id: z.uuid(),
        titolo: testo,
        numero: z.number().int(),
        approvataIl: nullo,
        aziendale: z.boolean(),
        fasi: z.array(z.object({ codice: nullo, nome: testo, descrizione: nullo })),
        pericoli: z.array(
          z.object({
            fase: testo,
            categoria: testo,
            descrizione: testo,
            significativo: z.boolean(),
            misureControllo: nullo,
          }),
        ),
        puntiCritici: z.array(
          z.object({
            codice: testo,
            tipo: testo,
            fase: testo,
            pericolo: nullo,
            limitiCritici: nullo,
            monitoraggio: nullo,
            azioniCorrettive: nullo,
            verifiche: nullo,
            responsabile: nullo,
          }),
        ),
      })
      .nullable(),
    pulizie: z.array(
      z.object({
        locale: nullo,
        superficie: testo,
        attivita: testo,
        prodotto: nullo,
        metodo: nullo,
      }),
    ),
    strumenti: z.array(
      z.object({ nome: testo, tipo: testo, codice: nullo, prossimaVerificaIl: nullo }),
    ),
    fornitori: z.array(z.object({ ragioneSociale: testo, categorie: z.array(testo) })),
    analisi: z.array(
      z.object({
        nome: testo,
        matrice: testo,
        oggetto: testo,
        pericolo: testo,
        laboratorio: nullo,
        prossimoIl: nullo,
      }),
    ),
    formazione: z.object({
      addetti: z.number().int(),
      attestati: z.number().int(),
      scaduti: z.number().int(),
      addettiSenzaAttestato: z.number().int(),
    }),
    procedure: z.array(
      z.object({
        id: z.uuid(),
        titolo: testo,
        modelloCodice: nullo,
        aziendale: z.boolean(),
        /** Numero della versione in vigore; `null` se non ancora approvata. */
        versione: z.number().int().nullable(),
        approvataIl: nullo,
      }),
    ),
    registri: z.object({
      modelli: z.array(z.object({ nome: testo, tipo: testo })),
      punti: z.array(z.object({ nome: testo, modello: testo, locale: nullo })),
    }),
    riesame: z.object({ eseguitoIl: testo, esito: testo, eseguitoDa: testo }).nullable(),
    /**
     * Schede dei prodotti finiti attivi (F-322, ricette di tipo «prodotto»): testi
     * dell'operatore, composizione e allergeni dalle ricette, durata e conservazione
     * dall'etichetta. Valgono per tutta l'azienda (le ricette non hanno sede).
     */
    prodotti: z.array(
      z.object({
        nome: testo,
        campi: z.object({
          origineMaterie: nullo,
          caratteristiche: nullo,
          trasformazione: nullo,
          confezionamento: nullo,
          distribuzione: nullo,
          criteri: nullo,
          usoPrevisto: nullo,
          consumatori: nullo,
        }),
        /** Materie prime (con i semilavorati attraversati tra parentesi). */
        ingredienti: z.array(testo),
        /** Nomi degli allergeni dell'Allegato II del Reg. (UE) 1169/2011. */
        contiene: z.array(testo),
        tracce: z.array(testo),
        /** `false` se a qualche materia prima mancano i dati sugli allergeni. */
        completo: z.boolean(),
        etichetta: z
          .object({
            tipoData: z.enum(TIPI_DATA_ETICHETTA).nullable(),
            giorniDurata: z.number().int().nullable(),
            conservazione: nullo,
            istruzioniUso: nullo,
          })
          .nullable(),
        /** Ultima modifica della scheda (`null` = mai compilata). */
        aggiornatoIl: nullo,
      }),
    ),
  })
  .meta({ id: 'DatiManualeAutocontrollo' });
export type DatiManuale = z.infer<typeof schemaDatiManuale>;

/** Righe lette dal DB per le schede prodotto del manuale (`fontiProdottiManuale` di `@haccp/db`). */
export interface FontiProdottiManuale {
  grafo: DatiGrafoRicette;
  schede: readonly ({ ricettaId: string; aggiornatoIl: Date | null } & Record<
    keyof DatiManuale['prodotti'][number]['campi'],
    string | null
  >)[];
  etichette: ReadonlyMap<string, Parameters<typeof datiEtichettaDaRiga>[0]>;
}

const nomiAllergeni = new Map<string, string>(ALLERGENI_UE.map((a) => [a.codice, a.nome]));

/**
 * Schede dei prodotti finiti attivi per il capitolo «Descrizione dei prodotti», in ordine di
 * nome: la stessa composizione della scheda prodotto (F-322), con i nomi degli allergeni.
 */
export function prodottiDelManuale(f: FontiProdottiManuale): DatiManuale['prodotti'] {
  const schede = new Map(f.schede.map((s) => [s.ricettaId, s]));
  return f.grafo.ricette
    .filter((r) => r.attiva && r.tipo === 'prodotto')
    .sort((a, b) => a.nome.localeCompare(b.nome, 'it'))
    .map((r) => {
      const riga = schede.get(r.id) ?? null;
      const e = f.etichette.get(r.id);
      const s = componiSchedaProdotto(
        r.id,
        f.grafo,
        riga
          ? (Object.fromEntries(
              CAMPI_SCHEDA_PRODOTTO.map((c) => [c, riga[c]]),
            ) as CampiSchedaProdotto)
          : null,
        e ? datiEtichettaDaRiga(e) : null,
        riga?.aggiornatoIl ?? null,
      );
      return {
        nome: s.nome,
        campi: s.campi,
        ingredienti: s.ingredienti.map((i) =>
          i.via.length > 0 ? `${i.nome} (in ${i.via.join(' → ')})` : i.nome,
        ),
        contiene: s.contiene.map((a) => nomiAllergeni.get(a) ?? a),
        tracce: s.tracce.map((a) => nomiAllergeni.get(a) ?? a),
        completo: s.completo,
        etichetta: s.etichetta,
        aggiornatoIl: s.aggiornatoIl,
      };
    });
}

// ── Composizione ──

export const STATI_PROCEDURA_MANUALE = ['in_vigore', 'bozza', 'da_adottare'] as const;

export const schemaCapitoloComposto = z.object({
  chiave: testo,
  parte: z.enum(PARTI_MANUALE.map((p) => p.chiave) as [ParteManuale, ...ParteManuale[]]),
  titolo: testo,
  paragrafiWord: z.array(testo),
  dati: z.enum(BLOCCHI_DATI_MANUALE).nullable(),
  testo,
  /** Cosa manca (dati del sistema, testo, procedure): segnaposto visibili, mai inventati. */
  daCompletare: z.array(testo),
  procedure: z.array(
    z.object({
      codice: testo,
      titolo: testo,
      stato: z.enum(STATI_PROCEDURA_MANUALE),
      /** Procedura adottata dall'azienda (per aprirla), se c'è. */
      proceduraId: z.uuid().nullable(),
    }),
  ),
});
export type CapitoloComposto = z.infer<typeof schemaCapitoloComposto>;

/** Mancanze dei dati del sistema per blocco (testi "Da completare"). */
function mancanzeDati(blocco: BloccoDatiManuale | null, d: DatiManuale): string[] {
  const m: string[] = [];
  switch (blocco) {
    case 'impresa': {
      const i = d.impresa;
      if (!i.piva && !i.codiceFiscale) m.push('Partita IVA o codice fiscale dell’impresa');
      if (!i.sedeLegale) m.push('Sede legale');
      if (!i.titolare) m.push('Titolare o legale rappresentante');
      if (!i.sede.indirizzo) m.push('Indirizzo della sede');
      if (!i.sede.numeroRegistrazione && !i.scia?.numeroProtocollo)
        m.push('Estremi della SCIA o della registrazione della sede');
      break;
    }
    case 'locali':
      if (d.locali.length === 0) m.push('Locali della sede');
      if (d.attrezzature.length === 0) m.push('Attrezzature della sede');
      break;
    case 'organigramma':
      if (d.organigramma.responsabili.length === 0) m.push('Responsabile HACCP');
      if (d.organigramma.addetti.length === 0) m.push('Addetti e mansioni');
      break;
    case 'diagramma':
      if (!d.piano) m.push('Piano HACCP approvato');
      else if (d.piano.fasi.length === 0) m.push('Fasi del processo nel piano HACCP');
      break;
    case 'pericoli':
      if (!d.piano) m.push('Piano HACCP approvato');
      else if (d.piano.pericoli.length === 0) m.push('Analisi dei pericoli nel piano HACCP');
      break;
    case 'pulizie':
      if (d.pulizie.length === 0) m.push('Piano di pulizia della sede');
      break;
    case 'strumenti':
      if (d.strumenti.length === 0) m.push('Strumenti di misura');
      break;
    case 'fornitori':
      if (d.fornitori.length === 0) m.push('Elenco dei fornitori');
      break;
    case 'analisi':
      if (d.analisi.length === 0)
        m.push('Piano di campionamento (se previsto dall’analisi dei pericoli)');
      break;
    case 'formazione':
      if (d.formazione.addetti === 0) m.push('Addetti della sede');
      else if (d.formazione.addettiSenzaAttestato > 0)
        m.push('Attestati di formazione di tutti gli addetti');
      if (d.formazione.scaduti > 0) m.push('Rinnovo degli attestati scaduti');
      break;
    case 'procedure':
      if (!d.procedure.some((p) => p.versione !== null)) m.push('Procedure operative approvate');
      break;
    case 'prodotti':
      if (d.prodotti.length === 0) m.push('Prodotti finiti (ricette di tipo «prodotto»)');
      else {
        const senza = d.prodotti.filter((p) => p.aggiornatoIl === null).length;
        if (senza > 0) m.push(`Schede prodotto da compilare (${String(senza)})`);
        if (d.prodotti.some((p) => !p.completo)) m.push('Allergeni di alcune materie prime');
      }
      break;
    case 'registri':
      if (d.registri.punti.length === 0) m.push('Registri e punti di controllo della sede');
      break;
    case 'riesame':
      if (!d.riesame) m.push('Riesame periodico del piano firmato');
      break;
    case null:
      break;
  }
  return m;
}

/**
 * Compone i capitoli del manuale per la tipologia: testo della bozza (o testo di partenza),
 * procedure collegate con il loro stato e cosa manca. Funzione pura: la usano l'api (anteprima)
 * e il worker (PDF).
 */
export function componiCapitoli(
  tipologia: TipologiaAttivita,
  testi: Readonly<Record<string, string>>,
  d: DatiManuale,
): CapitoloComposto[] {
  return capitoliPerTipologia(tipologia).map((c) => {
    const corpo = testi[c.chiave] ?? c.guida;
    const procedure = procedureDelCapitolo(c, tipologia).map((codice) => {
      const adottate = d.procedure.filter((p) => p.modelloCodice === codice);
      const inVigore = adottate.find((p) => p.versione !== null);
      const scelta = inVigore ?? adottate[0];
      return {
        codice,
        titolo: scelta?.titolo ?? modelloProcedura(codice)?.titolo ?? codice,
        stato: inVigore
          ? ('in_vigore' as const)
          : scelta
            ? ('bozza' as const)
            : ('da_adottare' as const),
        proceduraId: scelta?.id ?? null,
      };
    });
    const daCompletare = [
      ...mancanzeDati(c.dati, d),
      ...procedure
        .filter((p) => p.stato !== 'in_vigore')
        .map((p) =>
          p.stato === 'bozza'
            ? `Approvazione della procedura «${p.titolo}»`
            : `Procedura «${p.titolo}» da adottare`,
        ),
      ...(corpo.trim() === '' ? ['Testo del capitolo'] : []),
      ...(corpo.includes(DA_DEFINIRE) ? ['Valori segnati «da definire»'] : []),
    ];
    return {
      chiave: c.chiave,
      parte: c.parte,
      titolo: c.titolo,
      paragrafiWord: [...c.paragrafiWord],
      dati: c.dati,
      testo: corpo,
      daCompletare,
      procedure,
    };
  });
}

/**
 * Contenuto del PDF del manuale (stessa forma di `DatiManualeAutocontrolloPdf` di
 * `@haccp/pdf-templates`). Unica composizione usata dal worker (PDF) e dall'api (anteprima prima
 * di generare): stessi dati e stessi testi ⇒ stesso documento.
 */
export function contenutoManualeAutocontrollo(
  tipologia: TipologiaAttivita,
  testi: Readonly<Record<string, string>>,
  dati: DatiManuale,
) {
  return {
    titolo: TITOLO_MANUALE_AUTOCONTROLLO,
    tipologia: ETICHETTE_TIPOLOGIA_MANUALE[tipologia],
    parti: PARTI_MANUALE,
    capitoli: componiCapitoli(tipologia, testi, dati),
    dati,
    fonte: FONTE_MODELLO_MANUALE,
    versioneModello: VERSIONE_MODELLO_MANUALE,
  };
}

// ── Schemi dell'api ──

/** Limiti tecnici. */
export const MAX_TESTO_CAPITOLO_MANUALE = 20_000;

export const schemaTestiManuale = z
  .record(z.string(), z.string().max(MAX_TESTO_CAPITOLO_MANUALE))
  .refine((r) => Object.keys(r).every((k) => capitoloManuale(k) !== undefined), {
    error: 'Capitolo inesistente',
  });

export const schemaSalvaManualeAutocontrollo = z.object({
  tipologia: z.enum(TIPOLOGIE_ATTIVITA),
  /** Testi da cambiare (gli altri restano); alla creazione i mancanti sono quelli di partenza. */
  capitoli: schemaTestiManuale.optional(),
});
export type SalvaManualeAutocontrollo = z.input<typeof schemaSalvaManualeAutocontrollo>;

export const schemaManualeAutocontrollo = z
  .object({
    sedeId: z.uuid(),
    /** Tipologia indicata nell'anagrafica dell'azienda (solo suggerimento). */
    tipologiaAzienda: z.string().nullable(),
    bozza: z
      .object({
        id: z.uuid(),
        tipologia: z.enum(TIPOLOGIE_ATTIVITA),
        modelloVersione: z.string(),
        aggiornatoIl: z.iso.datetime({ offset: true }),
        aggiornatoDa: z.string(),
        generatoIl: z.iso.datetime({ offset: true }).nullable(),
        generatoDa: z.string().nullable(),
      })
      .nullable(),
    /** Capitoli composti (vuoto se non c'è ancora una bozza). */
    capitoli: z.array(schemaCapitoloComposto),
    dati: schemaDatiManuale.nullable(),
    /** Manuale HACCP della sede (F-174) in cui finiscono i PDF generati. */
    manuale: z
      .object({ documentoId: z.uuid(), versioneInAttesa: z.number().int().nullable() })
      .nullable(),
    /** Stato dell'ultima generazione, se richiesta da chi chiede (le esportazioni sono personali). */
    ultimaGenerazione: z
      .object({
        exportId: z.uuid(),
        stato: z.enum(['in_coda', 'in_corso', 'completato', 'errore']),
      })
      .nullable(),
    puoGenerare: z.boolean(),
  })
  .meta({ id: 'ManualeAutocontrollo' });
export type ManualeAutocontrollo = z.infer<typeof schemaManualeAutocontrollo>;

export const schemaManualeGenerato = z
  .object({ exportId: z.uuid(), documentoId: z.uuid() })
  .meta({ id: 'ManualeAutocontrolloGenerato' });
export type ManualeGenerato = z.infer<typeof schemaManualeGenerato>;

/** Parametri dell'esportazione `manuale_autocontrollo` (testi copiati alla richiesta). */
export const schemaParametriManualeAutocontrollo = z.object({
  manualeId: z.uuid(),
  documentoId: z.uuid(),
  tipologia: z.enum(TIPOLOGIE_ATTIVITA),
  capitoli: z.record(z.string(), z.string()),
});
export type ParametriManualeAutocontrollo = z.infer<typeof schemaParametriManualeAutocontrollo>;
