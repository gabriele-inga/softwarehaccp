/**
 * Etichetta UE di prodotto (F-304, corsia B): composizione delle indicazioni obbligatorie
 * dell'art. 9 Reg. (UE) 1169/2011 a partire dalla ricetta (F-300), dalle schede delle materie
 * prime (F-301), dal calcolo nutrizionale (F-302) e dagli allergeni (F-303). Funzioni pure.
 *
 * - Elenco ingredienti in ordine decrescente di peso al momento dell'uso (art. 18 par. 1).
 * - Semilavorati come ingredienti composti seguiti dai loro ingredienti (All. VII parte E).
 * - Allergeni evidenziati (art. 21) con `PAROLE_ALLERGENI`.
 * - QUID in percentuale (art. 22, All. VIII punti 3 e 4 a).
 * - Diciture delle date (All. X) e lotto preceduto da «L» (D.Lgs. 231/2017 art. 17 c. 4).
 * È un calcolo automatico da verificare: la responsabilità dei contenuti resta dell'operatore.
 * F-311: stessa composizione in inglese, tedesco, francese e spagnolo con le diciture ufficiali
 * del regolamento e le traduzioni dell'operatore (`traduzioni-etichetta.ts`).
 * Fonte: docs/ricerche/F-304-etichetta-ue.md, docs/ricerche/F-311-etichette-multilingua.md
 */
import Decimal from 'decimal.js';
import { z } from 'zod';
import { allergeniRicetta, type MateriaAllergeni, type RicettaAllergeni } from './allergeni.js';
import { CODICI_ALLERGENI, type CodiceAllergene } from './dati-normativi/allergeni-ue.js';
import { PAESI_MARCHIO } from './dati-normativi/marchio-identificazione.js';
import {
  contaminazioniDaDichiarare,
  DICITURE_SVIZZERA,
  LINGUE_MERCATO,
  MERCATI_VENDITA,
  PAESI_PRODUZIONE,
  VOCE_IMPORTATORE_UK,
} from './dati-normativi/mercati-etichetta.js';
import { NUTRIENTI_UE } from './dati-normativi/nutrienti-ue.js';
import { DICITURE_ETICHETTA, type DicitureLingua } from './dati-normativi/diciture-etichetta.js';
import { PAROLE_ALLERGENI, type ParoleAllergene } from './dati-normativi/parole-allergeni.js';
import {
  arrotondaNutriente,
  calcolaNutrizione,
  grammiMateria,
  type MateriaPerCalcolo,
  type RicettaPerCalcolo,
} from './nutrizione.js';
import {
  gtinEan13,
  LOTTO_GS1,
  gtinValido,
  stringaGs1128,
  TIPI_CODICE_ETICHETTA,
  uriDigitalLink,
} from './gs1.js';
import { LIVELLI_MAX_RICETTA } from './ricette.js';
import {
  LINGUE_ETICHETTA,
  pieno,
  traduciGrafo,
  type TraduzioniEtichetta,
} from './traduzioni-etichetta.js';

export * from './dati-normativi/parole-allergeni.js';
export * from './dati-normativi/diciture-etichetta.js';
export * from './dati-normativi/marchio-identificazione.js';
export * from './dati-normativi/mercati-etichetta.js';

/** Tipi di data dell'All. X: scadenza, TMC con il giorno, TMC «entro fine» mese. */
export const TIPI_DATA_ETICHETTA = ['scadenza', 'tmc', 'tmc_mese'] as const;
export type TipoDataEtichetta = (typeof TIPI_DATA_ETICHETTA)[number];
export const UNITA_QUANTITA_NETTA = ['g', 'ml'] as const;
/** F-335: base dei valori nutrizionali (art. 32 par. 2 Reg. UE 1169/2011). */
export const BASI_NUTRIZIONE = ['100g', '100ml'] as const;
export type BaseNutrizione = (typeof BASI_NUTRIZIONE)[number];
/** Limite tecnico della densità, non un valore normativo. */
export const DENSITA_MAX = 20;
/** Limite tecnico della durata (dieci anni), non un valore normativo. */
export const GIORNI_DURATA_MAX = 3650;

const testo = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => (s === '' ? null : s))
    .nullable();

const schemaDatiCompleti = z.object({
  denominazione: testo(200),
  quantitaNetta: z.number().positive().max(1_000_000).nullable(),
  unitaQuantita: z.enum(UNITA_QUANTITA_NETTA).nullable(),
  tipoData: z.enum(TIPI_DATA_ETICHETTA).nullable(),
  giorniDurata: z.number().int().min(0).max(GIORNI_DURATA_MAX).nullable(),
  conservazione: testo(500),
  istruzioniUso: testo(1000),
  operatore: testo(500),
  origine: testo(200),
  /** Righe dirette (materia prima o semilavorato) con indicazione quantitativa. */
  quid: z.array(z.uuid()).max(50),
  mostraNutrizione: z.boolean(),
  mostraTracce: z.boolean(),
  /** F-306: GTIN assegnato dall'operatore (vuoto: nessuno), con cifra di controllo valida. */
  gtin: z
    .string()
    .trim()
    .max(14)
    .transform((s) => (s === '' ? null : s))
    .nullable()
    .optional()
    .refine((g) => g === null || g === undefined || gtinValido(g), {
      message: 'GTIN non valido (cifre o cifra di controllo)',
    }),
  /** F-335: località e indirizzo dello stabilimento (D.Lgs. 145/2017 art. 3 e 4). */
  stabilimento: testo(500),
  /** L'operatore dichiara che non serve (art. 4 c. 3: coincide con l'operatore o è nel marchio). */
  stabilimentoOmesso: z.boolean(),
  /** F-335: marchio di identificazione, paese e numero insieme. */
  marchioPaese: z.enum(PAESI_MARCHIO).nullable(),
  marchioNumero: testo(30),
  nutrizionePer: z.enum(BASI_NUTRIZIONE),
  /** Grammi per millilitro: servono per i valori per 100 ml. */
  densitaGMl: z.number().positive().max(DENSITA_MAX).nullable(),
  /** F-337, Regno Unito: nome e indirizzo dell'importatore. */
  importatoreUk: testo(500),
  /** F-337, Svizzera: paese di produzione e origine degli ingredienti (OID art. 15 e 16). */
  paeseProduzione: z.enum(PAESI_PRODUZIONE).nullable(),
  origineIngredienti: testo(500),
  /** F-337, Svizzera: contaminazioni oltre soglia; `null` = non ancora valutate. */
  contaminazioni: z.array(z.enum(CODICI_ALLERGENI)).max(CODICI_ALLERGENI.length).nullable(),
});
export type DatiEtichetta = z.infer<typeof schemaDatiCompleti>;
/**
 * Corpo della richiesta: i campi di F-335 e F-337 possono mancare (app non ancora aggiornata) e in
 * quel caso restano quelli salvati, vedi `completaDatiEtichetta`.
 */
