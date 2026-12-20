/** Valore di una cella del confronto: true = compreso, false = non compreso, testo = così com'è. */
export type Valore = boolean | string;

export interface Piano {
  id: 'base' | 'pro' | 'completo';
  nome: string;
  consigliato: boolean;
  /** Una frase: a chi serve. */
  perChi: string;
  prezzo: Record<'mensile' | 'annuale', { importo: string; unita: string; nota: string }>;
  /** Riga sopra l'elenco delle funzioni. */
  introVoci: string;
  voci: readonly string[];
}

export interface RigaConfronto {
  nome: string;
  valori: Record<Piano['id'], Valore>;
}

// Schede e confronto: solo funzioni che esistono nel software (prove: ultima sezione di lavoro/software-fatti.md).
// Quelle che non ci sono ancora stanno solo in `inArrivo`.
const piani: readonly Piano[] = [
  {
    id: 'base',
    nome: 'Base',
    consigliato: false,
    perChi: 'Per chi ha un solo locale e vuole togliere i registri dalla carta.',
    prezzo: {
      mensile: { importo: '19\u00a0€', unita: 'al mese', nota: 'IVA esclusa' },
      annuale: { importo: '190\u00a0€', unita: "all'anno", nota: 'IVA esclusa, due mesi gratis' },
    },
    introVoci: 'Che cosa comprende:',
    voci: [
      '1 sede e 5 GB per i file',
      'Controlli di oggi e registri, anche senza rete',
      'Non conformità aperte da sole se un valore è fuori limite',
      'Piano HACCP, manuale e documenti con versioni e scadenze',
      'Formazione del personale',
      "Registri in PDF e pacchetto ZIP per l'ispezione",
    ],
  },
  {
    id: 'pro',
    nome: 'Pro',
    consigliato: true,
    perChi: 'Per chi ha due sedi o gestisce anche audit, report ed etichette.',
    prezzo: {
      mensile: { importo: '39\u00a0€', unita: 'al mese', nota: 'IVA esclusa' },
      annuale: { importo: '390\u00a0€', unita: "all'anno", nota: 'IVA esclusa, due mesi gratis' },
    },
    introVoci: "Tutto quello che c'è in Base, più:",
    voci: [
      '2 sedi e 25 GB per i file',
      'Calendario delle attività',
      'Audit interni con checklist',
      'Report e confronto tra le sedi',
      'Notifiche anche a programma chiuso',
      'Allergeni ed etichette',
    ],
  },
  {
    id: 'completo',
    nome: 'Completo',
    consigliato: false,
    perChi: 'Per chi ha cinque sedi o più.',
    prezzo: {
      mensile: { importo: '69\u00a0€', unita: 'al mese', nota: 'IVA esclusa' },
      annuale: { importo: '690\u00a0€', unita: "all'anno", nota: 'IVA esclusa, due mesi gratis' },
    },
    introVoci: "Tutto quello che c'è in Pro, più:",
    voci: [
      '5 sedi comprese invece di 2',
      '100 GB per i file invece di 25',
      'Ogni sede in più a 9 € al mese invece di 12 €',
    ],
  },
];

const tutti = { base: true, pro: true, completo: true } as const;
const daPro = { base: false, pro: true, completo: true } as const;

const gruppi: readonly { titolo: string; righe: readonly RigaConfronto[] }[] = [
  {
    titolo: 'Sedi, persone e spazio',
    righe: [
      { nome: 'Sedi comprese', valori: { base: '1', pro: '2', completo: '5' } },
      { nome: 'Ogni sede in più', valori: { base: '12\u00a0€ al mese', pro: '12\u00a0€ al mese', completo: '9\u00a0€ al mese' } },
      { nome: 'Utenti', valori: { base: 'Illimitati', pro: 'Illimitati', completo: 'Illimitati' } },
      { nome: 'Accessi per consulente e auditor', valori: { base: 'Illimitati', pro: 'Illimitati', completo: 'Illimitati' } },
      { nome: 'Spazio per i file', valori: { base: '5\u00a0GB', pro: '25\u00a0GB', completo: '100\u00a0GB' } },
      { nome: 'Riepilogo di tutte le sedi', valori: tutti },
    ],
  },
  {
    titolo: 'Controlli di ogni giorno',
    righe: [
      { nome: 'Controlli di oggi e registri', valori: tutti },
      { nome: 'Scansione QR dal telefono', valori: tutti },
      { nome: 'Controlli registrati anche senza rete', valori: tutti },
      { nome: 'Non conformità automatiche e manuali', valori: tutti },
      { nome: 'Pulsante Emergenza, per i guasti', valori: tutti },
      { nome: 'Notifiche anche a programma chiuso', valori: daPro },
    ],
  },
  {
    titolo: 'Piano, documenti e prodotti',
    righe: [
      { nome: 'Piano HACCP con revisioni approvate', valori: tutti },
      { nome: 'Documenti con versioni e scadenze', valori: tutti },
      { nome: 'Formazione del personale', valori: tutti },
      { nome: 'Lotti e tracciabilità', valori: tutti },
      { nome: 'Ricette e food cost', valori: tutti },
      { nome: 'Attrezzature e manutenzioni', valori: tutti },
      { nome: 'Calendario delle attività', valori: daPro },
      { nome: 'Allergeni ed etichette', valori: daPro },
      { nome: 'Qualifica dei fornitori', valori: daPro },
    ],
  },
  {
    titolo: 'Verifiche e ispezioni',
    righe: [
      { nome: 'Registri e piano in PDF', valori: tutti },
      { nome: 'Il tuo logo sui PDF', valori: tutti },
      { nome: "Pacchetto ZIP per l'ispezione", valori: tutti },
      { nome: 'Storico di chi ha fatto che cosa', valori: tutti },
      { nome: 'Audit interni con checklist', valori: daPro },
      { nome: 'Report e confronto tra le sedi', valori: daPro },
    ],
  },
];

