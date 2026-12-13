/**
 * F-105: catalogo di piattaforma dei riferimenti normativi, da cui l'azienda importa le voci che
 * le servono nel proprio catalogo (che resta vuoto di default, F-065). È un punto di partenza da
 * verificare, non un elenco obbligatorio: quali atti si applicano dipende dall'attività.
 * "Verificato il" = estremi e indirizzo ufficiale controllati in quella data (non il testo vigente).
 * ESEMPIO – fonte: docs/ricerche/F-105-riferimenti-normativi.md
 */

export const AMBITI_CATALOGO = ['ue', 'nazionale', 'ministero'] as const;
export type AmbitoCatalogo = (typeof AMBITI_CATALOGO)[number];

export interface VoceCatalogoRiferimenti {
  /** Codice stabile: lega il riferimento importato alla voce del catalogo. */
  codice: string;
  ambito: AmbitoCatalogo;
  titolo: string;
  estremi: string;
  articolo: string | null;
  url: string;
  note: string;
  /** Data (AAAA-MM-GG) dell'ultima verifica di estremi e indirizzo. */
  verificatoIl: string;
}

const VERIFICA = '2026-12-12';
const eurLex = (celex: string) =>
  `https://eur-lex.europa.eu/legal-content/IT/ALL/?uri=CELEX:${celex}`;
const normattiva = (urn: string) => `https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:${urn}`;