export const schemaDatiEtichetta = schemaDatiCompleti.partial({
  stabilimento: true,
  stabilimentoOmesso: true,
  marchioPaese: true,
  marchioNumero: true,
  nutrizionePer: true,
  densitaGMl: true,
  importatoreUk: true,
  paeseProduzione: true,
  origineIngredienti: true,
  contaminazioni: true,
});
export const completaDatiEtichetta = (
  nuovi: z.infer<typeof schemaDatiEtichetta>,
  salvati: DatiEtichetta,
): DatiEtichetta => ({
  ...nuovi,
  stabilimento: nuovi.stabilimento === undefined ? salvati.stabilimento : nuovi.stabilimento,
  stabilimentoOmesso: nuovi.stabilimentoOmesso ?? salvati.stabilimentoOmesso,
  marchioPaese: nuovi.marchioPaese === undefined ? salvati.marchioPaese : nuovi.marchioPaese,
  marchioNumero: nuovi.marchioNumero === undefined ? salvati.marchioNumero : nuovi.marchioNumero,
  nutrizionePer: nuovi.nutrizionePer ?? salvati.nutrizionePer,
  densitaGMl: nuovi.densitaGMl === undefined ? salvati.densitaGMl : nuovi.densitaGMl,
  importatoreUk: nuovi.importatoreUk === undefined ? salvati.importatoreUk : nuovi.importatoreUk,
  paeseProduzione:
    nuovi.paeseProduzione === undefined ? salvati.paeseProduzione : nuovi.paeseProduzione,
  origineIngredienti:
    nuovi.origineIngredienti === undefined ? salvati.origineIngredienti : nuovi.origineIngredienti,
  contaminazioni:
    nuovi.contaminazioni === undefined ? salvati.contaminazioni : nuovi.contaminazioni,
});
/** Forma in uscita (senza trasformazioni, per la serializzazione delle risposte). */
const schemaValoriEtichetta = z.object({
  denominazione: z.string().nullable(),
  quantitaNetta: z.number().nullable(),
  unitaQuantita: z.enum(UNITA_QUANTITA_NETTA).nullable(),
  tipoData: z.enum(TIPI_DATA_ETICHETTA).nullable(),
  giorniDurata: z.number().int().nullable(),
  conservazione: z.string().nullable(),
  istruzioniUso: z.string().nullable(),
  operatore: z.string().nullable(),
  origine: z.string().nullable(),
  quid: z.array(z.uuid()),
  mostraNutrizione: z.boolean(),
  mostraTracce: z.boolean(),
  gtin: z.string().nullable().optional(),
  stabilimento: z.string().nullable(),
  stabilimentoOmesso: z.boolean(),
  marchioPaese: z.enum(PAESI_MARCHIO).nullable(),
  marchioNumero: z.string().nullable(),
  nutrizionePer: z.enum(BASI_NUTRIZIONE),
  densitaGMl: z.number().nullable(),
  importatoreUk: z.string().nullable(),
  paeseProduzione: z.enum(PAESI_PRODUZIONE).nullable(),
  origineIngredienti: z.string().nullable(),
  contaminazioni: z.array(z.enum(CODICI_ALLERGENI)).nullable(),
});
export type DatiEtichettaInput = z.input<typeof schemaDatiEtichetta>;

/** Dati di etichetta vuoti (nessun valore predefinito per durate e diciture). */
export const ETICHETTA_VUOTA: DatiEtichetta = {
  denominazione: null,
  quantitaNetta: null,
  unitaQuantita: null,
  tipoData: null,
  giorniDurata: null,
  conservazione: null,
  istruzioniUso: null,
  operatore: null,
  origine: null,
  quid: [],
  mostraNutrizione: true,
  mostraTracce: false,
  gtin: null,
  stabilimento: null,
  stabilimentoOmesso: false,
  marchioPaese: null,
  marchioNumero: null,
  nutrizionePer: '100g',
  densitaGMl: null,
  importatoreUk: null,
  paeseProduzione: null,
  origineIngredienti: null,
  contaminazioni: null,
};

/** Parametri della singola stampa. */
/**
 * F-305: formati di stampa (scelti alla stampa, non salvati). Contenuto per formato:
 * docs/ricerche/F-305-formati-etichetta.md (art. 13 par. 3 e 5, art. 16 par. 2 Reg. 1169/2011;
 * art. 19 D.Lgs. 231/2017; art. 14 Codice del consumo). Misure e caratteri nei modelli PDF.
 */
export const FORMATI_ETICHETTA = [
  'completo',
  // F-336: completa, ma con le misure del supporto e il carattere che si adatta.
  'su_misura',
  'retro',
  'piccola',
  'minima',
  // F-336: solo una parte, per le confezioni che hanno già il resto stampato.
  'ingredienti',
  'nutrizione',
  'lotto_data',
  'sfuso',
  'peso_variabile',
] as const;
export type FormatoEtichetta = (typeof FORMATI_ETICHETTA)[number];

/** Formati che non portano il codice GS1 (F-306, F-336). */
export const FORMATI_SENZA_CODICE: readonly FormatoEtichetta[] = [
  'sfuso',
  'ingredienti',
  'nutrizione',
];

/** F-337: cartello italiano e prezzi in euro non si stampano per gli altri paesi. */
export const FORMATI_SOLO_UE: readonly FormatoEtichetta[] = ['sfuso', 'peso_variabile'];

/** Limite tecnico del peso alla stampa (100 kg) e del prezzo al kg, non valori normativi. */
const PESO_MAX_G = 100_000;
const PREZZO_MAX_KG = 100_000;

export const schemaStampaEtichetta = z.object({
  lotto: z.string().trim().min(1).max(40).nullable().optional(),
  dataProduzione: z.iso.date().nullable().optional(),
  formato: z.enum(FORMATI_ETICHETTA).optional(),
  /** F-305: peso netto della singola confezione a peso variabile, in grammi. */
  pesoNettoG: z.coerce.number().positive().max(PESO_MAX_G).optional(),
  /** F-305: prezzo al kg in euro (sfuso e peso variabile). */
  prezzoKg: z.coerce.number().min(0).max(PREZZO_MAX_KG).optional(),
  /** F-306: codice da stampare. */
  codice: z.enum(TIPI_CODICE_ETICHETTA).optional(),
  /** F-311: lingua dell'etichetta (italiano se assente). */
  lingua: z.enum(LINGUE_ETICHETTA).optional(),
  /** F-337: paese di vendita (Unione europea se assente). */
  mercato: z.enum(MERCATI_VENDITA).optional(),
});
export type StampaEtichetta = z.infer<typeof schemaStampaEtichetta>;

