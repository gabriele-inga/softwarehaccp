/**
 * F-104: pacchetti di partenza per tipologia di attività.
 *
 * ESEMPIO – fonte: docs/ricerche/F-104-template-tipologia.md
 * Nessuna fonte ufficiale fissa un pacchetto per tipologia: il pacchetto è una **proposta
 * strutturale** costruita per fasi di attività (come l'"approccio semplificato" dei pareri EFSA
 * 2017/4697 e 2018/5432), cioè le procedure del catalogo F-231 proposte alla tipologia e i
 * registri che usano. Nessun limite, frequenza, temperatura o tempo: quelli restano ai punti di
 * controllo, a cura del consulente del cliente. Tutto si toglie e si aggiunge in fase di avvio.
 */
import { modelliPerTipologia, type TipologiaAttivita } from '../procedure.js';
import { TEMPLATE_REGISTRO } from '../registri.js';

/**
 * Programmi di prerequisiti (PRP) elencati nell'Allegato I della Comunicazione della Commissione
 * 2022/C 355/01, con le procedure del catalogo F-231 che li trattano. Serve a verificare (test)
 * che ogni pacchetto copra tutti i PRP con almeno una procedura.
 */
export const PRP_COMUNICAZIONE_2022: readonly {
  codice: string;
  titolo: string;
  procedure: readonly string[];
}[] = [
  { codice: 'infrastrutture', titolo: 'Infrastrutture', procedure: ['manutenzione'] },
  {
    codice: 'pulizia',
    titolo: 'Pulizia e disinfezione',
    procedure: ['pulizia-sanificazione'],
  },
  { codice: 'infestanti', titolo: 'Lotta agli infestanti', procedure: ['controllo-infestanti'] },
  {
    codice: 'manutenzione',
    titolo: 'Manutenzione tecnica e taratura',
    procedure: ['manutenzione', 'taratura-strumenti'],
  },
  {
    codice: 'contaminazioni',
    titolo: 'Contaminazione fisica e chimica',
    procedure: ['contaminazioni-crociate'],
  },
  { codice: 'allergeni', titolo: 'Allergeni', procedure: ['gestione-allergeni'] },
  { codice: 'rifiuti', titolo: 'Gestione dei rifiuti', procedure: ['gestione-rifiuti'] },
  { codice: 'acqua', titolo: "Controllo dell'acqua e dell'aria", procedure: ['gestione-acqua'] },
  { codice: 'personale', titolo: 'Personale (igiene e salute)', procedure: ['igiene-personale'] },
  {
    codice: 'materie-prime',
    titolo: 'Materie prime (fornitori, specifiche)',
    procedure: ['qualifica-fornitori', 'ricevimento-merci'],
  },
  {
    codice: 'temperature',
    titolo: "Temperature dell'ambiente di stoccaggio",
    procedure: ['gestione-frigoriferi', 'gestione-congelati', 'stoccaggio'],
  },
  {
    codice: 'metodologia',
    titolo: 'Metodologia di lavoro',
    procedure: ['preparazione', 'conservazione'],
  },
  {
    codice: 'rintracciabilita',
    titolo: 'Rintracciabilità, ritiro e richiamo',
    procedure: ['rintracciabilita', 'ritiro-richiamo'],
  },
  { codice: 'formazione', titolo: 'Formazione', procedure: ['formazione'] },
];

/**
 * Registri proposti oltre a quelli collegati alle procedure: igiene del personale e rifiuti per
 * tutti (PRP senza un registro collegato alla procedura), olio di frittura dove si frigge di
 * solito. ESEMPIO – fonte: docs/ricerche/F-104-template-tipologia.md
 */
const REGISTRI_AGGIUNTIVI: Record<TipologiaAttivita, readonly string[]> = {
  ristorante: ['igiene_personale', 'rifiuti', 'olio'],
  bar: ['igiene_personale', 'rifiuti'],
  gastronomia: ['igiene_personale', 'rifiuti', 'olio'],
  laboratorio: ['igiene_personale', 'rifiuti'],
  negozio: ['igiene_personale', 'rifiuti'],
  produzione: ['igiene_personale', 'rifiuti'],
};

export interface PacchettoTipologia {
  tipologia: TipologiaAttivita;
  /** Codici dei modelli di procedura (catalogo F-231), nell'ordine del catalogo. */
  procedure: readonly string[];
  /** Codici dei template di registro, nell'ordine di `TEMPLATE_REGISTRO`. */
  templateRegistro: readonly string[];
}

/** Pacchetto di partenza di una tipologia: proposta da adattare, mai un obbligo. */
export function pacchettoTipologia(tipologia: TipologiaAttivita): PacchettoTipologia {
  const modelli = modelliPerTipologia(tipologia);
  const registri = new Set<string>([
    ...modelli.flatMap((m) => m.templateRegistro),
    ...REGISTRI_AGGIUNTIVI[tipologia],
  ]);
  return {
    tipologia,
    procedure: modelli.map((m) => m.codice),
    templateRegistro: TEMPLATE_REGISTRO.map((t) => t.codice).filter((c) => registri.has(c)),
  };
}
