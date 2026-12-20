/**
 * F-276: guida, area «Produzione e lotti». I nomi di pagine, pulsanti e campi sono riferimenti ai
 * testi dell'interfaccia (`[[namespace:chiave]]`), mai scritti a mano.
 */
import type { AreaGuida } from './tipi.js';

export const guidaProduzione: AreaGuida = {
  id: 'produzione',
  titolo: 'Produzione e lotti',
  intro:
    'La merce dall’arrivo alla consegna: lotti ricevuti, preparazioni, produzione, spedizioni e tracciabilità.',
  articoli: [
    {
      id: 'produzione-ricevimento',
      titolo: 'Registrare i lotti e il DDT di una consegna',
      pagine: [],
      intro:
        'Quando arriva la merce registri il controllo di ricevimento. Subito dopo puoi scrivere i lotti ricevuti e archiviare le foto del documento di trasporto.',
      procedure: [
        {
          titolo: 'Registrare i lotti ricevuti',
          passi: [
            'Apri [[menu:pagine.controlliOggi]] e registra il controllo del modello [[modelli:tipiModello.ricevimento]].',
            'Premi [[compila:conferma]]. Sotto la registrazione compare il modulo [[lotti:titoloRicevimento]].',
            'In [[lotti:materia]] scegli la materia prima. In [[lotti:codice]] scrivi il lotto stampato dal fornitore.',
            'Compila [[lotti:scadenza]] e [[lotti:quantita]]. Se la data sull’etichetta è un termine minimo di conservazione, metti il segno su [[lotti:tmc]].',
            'Se hai più prodotti, premi [[lotti:altraRiga]] e ripeti. Poi premi [[lotti:salva]].',
          ],
        },
        {
          titolo: 'Archiviare il documento di trasporto',
          passi: [
            'Sotto la registrazione trovi il modulo [[lotti:ddt.titoloRicevimento]].',
            'In [[lotti:ddt.pagine]] fotografa ogni pagina del documento.',
            'Scrivi [[lotti:ddt.numero]]. In [[lotti:ddt.data]] c’è già la data di oggi: cambiala se serve.',
            'Premi [[lotti:ddt.salva]].',
          ],
        },
      ],
      daSapere: [
        'I due moduli compaiono solo dopo un controllo del modello [[modelli:tipiModello.ricevimento]]. Se non li vedi, controlla di aver salvato quel controllo.',
        'Una riga senza materia prima o senza lotto non viene salvata. Dopo [[lotti:salva]] il modulo lascia il posto all’elenco dei lotti registrati.',
        'In [[lotti:codiceInterno]] puoi scrivere un codice tuo. Se lo lasci vuoto, il programma lo crea con il formato dell’azienda, se è stato impostato.',
        'Se la materia prima ha una durata, il programma propone la scadenza: la durata la decide l’azienda e puoi sempre cambiare la data.',
        'Se non ci sono materie prime, il modulo dei lotti non compare e ti avvisa. Chiedi a chi gestisce l’anagrafica di inserirle.',
        'Il costo d’acquisto, in [[lotti:costo]], è facoltativo e serve per il food cost.',
      ],
      parole:
        'ricevimento merce consegna arrivo lotto fornitore scadenza tmc ddt bolla documento di trasporto foto merce in entrata',
    },
    {
      id: 'produzione-giacenza',
      titolo: '[[altro:lotti]]',
      pagine: ['/t/$tenantId/lotti'],
      intro:
        'L’elenco dei lotti ricevuti nella sede e non ancora esauriti. Da qui stampi le etichette, segni un lotto esaurito e controlli le scorte.',
      procedure: [
        {
          titolo: 'Trovare un lotto',
          passi: [
            'Apri [[altro:lotti]].',
            'Scrivi nel campo [[lotti:giacenza.cerca]]: l’elenco si restringe mentre scrivi.',
            'Per vedere anche i lotti già finiti, metti il segno su [[lotti:giacenza.ancheEsauriti]]. Sul telefono lo trovi dentro [[barraStrumenti:filtri]].',
            'Tocca la riga per aprire la scheda del lotto.',
          ],
        },
        {
          titolo: 'Stampare l’etichetta di un lotto',
          passi: [
            'Sulla riga del lotto premi [[lotti:etichetta.stampa]]. Si apre il pannello [[lotti:etichetta.titolo]].',
            'In [[lotti:etichetta.copie]] scrivi quante etichette ti servono, da 1 a 100.',
            'Controlla [[formatiStampa:formato]] e guarda l’anteprima.',
            'Premi [[lotti:etichetta.conferma]]. Si apre la finestra di stampa.',
            'Per stamparla ancora una volta premi [[lotti:etichetta.stampaDiNuovo]]: anche la ristampa resta registrata.',
          ],
        },
        {
          titolo: 'Segnare un lotto esaurito',
          passi: [
            'Sulla riga del lotto apri il menu [[barraStrumenti:altreAzioni]].',
            'Scegli [[lotti:giacenza.segnaEsaurito]]. Il lotto esce dall’elenco e compare un messaggio.',
            'Per rimetterlo, metti il segno su [[lotti:giacenza.ancheEsauriti]] e scegli [[lotti:giacenza.rimetti]].',
          ],
        },
        {
          titolo: 'Impostare la scorta minima di una materia prima',
          passi: [
            'Nel riquadro [[lotti:scorte.titolo]] premi [[lotti:scorte.imposta]].',
            'Scegli la materia prima in [[lotti:scorte.materia]].',
            'Scrivi [[lotti:scorte.minimo]] e la sua unità in [[lotti:scorte.unita]].',
            'Premi [[lotti:scorte.salva]].',
          ],
        },
      ],
      daSapere: [
        'I lotti nuovi non si scrivono in questa pagina: si registrano alla consegna, nel controllo di ricevimento.',
        'I lotti scaduti stanno in fondo all’elenco con l’etichetta [[lotti:giacenza.scaduto]] o [[lotti:giacenza.tmcSuperato]]. Non contano nella scorta minima e non vengono proposti nei lotti di produzione.',
        'Un lotto bloccato lo riconosci dalla scritta in rosso con il motivo. Non si può usare finché non viene sbloccato.',
        'Nelle scorte, la giacenza conta solo ciò che usi nei lotti di produzione. Ciò che consumi in altro modo resta in giacenza finché non segni il lotto esaurito.',
        'Stampare le etichette e segnare un lotto esaurito è per chi può scrivere nei registri. Il minimo delle scorte lo imposta chi gestisce l’anagrafica, per esempio l’amministratore o il consulente.',
      ],
      parole:
        'giacenza magazzino lotti ricevuti etichetta qr esaurito scaduto scorta minima sotto scorta stampa',
    },
    {
      id: 'produzione-ddt',
      titolo: '[[altro:ddt]]',
      pagine: ['/t/$tenantId/ddt'],
      intro:
        'L’archivio delle foto dei documenti di trasporto della sede. Servono per ritrovare un documento quando ti chiedono da dove è arrivata la merce.',
      procedure: [
        {
          titolo: 'Ritrovare un documento di trasporto',
          passi: [
            'Apri [[altro:ddt]].',
            'Scrivi il numero in [[lotti:ddt.cerca]], oppure scegli un periodo con [[lotti:ddt.dal]] e [[lotti:ddt.al]]. Sul telefono il periodo sta dentro [[barraStrumenti:filtri]].',
            'Tocca la riga per vedere la prima pagina del documento.',
            'Se il documento ha più pagine, apri le altre dalle miniature nella colonna [[lotti:ddt.colonne.pagine]]. Sul telefono le trovi nel menu della riga.',
          ],
        },
      ],
      daSapere: [
        'In questa pagina non si aggiungono documenti. Si archiviano alla consegna, con [[lotti:ddt.salva]], nel controllo di ricevimento.',
        'Per ogni documento vedi il numero, la data, il fornitore e le pagine.',
        'I filtri di data si tolgono con [[barraStrumenti:togliFiltri]]. Sul telefono il pulsante sta dentro [[barraStrumenti:filtri]].',
      ],
      parole: 'ddt bolla documento di trasporto archivio foto fornitore numero documento',
    },
    {
      id: 'produzione-preparazioni',
      titolo: '[[altro:preparazioni]]',
      pagine: ['/t/$tenantId/preparazioni'],
      intro:
        'Qui registri ciò che prepari in cucina o in laboratorio con i lotti degli ingredienti. Ogni preparazione riceve un lotto interno, così si sa da dove viene e dove è finita.',
      procedure: [
        {
          titolo: 'Registrare una preparazione',
          passi: [
            'Apri [[altro:preparazioni]] e premi [[lotti:preparazioni.nuova]].',
            'Se c’è una ricetta, scegli [[lotti:preparazioni.ricetta]]: il nome si compila da solo.',
            'In [[lotti:preparazioni.nome]] controlla o scrivi il nome della preparazione.',
            'Sotto [[lotti:preparazioni.ingredienti]] scegli il lotto di ogni ingrediente. Per un altro ingrediente premi [[lotti:preparazioni.altroIngrediente]].',
            'Se vuoi, scrivi [[lotti:quantita]].',
            'Premi [[lotti:preparazioni.salva]]. Compare il lotto interno assegnato.',
          ],
        },
        {
          titolo: 'Vedere da dove viene una preparazione',
          passi: [
            'Nell’elenco scrivi nel campo [[lotti:preparazioni.cerca]] per trovarla.',
            'Tocca la riga: si apre la tracciabilità della preparazione.',
          ],
        },
      ],
      daSapere: [
        'Serve almeno un lotto usato: senza lotti il programma non salva e ti dice di sceglierne uno.',
        'Come ingrediente puoi scegliere un lotto ricevuto, tra [[lotti:preparazioni.lottiRicevuti]], oppure un’altra preparazione già registrata, tra [[lotti:preparazioni.altrePreparazioni]].',
        'Se la ricetta ha una composizione, il modulo propone una riga per ogni ingrediente e mostra solo i lotti di quella materia prima.',
        'Il pulsante per registrare una preparazione lo vede chi può scrivere nei registri.',
      ],
      parole:
        'preparazione semilavorato ricetta ingredienti lotto interno cucina laboratorio produzione',
    },
    {
      id: 'produzione-lotti-produzione',
      titolo: '[[altro:lottiProduzione]]',
      pagine: ['/t/$tenantId/lotti-produzione'],
      intro:
        'I lotti dei prodotti che fai tu, con la quantità, la scadenza e lo stato. Quando li registri indichi anche i lotti usati come ingredienti: la giacenza scende di conseguenza.',
      procedure: [
        {
          titolo: 'Registrare un lotto di produzione',
          passi: [
            'Apri [[altro:lottiProduzione]] e premi [[lottiProduzione:nuovoBreve]].',
            'Scegli [[lottiProduzione:prodotto]]. Se il prodotto ha una composizione, le righe degli ingredienti si preparano da sole.',
            'Scrivi [[lottiProduzione:quantita]] e scegli [[lottiProduzione:unita]]. Controlla [[lottiProduzione:prodottoIl]].',
            'Se serve, compila [[lottiProduzione:scadenza]], [[lottiProduzione:codice]], [[lottiProduzione:confezioni]], [[lottiProduzione:linea]] e [[lottiProduzione:note]].',
            'Nella parte [[lottiProduzione:consumi]] scegli per ogni ingrediente il lotto usato e [[lottiProduzione:quantitaPrelevata]]. Per un altro ingrediente premi [[lottiProduzione:altroLotto]].',
            'Premi [[lottiProduzione:salva]].',
          ],
        },
        {
          titolo: 'Farsi proporre i lotti da usare',
          passi: [
            'Scegli il prodotto e scrivi la quantità prodotta.',
            'Nella parte [[lottiProduzione:fabbisogno]] premi [[lottiProduzione:proponi]]. Se serve, scrivi prima [[lottiProduzione:dosi]].',
            'Il programma calcola le quantità e propone i lotti che scadono prima.',
            'Controlla le righe: puoi cambiare lotti e quantità prima di salvare. Per ogni ingrediente vedi [[lottiProduzione:coperto]] oppure quanto ne manca.',
          ],
        },
        {
          titolo: 'Aprire il dettaglio di un lotto',
          passi: [
            'Nell’elenco scrivi in [[lottiProduzione:cerca]] oppure usa il filtro [[lottiProduzione:filtroStato]].',
            'Tocca la riga del lotto.',
            'Nel pannello leggi i dati, i lotti consumati e le spedizioni.',
            'Per vedere dove è finito fino ai clienti, apri [[lottiProduzione:alberoClienti]].',
          ],
        },
        {
          titolo: 'Cambiare lo stato o eliminare un lotto',
          passi: [
            'Apri il dettaglio del lotto.',
            'In [[lottiProduzione:cambiaStato]] scegli il nuovo stato e premi [[lottiProduzione:applicaStato]].',
            'Per eliminarlo premi [[lottiProduzione:elimina]] e poi conferma con lo stesso pulsante.',
          ],
        },
      ],
      daSapere: [
        'Gli stati sono [[lottiProduzione:stati.aperto]], [[lottiProduzione:stati.rilasciato]], [[lottiProduzione:stati.bloccato]], [[lottiProduzione:stati.richiamato]] e [[lottiProduzione:stati.esaurito]].',
        'Cambiare stato, eliminare un lotto e dare lo stato iniziale [[lottiProduzione:stati.rilasciato]] sono per chi può approvare, cioè l’amministratore e il responsabile HACCP.',
        'Un lotto usato in un’altra produzione o già spedito a un cliente non si può eliminare. Quando lo elimini, le quantità tornano nei lotti di origine.',
        'Se lasci il codice vuoto, il programma lo crea con il formato dell’azienda. Il formato si imposta in [[altro:codiciLotto]]; il collegamento è nei comandi dell’elenco, per chi ha il permesso.',
        'Il pulsante [[lottiProduzione:scaricaCsv]] scarica tutti i lotti della sede per Excel, anche quelli fuori dai filtri.',
        'Un lotto scaduto o con il termine minimo superato porta l’etichetta [[lottiProduzione:scaduto]] o [[lottiProduzione:tmcSuperato]].',
      ],
      parole:
        'lotto produzione prodotto fabbisogno fefo ingredienti consumi codice lotto scadenza stato bloccato richiamato rilasciato',
    },
    {
      id: 'produzione-lotto-da-completare',
      titolo: 'Completare dopo un lotto di produzione',
      pagine: [],
      intro:
        'Se al momento di registrare un lotto non hai sotto mano tutti i lotti degli ingredienti, puoi salvarlo lo stesso e aggiungerli più tardi.',
      procedure: [
        {
          titolo: 'Registrare un lotto senza i lotti consumati',
          passi: [
            'Compila il lotto come al solito, ma lascia vuote le righe dei lotti consumati.',
            'Premi [[lottiProduzione:salva]]. Compare un avviso con il segno da mettere su [[lottiProduzione:confermaSenzaConsumi]].',
            'Metti il segno e premi di nuovo [[lottiProduzione:salva]].',
            'Il lotto compare nell’elenco con lo stato [[lottiProduzione:daCompletare]].',
          ],
        },
        {
          titolo: 'Aggiungere i lotti consumati più tardi',
          passi: [
            'Apri [[altro:lottiProduzione]] e tocca il lotto segnato [[lottiProduzione:daCompletare]].',
            'Nel dettaglio premi [[lottiProduzione:completa.apri]].',
            'Per ogni ingrediente scegli il lotto usato e la quantità prelevata. Il programma propone i lotti che c’erano il giorno della produzione.',
            'Premi [[lottiProduzione:completa.salva]].',
          ],
        },
      ],
      daSapere: [
        'Finché mancano i lotti consumati non si sa da quali lotti ricevuti o prodotti viene il lotto: la tracciabilità a monte resta vuota.',
        'Puoi aggiungere anche solo una parte dei lotti e tornare più tardi: il lotto resta [[lottiProduzione:daCompletare]] finché non ne indichi almeno uno. Quando ne ha, dal dettaglio puoi aggiungerne altri con [[lottiProduzione:completa.apriAltri]].',
        'Per filtrare questi lotti, nello stato dell’elenco scegli [[lottiProduzione:daCompletare]].',
        'Il pulsante per aggiungere i lotti consumati lo vede chi può scrivere nella produzione.',
      ],
      parole:
        'da completare lotti consumati dopo aggiungere ingredienti mancanti senza consumi completare lotto',
    },
    {
      id: 'produzione-spedizioni',
      titolo: '[[altro:spedizioni]]',
      pagine: ['/t/$tenantId/spedizioni'],
      intro:
        'Qui registri i lotti di produzione che consegni ai clienti. Così, se serve, sai a chi è arrivato ogni lotto.',
      procedure: [
        {
          titolo: 'Registrare una spedizione',
          passi: [
            'Apri [[altro:spedizioni]] e premi [[spedizioni:nuova]].',
            'Scegli [[spedizioni:cliente]]. Controlla [[spedizioni:speditaIl]].',
            'Se c’è, scrivi [[spedizioni:documento]].',
            'Sotto [[spedizioni:righe]] scegli il lotto e scrivi [[spedizioni:quantita]]. Per un altro lotto premi [[spedizioni:altroLotto]].',
            'Premi [[spedizioni:salva]].',
          ],
        },
        {
          titolo: 'Trovare una spedizione',
          passi: [
            'Scrivi nel campo [[spedizioni:cerca]].',
            'Se vuoi, scegli un [[spedizioni:filtroCliente]]. Per il periodo, [[spedizioni:dal]] e [[spedizioni:al]], apri [[barraStrumenti:filtri]].',
            'Tocca la riga per leggere il dettaglio.',
          ],
        },
        {
          titolo: 'Eliminare una spedizione registrata per errore',
          passi: [
            'Apri il dettaglio della spedizione.',
            'Premi [[spedizioni:elimina]].',
            'Si apre una richiesta di conferma: premi di nuovo [[spedizioni:elimina]].',
          ],
        },
      ],
      daSapere: [
        'Nell’elenco dei lotti non compaiono quelli bloccati, richiamati o esauriti: non si possono spedire.',
        'La quantità spedita si scrive nell’unità del lotto. Il residuo del lotto scende; se elimini la spedizione, le quantità tornano nel residuo.',
        'Lo stesso lotto non può comparire due volte nella stessa spedizione: unisci le quantità.',
        'Se non vedi nessun cliente, aggiungilo prima in [[altro:clientiSpedizioni]].',
        'Eliminare una spedizione è per chi può approvare, cioè l’amministratore e il responsabile HACCP.',
        'Il pulsante [[spedizioni:scaricaCsv]] scarica le spedizioni che vedi, con i filtri scelti.',
      ],
      parole: 'spedizione consegna cliente lotti spediti ddt fattura csv uscita merce',
    },
    {
      id: 'produzione-clienti-spedizioni',
      titolo: '[[altro:clientiSpedizioni]]',
      pagine: ['/t/$tenantId/spedizioni/clienti'],
      intro:
        'L’elenco di chi riceve i tuoi prodotti: negozi, ristoranti, distributori. Email e telefono servono a contattarli in caso di ritiro o richiamo di un lotto.',
      procedure: [
        {
          titolo: 'Aggiungere un cliente',
          passi: [
            'Apri [[altro:clientiSpedizioni]] e premi [[clientiSpedizioni:nuovo]].',
            'Scrivi [[clientiSpedizioni:ragioneSociale]]: è l’unico dato obbligatorio.',
            'Se li hai, compila indirizzo, [[clientiSpedizioni:email]] e [[clientiSpedizioni:telefono]].',
            'Premi [[clientiSpedizioni:salva]].',
          ],
        },
        {
          titolo: 'Modificare o disattivare un cliente',
          passi: [
            'Cerca il cliente in [[clientiSpedizioni:cerca]].',
            'Per modificarlo premi [[clientiSpedizioni:modifica]] sulla sua riga, cambia i dati e premi [[clientiSpedizioni:salva]].',
            'Per toglierlo dalle scelte premi [[clientiSpedizioni:disattiva]].',
            'Per vedere anche i disattivati metti il segno su [[clientiSpedizioni:mostraDisattivati]]. Poi puoi usare [[clientiSpedizioni:riattiva]].',
          ],
        },
      ],
      daSapere: [
        'Un cliente disattivato non si sceglie più nelle nuove spedizioni. Le spedizioni già registrate restano.',
        'Aggiungere, modificare e disattivare è per chi gestisce l’anagrafica, per esempio l’amministratore o il consulente. Gli altri possono solo leggere i dati.',
        'Sono clienti a cui spedisci i tuoi prodotti: non sono i clienti del consulente.',
        'Il pulsante [[csv:esporta]] scarica tutti i clienti, anche i disattivati, in un file CSV. Con [[csv:importa]] carichi un file con le stesse colonne: prima vedi il controllo riga per riga, poi confermi. I clienti già presenti si saltano, a meno che tu scelga di aggiornarli; nessun cliente viene cancellato.',
        'Questa pagina non si vede a chi non ha accesso all’anagrafica, per esempio il dipendente.',
      ],
      parole:
        'clienti destinatari rubrica negozi ristoranti distributori email telefono recapiti anagrafica clienti',
    },
    {
      id: 'produzione-tracciabilita',
      titolo: '[[altro:tracciabilita]]',
      pagine: ['/t/$tenantId/tracciabilita'],
      intro:
        'Cerchi un lotto ricevuto o una preparazione e vedi da quali lotti e fornitori viene (a monte) e in quali preparazioni è finito (a valle).',
      procedure: [
        {
          titolo: 'Seguire un lotto o una preparazione',
          passi: [
            'Apri [[altro:tracciabilita]].',
            'Scrivi nel campo [[lotti:tracciabilita.cerca]] il codice del lotto, il lotto interno o il nome e premi [[lotti:tracciabilita.bottoneCerca]].',
            'Se il risultato è uno solo si apre subito. Altrimenti tocca quello giusto tra [[lotti:tracciabilita.lottiTrovati]] o [[lotti:tracciabilita.preparazioniTrovate]].',
            'Leggi le due colonne [[lotti:tracciabilita.aMonte]] e [[lotti:tracciabilita.aValleTitolo]]: partono dalla voce aperta. Tocca una voce per spostarti su di essa.',
          ],
        },
        {
          titolo: 'Aprire una non conformità da un lotto',
          passi: [
            'Apri il lotto o la preparazione da controllare.',
            'Nella scheda della voce premi [[lotti:tracciabilita.apriNc]].',
            'Si apre una non conformità con il lotto e le preparazioni coinvolte già scritti.',
          ],
        },
      ],
      daSapere: [
        'Puoi arrivare qui anche da [[altro:lotti]] e da [[altro:preparazioni]], dal pulsante [[lotti:tracciabilita.apri]] sulla riga.',
        'Per i lotti che hai spedito, la strada fino ai clienti è nella pagina [[altro:richiamo]]: da un lotto ricevuto ci arrivi con [[lotti:tracciabilita.clienti]].',
        'Accanto alla ricerca scegli che cosa vedere: [[richiamo:albero.vista.tutto]], solo [[richiamo:albero.vista.monte]] o solo [[richiamo:albero.vista.valle]].',
        'Il pulsante [[lotti:tracciabilita.scarica]] salva la catena in un file per il foglio di calcolo.',
        'Il pulsante per aprire una non conformità lo vede chi può scrivere nelle non conformità.',
      ],
      parole:
        'tracciabilita rintracciabilita catena a monte a valle lotto fornitore preparazione origine dove è finito',
    },
    {
      id: 'produzione-richiamo',
      titolo: '[[altro:richiamo]]',
      pagine: ['/t/$tenantId/tracciabilita/clienti'],
      intro:
        'Parti da un lotto e vedi da dove viene, in quali lotti è entrato e a quali clienti è arrivato. Da qui puoi anche fare una prova, bloccare i lotti coinvolti e aprire un richiamo.',
      procedure: [
        {
          titolo: 'Vedere a quali clienti è arrivato un lotto',
          passi: [
            'Apri [[altro:richiamo]].',
            'Scrivi nel campo [[richiamo:cerca]] il lotto, la materia prima, il fornitore o il prodotto e premi [[richiamo:bottoneCerca]].',
            'Se il lotto trovato è uno solo si apre subito. Altrimenti tocca quello giusto tra [[richiamo:lottiMateria]] o [[richiamo:lottiProduzione]].',
            'In alto leggi i numeri del lotto: lotti coinvolti, clienti raggiunti, fornitori e quantità spedita. Sotto, [[richiamo:aMonte]] e [[richiamo:aValle]] mostrano i lotti come un albero, con i clienti sotto il lotto che hanno ricevuto. In fondo, [[richiamo:clientiRaggiunti]] elenca i clienti con i loro recapiti.',
            'Per salvare o stampare il report usa [[richiamo:scaricaCsv]] e [[richiamo:stampa]].',
          ],
        },
        {
          titolo: 'Fare una simulazione di richiamo',
          passi: [
            'Apri il lotto da provare.',
            'Metti il segno su [[richiamo:simulazione]]. La pagina e il report stampato portano in alto la scritta di documento di prova.',
            'Controlla i dati e stampa o scarica il report.',
          ],
        },
        {
          titolo: 'Bloccare i lotti coinvolti',
          passi: [
            'Apri il lotto interessato e togli il segno da [[richiamo:simulazione]].',
            'Premi [[richiamo:blocco]]. Si apre il pannello con l’elenco dei [[richiamo:lottiDaBloccare]].',
            'Scrivi [[richiamo:motivo]].',
            'Metti il segno su [[richiamo:confermoBlocco]] e premi il pulsante che blocca i lotti.',
          ],
        },
        {
          titolo: 'Aprire una voce nel registro dei richiami',
          passi: [
            'Apri il lotto e togli il segno da [[richiamo:simulazione]].',
            'Premi [[richiami:apri]]. Si apre il pannello.',
            'Scegli [[richiami:tipo]]: [[richiami:tipi.simulazione]], [[richiami:tipi.ritiro]] o [[richiami:tipi.richiamo]]. Sotto vedi che cosa fa il tipo scelto.',
            'Scrivi [[richiami:motivo]]. Per ritiro e richiamo metti anche il segno su [[richiami:confermoApertura]].',
            'Premi [[richiami:bottoneApri]]. Si apre la pagina del richiamo nel registro.',
          ],
        },
      ],
      daSapere: [
        'In una simulazione non si blocca nessun lotto. I pulsanti per bloccare e per aprire una voce compaiono solo quando la simulazione è spenta.',
        'Bloccare i lotti, sbloccare un lotto ricevuto e aprire una voce nel registro sono per chi può approvare, cioè l’amministratore e il responsabile HACCP. Gli altri possono cercare e leggere.',
        'I lotti ricevuti bloccati non si usano più in produzione né nelle preparazioni. I lotti di produzione bloccati non si spediscono.',
        'Un lotto ricevuto bloccato mostra un avviso con il pulsante [[richiamo:sblocca]], sempre per chi può approvare.',
        'Il programma prepara e stampa i documenti: non avvisa i clienti e non scrive a nessuno. I clienti li avvisi tu, con i recapiti che vedi in [[richiamo:clientiRaggiunti]] e nel report.',
        'Per un lotto ricevuto c’è anche [[richiamo:vaiCatenaPreparazioni]], che mostra in quali preparazioni è finito.',
        'Accanto alla ricerca scegli che cosa vedere: [[richiamo:albero.vista.tutto]], solo [[richiamo:albero.vista.monte]] o solo [[richiamo:albero.vista.valle]]. Il report stampato e il CSV sono sempre completi.',
      ],
      parole:
        'richiamo ritiro clienti da avvisare simulazione blocco lotti albero tracciabilita clienti report recapiti blocca lotto',
    },
    {
      id: 'produzione-registro-richiami',
      titolo: '[[altro:registroRichiami]]',
      pagine: ['/t/$tenantId/richiami'],
      intro:
        'L’elenco delle simulazioni, dei ritiri e dei richiami della sede. Ogni voce conserva i lotti e i clienti coinvolti come erano quando l’hai aperta.',
      procedure: [
        {
          titolo: 'Consultare il registro',
          passi: [
            'Apri [[altro:registroRichiami]].',
            'Scrivi nel campo [[richiami:cerca]] il lotto, il motivo o il nome di chi l’ha aperta.',
            'Se vuoi, scegli un [[richiami:filtroTipo]].',
            'Tocca la riga per aprire la voce e leggere il report.',
          ],
        },
        {
          titolo: 'Chiudere una voce',
          passi: [
            'Apri la voce ancora [[richiami:aperto]].',
            'Nel riquadro [[richiami:chiudi]] scrivi [[richiami:esito]]: clienti avvisati, quantità recuperate, azioni fatte.',
            'Premi [[richiami:bottoneChiudi]]. Compare il messaggio [[richiami:chiusoOk]].',
          ],
        },
        {
          titolo: 'Stampare il report di una voce',
          passi: ['Apri la voce.', 'Premi [[richiami:stampa]].'],
        },
      ],
      daSapere: [
        'Le voci non si creano da questa pagina. Si aprono da [[altro:richiamo]], con [[richiami:apri]].',
        'In una simulazione aperta il cronometro conta il tempo trascorso e si ferma quando la chiudi.',
        'Chiudere una voce è per chi può approvare, cioè l’amministratore e il responsabile HACCP. Gli altri possono leggere.',
        'Per un richiamo al consumatore, nella pagina della voce trovi anche i collegamenti agli avvisi da preparare (vedi l’articolo sugli avvisi di richiamo).',
        'Il registro mostra la durata e quanti lotti sono stati bloccati.',
      ],
      parole:
        'registro richiami ritiri simulazioni storico esito chiudi cronometro durata prova di richiamo',
    },
    {
      id: 'produzione-avvisi-richiamo',
      titolo: '[[avvisiRichiamo:titolo.richiamo]]',
      pagine: [],
      intro:
        'Per un richiamo al consumatore il programma prepara l’avviso da stampare e, se il richiamo viene revocato, l’avviso di revoca. Segue i campi del modello del Ministero della Salute. Non lo pubblica e non lo invia a nessuno.',
      procedure: [
        {
          titolo: 'Preparare e stampare l’avviso al consumatore',
          passi: [
            'Apri la voce di tipo [[richiami:tipi.richiamo]] nel registro, da [[altro:registroRichiami]].',
            'Nel riquadro [[avvisiRichiamo:titoloGruppo]] premi [[avvisiRichiamo:apri.richiamo]].',
            'Controlla i campi già compilati con i dati del registro. Compila [[avvisiRichiamo:campi.motivo]] e [[avvisiRichiamo:campi.avvertenze]].',
            'Aggiungi la foto del prodotto con [[avvisiRichiamo:aggiungiFoto]].',
            'Premi [[avvisiRichiamo:salva]], poi [[avvisiRichiamo:stampa]].',
          ],
        },
        {
          titolo: 'Preparare l’avviso di revoca',
          passi: [
            'Nella stessa voce del registro, nel riquadro [[avvisiRichiamo:titoloGruppo]], premi [[avvisiRichiamo:apri.revoca]].',
            'Compila i campi e spiega in [[avvisiRichiamo:campi.motivo]] perché il richiamo viene revocato.',
            'Premi [[avvisiRichiamo:salva]], poi [[avvisiRichiamo:stampa]].',
          ],
        },
      ],
      daSapere: [
        'Il riquadro [[avvisiRichiamo:promemoria.titolo]] serve a segnare i passi man mano che li fai. Il programma non conta le ore e non fa nulla da solo.',
        'Il riquadro [[avvisiRichiamo:canali.titolo]] riporta le indicazioni del Ministero. Il livello di rischio lo valuti tu.',
        'Se mancano dei campi, [[avvisiRichiamo:stampa]] resta spento e un messaggio dice quali mancano.',
        'L’avviso al consumatore si prepara solo per i richiami al consumatore, non per simulazioni e ritiri.',
        'Compilare, caricare le foto e stampare è per chi può approvare, cioè l’amministratore e il responsabile HACCP. Gli altri possono solo leggere.',
      ],
      parole:
        'avviso consumatore revoca richiamo modello ministero salute stampa foto prodotto cartello comunicato',
    },
  ],
};