/** F-337: lingua o formato che non vanno bene per il paese di vendita, `null` se tutto torna. */
export function erroreMercato(
  s: Pick<StampaEtichetta, 'mercato' | 'lingua' | 'formato'>,
): 'lingua' | 'formato' | null {
  const mercato = s.mercato ?? 'ue';
  if (!LINGUE_MERCATO[mercato].includes(s.lingua ?? 'it')) return 'lingua';
  if (mercato !== 'ue' && FORMATI_SOLO_UE.includes(s.formato ?? 'completo')) return 'formato';
  return null;
}

/** Indicazioni da completare prima di stampare (art. 9 par. 1 e art. 17 D.Lgs. 231/2017). */
export const MANCANZE_ETICHETTA = [
  'denominazione',
  'quantita_netta',
  'data',
  'conservazione',
  'operatore',
  'stabilimento',
  'importatore_uk',
  'paese_produzione',
  'contaminazioni',
  'lotto',
  'nutrizione',
  'densita',
  'allergeni_non_indicati',
  'pesi_non_ricavabili',
  'gtin',
  'lotto_codice',
  'traduzione',
] as const;
export type MancanzaEtichetta = (typeof MANCANZE_ETICHETTA)[number];
/** Descrizioni per il PDF (il web usa i testi di `i18n/it/etichette.ts`). */
export const DESCRIZIONI_MANCANZE_ETICHETTA: Readonly<Record<MancanzaEtichetta, string>> = {
  denominazione: 'denominazione dell’alimento',
  quantita_netta: 'quantità netta',
  data: 'tipo di data e giorni di durata',
  conservazione: 'condizioni di conservazione (obbligatorie con la data di scadenza)',
  operatore: 'nome e indirizzo dell’operatore',
  stabilimento:
    'sede dello stabilimento di produzione o confezionamento (D.Lgs. 145/2017), se non coincide con l’operatore',
  importatore_uk:
    'nome e indirizzo dell’importatore nel Regno Unito, se l’operatore non è stabilito lì',
  paese_produzione: 'paese di produzione (obbligatorio in Svizzera)',
  contaminazioni:
    'valutazione delle contaminazioni involontarie sopra i limiti svizzeri (OID art. 11)',
  lotto: 'lotto',
  nutrizione: 'dichiarazione nutrizionale (dati delle materie prime incompleti)',
  densita: 'densità del prodotto, per i valori nutrizionali per 100 ml',
  allergeni_non_indicati: 'allergeni non indicati in alcune materie prime',
  pesi_non_ricavabili: 'pesi non ricavabili: ordine degli ingredienti non affidabile',
  gtin: 'GTIN per il codice scelto (l’EAN-13 richiede un GTIN-13)',
  traduzione:
    'traduzioni mancanti (denominazione, ingredienti, conservazione, istruzioni o origine): resta il testo italiano',
  lotto_codice:
    'lotto con caratteri non ammessi nei codici GS1 (fino a 20 tra lettere senza accenti, cifre e ! " % & \' * + , - . / : ; < = > ? _): escluso dal codice',
};

const schemaSegmento = z.object({ testo: z.string(), evidenza: z.boolean() });
export type Segmento = z.infer<typeof schemaSegmento>;

/** Indicazione con la sua voce in grassetto. */
const schemaVoceTesto = z.object({ voce: z.string(), testo: z.string() }).nullable();

export const schemaEtichettaComposta = z
  .object({
    formato: z.enum(FORMATI_ETICHETTA),
    /** F-337: paese di vendita. */
    mercato: z.enum(MERCATI_VENDITA),
    /** F-311: lingua e intestazioni ufficiali (art. 18, capo IV sez. 3 e art. 32). */
    lingua: z.enum(LINGUE_ETICHETTA),
    intestazioni: z.object({ ingredienti: z.string(), nutrizione: z.string() }),
    /** `null` sul retro: la denominazione va sul fronte (art. 13 par. 5). */
    denominazione: z.string().nullable(),
    ingredienti: z.array(schemaSegmento),
    /** Formato minimo senza elenco: «Contiene: …» (art. 21 par. 1, secondo comma). */
    contiene: z.string().nullable(),
    prezzo: z.object({ perKg: z.string(), totale: z.string().nullable() }).nullable(),
    /** F-306: codice da stampare; `valore` è il dato codificato, `testo` quello leggibile. */
    codice: z
      .object({
        tipo: z.enum(['ean13', 'gs1_128', 'digital_link']),
        valore: z.string(),
        testo: z.string(),
      })
      .nullable(),
    tracce: z.string().nullable(),
    quantitaNetta: z.string().nullable(),
    /** `null` finché non c'è la data di produzione (anteprima). */
    data: z.object({ dicitura: z.string(), valore: z.string() }).nullable(),
    lotto: z.string().nullable(),
    conservazione: z.string().nullable(),
    istruzioniUso: z.string().nullable(),
    operatore: z.string().nullable(),
    /** F-335: sede dello stabilimento, solo sull'etichetta in italiano. */
    stabilimento: z.string().nullable(),
    /** F-335: marchio di identificazione (ovale con paese, numero e sigla dell'Unione). */
    marchio: z.object({ paese: z.string(), numero: z.string() }).nullable(),
    origine: z.string().nullable(),
    /** F-337, Regno Unito: accanto all'operatore. */
    importatore: schemaVoceTesto,
    /** F-337, Svizzera: accanto all'origine. */
    produzione: schemaVoceTesto,
    origineIngredienti: schemaVoceTesto,
    nutrizione: z
      .object({
        riferimento: z.string(),
        /** `nome` comprende già «di cui» (All. XV); `diCui` serve al rientro. */
        righe: z.array(z.object({ nome: z.string(), valore: z.string(), diCui: z.boolean() })),
      })
      .nullable(),
    mancanze: z.array(z.enum(MANCANZE_ETICHETTA)),
  })
  .meta({ id: 'EtichettaComposta' });
export type EtichettaComposta = z.infer<typeof schemaEtichettaComposta>;