export const prezzi = {
  titolo: 'Tre piani, da\u00a019\u00a0€ al\u00a0mese',
  testo: "Utenti illimitati in ogni piano. Paghi di mese in mese o una volta all'anno, IVA esclusa.",
  /** Ben visibile vicino al titolo o alle schede. La prova la attiviamo noi: non c'è iscrizione automatica. */
  prova: {
    titolo: 'Prova gratuita di 21\u00a0giorni',
    testo: 'Provi il piano Pro senza dare la carta. Chiedila nel messaggio del modulo: la attiviamo noi.',
  },
  /** `legenda`: solo per i lettori di schermo. `vantaggio`: accanto ad «Annuale». */
  periodo: { legenda: 'Ogni quanto paghi', mensile: 'Mensile', annuale: 'Annuale', vantaggio: 'Due mesi gratis' },
  consigliato: 'Consigliato',
  /** Uguale nelle tre schede. `etichetta` + nome del piano: nome accessibile del collegamento. */
  pulsante: { testo: 'Richiedi una demo', etichetta: 'Richiedi una demo del piano', href: '/richiedi-demo/' },
  piani,
  confronto: {
    titolo: 'Che cosa comprende ogni piano',
    /** Intestazione della prima colonna. */
    colonna: 'Funzione',
    /** Testo per i lettori di schermo al posto delle icone. */
    si: 'Compreso',
    no: 'Non compreso',
    gruppi,
  },
  /** Fuori dalle schede e dal confronto: funzioni non ancora disponibili. `piani`: dove saranno comprese. */
  inArrivo: {
    titolo: 'In arrivo',
    testo: 'Queste funzioni di intelligenza artificiale non sono ancora disponibili.',
    voci: [
      { nome: 'Lettura di documenti di trasporto e fatture', piani: 'Pro e Completo' },
      { nome: 'Domande sui tuoi dati', piani: 'Pro e Completo' },
    ],
  },
  domande: {
    titolo: 'Domande sui prezzi',
    voci: [
      {
        id: 'prova',
        domanda: 'Come funziona la prova gratuita?',
        risposta:
          'Compili il modulo e scrivi nel messaggio che vuoi la prova. La attiviamo noi: per 21 giorni usi il piano Pro. Alla fine scegli un piano, oppure ti fermi. Non parte nessun addebito, perché non ti abbiamo chiesto la carta.',
      },
      {
        id: 'iva',
        domanda: "L'IVA è compresa?",
        risposta: "No. Tutti i prezzi di questa pagina sono IVA esclusa, anche quelli delle sedi in più.",
      },
      {
        id: 'vincolo',
        domanda: 'Devo pagare un anno intero?',
        risposta:
          "No, scegli tu. Il mensile va di mese in mese. L'annuale si paga in una volta e costa come dieci mesi: 190 € con Base, 390 € con Pro, 690 € con Completo. Se smetti prima della fine dell'anno, la parte che resta non viene rimborsata.",
      },
      {
        id: 'sedi-in-piu',
        domanda: 'Quanto costa una sede in più?',
        risposta:
          '12 € al mese con Base e Pro, 9 € al mese con Completo. Base comprende 1 sede, Pro 2 e Completo 5. Per esempio, con cinque sedi Completo costa 69 € al mese, Pro 75 €.',
      },
      {
        id: 'dopo-la-richiesta',
        domanda: 'Che cosa succede dopo la richiesta?',
        risposta:
          "Ti scriviamo per metterci d'accordo sulla demo. Vedi il programma, fai le tue domande e decidi se partire con la prova gratuita o con un piano: li attiviamo noi. La richiesta non ti impegna a comprare.",
      },
    ],
  },
} as const;
