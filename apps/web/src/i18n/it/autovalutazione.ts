// Testi UI in italiano: preparazione al controllo (F-229). Ricomposti in ../it.ts.
// Stati neutri: mai "conforme", "non conforme", "a norma", "superato", "certificato".
// Le voci seguono la checklist §26 delle Linee guida HACCP (docs/PIANO-2-SETTIMANE.md §8 bis).
export const testiAutovalutazione = {
  autovalutazione: {
    titolo: 'Preparazione al controllo',
    apri: 'Preparazione al controllo',
    apriDescrizione: 'Cosa guardare prima di un controllo, voce per voce',
    nota: 'È un aiuto per prepararsi a un controllo: per ogni voce dice se nel programma ci sono i dati e cosa conviene guardare. Non è una valutazione di conformità e non sostituisce le verifiche del responsabile HACCP o del consulente.',
    periodo:
      'Registri e non conformità del periodo dal {{dal}} al {{al}} (lo stesso della modalità ispezione della sede).',
    scegliSede: 'Scegli una sede per preparare il controllo.',
    // F-270: argomenti in cui sono divise le voci.
    gruppi: {
      piano: 'Piano e impresa',
      controlli: 'Controlli, pulizie e attrezzature',
      acquisti: 'Acquisti, allergeni e personale',
      verifiche: 'Non conformità, verifiche e documenti',
    },
    riepilogoEtichetta: 'Riepilogo delle voci',
    cominciaDaQui: 'Comincia da queste: qualcosa manca o è da controllare.',
    nienteDaGuardare: 'Dai dati del programma non risulta niente da guardare.',
    gruppoSenzaRilievi: 'Niente da guardare dai dati del programma',
    vai: 'Apri',
    vaiA: 'Apri: {{voce}}',

    riepilogo: {
      dati_presenti_one: '{{count}} voce con dati presenti',
      dati_presenti_other: '{{count}} voci con dati presenti',
      da_guardare_one: '{{count}} da guardare',
      da_guardare_other: '{{count}} da guardare',
      a_mano_one: '{{count}} da verificare a mano',
      a_mano_other: '{{count}} da verificare a mano',
      non_visibile_one: '{{count}} non visibile con i tuoi permessi',
      non_visibile_other: '{{count}} non visibili con i tuoi permessi',
    },
    stati: {
      dati_presenti: 'Dati presenti',
      da_guardare: 'Da guardare',
      a_mano: 'Da verificare a mano',
      non_visibile: 'Non visibile',
    },
    voci: {
      piano_aggiornato: 'Piano HACCP aggiornato',
      attivita_descritta: 'Attività descritta correttamente',
      dati_impresa: 'Dati dell’impresa e SCIA della sede',
      planimetria: 'Planimetria aggiornata',
      diagrammi_flusso: 'Diagrammi di flusso aggiornati',
      analisi_pericoli: 'Analisi dei pericoli aggiornata',
      punti_critici: 'Punti critici di controllo (CCP) individuati, quando presenti',
      limiti_monitoraggi: 'Limiti e monitoraggi definiti',
      controlli_registrati: 'Controlli previsti registrati',
      registro_temperature: 'Registro temperature aggiornato, se previsto',
      piano_pulizia: 'Piano pulizia aggiornato',
      detergenti: 'Prodotti detergenti identificati',
      piano_infestanti: 'Piano infestanti presente',
      manutenzioni: 'Manutenzioni documentate',
      strumenti_misura: 'Strumenti di misura verificati secondo necessità',
      fornitori: 'Fornitori identificati',
      rintracciabilita: 'Documentazione di acquisto e rintracciabilità disponibile',
      allergeni: 'Allergeni gestiti',
      personale_formato: 'Personale formato',
      procedure_conosciute: 'Procedure conosciute dagli addetti',
      nc_registrate: 'Non conformità registrate',
      azioni_correttive: 'Azioni correttive documentate',
      analisi_microbiologiche: 'Eventuali analisi microbiologiche disponibili',
      manuale_coerente: 'Manuale coerente con quello che avviene davvero',
      verifica_periodica: 'Verifica periodica effettuata',
      riesame_piano: 'Riesame periodico del piano HACCP',
      documentazione_aggiornata: 'Documentazione aggiornata',
    },
    motivi: {
      non_visibile: 'Non visibile con i tuoi permessi.',
      a_mano: 'Il programma non ha dati per questa voce: verificala tu.',
      piano_assente: 'Nessun piano HACCP approvato per questa sede.',
      piano_proposte_one: 'C’è {{count}} proposta di aggiornamento del piano ancora da valutare.',
      piano_proposte_other:
        'Ci sono {{count}} proposte di aggiornamento del piano ancora da valutare.',
      piano_revisione_one: 'C’è {{count}} revisione del piano non ancora approvata.',
      piano_revisione_other: 'Ci sono {{count}} revisioni del piano non ancora approvate.',
      piano_approvato_one: 'Piano approvato, ultima approvazione il {{data}}.',
      piano_approvato_other: '{{count}} piani approvati, ultima approvazione il {{data}}.',
      attivita_vuota: 'La sezione «Descrizione dell’attività» del piano approvato è vuota.',
      attivita_compilata:
        'La sezione «Descrizione dell’attività» è compilata: controlla che descriva l’attività reale.',
      diagramma_assente: 'Il piano approvato non ha fasi di processo né un diagramma caricato.',
      diagramma_presente: 'Il piano approvato ha le fasi di processo o il diagramma.',
      pericoli_assenti: 'Il piano approvato non ha pericoli nell’analisi.',
      pericoli_presenti_one: '{{count}} pericolo nell’analisi del piano approvato.',
      pericoli_presenti_other: '{{count}} pericoli nell’analisi del piano approvato.',
      punti_critici_assenti:
        'Nessun CCP nel piano approvato: verifica che sia una scelta motivata nell’analisi dei pericoli.',
      punti_critici_presenti_one: '{{count}} CCP nel piano approvato.',
      punti_critici_presenti_other: '{{count}} CCP nel piano approvato.',
      limiti_incompleti_one:
        '{{count}} elemento da completare: CCP senza limiti o monitoraggio, punti di controllo da configurare o con valori di esempio.',
      limiti_incompleti_other:
        '{{count}} elementi da completare: CCP senza limiti o monitoraggio, punti di controllo da configurare o con valori di esempio.',
      limiti_presenti: 'Limiti e monitoraggi inseriti nei CCP e nei punti di controllo.',
      scia_assente: 'Nessun dato della SCIA inserito per questa sede.',
      scia_presente: 'Dati della SCIA presenti per questa sede.',
      fornitori_assenti: 'Nessun fornitore attivo in anagrafica.',
      fornitori_presenti_one: '{{count}} fornitore attivo in anagrafica.',
      fornitori_presenti_other: '{{count}} fornitori attivi in anagrafica.',
      controlli_nessuno: 'Nessun controllo pianificato nel periodo: verifica che sia corretto.',
      controlli_mancati_one: '{{count}} controllo mancato su {{attesi}} previsti nel periodo.',
      controlli_mancati_other: '{{count}} controlli mancati su {{attesi}} previsti nel periodo.',
      controlli_eseguiti_one:
        '{{count}} controllo eseguito su {{attesi}} previsti, nessuno mancato.',
      controlli_eseguiti_other:
        '{{count}} controlli eseguiti su {{attesi}} previsti, nessuno mancato.',
      temperature_nessun_punto:
        'Nessun punto di controllo delle temperature: verifica se il registro è previsto.',
      temperature_mancati_one: '{{count}} controllo di temperatura mancato nel periodo.',
      temperature_mancati_other: '{{count}} controlli di temperatura mancati nel periodo.',
      temperature_eseguite_one:
        '{{count}} registrazione di temperatura nel periodo, nessuna mancata.',
      temperature_eseguite_other:
        '{{count}} registrazioni di temperatura nel periodo, nessuna mancata.',
      pulizie_assenti: 'Nessuna voce nel piano pulizie della sede.',
      pulizie_mancate_one: '{{count}} pulizia mancata nel periodo.',
      pulizie_mancate_other: '{{count}} pulizie mancate nel periodo.',
      pulizie_presenti_one: '{{count}} voce nel piano pulizie, nessuna pulizia mancata.',
      pulizie_presenti_other: '{{count}} voci nel piano pulizie, nessuna pulizia mancata.',
      detergenti_senza_voci: 'Il piano pulizie non ha voci: i prodotti vanno verificati a mano.',
      detergenti_mancanti_one: '{{count}} voce del piano pulizie senza prodotto indicato.',
      detergenti_mancanti_other: '{{count}} voci del piano pulizie senza prodotto indicato.',
      detergenti_presenti_one: 'Prodotto indicato nella voce del piano pulizie.',
      detergenti_presenti_other: 'Prodotto indicato in tutte le {{count}} voci del piano pulizie.',
      infestanti_assenti: 'Nessuna postazione di monitoraggio degli infestanti.',
      infestanti_presenti_one: '{{count}} postazione di monitoraggio e planimetria caricata.',
      infestanti_presenti_other: '{{count}} postazioni di monitoraggio e planimetria caricata.',
      infestanti_senza_planimetria_one:
        '{{count}} postazione di monitoraggio; nessuna planimetria caricata.',
      infestanti_senza_planimetria_other:
        '{{count}} postazioni di monitoraggio; nessuna planimetria caricata.',
      rintracciabilita_nessun_ddt:
        'Nessun DDT né lotto in giacenza nel periodo: verifica dove sono i documenti di acquisto.',
      rintracciabilita_presente_one: '{{count}} DDT nel periodo, {{lotti}} lotti in giacenza.',
      rintracciabilita_presente_other: '{{count}} DDT nel periodo, {{lotti}} lotti in giacenza.',
      manutenzioni_assenti: 'Nessun piano di manutenzione per le attrezzature della sede.',
      manutenzioni_scadute_one: '{{count}} manutenzione scaduta.',
      manutenzioni_scadute_other: '{{count}} manutenzioni scadute.',
      manutenzioni_in_scadenza_one: '{{count}} manutenzione in scadenza (secondo il preavviso).',
      manutenzioni_in_scadenza_other: '{{count}} manutenzioni in scadenza (secondo il preavviso).',
      manutenzioni_presenti_one: '{{count}} piano di manutenzione, nessuno scaduto.',
      manutenzioni_presenti_other: '{{count}} piani di manutenzione, nessuno scaduto.',
      strumenti_assenti:
        'Nessuno strumento di misura attivo per questa sede: verifica se ne sono previsti.',
      strumenti_da_guardare:
        'Strumenti fuori tolleranza all’ultima verifica: {{fuori}} · con la verifica scaduta: {{scaduti}} · in scadenza: {{inScadenza}}.',
      strumenti_in_scadenza_one:
        '{{count}} strumento con la verifica in scadenza (secondo il preavviso dello strumento).',
      strumenti_in_scadenza_other:
        '{{count}} strumenti con la verifica in scadenza (secondo il preavviso dello strumento).',
      strumenti_presenti_one:
        '{{count}} strumento attivo, con la verifica non scaduta e l’ultimo esito entro tolleranza.',
      strumenti_presenti_other:
        '{{count}} strumenti attivi, nessuno con la verifica scaduta o fuori tolleranza.',
      strumenti_presenti_non_programmati_one:
        '{{count}} strumento attivo; {{nonProgrammati}} senza una prossima verifica programmata.',
      strumenti_presenti_non_programmati_other:
        '{{count}} strumenti attivi, nessuno scaduto o fuori tolleranza; {{nonProgrammati}} senza una prossima verifica programmata.',
      addetti_assenti: 'Nessun addetto attivo registrato per questa sede.',
      formazione_da_guardare:
        'Addetti senza attestato valido: {{senza}} · attestati scaduti: {{scaduti}} · in scadenza: {{inScadenza}}.',
      formazione_presente_one: 'L’addetto attivo ha un attestato valido.',
      formazione_presente_other: 'Tutti i {{count}} addetti attivi hanno un attestato valido.',
      nc_aperte_one: '{{count}} non conformità ancora aperta ({{periodo}} registrate nel periodo).',
      nc_aperte_other:
        '{{count}} non conformità ancora aperte ({{periodo}} registrate nel periodo).',
      nc_nessuna_aperta_one: '{{count}} registrata nel periodo, nessuna ancora aperta.',
      nc_nessuna_aperta_other: '{{count}} registrate nel periodo, nessuna ancora aperta.',
      azioni_mancanti_one: '{{count}} non conformità aperta senza azione correttiva scritta.',
      azioni_mancanti_other: '{{count}} non conformità aperte senza azione correttiva scritta.',
      azioni_presenti: 'Le non conformità aperte hanno un’azione correttiva scritta.',
      // F-222: piano di campionamento ed esiti di laboratorio.
      analisi_assenti:
        'Nessun piano di campionamento per questa sede: verifica con l’analisi dei pericoli se sono previste analisi.',
      analisi_da_guardare:
        'Ultimi esiti non soddisfacenti: {{nonSoddisfacenti}} · da valutare: {{daValutare}} · campionamenti scaduti: {{scaduti}}.',
      analisi_in_scadenza_one:
        '{{count}} campionamento in scadenza (secondo il preavviso della voce).',
      analisi_in_scadenza_other:
        '{{count}} campionamenti in scadenza (secondo il preavviso della voce).',
      analisi_senza_esiti_one:
        '{{count}} voce nel piano di campionamento, nessun esito registrato: verifica a mano i referti disponibili.',
      analisi_senza_esiti_other:
        '{{count}} voci nel piano di campionamento, nessun esito registrato: verifica a mano i referti disponibili.',
      analisi_presenti_one:
        '{{count}} voce nel piano di campionamento, nessun esito da gestire; ultimo campionamento il {{data}}.',
      analisi_presenti_other:
        '{{count}} voci nel piano di campionamento, nessun esito da gestire; ultimo campionamento il {{data}}.',
      manuale_assente: 'Nessun manuale HACCP per questa sede.',
      manuale_non_approvato: 'Il manuale HACCP non ha ancora una versione approvata.',
      manuale_presente:
        'Il manuale HACCP c’è ed è approvato: verifica che corrisponda a quello che avviene davvero.',
      verifiche_non_attive:
        'Gli audit interni non sono inclusi nel piano dell’azienda: verifica a mano il riesame periodico.',
      verifiche_assenti: 'Nessun audit interno completato per questa sede.',
      verifiche_presenti_one: '{{count}} audit interno completato, l’ultimo il {{data}}.',
      verifiche_presenti_other: '{{count}} audit interni completati, l’ultimo il {{data}}.',
      riesame_scaduto_one: 'Il riesame periodico di {{count}} piano è scaduto.',
      riesame_scaduto_other: 'Il riesame periodico di {{count}} piani è scaduto.',
      riesame_in_scadenza_one:
        'Il riesame periodico di {{count}} piano è in scadenza (il prossimo il {{data}}).',
      riesame_in_scadenza_other:
        'Il riesame periodico di {{count}} piani è in scadenza (il primo il {{data}}).',
      riesame_non_programmato_one:
        '{{count}} piano senza una data per il prossimo riesame: verifica a mano quando va fatto.',
      riesame_non_programmato_other:
        '{{count}} piani senza una data per il prossimo riesame: verifica a mano quando va fatto.',
      riesame_assente_one:
        '{{count}} piano senza un riesame firmato registrato: verifica a mano l’ultimo riesame.',
      riesame_assente_other:
        '{{count}} piani senza un riesame firmato registrato: verifica a mano l’ultimo riesame.',
      riesame_presente: 'Ultimo riesame firmato il {{data}}, il prossimo il {{prossimo}}.',
      documenti_da_guardare:
        'Documenti scaduti: {{scaduti}} · in scadenza: {{inScadenza}} (secondo il preavviso della categoria).',
      documenti_presenti: 'Nessun documento scaduto o in scadenza nell’archivio.',
    },
  },
} as const;