export const schemaRigaQuid = z.object({
  id: z.uuid(),
  nome: z.string(),
  tipo: z.enum(['materia', 'semilavorato']),
});
export const schemaEtichettaProdotto = z
  .object({
    ricettaId: z.uuid(),
    dati: schemaValoriEtichetta,
    salvata: z.boolean(),
    /** Righe dirette selezionabili per il QUID. */
    righe: z.array(schemaRigaQuid),
    /** F-335: indirizzi e numeri di riconoscimento delle sedi, da proporre a chi compila. */
    proposte: z.object({
      stabilimenti: z.array(z.string()),
      riconoscimenti: z.array(z.string()),
    }),
    anteprima: schemaEtichettaComposta,
    /** F-309: pagina pubblica attiva (token del link e data di attivazione), `null` se spenta. */
    pubblica: z.object({ token: z.string(), dal: z.string() }).nullable(),
  })
  .meta({ id: 'EtichettaProdotto' });

/**
 * F-309: pagina pubblica (e-label) — solo informazioni già in etichetta: mai lotto, date,
 * costi, fornitori, quantità della ricetta, identificativi interni o mancanze.
 * Fonte: docs/ricerche/F-309-e-label.md
 */
export const schemaEtichettaPubblica = z
  .object({
    denominazione: z.string(),
    ingredienti: z.array(schemaSegmento),
    /** «Contiene: …» con gli allergeni del prodotto, `null` se non ce ne sono. */
    contiene: z.string().nullable(),
    tracce: z.string().nullable(),
    quantitaNetta: z.string().nullable(),
    conservazione: z.string().nullable(),
    istruzioniUso: z.string().nullable(),
    operatore: z.string().nullable(),
    stabilimento: z.string().nullable(),
    origine: z.string().nullable(),
    nutrizione: schemaEtichettaComposta.shape.nutrizione,
  })
  .meta({ id: 'EtichettaPubblica' });
export type EtichettaPubblica = z.infer<typeof schemaEtichettaPubblica>;

/** Dalla composizione completa e da quella minima (per «Contiene») ai soli campi pubblici. */
export function etichettaPubblica(
  completa: EtichettaComposta,
  minima: EtichettaComposta,
): EtichettaPubblica {
  return {
    denominazione: completa.denominazione ?? '',
    ingredienti: completa.ingredienti,
    contiene: minima.contiene,
    tracce: completa.tracce,
    quantitaNetta: completa.quantitaNetta,
    conservazione: completa.conservazione,
    istruzioniUso: completa.istruzioniUso,
    operatore: completa.operatore,
    stabilimento: completa.stabilimento,
    origine: completa.origine,
    nutrizione: completa.nutrizione,
  };
}
export type EtichettaProdotto = z.infer<typeof schemaEtichettaProdotto>;

type Ricetta = RicettaPerCalcolo & RicettaAllergeni;
type Materia = MateriaPerCalcolo & MateriaAllergeni;

export interface VoceIngrediente {
  /** Materia prima o semilavorato della riga. */
  id: string;
  nome: string;
  /** Grammi al momento dell'uso; `null` se non ricavabili. */
  grammi: number | null;
  allergeni: readonly CodiceAllergene[] | null;
  /** Ingredienti del semilavorato (ingrediente composto), in ordine di peso. */
  componenti: VoceIngrediente[] | null;
}

export interface ElencoIngredienti {
  voci: VoceIngrediente[];
  /** Tutti i pesi dell'albero sono noti: l'ordine è affidabile. */
  pesiNoti: boolean;
}

const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

/** Ingredienti della ricetta `id` raggruppati per riga e ordinati per peso decrescente. */
export function elencoIngredienti(
  id: string,
  ricette: ReadonlyMap<string, Ricetta>,
  materie: ReadonlyMap<string, Materia>,
): ElencoIngredienti {
  let pesiNoti = true;
  const visita = (rid: string, percorso: readonly string[]): VoceIngrediente[] => {
    const r = ricette.get(rid);
    if (!r) {
      pesiNoti = false;
      return [];
    }
    const voci = new Map<string, VoceIngrediente>();
    r.righe.forEach((riga) => {
      let voce: VoceIngrediente | null = null;
      if (riga.materiaPrimaId !== null) {
        const m = materie.get(riga.materiaPrimaId);
        if (!m) {
          pesiNoti = false;
          return;
        }
        voce = {
          id: riga.materiaPrimaId,
          nome: m.nome,
          grammi: grammiMateria(riga, m),
          allergeni: m.allergeni,
          componenti: null,
        };
      } else if (riga.sottoRicettaId !== null) {
        const sid = riga.sottoRicettaId;
        const s = ricette.get(sid);
        if (!s || percorso.includes(sid) || percorso.length >= LIVELLI_MAX_RICETTA) {
          pesiNoti = false;
          return;
        }
        const q = new D(riga.quantita);
        const g = riga.unita === 'g' ? q : riga.unita === 'kg' ? q.mul(1000) : null;
        voce = {
          id: sid,
          nome: s.nome,
          grammi: g ? g.toNumber() : null,
          allergeni: null,
          componenti: visita(sid, [...percorso, sid]),
        };
      }
      if (!voce) return;
      if (voce.grammi === null) pesiNoti = false;
      const prima = voci.get(voce.id);
      if (prima)
        prima.grammi =
          prima.grammi === null || voce.grammi === null
            ? null
            : new D(prima.grammi).add(voce.grammi).toNumber();
      else voci.set(voce.id, voce);
    });
    // Ordinamento stabile: a parità di peso (o senza peso) resta l'ordine della ricetta.
    return [...voci.values()].sort(
      (a, b) => (b.grammi ?? Number.NEGATIVE_INFINITY) - (a.grammi ?? Number.NEGATIVE_INFINITY),
    );
  };
  const voci = visita(id, [id]);
  return { voci, pesiNoti };
}

/** Numero con la virgola decimale, senza zeri finali (es. 12,5 · 250). */
export function numeroIt(n: number, decimali = 3): string {
  return new D(n).toDecimalPlaces(decimali).toString().replace('.', ',');
}

const IT = DICITURE_ETICHETTA.it;
/** Numero con il separatore decimale della lingua. */
const numeroIn = (d: DicitureLingua, n: number, decimali = 3) =>
  numeroIt(n, decimali).replace(',', d.separatoreDecimale);

/**
 * Testo QUID della voce: percentuale sul peso degli ingredienti (All. VIII p. 3 a) o, con resa
 * sotto il 100 %, sul prodotto finito (p. 4 a); oltre il 100 % grammi per 100 g di prodotto.
 * Decimali: interi da 10 % in su, uno sotto (scelta di presentazione, F-304).
 */
