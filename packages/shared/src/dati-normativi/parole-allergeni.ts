/**
 * Evidenza degli allergeni nell'elenco degli ingredienti (Reg. UE 1169/2011 art. 21 par. 1):
 * per ogni punto dell'Allegato II, la denominazione breve da aggiungere tra parentesi e gli
 * inizi di parola che nel nome di un ingrediente fanno già «riferimento chiaro» alla sostanza
 * (presi dal testo dell’Allegato II; «frumento» e «anacardi» sono i sinonimi italiani di «grano» e
 * «noci di acagiù»).
 * Il risultato va controllato dall'operatore: i nomi commerciali dei derivati non sono coperti.
 * Fonte: docs/ricerche/F-304-etichetta-ue.md
 */
import type { CodiceAllergene } from './allergeni-ue.js';

export interface ParoleAllergene {
  /** Denominazione da aggiungere quando il nome dell'ingrediente non la contiene. */
  breve: string;
  /** Inizi di parola (minuscolo) che valgono come riferimento alla sostanza. */
  parole: readonly string[];
}

export const PAROLE_ALLERGENI: Readonly<Record<CodiceAllergene, ParoleAllergene>> = {
  glutine: {
    breve: 'glutine',
    parole: ['grano', 'frumento', 'farro', 'khorasan', 'segale', 'orzo', 'avena', 'glutine'],
  },
  crostacei: { breve: 'crostacei', parole: ['crostace'] },
  uova: { breve: 'uova', parole: ['uova', 'uovo'] },
  pesce: { breve: 'pesce', parole: ['pesce', 'pesci'] },
  arachidi: { breve: 'arachidi', parole: ['arachid'] },
  soia: { breve: 'soia', parole: ['soia'] },
  latte: { breve: 'latte', parole: ['latte', 'lattosio'] },
  frutta_guscio: {
    breve: 'frutta a guscio',
    parole: [
      'mandorl',
      'nocciol',
      'noci',
      'noce',
      'acagiù',
      'anacardi',
      'pecan',
      'pistacch',
      'macadamia',
      'queensland',
    ],
  },
  sedano: { breve: 'sedano', parole: ['sedano'] },
  senape: { breve: 'senape', parole: ['senape'] },
  sesamo: { breve: 'sesamo', parole: ['sesamo'] },
  solfiti: { breve: 'solfiti', parole: ['solfit', 'anidride solforosa'] },
  lupini: { breve: 'lupini', parole: ['lupin'] },
  molluschi: { breve: 'molluschi', parole: ['mollusc'] },
};
