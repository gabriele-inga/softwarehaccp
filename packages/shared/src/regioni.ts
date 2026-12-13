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
 * Esempi per Regione, solo dove l'atto (o una pagina ufficiale della Regione, dell'ASL o del
 * bollettino) è stato letto (ora tutte le 21).
 * // ESEMPIO – fonte: docs/ricerche/F-230-profilo-regionale.md, docs/ricerche/F-325-esempi-regionali.md, F-326-esempi-regionali.md, F-327-esempi-regionali.md, F-328-esempi-regionali.md, F-329-esempio-molise.md
 */
export const ESEMPI_REGIONALI: Partial<Record<CodiceRegione, readonly EsempioRegionale[]>> = {
  abruzzo: [
    {
      tipo: 'formazione',
      titolo: 'Attestato alimentaristi (mansioni elencate)',
      descrizione:
        'Per le mansioni a rischio elencate dalla Regione serve un attestato rilasciato dal SIAN: corso di 5 ore con test finale, poi aggiornamento di 4 ore. L’attestato vale 3 anni. Gli addetti ad altre mansioni sono esonerati.',
      link: 'https://bura.regione.abruzzo.it/sites/bura.regione.abruzzo.it/archivio_bura/2007/Sm_File_023514.PDF',
      fonte:
        'L.R. Abruzzo n. 6/2005, art. 210; DGR n. 463 del 14/05/2007, All. 1 (BURA n. 34 del 15/06/2007)',
    },
  ],
  basilicata: [
    {
      tipo: 'formazione',
      titolo: 'Formazione alimentaristi nel piano di autocontrollo',
      descrizione:
        'I corsi regionali che sostituivano il libretto sanitario (DGR 728/2005 e 715/2006) sono stati revocati nel 2010. La formazione rientra nel programma dell’impresa (Reg. 852/2004, All. II cap. XII), documentato nell’autocontrollo e adeguato a mansione, titolo di studio e rischio. La Regione non fissa ore né scadenza: si configurano qui.',
      link: 'https://burweb.regione.basilicata.it',
      fonte:
        'DGR Basilicata n. 1484 del 07/09/2010 (BUR n. 40 dell’1/10/2010, punti 6, 8, 9 e All. A § 5); DGR n. 1288 del 13/09/2011 (BUR n. 32 dell’1/10/2011, All. 2 § 8)',
    },
  ],
  calabria: [
    {
      tipo: 'formazione',
      titolo: 'Formazione alimentaristi (categorie A, B, C)',
      descrizione:
        'Rischio elevato (A) corso di 8 ore, rischio medio (B) 6 ore; la categoria C riceve solo informazione documentata. L’attestato vale 3 anni e si rinnova con un aggiornamento di 4 ore. FAD ammessa con approvazione preventiva dell’ASP.',
      link: 'https://burc.regione.calabria.it/visualizzatore-ws/download?attachedID=310348&documentiID=258578',
      fonte:
        'DGR Calabria n. 28 del 02/02/2012, Allegato A, par. 6.1 e 8 (mod. DPGR 153/2012 e DCA 8/2016)',
    },
  ],
  campania: [
    {
      tipo: 'formazione',
      titolo: 'Formazione alimentaristi per livello di rischio',
      descrizione:
        'Corso iniziale di 4 ore (addetti di livello di rischio 1), 8 ore (livello 2) o 12 ore (responsabili). Aggiornamento ogni 3 anni: 3 ore per gli addetti, 6 ore per i responsabili. Esame finale davanti a una commissione con il SIAN.',
      link: 'https://burc.regione.campania.it/eBurcWeb/directServlet?ATTACH_ID=173196&DOCUMENT_ID=00115916',
      fonte:
        'DD Regione Campania n. 110 del 24/05/2018 (BURC n. 59 del 13/08/2018), disciplinare punti B ed E',
    },
  ],
  emilia_romagna: [
    {
      tipo: 'formazione',
      titolo: 'Formazione alimentaristi: decide l’operatore',
      descrizione:
        'La L.R. 11/2003 è abrogata dalla L.R. 9/2025: niente più corsi obbligatori né accreditamento AUSL o regionale. L’operatore forma il personale in base alle mansioni (Reg. CE 852/2004, Allegato II, capitolo XII). Resta la formazione specifica per chi produce o somministra alimenti senza glutine.',
      link: 'https://alimentiesalute.emilia-romagna.it/alimenti/corsi-di-formazione-per-alimentaristi/',
      fonte:
        'L.R. Emilia-Romagna 25 luglio 2025, n. 9, art. 2; nota regionale prot. 0765876 del 05/08/2025',
    },
  ],
  friuli_venezia_giulia: [
    {
      tipo: 'formazione',
      titolo: 'Formazione addetti e responsabili HACCP',
      descrizione:
        'Addetti a rischio: almeno 3 ore ogni 2 anni. Responsabili HACCP: 4 ore (commercio) o 8 ore (somministrazione, produzione) ogni 5 anni. Addetti a rischio limitato: presa visione delle norme igieniche ogni 2 anni. Comunicazione all’Azienda sanitaria entro 10 giorni dal corso.',
      link: 'https://asugi.sanita.fvg.it/export/sites/aas1/it/documenti/all_dip/dcr_rif_norm/dip_ian_formazione_alimentaristi.pdf',
      fonte:
        'L.R. FVG 21/2005, art. 5; Linee guida Direzione centrale salute, nota prot. 9916 del 12/05/2008, All. A',
    },
  ],
  lazio: [
    {
      tipo: 'formazione',
      titolo: 'Formazione alimentaristi (DGR 825/2009)',
      descrizione:
        'Corso di almeno 6 ore per gli addetti alla manipolazione e di almeno 20 ore per i responsabili HACCP. Aggiornamento periodico senza cadenza in anni, in particolare quando cambiano ciclo produttivo, impianti o norme. Il divieto di formazione a distanza è sospeso in via cautelare (TAR Lazio, ord. 900/2010).',
      link: 'https://www.regione.lazio.it/bur/storico-bur',
      fonte: 'DGR Lazio n. 825 del 03/11/2009, Allegato 1 (BURL n. 44 del 28/11/2009)',
    },
  ],
  liguria: [
    {
      tipo: 'formazione',
      titolo: 'Formazione alimentaristi: unità A e B',
      descrizione:
        'Tutti: unità A di almeno 8 ore. Titolari, responsabili dell’autocontrollo e addetti a produzione e preparazione: più l’unità B di 8 ore (16 in tutto). Modulo celiachia di 2 ore per chi tratta prodotti senza glutine. Formazione entro 180 giorni, aggiornamento ogni 5 anni, addestramento aziendale almeno annuale.',
      link: 'https://www.burl.it/ArchivioFile/B_000000163712302000.pdf',
      fonte:
        'DGR Liguria n. 793 del 29/06/2012 (BURL n. 30 del 25/07/2012), Allegato 1, par. 2, 4 e 6',
    },
  ],
  lombardia: [
    {
      tipo: 'formazione',
      titolo: 'Formazione alimentaristi a carico dell’operatore',
      descrizione:
        'L’operatore forma, addestra e aggiorna il personale secondo il Reg. CE 852/2004. La legge regionale non fissa ore, periodicità o attestato; l’ATS verifica che le procedure formative siano adeguate.',
      link: 'https://www.ats-brianza.it/images/udoss/normaregionale/2019/8_LR_33_2009_aggiorn.pdf',
      fonte: 'L.R. Lombardia 30/12/2009, n. 33, art. 126',
    },
  ],
  marche: [
    {
      tipo: 'formazione',
      titolo: 'Corso igienico-sanitario per B&B non imprenditoriali',
      descrizione:
        'Il titolare di un B&B gestito in forma non imprenditoriale frequenta, prima della comunicazione di inizio attività, un corso di almeno 10 ore secondo l’All. 2 della DGR 2173/2002. L’attestato non scade. Per gli altri alimentaristi la Regione rinvia alla stessa DGR, da verificare sull’atto.',
      link: 'https://static.regione.marche.it/portals/0/Turismo%20Sport%20Tempo%20Libero/Turismo/Strutture%20Ricettive/Altre%20strutture/Allegato%20B.pdf',
      fonte:
        'L.R. Marche n. 9/2006, art. 34 c. 6 (mod. L.R. 28/2020); Regione Marche, Allegato B sul corso per B&B (2022), punti 4 e 6',
    },
  ],
  molise: [
    {
      tipo: 'formazione',
      titolo: 'Attestato alimentaristi (base e specifico)',
      descrizione:
        'Corso di base di almeno 6 ore (3 di igiene generale e 3 specifiche per l’attività) con test finale; chi ha mansioni a contatto diretto con gli alimenti (elenco B) consegue anche l’attestato specifico. L’attestato vale 5 anni; prima della scadenza serve un aggiornamento di 3 ore, che vale 3 anni. Ammessa la formazione a distanza.',
      link: 'https://www.regione.molise.it/flex/cm/pages/ServeBLOB.php/L/IT/IDPagina/15639',
      fonte:
        'DGR Molise n. 372 dell’08/04/2008, All. B, punti 6, 8 e 10 (BURM n. 11 del 16/05/2008); Circolari regionali n. 3 del 14/02/2013 e n. 4 del 29/04/2013',
    },
  ],
  pa_bolzano: [
    {
      tipo: 'formazione',
      titolo: 'Formazione alimentaristi: contenuti definiti, durata libera',
      descrizione:
        'Formazione all’assunzione per gli addetti di categoria A e B, fatta dall’operatore, da un incaricato o da terzi (anche e-learning). Non ci sono ore minime; l’aggiornamento serve se cambiano rischi o norme o se si riscontrano carenze.',
      link: 'https://salute.provincia.bz.it/it/igiene-alimenti-haccp',
      fonte: 'DGP Bolzano n. 542 del 13/05/2014, Allegato A',
    },
  ],
  pa_trento: [
    {
      tipo: 'formazione',
      titolo: 'Programma formativo definito dall’operatore',
      descrizione:
        'Non ci sono ore o scadenze provinciali: l’operatore definisce nel piano di autocontrollo il programma, i criteri e le tempistiche della formazione.',
      link: 'https://www.trentinosalute.net/content/download/12204/225202/file/is024web.pdf',
      fonte: 'DGP Trento n. 256 del 17/02/2012, dispositivo punto 5',
    },
  ],
  piemonte: [
    {
      tipo: 'formazione',
      titolo: 'Formazione alimentaristi: nessuno standard regionale',
      descrizione:
        'Il libretto di idoneità sanitaria è abolito dalla L.R. 15/2008 e nessun atto regionale fissa ore o aggiornamento per gli alimentaristi: vale il Reg. CE 852/2004. Chi somministra alimenti e bevande ha un aggiornamento professionale triennale di 16 ore (DGR 29-8714/2024).',
      link: 'https://www.regione.piemonte.it/web/temi/sviluppo/commercio/formazione-professionale-per-lesercizio-commercio-alimentare-somministrazione',
      fonte: 'L.R. Piemonte 25/06/2008, n. 15, art. 3 e All. B; DGR 29-8714 del 03/06/2024',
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
  sardegna: [
    {
      tipo: 'formazione',
      titolo: 'Formazione alimentaristi: nessuno standard regionale',
      descrizione:
        'Il libretto sanitario è sospeso dal 2004. Nessun atto regionale trovato fissa ore minime o aggiornamento: valgono gli obblighi del Reg. CE 852/2004 a carico dell’operatore.',
      link: 'https://www.regione.sardegna.it/documenti/1_39_20050210100028.pdf',
      fonte: 'DGR Sardegna n. 18/16 del 20/04/2004',
    },
  ],
  sicilia: [
    {
      tipo: 'formazione',
      titolo: 'Formazione alimentaristi',
      descrizione:
        'Chi manipola alimenti fa un corso iniziale di almeno 12 ore (entro 30 giorni dall’inizio dell’attività), poi un aggiornamento di almeno 6 ore ogni 3 anni. Escluso chi non manipola direttamente alimenti. I formatori devono essere iscritti al registro regionale.',
      link: 'https://www.regione.sicilia.it/istituzioni/servizi-informativi/decreti-e-direttive/n-698-3-agosto-2022',
      fonte: 'D.A. Regione Siciliana n. 698 del 03/08/2022, All. A (GURS n. 40 del 26/08/2022)',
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
  umbria: [
    {
      tipo: 'formazione',
      titolo: 'Formazione alimentaristi (categorie A, B, C)',
      descrizione:
        'Formazione base prima dell’assunzione o entro 3 mesi: 12 ore per titolare e responsabile dell’autocontrollo (A), 10 ore per gli addetti ad alimenti deperibili (B), 4 ore per chi non manipola (C). Aggiornamento almeno ogni 5 anni, durata decisa da chi lo eroga.',
      link: 'https://prevenzione.regione.umbria.it/wp-content/uploads/2024/12/DGR-208-del-17.3.2021.pdf',
      fonte: 'DGR Umbria n. 208 del 17/03/2021, All. A (BUR n. 22 del 31/03/2021)',
    },
  ],
  valle_aosta: [
    {
      tipo: 'formazione',
      titolo: 'Formazione alimentaristi: due livelli',
      descrizione:
        'Corso di 8 ore per operatori, responsabili HACCP e addetti a produzione e trasformazione; 4 ore per somministrazione, vendita e trasporto. Neoassunti formati entro 90 giorni. L’attestato vale 3 anni e si rinnova con un aggiornamento di 2 ore.',
      link: 'https://www.regione.vda.it/allegato.aspx?pk=112927',
      fonte: 'DGR Valle d’Aosta n. 1406 del 27/11/2023, Allegato, punti 2 e 6',
    },
  ],
  veneto: [
    {
      tipo: 'formazione',
      titolo: 'Formazione alimentaristi decisa dall’operatore',
      descrizione:
        'Dopo la L.R. 2/2013 la formazione la stabilisce l’operatore (modalità, contenuti, durata) e si rinnova quando cambia il ciclo produttivo. Le regole della DGR 2898/2012 non sono più prescrittive.',
      link: 'https://sian.aulss9.veneto.it/Formazione-Alimentaristi',
      fonte: 'L.R. Veneto 19/03/2013, n. 2, art. 5',
    },
  ],
};