export function testoQuid(
  grammi: number,
  pesoIngredienti: number,
  resa: number | null,
  lingua: DicitureLingua = IT,
): string {
  const base =
    resa !== null && resa < 100
      ? new D(pesoIngredienti).mul(resa).div(100)
      : new D(pesoIngredienti);
  const p = new D(grammi).mul(100).div(base);
  const dec = p.gte(10) ? 0 : 1;
  const t = numeroIn(lingua, p.toDecimalPlaces(dec).toNumber(), dec);
  // Oltre il 100 %: in italiano per esteso, nelle altre lingue in forma simbolica.
  if (!p.gt(100)) return `${t}%`;
  return lingua === IT ? `${t} g per 100 g di prodotto finito` : `${t} g / 100 g`;
}

const LETTERA = /[\p{L}\p{N}]/u;

/** Segmenti del nome con le parole degli allergeni evidenziate o la denominazione aggiunta. */
export function evidenziaAllergeni(
  nome: string,
  allergeni: readonly CodiceAllergene[] | null,
  parole: Readonly<Record<CodiceAllergene, ParoleAllergene>> = PAROLE_ALLERGENI,
  locale = 'it',
): Segmento[] {
  if (!allergeni || allergeni.length === 0) return [{ testo: nome, evidenza: false }];
  const basso = nome.toLocaleLowerCase(locale);
  const intervalli: [number, number][] = [];
  const aggiunti: string[] = [];
  for (const a of allergeni) {
    let trovato = false;
    for (const p of parole[a].parole) {
      let i = basso.indexOf(p);
      while (i >= 0) {
        if (i === 0 || !LETTERA.test(basso.charAt(i - 1))) {
          let fine = i + p.length;
          while (fine < nome.length && LETTERA.test(nome.charAt(fine))) fine++;
          intervalli.push([i, fine]);
          trovato = true;
        }
        i = basso.indexOf(p, i + 1);
      }
    }
    if (!trovato) aggiunti.push(parole[a].breve);
  }
  intervalli.sort((x, y) => x[0] - y[0]);
  const fusi: [number, number][] = [];
  for (const x of intervalli) {
    const u = fusi.at(-1);
    if (u && x[0] <= u[1]) u[1] = Math.max(u[1], x[1]);
    else fusi.push([x[0], x[1]]);
  }
  const out: Segmento[] = [];
  let pos = 0;
  for (const [i, f] of fusi) {
    if (i > pos) out.push({ testo: nome.slice(pos, i), evidenza: false });
    out.push({ testo: nome.slice(i, f), evidenza: true });
    pos = f;
  }
  if (pos < nome.length) out.push({ testo: nome.slice(pos), evidenza: false });
  if (aggiunti.length > 0) {
    out.push({ testo: ' (', evidenza: false });
    aggiunti.forEach((b, k) => {
      if (k > 0) out.push({ testo: ', ', evidenza: false });
      out.push({ testo: b, evidenza: true });
    });
    out.push({ testo: ')', evidenza: false });
  }
  return out;
}

/** Unisce i segmenti contigui con la stessa evidenza. */
function compatta(s: readonly Segmento[]): Segmento[] {
  const out: Segmento[] = [];
  for (const x of s) {
    const u = out.at(-1);
    if (u && u.evidenza === x.evidenza) u.testo += x.testo;
    else if (x.testo !== '') out.push({ ...x });
  }
  return out;
}

/** Segmenti dell'elenco degli ingredienti, con QUID sulle voci di primo livello indicate. */
export function segmentiIngredienti(
  voci: readonly VoceIngrediente[],
  quid: ReadonlyMap<string, string> = new Map(),
  lingua: DicitureLingua = IT,
): Segmento[] {
  const out: Segmento[] = [];
  voci.forEach((v, k) => {
    if (k > 0) out.push({ testo: ', ', evidenza: false });
    out.push(...evidenziaAllergeni(v.nome, v.allergeni, lingua.allergeni, lingua.locale));
    const q = quid.get(v.id);
    if (q) out.push({ testo: ` ${q}`, evidenza: false });
    if (v.componenti && v.componenti.length > 0) {
      out.push({ testo: ' (', evidenza: false });
      out.push(...segmentiIngredienti(v.componenti, new Map(), lingua));
      out.push({ testo: ')', evidenza: false });
    }
  });
  return compatta(out);
}

const due = (n: number) => String(n).padStart(2, '0');

