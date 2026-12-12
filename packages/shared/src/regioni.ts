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

/**
 * Esempi per Regione, solo dove l'atto è stato letto su fonte primaria; altrove nessun esempio.
 * // ESEMPIO – fonte: docs/ricerche/F-230-profilo-regionale.md
 */
export const ESEMPI_REGIONALI: Partial<Record<CodiceRegione, readonly EsempioRegionale[]>> = {
  emilia_romagna: [
    {
      tipo: 'formazione',
      titolo: 'Formazione alimentaristi: legge regionale abrogata',
      descrizione:
        'La L.R. 11/2003 (corsi e attestato regionali per gli alimentaristi) è stata abrogata dalla L.R. 25 luglio 2025, n. 9. Resta l’obbligo dell’operatore di formare il personale in base alle mansioni (Reg. CE 852/2004, Allegato II, capitolo XII); la Regione non fissa ore.',
      link: 'https://demetra.regione.emilia-romagna.it/al/articolo?urn=er:assemblealegislativa:legge:2025;9',
      fonte: 'L.R. Emilia-Romagna 25 luglio 2025, n. 9, art. 2 e Allegato A',
    },
  ],
  puglia: [
    {
      tipo: 'formazione',
      titolo: 'Formazione alimentaristi (mansioni a rischio)',
      descrizione:
        'Corso di 4 ore con aggiornamento ogni 4 anni per chi svolge mansioni a rischio: produzione, trasformazione, preparazione, somministrazione, commercio di prodotti a temperatura controllata.',
      link: 'http://bussolanormativa.consiglio.puglia.it/public/leges/LeggeNavScroll.aspx?id=11825',
      fonte: 'R.R. Puglia 15 maggio 2008, n. 5, art. 2 (L.R. 22/2007)',
    },
  ],
  toscana: [
    {
      tipo: 'formazione',
      titolo: 'Formazione alimentaristi – livello 1',
      descrizione:
        'Addetti di livello 1 (es. lavapiatti, sola somministrazione, magazzinieri): Modulo A di almeno 2 ore; l’aggiornamento non è necessario.',
      link: 'https://www301.regione.toscana.it/bancadati/atti/DettaglioAttiG.xml?codprat=2024DG00000000658',
      fonte: 'DGR Toscana n. 540 del 06/05/2024, Allegato A',
    },
    {
      tipo: 'formazione',
      titolo: 'Formazione alimentaristi – livello 2 e responsabili',
      descrizione:
        'Addetti di livello 2 (es. cuochi, pasticceri, baristi): Modulo A più Modulo B di almeno 4 ore. Responsabili del piano di autocontrollo e preposti: corso di almeno 8 ore (Modulo C). Aggiornamento ogni 5 anni, di almeno 3 ore.',
      link: 'https://www301.regione.toscana.it/bancadati/atti/DettaglioAttiG.xml?codprat=2024DG00000000658',
      fonte: 'DGR Toscana n. 540 del 06/05/2024, Allegato A, par. 3.7',
    },
  ],
};
