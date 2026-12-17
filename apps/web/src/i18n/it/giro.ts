// Testi del percorso guidato (F-277, corsia A). `[[namespace:chiave]]` è il nome di una pagina o di
// un pulsante preso dall'interfaccia, come nella guida (F-276). Frasi brevi: si leggono in piedi.
export const testiGiro = {
  giro: {
    inizia: 'Inizia',
    avanti: 'Avanti',
    indietro: 'Indietro',
    fine: 'Fine',
    salta: 'Salta il giro',
    interrompi: 'Chiudi il giro',
    passo: '{{n}} di {{totale}}',
    altriGiri: 'Vuoi vedere un’altra parte?',
    // Scelta dei giri, nella pagina Menu (Impostazioni) e nella guida.
    scegli: 'Giri guidati',
    scegliTesto: 'Il programma ti accompagna pagina per pagina. Puoi rifarli quando vuoi.',
    rifai: 'Rifai il giro iniziale',
    giri: {
      iniziale: 'Giro iniziale',
      oggi: 'Giro di Oggi',
      produzione: 'Giro di Produzione e lotti',
      prodotti: 'Giro di Prodotti ed etichette',
      piano: 'Giro di Piano e documenti',
      verifiche: 'Giro di Verifiche e manutenzioni',
      impostazioni: 'Giro delle Impostazioni',
    },
    aree: {
      oggi: 'Oggi',
      produzione: 'Produzione e lotti',
      prodotti: 'Prodotti ed etichette',
      piano: 'Piano e documenti',
      verifiche: 'Verifiche e manutenzioni',
      impostazioni: 'Impostazioni',
    },
    passi: {
      // Giro iniziale
      benvenuto: {
        titolo: 'Ti faccio vedere il programma',
        testo:
          'Bastano due minuti. Ti mostro una cosa alla volta e scurisco il resto. Puoi fermarti quando vuoi.',
      },
      giornata: {
        titolo: 'La tua giornata',
        testo: 'Qui vedi subito che cosa resta da fare oggi e se qualcosa chiede attenzione.',
      },
      azioni: {
        titolo: 'Le cose che fai più spesso',
        testo: 'Un tocco e sei nella pagina giusta, senza cercarla nel menu.',
      },
      daFare: {
        titolo: 'I controlli di oggi',
        testo: 'Tocca un controllo, compila i campi e salva. Accanto vedi quando va fatto.',
      },
      menuComputer: {
        titolo: 'Il menu',
        testo: 'Le pagine sono divise per argomento. Vedi solo quelle che il tuo ruolo può aprire.',
      },
      menuTelefono: {
        titolo: 'Il menu',
        testo: 'Qui hai le pagine più usate. Tutte le altre sono in [[nav:altro]].',
      },
      registri: {
        titolo: 'Quello che registri resta qui',
        testo:
          'In [[menu:pagine.registri]] ritrovi i controlli fatti, con chi li ha fatti e quando.',
      },
      nc: {
        titolo: 'Quando qualcosa non va',
        testo:
          'Una temperatura sbagliata, una confezione rotta: si apre una non conformità e qui la si segue fino alla chiusura.',
      },
      ricerca: {
        titolo: 'Cerca qualsiasi cosa',
        testo: 'Scrivi il nome di un prodotto, il codice di un lotto o il nome di una pagina.',
      },
      emergenza: {
        titolo: 'In caso di emergenza',
        testo:
          'Questo pulsante è sempre qui. Avvisa chi deve saperlo e mostra i passi scritti dalla tua azienda.',
      },
      notifiche: {
        titolo: 'Gli avvisi',
        testo: 'Il numero sulla campanella dice quanti avvisi non hai ancora letto.',
      },
      profilo: {
        titolo: 'Il tuo profilo e la guida',
        testo:
          'Da qui cambi nome, password e colori, ed esci. Se hai un dubbio apri [[menu:profilo.guida]]: spiega ogni pagina.',
      },
      fine: {
        titolo: 'Fatto',
        testo:
          'Puoi rifare ogni giro quando vuoi: apri [[menu:impostazioni]] (sul telefono [[altro:titolo]]) e vai a [[menu:aiutoTitolo]]. Li trovi anche nella [[menu:profilo.guida]].',
      },
      // Oggi
      controlli: {
        titolo: '[[menu:pagine.controlliOggi]]',
        testo:
          'L’elenco del giorno: da fare, mancati e fatti. Un controllo mancato si può registrare in ritardo, scrivendo il motivo.',
      },
      pulizie: {
        titolo: '[[menu:pagine.pulizie]]',
        testo: 'Segni in una volta sola le pulizie che hai fatto, senza aprirle una per una.',
      },
      scansiona: {
        titolo: '[[menu:pagine.scansiona]]',
        testo:
          'Inquadra il codice attaccato al frigorifero o alla postazione: si apre il suo controllo.',
      },
      registriCerca: {
        titolo: '[[menu:pagine.registri]]',
        testo: 'Con i filtri trovi le registrazioni per punto di controllo, esito e periodo.',
      },
      ncNuova: {
        titolo: '[[menu:pagine.nc]]',
        testo: 'Da qui ne apri una nuova e vedi quelle ancora da chiudere.',
      },
      emergenze: {
        titolo: '[[menu:pagine.emergenze]]',
        testo: 'Scegli il tipo di emergenza e segui i passi. Quelle passate restano in elenco.',
      },
      calendario: {
        titolo: '[[altro:calendario]]',
        testo: 'Le attività e le scadenze, giorno per giorno.',
      },
      // Produzione e lotti
      lotti: {
        titolo: '[[altro:lotti]]',
        testo: 'La merce ricevuta, lotto per lotto, con la scadenza.',
      },
      ddt: {
        titolo: '[[altro:ddt]]',
        testo: 'Le foto dei documenti di trasporto, da ritrovare quando servono.',
      },
      preparazioni: {
        titolo: '[[altro:preparazioni]]',
        testo: 'Quello che prepari in cucina e conservi, con i lotti che hai usato.',
      },
      lottiProduzione: {
        titolo: '[[altro:lottiProduzione]]',
        testo:
          'I prodotti che fai. Se al momento non sai quali lotti hai usato, salvi lo stesso e li completi dopo.',
      },
      spedizioni: {
        titolo: '[[altro:spedizioni]]',
        testo: 'Che cosa hai consegnato, a chi e con quali lotti.',
      },
      tracciabilita: {
        titolo: '[[altro:tracciabilita]]',
        testo: 'Parti da un lotto: vedi da dove arriva e dove è finito.',
      },
      richiami: {
        titolo: '[[altro:registroRichiami]]',
        testo: 'Le simulazioni, i ritiri e i richiami, con i lotti coinvolti.',
      },
      // Prodotti ed etichette
      ricette: {
        titolo: '[[altro:ricette]]',
        testo:
          'Dalla ricetta nascono allergeni, valori nutrizionali ed etichetta del prodotto, con quattro modelli da stampare.',
      },
      materiePrime: {
        titolo: '[[altro:materiePrime]]',
        testo: 'Gli ingredienti che compri. Servono per i lotti e per le ricette.',
      },
      allergeni: {
        titolo: '[[altro:matriceAllergeni]]',
        testo: 'Una tabella con i tuoi prodotti e i loro allergeni.',
      },
      etichetteInterne: {
        titolo: '[[altro:etichetteInterne]]',
        testo: 'Le etichette per quello che conservi in cucina: nome, lotto e date.',
      },
      giacenze: {
        titolo: '[[altro:giacenze]]',
        testo:
          'Gli alimenti etichettati che hai ancora, finché non li segni consumati o eliminati.',
      },
      foodCost: {
        titolo: '[[altro:foodCost]]',
        testo: 'Quanto costa ogni prodotto, calcolato dalla sua ricetta.',
      },
      // Piano e documenti
      pianoHaccp: {
        titolo: '[[altro:pianoHaccp]]',
        testo:
          'Fasi, pericoli e punti critici. Il contenuto lo decidono l’azienda e il suo consulente.',
      },
      manuale: {
        titolo: '[[altro:manualeHaccp]]',
        testo: 'Il manuale della sede e le sue versioni.',
      },
      procedure: {
        titolo: '[[altro:procedure]]',
        testo: 'Come si fanno le cose nella tua azienda, scritto passo per passo.',
      },
      documenti: {
        titolo: '[[menu:pagine.documenti]]',
        testo: 'I documenti dell’azienda divisi per tipo, con l’avviso quando uno sta per scadere.',
      },
      moduli: {
        titolo: '[[altro:moduli]]',
        testo: 'I registri in bianco da stampare, per quando serve la carta.',
      },
      formazione: {
        titolo: '[[altro:formazione]]',
        testo: 'Gli attestati delle persone e la loro scadenza.',
      },
      disponibilita: {
        titolo: '[[altro:disponibilita]]',
        testo: 'Qui si segna chi non può lavorare gli alimenti e quando rientra.',
      },
      // Verifiche e manutenzioni
      audit: {
        titolo: '[[altro:verifiche]]',
        testo: 'Le verifiche che fai da te: una lista di domande e il loro esito.',
      },
      analisi: {
        titolo: '[[altro:analisi]]',
        testo: 'I campioni mandati al laboratorio e i loro risultati.',
      },
      attrezzature: {
        titolo: '[[altro:attrezzature]]',
        testo: 'Frigoriferi, forni, abbattitori: le manutenzioni da fare e quelle già fatte.',
      },
      strumenti: {
        titolo: '[[altro:strumenti]]',
        testo: 'Termometri e altri strumenti, con le loro verifiche.',
      },
      preparazioneControllo: {
        titolo: '[[menu:pagine.preparazioneControllo]]',
        testo: 'Che cosa manca o è in ritardo, prima che arrivi un controllo.',
      },
      ispezione: {
        titolo: '[[menu:pagine.ispezione]]',
        testo: 'Durante un’ispezione trovi in un posto solo quello che ti possono chiedere.',
      },
      statistiche: {
        titolo: '[[altro:statistiche]]',
        testo: 'I numeri del lavoro nel periodo che scegli.',
      },
      registroAttivita: { titolo: '[[altro:audit]]', testo: 'Chi ha fatto che cosa e quando.' },
      // Impostazioni
      datiAzienda: {
        titolo: '[[altro:datiAzienda]]',
        testo: 'Ragione sociale, logo e gli altri dati dell’impresa.',
      },
      sedi: { titolo: '[[altro:sedi]]', testo: 'Le sedi dell’azienda e i locali di ognuna.' },
      persone: {
        titolo: '[[altro:persone]]',
        testo:
          'Inviti chi lavora con te e scegli il suo ruolo, che decide che cosa può vedere e fare.',
      },
      punti: {
        titolo: '[[altro:punti]]',
        testo:
          'Che cosa si controlla, quando e con quali limiti. Li decide l’azienda con il suo consulente: il programma non li propone.',
      },
      modelli: {
        titolo: '[[altro:modelli]]',
        testo: 'I tipi di registro che usi e i campi da compilare.',
      },
      pianoPulizie: {
        titolo: '[[altro:pianoPulizie]]',
        testo: 'Che cosa si pulisce, quando e con quale prodotto.',
      },
      fornitori: {
        titolo: '[[altro:fornitori]]',
        testo: 'Da chi compri, con i contatti e la qualifica.',
      },
      regoleNotifica: {
        titolo: '[[altro:regoleNotifica]]',
        testo: 'Chi viene avvisato, e per che cosa.',
      },
    },
  },
} as const;
