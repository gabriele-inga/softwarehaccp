/**
 * Regioni e Province autonome (F-230, corsia B) ed esempi di requisiti regionali dalla ricerca
 * `docs/ricerche/F-230-profilo-regionale.md`. Gli esempi non si applicano da soli: l'azienda o il
 * consulente li aggiunge e li verifica sull'atto vigente.
 */
export const REGIONI = [
  { codice: 'abruzzo', nome: 'Abruzzo' },
  { codice: 'basilicata', nome: 'Basilicata' },
  { codice: 'calabria', nome: 'Calabria' },
  { codice: 'campania', nome: 'Campania' },
  { codice: 'emilia_romagna', nome: 'Emilia-Romagna' },
  { codice: 'friuli_venezia_giulia', nome: 'Friuli Venezia Giulia' },
  { codice: 'lazio', nome: 'Lazio' },
  { codice: 'liguria', nome: 'Liguria' },
  { codice: 'lombardia', nome: 'Lombardia' },
  { codice: 'marche', nome: 'Marche' },
  { codice: 'molise', nome: 'Molise' },
  { codice: 'pa_bolzano', nome: 'Provincia autonoma di Bolzano' },
  { codice: 'pa_trento', nome: 'Provincia autonoma di Trento' },
  { codice: 'piemonte', nome: 'Piemonte' },
  { codice: 'puglia', nome: 'Puglia' },
  { codice: 'sardegna', nome: 'Sardegna' },
  { codice: 'sicilia', nome: 'Sicilia' },
  { codice: 'toscana', nome: 'Toscana' },
  { codice: 'umbria', nome: 'Umbria' },
  { codice: 'valle_aosta', nome: 'Valle d’Aosta' },
  { codice: 'veneto', nome: 'Veneto' },
] as const;
export type CodiceRegione = (typeof REGIONI)[number]['codice'];
export const CODICI_REGIONE = REGIONI.map((r) => r.codice) as [CodiceRegione, ...CodiceRegione[]];

export interface EsempioRegionale {
  tipo: 'formazione' | 'adempimento';
  titolo: string;
  descrizione: string;
  /** Pagina ufficiale dell'atto o della Regione. */
  link: string;
  /** Atto (numero e data). */
  fonte: string;
}

/** Esempi per Regione; dove la ricerca non ha trovato un atto verificato, nessun esempio. */
export const ESEMPI_REGIONALI: Partial<Record<CodiceRegione, readonly EsempioRegionale[]>> = {};
