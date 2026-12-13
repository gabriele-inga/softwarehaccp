/**
 * F-106: esempi di durata di conservazione per la tracciabilità, mostrati accanto al campo e mai
 * applicati in automatico (nessuna norma fissa una durata generale).
 * ESEMPIO – fonte: docs/ricerche/F-106-conservazione-dati.md
 */
export interface EsempioConservazione {
  /** Testo dell'esempio (solo informativo). */
  testo: string;
  fonte: string;
  url: string;
}

export const ESEMPI_CONSERVAZIONE_TRACCIABILITA: readonly EsempioConservazione[] = [
  {
    // ESEMPIO – fonte: docs/ricerche/F-106-conservazione-dati.md (Guidance 2010, par. II.3 vi)
    testo:
      '5 anni dalla produzione o consegna come regola generale; 6 mesi per i prodotti molto deperibili destinati al consumatore finale; per i prodotti con TMC la durata del prodotto più 6 mesi.',
    fonte:
      'Commissione europea, Guidance sugli artt. 11, 12, 14, 17, 18, 19 e 20 del Reg. (CE) 178/2002 (2010), indicazione senza valore giuridico',
    url: 'https://food.ec.europa.eu/system/files/2016-10/gfl_req_guidance_rev_8_en.pdf',
  },
  {
    // ESEMPIO – fonte: docs/ricerche/F-106-conservazione-dati.md (DGR Sardegna 23/21 del 2017)
    testo:
      '3 mesi per i prodotti freschi; 6 mesi dopo la data di scadenza; 12 mesi dopo il TMC; 2 anni per i prodotti senza data.',
    fonte:
      'Regione Sardegna, allegato alla Delib.G.R. n. 23/21 del 9/5/2017, cap. 17, indicazione per il controllo ufficiale',
    url: 'https://www.regione.sardegna.it/documenti/1_274_20170512103100.pdf',
  },
];
