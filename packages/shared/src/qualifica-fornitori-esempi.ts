/**
 * F-232: modello di esempio per la qualifica dei fornitori. **Prassi, non obbligo**: nessuna
 * norma impone una procedura di qualifica con criteri, stati o punteggi
 * (docs/ricerche/F-232-qualifica-fornitori.md, "Sintesi: obbligo e prassi"). I criteri nascono
 * **disattivati** e senza peso, soglia o frequenza: li attiva, modifica o disattiva l'azienda o
 * il suo consulente.
 */

export interface CriterioEsempio {
  nome: string;
  descrizione: string;
  fonte: string;
}

// ESEMPIO – fonte: docs/ricerche/F-232-qualifica-fornitori.md ("Criteri di qualifica")
export const CRITERI_QUALIFICA_ESEMPIO: readonly CriterioEsempio[] = [
  {
    nome: 'Fornitore identificato',
    descrizione: 'Ragione sociale, indirizzo e recapiti registrati in anagrafica.',
    fonte: 'Reg. (CE) 178/2002 art. 18; Accordo Stato-Regioni 28/7/2005 art. 8 (prassi)',
  },
  {
    nome: 'Numero di registrazione o riconoscimento verificato',
    descrizione: 'Numero verificato, per esempio negli elenchi del Ministero della Salute.',
    fonte: 'Comunicazione Commissione 2022/C 355/01, all. I, 3.4 g) (raccomandazione)',
  },
  {
    nome: 'Prodotti di origine animale da stabilimento riconosciuto o registrato',
    descrizione: 'Bollo sanitario o marchio di identificazione presente sulle forniture.',
    fonte: 'Reg. (CE) 853/2004 artt. 4–5',
  },
  {
    nome: 'Documenti di consegna adatti alla rintracciabilità',
    descrizione: 'Descrizione, quantità, data e lotto quando disponibile.',
    fonte: 'Reg. (CE) 178/2002 art. 18; Reg. (UE) 931/2011 art. 3',
  },
  {
    nome: 'Informazioni su ingredienti e allergeni fornite',
    descrizione: 'Schede tecniche o dichiarazioni allergeni disponibili.',
    fonte: 'Reg. (UE) 1169/2011 art. 8 par. 8; Comunicazione 2022/C 355/01, 3.7',
  },
  {
    nome: 'Mezzi di trasporto puliti e temperatura adeguata alla consegna',
    descrizione: 'Osservato nei controlli al ricevimento.',
    fonte: 'Comunicazione Commissione 2022/C 355/01, all. I, 3.4 c)–d) (indirizzo)',
  },
  {
    nome: 'Merce omogenea, consegne puntuali, shelf-life sufficiente',
    descrizione: 'Indicatori di attendibilità del fornitore.',
    fonte: 'Comunicazione Commissione 2022/C 355/01, all. I, 3.4 c) (indirizzo)',
  },
  {
    nome: 'Storico delle non conformità valutato',
    descrizione: 'Il software conta le NC del fornitore; la valutazione resta dell’azienda.',
    fonte: 'Manuale FIDA/Confcommercio, PRP 10 (prassi)',
  },
  {
    nome: 'Certificazione volontaria del sistema qualità/sicurezza',
    descrizione: 'Facoltativa (es. ISO 22000, BRCGS, IFS): non è un obbligo di legge.',
    fonte: 'Comunicazione Commissione 2022/C 355/01, all. I, 3.4 b) (opzione)',
  },
];

// ESEMPIO – fonte: docs/ricerche/F-232-qualifica-fornitori.md ("Estensione dell'anagrafica")
export const TIPI_FORNITORE_ESEMPIO: readonly string[] = [
  'Produttore',
  'Grossista/distributore',
  'Dettaglio/GDO',
  'Produttore primario',
  'Trasportatore',
  'Fornitore di MOCA/imballaggi',
];