/** Dicitura e data dell'All. X dalla data di produzione e dai giorni di durata. */
export function dataEtichetta(
  tipo: TipoDataEtichetta,
  dataProduzione: string,
  giorni: number,
  lingua: DicitureLingua = IT,
): { dicitura: string; valore: string } {
  const d = new Date(`${dataProduzione}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + giorni);
  const g = due(d.getUTCDate());
  const m = due(d.getUTCMonth() + 1);
  const a = d.getUTCFullYear();
  if (tipo === 'scadenza') return { dicitura: lingua.date.scadenza, valore: `${g}/${m}/${a}` };
  if (tipo === 'tmc') return { dicitura: lingua.date.tmc, valore: `${g}/${m}/${a}` };
  return { dicitura: lingua.date.tmcMese, valore: `${m}/${a}` };
}

/**
 * Righe della dichiarazione nutrizionale obbligatoria, `null` se incompleta. Per 100 ml (F-335) i
 * valori per 100 g si moltiplicano per la densità in g/ml, prima di arrotondare.
 */
function righeNutrizione(
  id: string,
  ricette: ReadonlyMap<string, Ricetta>,
  materie: ReadonlyMap<string, Materia>,
  lingua: DicitureLingua,
  densita: number | null,
): NonNullable<EtichettaComposta['nutrizione']> | null {
  const n = calcolaNutrizione(id, ricette, materie);
  const v = n.per100g;
  if (!v) return null;
  const obbligatori = NUTRIENTI_UE.filter((x) => x.obbligatorio);
  if (obbligatori.some((x) => !v[x.codice].completo)) return null;
  const testoDi = (c: (typeof obbligatori)[number]['codice']) =>
    arrotondaNutriente(c, new D(v[c].valore).mul(densita ?? 1).toNumber()).testo.replace(
      ',',
      lingua.separatoreDecimale,
    );
  const righe = [
    {
      nome: lingua.nutrienti.energia_kj,
      valore: `${testoDi('energia_kj')} kJ / ${testoDi('energia_kcal')} kcal`,
      diCui: false,
    },
    ...obbligatori
      .filter((x) => x.unita === 'g')
      .map((x) => ({
        // Il nome della lingua comprende già «di cui» (All. XV).
        nome: lingua.nutrienti[x.codice],
        valore: `${testoDi(x.codice)} g`,
        diCui: x.diCui,
      })),
  ];
  return { riferimento: densita === null ? '100 g' : '100 ml', righe };
}

/** Nome del paese nella lingua dell'etichetta, o la sua sigla se il sistema non lo conosce. */
const nomePaese = (codice: string, locale: string): string =>
  new Intl.DisplayNames(locale, { type: 'region' }).of(codice) ?? codice;

/**
 * Compone l'etichetta della ricetta `id` con i dati salvati e i parametri della stampa. F-311:
 * con `traduzioni` (lingua diversa dall'italiano) usa i testi tradotti dall'operatore e le
 * diciture ufficiali della lingua; dove manca una traduzione resta l'italiano e lo segnala.
 */
export function componiEtichetta(
  id: string,
  ricetteIt: ReadonlyMap<string, Ricetta>,
  materieIt: ReadonlyMap<string, Materia>,
  datiIt: DatiEtichetta,
  stampa: StampaEtichetta = {},
  traduzioni?: TraduzioniEtichetta,
): EtichettaComposta {
  const codiceLingua = traduzioni?.lingua ?? 'it';
  const lingua = DICITURE_ETICHETTA[codiceLingua];
  const mancanze = new Set<MancanzaEtichetta>();
  let ricette = ricetteIt;
  let materie = materieIt;
  let dati = datiIt;
  let mancanti = new Set<string>();
  if (traduzioni) {
    ({ ricette, materie, mancanti } = traduciGrafo(ricetteIt, materieIt, traduzioni));
    const t = traduzioni.ricette.get(id);
    const tradotto = (it: string | null, x: string | null | undefined) => {
      if (it === null) return null;
      const v = pieno(x);
      if (!v) mancanze.add('traduzione');
      return v ?? it;
    };
    dati = {
      ...datiIt,
      denominazione: tradotto(datiIt.denominazione, t?.nome),
      conservazione: tradotto(datiIt.conservazione, t?.conservazione),
      istruzioniUso: tradotto(datiIt.istruzioniUso, t?.istruzioniUso),
    };
    // L'origine non ha una traduzione salvata: resta il testo italiano, da tradurre.
    if (datiIt.origine) mancanze.add('traduzione');
  }
  const mercato = stampa.mercato ?? 'ue';
  // F-337: anche l'origine degli ingredienti resta in italiano.
  if (mercato === 'ch' && traduzioni && datiIt.origineIngredienti) mancanze.add('traduzione');
  const r = ricette.get(id);
  const elenco = elencoIngredienti(id, ricette, materie);
  if (!elenco.pesiNoti) mancanze.add('pesi_non_ricavabili');
  const usaNonTradotte = (voci: readonly VoceIngrediente[]): boolean =>
    voci.some((v) => mancanti.has(v.id) || usaNonTradotte(v.componenti ?? []));
  if (usaNonTradotte(elenco.voci)) mancanze.add('traduzione');
  const peso = elenco.pesiNoti
    ? elenco.voci.reduce((t, v) => t.add(v.grammi ?? 0), new D(0)).toNumber()
    : null;
  const quid = new Map<string, string>();
  for (const v of elenco.voci)
    if (dati.quid.includes(v.id) && v.grammi !== null && peso)
      quid.set(v.id, testoQuid(v.grammi, peso, r?.resaPercentuale ?? null, lingua));

  const allergeni = allergeniRicetta(id, ricette, materie);
  if (allergeni.nonIndicati.length > 0) mancanze.add('allergeni_non_indicati');
  const nomi = (c: readonly CodiceAllergene[]) =>
    c.map((a) => lingua.allergeni[a].breve).join(', ');
  // F-337: in Svizzera le contaminazioni oltre soglia si dichiarano sempre, le altre volendo.
  const contaminazioni =
    mercato === 'ch'
      ? contaminazioniDaDichiarare(dati.contaminazioni ?? [], allergeni.contiene)
      : [];
  if (mercato === 'ch' && dati.contaminazioni === null) mancanze.add('contaminazioni');
  const possibili = CODICI_ALLERGENI.filter(
    (a) => contaminazioni.includes(a) || (dati.mostraTracce && allergeni.tracce.includes(a)),
  );
  const tracce = possibili.length > 0 ? `${lingua.puoContenere}: ${nomi(possibili)}.` : null;

  // La denominazione mancante si segnala sul testo italiano (la traduzione è «traduzione»).
  const denominazione = dati.denominazione ?? r?.nome ?? '';
  if (!datiIt.denominazione) mancanze.add('denominazione');
  const quantitaNetta =
    dati.quantitaNetta !== null && dati.unitaQuantita !== null
      ? `${numeroIn(lingua, dati.quantitaNetta)} ${dati.unitaQuantita}`
      : null;
  if (!quantitaNetta) mancanze.add('quantita_netta');
  const data =
    dati.tipoData && dati.giorniDurata !== null && stampa.dataProduzione
      ? dataEtichetta(dati.tipoData, stampa.dataProduzione, dati.giorniDurata, lingua)
      : null;
  if (!dati.tipoData || dati.giorniDurata === null) mancanze.add('data');
  // All. X p. 2 b): la data di scadenza è seguita dalle condizioni di conservazione.
  if (dati.tipoData === 'scadenza' && !dati.conservazione) mancanze.add('conservazione');
  if (!dati.operatore) mancanze.add('operatore');
  // F-337: il Regno Unito vuole l'importatore se l'operatore non è stabilito lì (art. 8 par. 1).
  if (mercato === 'uk' && !dati.importatoreUk) mancanze.add('importatore_uk');
  const svizzera =
    mercato === 'ch' && codiceLingua !== 'en' && codiceLingua !== 'es'
      ? DICITURE_SVIZZERA[codiceLingua]
      : null;
  if (svizzera && !dati.paeseProduzione) mancanze.add('paese_produzione');
  // F-335: il D.Lgs. 145/2017 vale per i prodotti venduti in Italia, quindi per l'etichetta in
  // italiano; con il marchio di identificazione la sede si può omettere (art. 4 c. 3).
  const inItaliano = codiceLingua === 'it' && mercato === 'ue';
  const marchio =
    dati.marchioPaese && dati.marchioNumero
      ? { paese: dati.marchioPaese, numero: dati.marchioNumero }
      : null;
  if (inItaliano && !dati.stabilimento && !dati.stabilimentoOmesso && !marchio)
    mancanze.add('stabilimento');
  const lotto = stampa.lotto ? `L ${stampa.lotto}` : null;
  // Alla stampa: lotto non richiesto se la data riporta giorno e mese (art. 17 c. 7 a).
  if (stampa.dataProduzione && !lotto && (!data || dati.tipoData === 'tmc_mese'))
    mancanze.add('lotto');
  const perMl = dati.nutrizionePer === '100ml';
  const senzaDensita = perMl && dati.densitaGMl === null;
  // F-336: chi sceglie il modello dei soli valori li vuole anche se l'etichetta completa non li ha.
  const vuoleNutrizione = dati.mostraNutrizione || stampa.formato === 'nutrizione';
  const nutrizione =
    vuoleNutrizione && !senzaDensita
      ? righeNutrizione(id, ricette, materie, lingua, perMl ? dati.densitaGMl : null)
      : null;
  if (vuoleNutrizione && senzaDensita) mancanze.add('densita');
  else if (vuoleNutrizione && !nutrizione) mancanze.add('nutrizione');

  const completa: EtichettaComposta = {
    formato: 'completo',
    mercato,
    lingua: codiceLingua,
    intestazioni: {
      ingredienti: lingua.ingredienti,
      nutrizione: `${lingua.nutrizione} ${perMl ? lingua.per100ml : lingua.per100g}`,
    },
    denominazione,
    ingredienti: segmentiIngredienti(elenco.voci, quid, lingua),
    contiene: null,
    prezzo: null,
    codice: null,
    tracce,
    quantitaNetta,
    data,
    lotto,
    conservazione: dati.conservazione,
    istruzioniUso: dati.istruzioniUso,
    operatore: dati.operatore,
    stabilimento: inItaliano && !dati.stabilimentoOmesso ? dati.stabilimento : null,
    marchio,
    origine: dati.origine,
    importatore:
      mercato === 'uk' && dati.importatoreUk
        ? { voce: VOCE_IMPORTATORE_UK, testo: dati.importatoreUk }
        : null,
    produzione:
      svizzera && dati.paeseProduzione
        ? {
            voce: svizzera.paeseProduzione,
            testo:
              dati.paeseProduzione === 'EU'
                ? svizzera.unione
                : nomePaese(dati.paeseProduzione, lingua.locale),
          }
        : null,
    origineIngredienti:
      svizzera && dati.origineIngredienti
        ? { voce: svizzera.origineIngredienti, testo: dati.origineIngredienti }
        : null,
    nutrizione,
    mancanze: MANCANZE_ETICHETTA.filter((m) => mancanze.has(m)),
  };
  const presenti =
    allergeni.contiene.length > 0 ? `${lingua.contiene}: ${nomi(allergeni.contiene)}.` : null;
  return conCodice(perFormato(completa, stampa, presenti), dati, stampa);
}

/** Giorno della data in etichetta (AAAA-MM-GG); per «entro fine» l'ultimo del mese. */
function giornoData(dati: DatiEtichetta, stampa: StampaEtichetta): string | null {
  if (!dati.tipoData || dati.giorniDurata === null || !stampa.dataProduzione) return null;
  const d = new Date(`${stampa.dataProduzione}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dati.giorniDurata);
  if (dati.tipoData === 'tmc_mese') d.setUTCMonth(d.getUTCMonth() + 1, 0);
  return d.toISOString().slice(0, 10);
}