export const CATALOGO_RIFERIMENTI: readonly VoceCatalogoRiferimenti[] = [
  {
    codice: 'ue-178-2002',
    ambito: 'ue',
    titolo: 'Principi e requisiti generali della legislazione alimentare',
    estremi: 'Reg. (CE) n. 178/2002',
    articolo: 'artt. 14, 17, 18, 19',
    url: eurLex('32002R0178'),
    note: 'Sicurezza degli alimenti, responsabilità dell’operatore, rintracciabilità, ritiro e richiamo.',
    verificatoIl: VERIFICA,
  },
  {
    codice: 'ue-852-2004',
    ambito: 'ue',
    titolo: 'Igiene dei prodotti alimentari',
    estremi: 'Reg. (CE) n. 852/2004',
    articolo: 'art. 5; allegati I e II',
    url: eurLex('32004R0852'),
    note: 'Procedure basate sui principi HACCP e requisiti generali di igiene.',
    verificatoIl: VERIFICA,
  },
  {
    codice: 'ue-853-2004',
    ambito: 'ue',
    titolo: 'Norme specifiche in materia di igiene per gli alimenti di origine animale',
    estremi: 'Reg. (CE) n. 853/2004',
    articolo: null,
    url: eurLex('32004R0853'),
    note: 'Solo per chi tratta alimenti di origine animale; integra il Reg. 852/2004.',
    verificatoIl: VERIFICA,
  },
  {
    codice: 'ue-2021-382',
    ambito: 'ue',
    titolo:
      'Modifica degli allegati del Reg. 852/2004: allergeni, ridistribuzione, cultura della sicurezza alimentare',
    estremi: 'Reg. (UE) 2021/382',
    articolo: null,
    url: eurLex('32021R0382'),
    note: 'Gestione degli allergeni, ridistribuzione degli alimenti e cultura della sicurezza alimentare.',
    verificatoIl: VERIFICA,
  },
  {
    codice: 'ue-2073-2005',
    ambito: 'ue',
    titolo: 'Criteri microbiologici applicabili ai prodotti alimentari',
    estremi: 'Reg. (CE) n. 2073/2005',
    articolo: 'art. 3; allegato I',
    url: eurLex('32005R2073'),
    note: 'Criteri di sicurezza alimentare e di igiene del processo.',
    verificatoIl: VERIFICA,
  },
  {
    codice: 'ue-2017-625',
    ambito: 'ue',
    titolo: 'Controlli ufficiali sulla legislazione alimentare',
    estremi: 'Reg. (UE) 2017/625',
    articolo: null,
    url: eurLex('32017R0625'),
    note: 'Ha sostituito i Reg. 854/2004 e 882/2004.',
    verificatoIl: VERIFICA,
  },
  {
    codice: 'ue-1169-2011',
    ambito: 'ue',
    titolo: 'Fornitura di informazioni sugli alimenti ai consumatori',
    estremi: 'Reg. (UE) n. 1169/2011',
    articolo: 'art. 9, art. 44; allegato II',
    url: eurLex('32011R1169'),
    note: 'Informazioni obbligatorie e allergeni, anche per la ristorazione collettiva e gli alimenti non preimballati.',
    verificatoIl: VERIFICA,
  },
  {
    codice: 'ue-1935-2004',
    ambito: 'ue',
    titolo: 'Materiali e oggetti destinati a venire a contatto con i prodotti alimentari',
    estremi: 'Reg. (CE) n. 1935/2004',
    articolo: null,
    url: eurLex('32004R1935'),
    note: 'Imballaggi, stoviglie, attrezzature e impianti a contatto con gli alimenti.',
    verificatoIl: VERIFICA,
  },
  {
    codice: 'ue-comunicazione-2022-c355',
    ambito: 'ue',
    titolo:
      'Comunicazione sui sistemi di gestione per la sicurezza alimentare (prassi igieniche e HACCP)',
    estremi: 'Comunicazione della Commissione 2022/C 355/01',
    articolo: null,
    url: eurLex('52022XC0916(01)'),
    note: 'Indicazioni pratiche e flessibilità nell’applicazione delle procedure HACCP; non è un atto vincolante.',
    verificatoIl: VERIFICA,
  },
  {
    codice: 'it-dlgs-27-2021',
    ambito: 'nazionale',
    titolo: 'Adeguamento della normativa nazionale al Reg. (UE) 2017/625 sui controlli ufficiali',
    estremi: 'D.Lgs. 2 febbraio 2021, n. 27',
    articolo: null,
    url: normattiva('decreto.legislativo:2021-02-02;27'),
    note: 'Autorità competenti (Ministero, Regioni e Province autonome, ASL) e controlli ufficiali.',
    verificatoIl: VERIFICA,
  },
  {
    codice: 'it-dlgs-190-2006',
    ambito: 'nazionale',
    titolo: 'Sanzioni per le violazioni del Reg. (CE) 178/2002',
    estremi: 'D.Lgs. 5 aprile 2006, n. 190',
    articolo: null,
    url: normattiva('decreto.legislativo:2006-04-05;190'),
    note: 'Rintracciabilità, ritiro e richiamo.',
    verificatoIl: VERIFICA,
  },
  {
    codice: 'it-dlgs-231-2017',
    ambito: 'nazionale',
    titolo: 'Sanzioni per le violazioni del Reg. (UE) 1169/2011',
    estremi: 'D.Lgs. 15 dicembre 2017, n. 231',
    articolo: null,
    url: normattiva('decreto.legislativo:2017-12-15;231'),
    note: 'Informazioni sugli alimenti ai consumatori, compresi gli allergeni.',
    verificatoIl: VERIFICA,
  },
  {
    codice: 'it-dl-42-2021',
    ambito: 'nazionale',
    titolo: 'Misure urgenti sulla disciplina sanzionatoria in materia di sicurezza alimentare',
    estremi: 'D.L. 22 marzo 2021, n. 42, convertito dalla L. 21 maggio 2021, n. 71',
    articolo: null,
    url: normattiva('decreto.legge:2021-03-22;42'),
    note: '',
    verificatoIl: VERIFICA,
  },
  {
    codice: 'min-igiene-alimenti',
    ambito: 'ministero',
    titolo: 'Igiene generale degli alimenti (pagina del Ministero della Salute)',
    estremi: 'Ministero della Salute',
    articolo: null,
    url: 'https://www.salute.gov.it/new/it/tema/sistema-di-controllo-della-sicurezza-alimentare/igiene-generale-degli-alimenti/',
    note: 'Quadro del “pacchetto igiene” e norme collegate.',
    verificatoIl: VERIFICA,
  },
];