/** F-306: aggiunge il codice GS1 scelto alla stampa (mai sui formati che non lo portano). */
function conCodice(
  e: EtichettaComposta,
  dati: DatiEtichetta,
  stampa: StampaEtichetta,
): EtichettaComposta {
  const tipo = stampa.codice ?? 'nessuno';
  if (tipo === 'nessuno' || FORMATI_SENZA_CODICE.includes(e.formato)) return e;
  const gtin = dati.gtin && gtinValido(dati.gtin) ? dati.gtin : null;
  const ean = gtin ? gtinEan13(gtin) : null;
  if (!gtin || (tipo === 'ean13' && !ean))
    return {
      ...e,
      mancanze: MANCANZE_ETICHETTA.filter((m) => m === 'gtin' || e.mancanze.includes(m)),
    };
  const giorno = giornoData(dati, stampa);
  const d = {
    gtin,
    data: giorno
      ? { tipo: dati.tipoData === 'scadenza' ? ('scadenza' as const) : ('tmc' as const), giorno }
      : null,
    pesoNettoG: e.formato === 'peso_variabile' ? (stampa.pesoNettoG ?? null) : null,
    lotto: stampa.lotto ?? null,
  };
  if (tipo === 'ean13' && ean) return { ...e, codice: { tipo, valore: ean, testo: ean } };
  // Lotto con caratteri fuori dall'AI 10: escluso dal codice, e lo si dice.
  const mancanze =
    d.lotto && !LOTTO_GS1.test(d.lotto)
      ? MANCANZE_ETICHETTA.filter((m) => m === 'lotto_codice' || e.mancanze.includes(m))
      : e.mancanze;
  const v = tipo === 'gs1_128' ? stringaGs1128(d) : uriDigitalLink(d);
  return {
    ...e,
    codice: { tipo: tipo === 'gs1_128' ? 'gs1_128' : 'digital_link', valore: v, testo: v },
    mancanze,
  };
}

/** Euro con due decimali e virgola, arrotondati al centesimo (metà verso l'alto). */
const euro = (d: InstanceType<typeof D>) => {
  const [i, f = ''] = d.toDecimalPlaces(2).toFixed(2).split('.');
  return `€ ${i ?? '0'},${f}`;
};

/** Indicazioni richieste da ciascun formato (le altre mancanze non si segnalano). */
const MANCANZE_FORMATO: Readonly<Record<FormatoEtichetta, readonly MancanzaEtichetta[]>> = {
  completo: MANCANZE_ETICHETTA,
  su_misura: MANCANZE_ETICHETTA,
  piccola: MANCANZE_ETICHETTA,
  peso_variabile: MANCANZE_ETICHETTA,
  // Denominazione e quantità netta stanno sul fronte, nello stesso campo visivo.
  retro: MANCANZE_ETICHETTA.filter((m) => m !== 'denominazione' && m !== 'quantita_netta'),
  // Art. 16 par. 2: solo denominazione, allergeni, quantità netta, data.
  minima: [
    'denominazione',
    'quantita_netta',
    'data',
    'contaminazioni',
    'allergeni_non_indicati',
    'gtin',
    'traduzione',
  ],
  // Art. 19 c. 2 D.Lgs. 231/2017: denominazione, ingredienti con allergeni.
  sfuso: ['denominazione', 'allergeni_non_indicati', 'pesi_non_ricavabili', 'traduzione'],
  // F-336: il resto è già sulla confezione, si segnala solo ciò che questa etichetta riporta.
  ingredienti: ['contaminazioni', 'allergeni_non_indicati', 'pesi_non_ricavabili', 'traduzione'],
  nutrizione: ['nutrizione', 'densita'],
  lotto_data: ['data', 'lotto', 'gtin', 'lotto_codice'],
};

/** Etichetta senza indicazioni, da cui partono i formati che ne riportano solo una parte. */
const SENZA_INDICAZIONI = {
  denominazione: null,
  ingredienti: [],
  contiene: null,
  tracce: null,
  quantitaNetta: null,
  data: null,
  lotto: null,
  conservazione: null,
  istruzioniUso: null,
  operatore: null,
  stabilimento: null,
  marchio: null,
  origine: null,
  importatore: null,
  produzione: null,
  origineIngredienti: null,
  nutrizione: null,
  prezzo: null,
} satisfies Partial<EtichettaComposta>;

/** F-336: un modello parziale senza i suoi dati: non c'è niente da stampare. */
export const etichettaVuota = (e: EtichettaComposta): boolean =>
  e.codice === null &&
  (Object.keys(SENZA_INDICAZIONI) as (keyof typeof SENZA_INDICAZIONI)[]).every((k) => {
    const v = e[k];
    return v === null || (Array.isArray(v) && v.length === 0);
  });

/** Adatta l'etichetta completa al formato scelto (F-305). */
function perFormato(
  e: EtichettaComposta,
  stampa: StampaEtichetta,
  contiene: string | null,
): EtichettaComposta {
  const formato = stampa.formato ?? 'completo';
  const kg = stampa.prezzoKg === undefined ? null : new D(stampa.prezzoKg);
  let mancanze = e.mancanze.filter((m) => MANCANZE_FORMATO[formato].includes(m));
  switch (formato) {
    case 'completo':
    case 'su_misura':
    case 'piccola':
      return { ...e, formato, mancanze };
    case 'ingredienti':
      return {
        ...e,
        ...SENZA_INDICAZIONI,
        formato,
        ingredienti: e.ingredienti,
        tracce: e.tracce,
        mancanze,
      };
    case 'nutrizione':
      return { ...e, ...SENZA_INDICAZIONI, formato, nutrizione: e.nutrizione, mancanze };
    case 'lotto_data':
      return { ...e, ...SENZA_INDICAZIONI, formato, data: e.data, lotto: e.lotto, mancanze };
    case 'retro':
      return { ...e, formato, denominazione: null, quantitaNetta: null, mancanze };
    case 'minima':
      return {
        ...e,
        formato,
        ingredienti: [],
        contiene,
        // OID art. 3 c. 4: anche sulle confezioni minime restano le indicazioni dell'art. 11.
        tracce: e.mercato === 'ch' ? e.tracce : null,
        lotto: null,
        conservazione: null,
        istruzioniUso: null,
        operatore: null,
        stabilimento: null,
        origine: null,
        importatore: null,
        produzione: null,
        origineIngredienti: null,
        nutrizione: null,
        mancanze,
      };
    case 'sfuso':
      return {
        ...e,
        formato,
        quantitaNetta: null,
        data: null,
        lotto: null,
        istruzioniUso: null,
        operatore: null,
        stabilimento: null,
        marchio: null,
        origine: null,
        nutrizione: null,
        // Codice del consumo art. 14 c. 3: per lo sfuso solo il prezzo per unità di misura.
        prezzo: kg ? { perKg: `${euro(kg)}/kg`, totale: null } : null,
        mancanze,
      };
    case 'peso_variabile': {
      const g = stampa.pesoNettoG === undefined ? null : new D(stampa.pesoNettoG);
      // Il peso netto è quello della singola confezione, pesata alla stampa.
      const altre = new Set(mancanze.filter((m) => m !== 'quantita_netta'));
      mancanze = MANCANZE_ETICHETTA.filter((m) => (m === 'quantita_netta' ? !g : altre.has(m)));
      return {
        ...e,
        formato,
        quantitaNetta: g ? `${numeroIn(DICITURE_ETICHETTA[e.lingua], g.toNumber())} g` : null,
        prezzo: kg
          ? {
              perKg: `${euro(kg)}/kg`,
              totale: g ? euro(kg.mul(g).div(1000)) : null,
            }
          : null,
        mancanze,
      };
    }
  }
}

/** Riga salvata (forma del DB) → dati di etichetta; `null` → etichetta vuota. */
export function datiEtichettaDaRiga(
  r: {
    denominazione: string | null;
    quantitaNetta: number | null;
    unitaQuantita: string | null;
    tipoData: string | null;
    giorniDurata: number | null;
    conservazione: string | null;
    istruzioniUso: string | null;
    operatore: string | null;
    origine: string | null;
    quid: readonly string[];
    mostraNutrizione: boolean;
    mostraTracce: boolean;
    gtin?: string | null;
    stabilimento: string | null;
    stabilimentoOmesso: boolean;
    marchioPaese: string | null;
    marchioNumero: string | null;
    nutrizionePer: string;
    densitaGMl: number | null;
    importatoreUk: string | null;
    paeseProduzione: string | null;
    origineIngredienti: string | null;
    contaminazioni: readonly string[] | null;
  } | null,
): DatiEtichetta {
  if (!r) return { ...ETICHETTA_VUOTA, quid: [] };
  const unita = UNITA_QUANTITA_NETTA.find((u) => u === r.unitaQuantita) ?? null;
  const tipo = TIPI_DATA_ETICHETTA.find((t) => t === r.tipoData) ?? null;
  return {
    denominazione: r.denominazione,
    quantitaNetta: r.quantitaNetta,
    unitaQuantita: unita,
    tipoData: tipo,
    giorniDurata: r.giorniDurata,
    conservazione: r.conservazione,
    istruzioniUso: r.istruzioniUso,
    operatore: r.operatore,
    origine: r.origine,
    quid: [...r.quid],
    mostraNutrizione: r.mostraNutrizione,
    mostraTracce: r.mostraTracce,
    gtin: r.gtin ?? null,
    stabilimento: r.stabilimento,
    stabilimentoOmesso: r.stabilimentoOmesso,
    marchioPaese: PAESI_MARCHIO.find((p) => p === r.marchioPaese) ?? null,
    marchioNumero: r.marchioNumero,
    nutrizionePer: BASI_NUTRIZIONE.find((b) => b === r.nutrizionePer) ?? '100g',
    densitaGMl: r.densitaGMl,
    importatoreUk: r.importatoreUk,
    paeseProduzione: PAESI_PRODUZIONE.find((p) => p === r.paeseProduzione) ?? null,
    origineIngredienti: r.origineIngredienti,
    contaminazioni: r.contaminazioni
      ? CODICI_ALLERGENI.filter((a) => r.contaminazioni?.includes(a))
      : null,
  };
}
