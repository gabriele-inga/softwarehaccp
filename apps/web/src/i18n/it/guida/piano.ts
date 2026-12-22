/** F-276: guida, area «Piano e documenti». I nomi tra doppie quadre sono presi dai testi dell’interfaccia. */
import type { AreaGuida } from './tipi.js';

export const guidaPiano: AreaGuida = {
  id: 'piano',
  titolo: 'Piano e documenti',
  intro: 'Piano HACCP, manuali, procedure, documenti, moduli da stampare e formazione.',
  articoli: [
    {
      id: 'piano-elenco',
      titolo: '[[altro:pianoHaccp]]',
      pagine: ['/t/$tenantId/piano'],
      intro:
        'Qui trovi i piani HACCP dell’azienda e delle tue sedi. Il contenuto del piano lo decidi con il consulente: il programma propone solo i titoli delle sezioni.',
      procedure: [
        {
          titolo: 'Creare un nuovo piano',
          passi: [
            'Apri [[altro:pianoHaccp]] e premi [[piano:nuovo]].',
            'Scrivi il [[piano:titoloPiano]].',
            'In [[piano:ambito]] scegli [[piano:aziendale]] oppure una sede.',
            'Premi [[piano:crea]]. Si apre il piano, in bozza, con le sezioni di partenza da completare.',
          ],
        },
        {
          titolo: 'Aprire un piano',
          passi: [
            'Apri [[altro:pianoHaccp]].',
            'Tocca il nome del piano nell’elenco. Vedi anche la versione e se vale per tutta l’azienda o per una sede.',
          ],
        },
      ],
      daSapere: [
        '[[piano:nuovo]] compare solo a chi può scrivere il piano. Gli altri leggono.',
        'Il dipendente vede solo i piani con una versione approvata, e solo quella.',
        'Dentro il piano trovi sezioni, descrizione dei prodotti, fasi, pericoli e punti critici. Ogni parte si modifica solo finché la versione è in bozza.',
      ],
      parole: 'piano haccp nuovo piano bozza sezioni elenco piani autocontrollo',
    },
    {
      id: 'piano-questionario',
      titolo: 'Preparare la bozza del piano con il questionario',
      pagine: [],
      intro:
        'Rispondi a poche domande sull’attività: nascono le fasi del diagramma e si compilano le sezioni ancora vuote. La bozza va poi rivista e completata con il consulente.',
      procedure: [
        {
          titolo: 'Compilare il questionario',
          passi: [
            'Apri un piano in bozza che non ha ancora fasi.',
            'Premi [[questionarioPiano:titolo]].',
            'Scegli il [[questionarioPiano:tipologia]].',
            'In [[questionarioPiano:fasi]] togli le fasi che non fai e lascia quelle che fai.',
            'Spunta le [[questionarioPiano:attrezzature]] che hai. Se vuoi, scrivi i [[questionarioPiano:prodotti]].',
            'Premi [[questionarioPiano:prepara]]. In pagina compare l’esito: quante fasi sono nate e quali sezioni sono state compilate.',
          ],
        },
      ],
      daSapere: [
        'Il questionario non scrive l’analisi dei pericoli, i punti critici né alcun limite: questi li decidi tu con il consulente.',
        'Le sezioni già scritte restano come sono: l’esito ti dice quali sono state lasciate.',
        'L’invito compare solo nella bozza senza fasi.',
      ],
      parole: 'questionario bozza guidata fasi tipo di attività avvio piano',
    },
    {
      id: 'piano-sezioni',
      titolo: 'Scrivere e ordinare le sezioni del piano',
      pagine: [],
      intro:
        'Le sezioni sono i testi del piano. Si modificano solo nella bozza: le altre versioni si leggono soltanto.',
      procedure: [
        {
          titolo: 'Modificare una sezione',
          passi: [
            'Apri il piano e vai a [[piano:sezioni]].',
            'Premi [[piano:modifica]] sulla sezione.',
            'Cambia il [[piano:titoloSezione]] e il [[piano:contenuto]].',
            'Se serve, spunta i [[piano:collegaRiferimenti]].',
            'Premi [[piano:salva]].',
          ],
        },
        {
          titolo: 'Aggiungere una sezione',
          passi: [
            'Premi [[piano:nuovaSezione]].',
            'Scrivi il [[piano:titoloSezione]].',
            'Premi [[piano:aggiungiSezione]]. Poi scrivi il testo con [[piano:modifica]].',
          ],
        },
        {
          titolo: 'Spostare o eliminare una sezione',
          passi: [
            'Apri il menu della riga della sezione.',
            'Scegli [[piano:suBreve]] o [[piano:giuBreve]] per cambiare l’ordine.',
            'Per toglierla scegli [[piano:elimina]] e conferma nel pannello.',
          ],
        },
      ],
      daSapere: [
        'Nel testo puoi usare # per i titoli, - per gli elenchi, **grassetto** e _corsivo_.',
        'Eliminare una sezione la toglie solo dalla bozza che stai guardando: le altre versioni non cambiano.',
        'Se i riferimenti normativi mancano, dalla sezione puoi andare a [[riferimenti:titolo]] con [[piano:apriCatalogo]].',
      ],
      parole: 'sezioni testo piano modifica ordine elimina markdown contenuto',
    },
    {
      id: 'piano-fasi',
      titolo: 'Fasi e diagramma di flusso',
      pagine: [],
      intro:
        'Le fasi sono i passaggi del tuo lavoro, dal ricevimento alla consegna. Con le fasi si costruisce il diagramma; puoi anche caricare un diagramma fatto altrove.',
      procedure: [
        {
          titolo: 'Aggiungere una fase',
          passi: [
            'Nel piano in bozza vai a [[piano:fasi]] e premi [[piano:nuovaFase]].',
            'Scrivi il [[piano:nomeFase]]. Il [[piano:codiceFase]] e la [[piano:descrizioneFase]] sono facoltativi.',
            'In [[piano:precedenti]] spunta le fasi che vengono prima.',
            'Premi [[piano:aggiungiFase]].',
          ],
        },
        {
          titolo: 'Collegare le fasi nel diagramma',
          passi: [
            'Vai a [[piano:diagrammaFasi.titolo]].',
            'Trascina le fasi dove vuoi, anche col dito, oppure spostale con le frecce della tastiera.',
            'Premi [[piano:diagrammaFasi.collega]], tocca la fase da cui parte la freccia e poi la fase successiva.',
            'Quando hai finito premi [[piano:diagrammaFasi.fineCollega]].',
          ],
        },
        {
          titolo: 'Caricare un diagramma già pronto',
          passi: [
            'Nella scheda [[piano:fasi]] cerca [[piano:diagramma]].',
            'Premi [[piano:caricaDiagramma]] e scegli l’immagine o il PDF.',
            'Per vederlo premi [[piano:apriDiagramma]]. Per toglierlo premi [[piano:togliDiagramma]].',
          ],
        },
      ],
      daSapere: [
        'Con [[piano:diagrammaFasi.automatica]] le fasi si dispongono da sole.',
        'Le fasi con punto critico sono evidenziate: bordo rosso per i CCP, bordo ambra per i CP.',
        'Eliminando una fase si eliminano dalla bozza anche i suoi pericoli e i suoi punti critici.',
        'Ogni fase ha l’icona [[piano:modifica]]. Per spostarla o eliminarla apri il menu della riga, come per le sezioni.',
      ],
      parole: 'fasi processo diagramma flusso flow chart collega frecce',
    },
    {
      id: 'piano-pericoli',
      titolo: 'Pericoli e punti critici',
      pagine: [],
      intro:
        'Per ogni fase scrivi i pericoli e, quando serve, i punti critici. Il valore dei pericoli viene dalla matrice del rischio; se serve un punto critico lo decide il consulente.',
      procedure: [
        {
          titolo: 'Aggiungere un pericolo',
          passi: [
            'Nel piano in bozza vai a [[pericoli:titolo]] e premi [[pericoli:nuovo]].',
            'Scegli la [[pericoli:fase]] e la [[pericoli:categoria]].',
            'Scrivi la [[pericoli:descrizione]].',
            'Per ogni asse della matrice scegli un livello, oppure lascia [[pericoli:nonValutato]].',
            'Spunta [[pericoli:significativo]] se serve. Se vuoi, scrivi le [[pericoli:misure]].',
            'Premi [[pericoli:aggiungi]].',
          ],
        },
        {
          titolo: 'Aggiungere un punto critico',
          passi: [
            'Vai a [[puntiCritici:titolo]] e premi [[puntiCritici:nuovoBreve]].',
            'Scegli la [[puntiCritici:fase]]. Se vuoi, scegli anche il [[puntiCritici:pericolo]].',
            'Scegli il [[puntiCritici:tipo]] e scrivi il [[puntiCritici:codice]].',
            'Indica il [[puntiCritici:responsabile]].',
            'Scrivi [[puntiCritici:limitiCritici]], [[puntiCritici:monitoraggio]], [[puntiCritici:azioniCorrettive]] e [[puntiCritici:verifiche]], come li hai decisi con il consulente.',
            'Premi [[puntiCritici:aggiungi]].',
          ],
        },
        {
          titolo: 'Modificare o eliminare',
          passi: [
            'Nella riga del pericolo o del punto critico tocca l’icona [[pericoli:modifica]], cambia i dati e premi [[pericoli:salva]] (per un punto critico [[puntiCritici:salva]]).',
            'Per toglierlo tocca l’icona [[pericoli:elimina]] e conferma nel pannello.',
          ],
        },
      ],
      daSapere: [
        'I pulsanti per aggiungere pericoli e punti critici compaiono solo quando il piano ha almeno una fase.',
        'Se la matrice non c’è ancora compare [[pericoli:senzaMatrice]]: premi [[pericoli:apriMatrice]] per definirla.',
        'Il codice del punto critico resta uguale nelle versioni del piano: i punti di controllo con quel codice sono collegati.',
        'Eliminando un pericolo, i punti critici che lo citano restano senza il collegamento.',
        'Il programma non decide quali sono i punti critici e non scrive i limiti: i valori sono tuoi e del consulente.',
      ],
      parole:
        'pericoli punti critici ccp cp haccp analisi pericolo limiti critici monitoraggio azioni correttive',
    },
    {
      id: 'piano-prodotti',
      titolo: 'Descrizione dei prodotti nel piano',
      pagine: [],
      intro:
        'Nel piano trovi le schede dei prodotti finiti, prese dalle ricette. Qui si leggono soltanto.',
      procedure: [
        {
          titolo: 'Leggere la scheda di un prodotto',
          passi: [
            'Nel piano vai a [[prodottiPiano:titolo]].',
            'Guarda per ogni prodotto gli allergeni e l’uso previsto.',
            'Apri la scheda completa: il nome del collegamento è [[prodottiPiano:apriScheda|nome=Lasagne]].',
          ],
        },
        {
          titolo: 'Completare una scheda',
          passi: [
            'Nella scheda [[prodottiPiano:titolo]] premi [[prodottiPiano:apriRicette]].',
            'Modifica la scheda dalla ricetta del prodotto.',
          ],
        },
      ],
      daSapere: [
        'Nelle versioni approvate la scheda è come era all’approvazione e non cambia più. Le modifiche alle ricette valgono dalla prossima versione.',
        'Gli avvisi ti dicono quante schede non sono mai state compilate e quanti prodotti hanno gli allergeni incompleti.',
      ],
      parole: 'prodotti schede prodotto allergeni ricette uso previsto descrizione prodotti',
    },
    {
      id: 'piano-revisioni',
      titolo: 'Versioni e approvazione del piano',
      pagine: [],
      intro:
        'Ogni piano ha più versioni. Si lavora sulla bozza, la si manda in approvazione e chi può approvare la firma. La versione approvata è quella in vigore.',
      procedure: [
        {
          titolo: 'Mandare la bozza in approvazione',
          passi: [
            'Apri il piano e guarda la scheda [[revisioni:titolo]]: sul computer sta a destra, sul telefono in alto.',
            'Se vuoi, scrivi le [[revisioni:noteInvio]].',
            'Premi [[revisioni:invia]]. Da ora il contenuto non si può modificare.',
            'Per ripensarci premi [[revisioni:ritira]]: il piano torna in bozza.',
          ],
        },
        {
          titolo: 'Approvare o rifiutare con la firma',
          passi: [
            'Apri il piano che è in approvazione.',
            'Premi [[revisioni:approva]] oppure [[revisioni:rifiuta]].',
            'Se rifiuti, scrivi il [[revisioni:motivoRifiuto]] e premi [[revisioni:continuaFirma]].',
            'Leggi il riepilogo, spunta [[firma:confermo]] e scrivi [[firma:password]].',
            'Premi [[firma:firma]]. Se ti sei sbagliato, prima di firmare premi [[revisioni:annulla]].',
          ],
        },
        {
          titolo: 'Fare una nuova revisione',
          passi: [
            'Quando non ci sono bozze aperte, premi [[revisioni:nuova]]. Nasce una nuova bozza.',
            'Se in alto vedi le proposte di aggiornamento, leggi le sezioni segnate come [[proposte:daRivedere|sezioni=Prodotti]].',
            'Premi [[proposte:prepara]] per partire da quelle proposte, oppure [[proposte:ignora]] per scartarne una.',
          ],
        },
      ],
      daSapere: [
        'Approvare e rifiutare spetta a chi ha l’approvazione sul piano: di solito l’amministratore e il responsabile HACCP. Il consulente solo se gli è concessa.',
        'Con la firma si registrano il tuo nome, la data, l’ora e un’impronta del contenuto: se il contenuto cambia dopo la firma, la verifica lo segnala.',
        'Le proposte di aggiornamento nascono da modifiche della configurazione. Il piano in vigore non cambia finché una revisione non viene approvata.',
        'Puoi guardare le versioni precedenti dal campo [[revisioni:versioneMostrata]].',
      ],
      parole:
        'revisione approvazione firma bozza in vigore versione rifiuto proposte aggiornamento',
    },
    {
      id: 'piano-confronto-pdf',
      titolo: 'Confrontare le versioni e stampare il piano in PDF',
      pagine: [],
      intro:
        'Puoi vedere che cosa è cambiato tra due versioni e preparare il PDF della versione che stai guardando.',
      procedure: [
        {
          titolo: 'Confrontare con un’altra versione',
          passi: [
            'Nella scheda [[revisioni:titolo]] scegli la versione da guardare in [[revisioni:versioneMostrata]].',
            'In [[revisioni:confrontaCon]] scegli l’altra versione.',
            'Leggi l’elenco: per ogni parte vedi se è stata aggiunta, modificata o tolta.',
          ],
        },
        {
          titolo: 'Preparare il PDF del piano',
          passi: [
            'Scegli la versione da stampare.',
            'Premi [[piano:esporta.prepara|n=1]]: il numero è quello della versione che stai guardando.',
            'Apri [[esportazioni:titolo]] e scarica il file quando è pronto.',
          ],
        },
      ],
      daSapere: [
        'Il PDF serve il permesso di esportazione.',
        'Se non ci sono differenze compare [[revisioni:nessunaDifferenza]].',
      ],
      parole: 'confronto differenze pdf stampa esporta piano versioni',
    },
    {
      id: 'piano-matrice',
      titolo: '[[altro:matrice]]',
      pagine: ['/t/$tenantId/matrice-rischio'],
      intro:
        'La matrice dà un valore ai pericoli del piano. Assi, livelli e soglie li definisce il consulente: il programma calcola solo il valore e non classifica i punti critici.',
      procedure: [
        {
          titolo: 'Definire la matrice',
          passi: [
            'Apri [[altro:matrice]].',
            'Scrivi il [[matrice:nome]] e scegli [[matrice:operazione]].',
            'Per ogni asse scrivi il nome e i livelli, uno per riga: valore ed etichetta, per esempio 1 Bassa.',
            'Se ti serve un altro asse, premi [[matrice:aggiungiAsse]] in fondo alla pagina: puoi averne al massimo tre.',
            'In [[matrice:soglie]] scrivi una soglia per riga: punteggio minimo, etichetta e colore.',
            'Premi [[matrice:salva]].',
          ],
        },
      ],
      daSapere: [
        'Se la matrice non è ancora definita la pagina lo dice. Intanto i pericoli restano senza valore.',
        'I colori ammessi per le soglie sono verde, giallo, arancione e rosso.',
        'Chi non può scrivere il piano vede la matrice in sola lettura.',
      ],
      parole: 'matrice rischio gravità probabilità soglie livelli assi punteggio',
    },
    {
      id: 'piano-riferimenti',
      titolo: '[[altro:riferimenti]]',
      pagine: ['/t/$tenantId/riferimenti'],
      intro:
        'Il catalogo delle norme e delle linee guida che richiami nel piano. Si inseriscono a mano o si importano dal catalogo di partenza, sempre da verificare con il consulente.',
      procedure: [
        {
          titolo: 'Aggiungere un riferimento a mano',
          passi: [
            'Apri [[altro:riferimenti]] e premi [[riferimenti:nuovo]].',
            'Scrivi il [[riferimenti:titoloCampo]].',
            'Se vuoi, compila [[riferimenti:estremi]], [[riferimenti:articolo]], [[riferimenti:url]], [[riferimenti:verificatoIl]] e [[riferimenti:note]].',
            'Premi [[riferimenti:aggiungi]].',
          ],
        },
        {
          titolo: 'Importare dal catalogo di partenza',
          passi: [
            'Premi [[riferimenti:catalogoTitolo]] nella barra degli strumenti.',
            'Spunta le voci che vuoi: sono divise in [[riferimenti:ambitoUe]], [[riferimenti:ambitoNazionale]] e [[riferimenti:ambitoMinistero]].',
            'Premi [[riferimenti:importa]]. Le voci già presenti si riconoscono da [[riferimenti:giaImportato]].',
          ],
        },
        {
          titolo: 'Cambiare o togliere un riferimento',
          passi: [
            'Cerca la voce con [[riferimenti:cerca]].',
            'Per cambiarla tocca il suo titolo, cambia i dati e premi [[riferimenti:salva]].',
            'Per toglierla tocca l’icona [[riferimenti:elimina]] nella riga e conferma nel pannello.',
          ],
        },
      ],
      daSapere: [
        'Il catalogo di partenza è un punto di partenza, non un elenco obbligatorio: quali norme si applicano dipende dall’attività.',
        'La data di verifica dice quando hai controllato estremi e link, non il testo in vigore.',
        'Dalle sezioni del piano puoi collegare i riferimenti che servono.',
        'Chi non può scrivere il piano vede l’elenco ma non lo modifica.',
      ],
      parole: 'riferimenti normativi norme leggi regolamento catalogo link importa',
    },
    {
      id: 'piano-manuale',
      titolo: '[[altro:manualeHaccp]]',
      pagine: ['/t/$tenantId/documenti/manuale'],
      intro:
        'Il manuale HACCP della sede corrente: una sola versione in vigore, le precedenti restano consultabili. Ogni nuova versione va approvata con la firma prima di entrare in vigore.',
      procedure: [
        {
          titolo: 'Caricare il manuale che hai già',
          passi: [
            'Apri [[altro:manualeHaccp]]. Se hai più sedi, scegli prima la sede.',
            'Premi [[manuale:carica]]. Se il manuale c’è già, il pulsante è [[manuale:caricaNuova]].',
            'Scegli il [[manuale:file]]. Se vuoi, scrivi [[manuale:note]]. Il [[manuale:titoloManuale]] si scrive solo la prima volta.',
            'Premi [[manuale:salva]].',
          ],
        },
        {
          titolo: 'Scrivere il manuale nel programma',
          passi: [
            'Premi [[manuale:scrivi]].',
            'Se il manuale non ha ancora un testo puoi scegliere un modello in [[manuale:modelloPartenza]].',
            'Premi [[manuale:apriEditor]] e scrivi il testo a blocchi.',
            'Salva: diventa una nuova versione con il file Word, da approvare.',
          ],
        },
        {
          titolo: 'Compilare un modello',
          passi: [
            'Premi [[manuale:compila]].',
            'Scegli il [[manuale:modello]].',
            'Premi [[manuale:apriCompilazione]] e riempi i campi.',
            'Per ripartire dai valori dell’ultima volta usa [[manuale:ricompila]].',
          ],
        },
        {
          titolo: 'Approvare una nuova versione',
          passi: [
            'In [[manuale:versioni]] trova la versione [[manuale:inAttesa]].',
            'Sotto la versione premi [[documenti:approva]] oppure [[documenti:rifiuta]] e firma. Se rifiuti devi scrivere il motivo.',
            'Con [[manuale:apriArchivio]] vedi lo stesso documento nell’archivio.',
          ],
        },
      ],
      daSapere: [
        'Finché una versione è in attesa non puoi caricarne un’altra: prima va approvata o rifiutata da chi ha il permesso di approvare.',
        'Chi può solo leggere vede il manuale approvato, senza i pulsanti per caricarlo.',
        'I modelli della piattaforma sono solo esempi di struttura, da completare a cura dell’azienda.',
        'Sotto le versioni trovi le procedure operative in vigore richiamate dal manuale.',
      ],
      parole: 'manuale haccp versione in vigore carica word pdf modello approvazione sede',
    },
    {
      id: 'piano-manuale-autocontrollo',
      titolo: '[[manualeAutocontrollo:titolo]]',
      pagine: [],
      intro:
        'Compone il manuale dai dati già presenti nel programma (anagrafica, piano, procedure, registri) e dai testi dei capitoli, che puoi modificare. Ciò che manca non viene inventato: compare come da completare.',
      procedure: [
        {
          titolo: 'Preparare la bozza',
          passi: [
            'Apri [[altro:manualeHaccp]] e premi [[manualeAutocontrollo:apri]].',
            'Scegli la [[manualeAutocontrollo:tipologia]].',
            'Premi [[manualeAutocontrollo:prepara]].',
          ],
        },
        {
          titolo: 'Completare i capitoli',
          passi: [
            'Apri un capitolo nell’elenco dei [[manualeAutocontrollo:capitoli]].',
            'Guarda i [[manualeAutocontrollo:datiSistema]] e le [[manualeAutocontrollo:procedureCollegate]].',
            'Per una procedura non ancora presente premi [[manualeAutocontrollo:adotta]].',
            'Scrivi o cambia il [[manualeAutocontrollo:testo]].',
            'Premi [[manualeAutocontrollo:salvaCapitolo]].',
          ],
        },
        {
          titolo: 'Preparare il PDF',
          passi: [
            'Controlla quante voci restano da completare.',
            'Premi [[manualeAutocontrollo:anteprima]] per vedere il contenuto.',
            'Premi [[manualeAutocontrollo:genera]].',
            'Quando il PDF è pronto, premi [[manualeAutocontrollo:vaiAlManuale]] e approva la nuova versione.',
          ],
        },
      ],
      daSapere: [
        'Il PDF diventa una nuova versione del manuale HACCP della sede, da approvare con la firma.',
        'L’anteprima e il PDF riportano solo i testi salvati: salva i capitoli prima di generare.',
        'Per generare il PDF serve il permesso di esportazione.',
        'La tipologia è solo una indicazione di partenza: sceglie quali procedure proporre. Puoi cambiarla con [[manualeAutocontrollo:cambiaTipologia]].',
        'Se c’è già una versione in attesa di approvazione, prima va approvata o rifiutata da chi ha il permesso di approvare.',
      ],
      parole: 'manuale autocontrollo capitoli bozza pdf tipologia generare composizione',
    },
    {
      id: 'piano-procedure',
      titolo: '[[altro:procedure]]',
      pagine: ['/t/$tenantId/procedure'],
      intro:
        'Le procedure descrivono come lavora l’azienda ogni giorno: chi fa che cosa, quando e come. Si parte da un modello di esempio e lo si adatta all’attività reale prima di approvarlo.',
      procedure: [
        {
          titolo: 'Adottare un modello dal catalogo',
          passi: [
            'Apri [[altro:procedure]] e premi [[procedure:catalogo]] nella barra degli strumenti.',
            'Cerca il modello. Con [[procedure:filtroTipologia]] puoi restringere l’elenco.',
            'Premi [[procedure:adotta]] sul modello scelto.',
            'Scegli [[procedure:perSede]] e premi [[procedure:adottaConferma]]. Si crea una bozza.',
          ],
        },
        {
          titolo: 'Creare una procedura da zero',
          passi: [
            'Premi [[procedure:nuova]].',
            'In [[procedure:modelloDiPartenza]] lascia [[procedure:senzaModello]] oppure scegli un modello.',
            'Scrivi il [[procedure:titoloNuova]] e scegli [[procedure:perSede]].',
            'Premi [[procedure:crea]].',
          ],
        },
        {
          titolo: 'Completare e approvare',
          passi: [
            'Apri la procedura dall’elenco.',
            'Premi [[procedure:modifica]].',
            'Compila le sezioni, dallo [[procedure:sezioni.scopo]] alla [[procedure:sezioni.verifica]], e i [[procedure:collegamenti]].',
            'Premi [[procedure:salva]].',
            'Quando il testo descrive l’attività reale premi [[procedure:approva]] e firma.',
          ],
        },
        {
          titolo: 'Archiviare una procedura',
          passi: [
            'Apri la procedura.',
            'Premi [[procedure:archivia]].',
            'Per riaverla premi [[procedure:ripristina]]. Nell’elenco usa [[procedure:mostraArchiviate]] per vederla.',
          ],
        },
      ],
      daSapere: [
        'I modelli del catalogo sono esempi: contengono la struttura e che cosa descrivere. Limiti, frequenze, tempi e dosaggi li definisci con il consulente.',
        'Le modifiche non approvate restano in bozza: fino all’approvazione è in vigore l’ultima versione approvata.',
        'Approvare spetta a chi ha l’approvazione sul piano HACCP.',
        'Una procedura archiviata non compare nel manuale né nell’ispezione.',
        'Il dipendente vede solo le procedure con una versione approvata.',
      ],
      parole: 'procedure operative modelli catalogo adotta sop istruzioni approvazione archivia',
    },
    {
      id: 'piano-cultura',
      titolo: '[[altro:cultura]]: comunicazioni e segnalazioni',
      pagine: ['/t/$tenantId/cultura'],
      intro:
        'Qui racconti come la tua sede vive la sicurezza alimentare: avvisi al personale e segnalazioni. Tutto è facoltativo e senza frequenze: scegli tu, con il consulente, che cosa registrare.',
      procedure: [
        {
          titolo: 'Pubblicare una comunicazione al personale',
          passi: [
            'Apri [[altro:cultura]] e premi [[cultura:nuovaComunicazione]].',
            'Scrivi il [[cultura:titoloComunicazione]] e il [[cultura:testoComunicazione]].',
            'Scegli i [[cultura:destinatari]]. Senza scelta vale per tutto il personale della sede.',
            'Se vuoi, spunta [[cultura:chiediPresaVisione]] e [[cultura:notificaDestinatari]].',
            'Premi [[cultura:pubblica]].',
          ],
        },
        {
          titolo: 'Confermare di aver letto una comunicazione',
          passi: [
            'Apri [[altro:cultura]] e cerca la comunicazione con [[cultura:presaVisioneRichiesta]].',
            'Premi [[cultura:hoLetto]].',
          ],
        },
        {
          titolo: 'Fare una segnalazione',
          passi: [
            'In [[cultura:segnalazioni]] premi [[cultura:apriSegnalazione]].',
            'Rispondi a [[cultura:nuovaSegnalazione]].',
            'Premi [[cultura:invia]].',
          ],
        },
        {
          titolo: 'Gestire una segnalazione',
          passi: [
            'In [[cultura:segnalazioni]] trova una segnalazione ancora da gestire.',
            'Se vuoi, scrivi una [[cultura:nota]].',
            'Premi [[cultura:segnaGestita]] oppure [[cultura:apriNc]].',
          ],
        },
      ],
      daSapere: [
        'Pubblicare comunicazioni e gestire le segnalazioni spetta a chi può scrivere il piano.',
        'Chiunque lavora nella sede può fare una segnalazione.',
        'Chi gestisce vede quante persone hanno confermato la lettura.',
        'Le fonti di riferimento sono nell’aiuto della pagina: [[cultura:fonti]].',
      ],
      parole:
        'cultura sicurezza alimentare comunicazioni segnalazioni presa visione personale avvisi',
    },
    {
      id: 'piano-cultura-evidenze',
      titolo: '[[altro:cultura]]: evidenze, riepilogo e verifiche',
      pagine: [],
      intro:
        'Le evidenze sono le tracce di ciò che fai per la cultura della sicurezza: riunioni, affiancamenti, investimenti. Il riepilogo conta ciò che è già nel programma.',
      procedure: [
        {
          titolo: 'Registrare un’evidenza',
          passi: [
            'In [[cultura:evidenze]] premi [[cultura:nuovaEvidenza]].',
            'Scegli la [[cultura:data]] e il [[cultura:componente]].',
            'Scrivi il [[cultura:tipo]] e la [[cultura:descrizione]].',
            'Se vuoi, aggiungi [[cultura:partecipanti]] e [[cultura:allegati]].',
            'Premi [[cultura:registra]].',
          ],
        },
        {
          titolo: 'Aggiungere la sezione al piano',
          passi: [
            'Guarda la scheda [[cultura:piano]].',
            'Se compare [[cultura:senzaSezione]], premi [[cultura:aggiungiSezione]].',
            'Se serve una nuova bozza, apri il piano con [[cultura:apriPiano]] e fai una nuova revisione.',
          ],
        },
        {
          titolo: 'Preparare una verifica periodica',
          passi: [
            'Guarda la scheda [[cultura:verifiche]].',
            'Premi [[cultura:creaChecklist]].',
            'Pianifica la verifica dagli audit interni.',
          ],
        },
      ],
      daSapere: [
        'Formazione, non conformità, audit interni e riesami sono già nel programma: compaiono in [[cultura:riepilogo]] senza che tu li registri.',
        'Il riepilogo conta i dati e non esprime un giudizio.',
        'Il questionario al personale è spento di default: chi gestisce lo attiva in [[cultura:impostazioni]] con [[cultura:attiva]].',
        'Con pochi addetti le risposte al questionario sono riconducibili alle persone: valuta anonimato e informativa prima di attivarlo.',
        'Un’evidenza si può eliminare: resta traccia nel registro delle attività.',
      ],
      parole: 'evidenze riepilogo checklist verifiche questionario riunioni affiancamenti cultura',
    },
    {
      id: 'piano-riesame',
      titolo: '[[riesame:titolo]] del piano',
      pagine: [],
      intro:
        'Il riesame documenta che il piano e il manuale della sede sono stati riletti e valutati: data, esito, modifiche decise e firma. Si apre dal piano.',
      procedure: [
        {
          titolo: 'Impostare la scadenza',
          passi: [
            'Apri il piano e guarda la scheda [[riesame:riquadro]].',
            'Premi [[riesame:apri]].',
            'Premi [[riesame:configura]].',
            'Compila [[riesame:intervallo]], [[riesame:unita]], [[riesame:prossimoIl]] e [[riesame:preavviso]].',
            'Premi [[riesame:salva]].',
          ],
        },
        {
          titolo: 'Registrare un riesame',
          passi: [
            'Nella pagina del riesame premi [[riesame:nuovo]].',
            'Scrivi la data in [[riesame:eseguitoIl]] e chi ha partecipato in [[riesame:eseguitoDa]].',
            'Scegli l’[[riesame:esito]].',
            'Se servono modifiche, scrivile in [[riesame:modifiche]].',
            'Se vuoi, scegli la [[riesame:versionePiano]] e la [[riesame:manuale]].',
            'Premi [[riesame:salvaBozza]].',
          ],
        },
        {
          titolo: 'Firmare il riesame',
          passi: [
            'In [[riesame:registro]] trova il riesame in bozza.',
            'Premi [[riesame:firma]].',
            'Spunta [[firma:confermo]], scrivi [[firma:password]] e premi [[firma:firma]].',
          ],
        },
      ],
      daSapere: [
        'Ogni quanto riesaminare il piano lo decide l’azienda con il consulente: il programma non propone valori.',
        'Firmare spetta a chi può approvare il piano. La scadenza la imposta chi gestisce il piano: di solito amministratore e consulente, non il responsabile HACCP.',
        'Con esito “modifiche necessarie” le modifiche decise diventano una proposta di aggiornamento del piano alla firma.',
        'Finché c’è un riesame in bozza non puoi registrarne un altro. Puoi cambiarlo con [[riesame:modificaRiesame]].',
      ],
      parole: 'riesame periodico scadenza piano verbale firma revisione registro',
    },
    {
      id: 'piano-documenti',
      titolo: '[[menu:pagine.documenti]]',
      pagine: ['/t/$tenantId/documenti'],
      intro:
        'L’archivio dei documenti dell’azienda e della sede: manuale, contratti, attestati, schede tecniche. Ogni documento conserva le sue versioni e, se ha una scadenza, compare tra quelli da rinnovare.',
      procedure: [
        {
          titolo: 'Trovare un documento',
          passi: [
            'Apri [[menu:pagine.documenti]]. Vedi una card per ogni tipo, con quanti documenti ci sono e quanti sono scaduti.',
            'Tocca la card del tipo, oppure [[documenti:perTipo.tutti]].',
            'Usa [[documenti:cerca]] per cercare per titolo.',
            'Restringi con [[documenti:scadenza]] o [[documenti:soloAziendali]].',
            'Tocca il documento per aprirlo.',
          ],
        },
        {
          titolo: 'Caricare un nuovo documento',
          passi: [
            'Premi [[documenti:nuovo]].',
            'Scrivi il [[documenti:campoTitolo]] e scegli la [[documenti:categoria]].',
            'Scegli il [[documenti:file]].',
            'In [[documenti:ambito]] scegli [[documenti:tuttaAzienda]] oppure solo la sede.',
            'Se serve, indica la [[documenti:campoScadenza]] e le [[documenti:note]].',
            'Premi [[documenti:salva]]. Si apre la pagina del documento.',
          ],
        },
        {
          titolo: 'Controllare le scadenze',
          passi: [
            'Guarda la scheda [[documenti:daRinnovare]].',
            'Tocca un documento per aprirlo.',
            'Carica la versione rinnovata con [[documenti:nuovaVersione]].',
          ],
        },
      ],
      daSapere: [
        'Il file può essere un PDF, una foto (JPG, PNG o WebP) o un documento Word.',
        'I tipi sono le categorie dell’azienda. Chi gestisce i documenti le cambia da [[altro:categorieDocumento]].',
        'Per caricare serve almeno una categoria attiva.',
        'Nella parte bassa trovi gli [[documenti:strumenti.titolo]]: il manuale, i modelli, i moduli da stampare e la scrittura di un testo.',
        'Il dipendente vede solo le categorie visibili ai dipendenti.',
      ],
      parole:
        'documenti archivio carica scadenze categorie tipo contratti attestati schede tecniche rinnovi',
    },
    {
      id: 'piano-documento-versioni',
      titolo: 'Versioni, approvazione e archivio di un documento',
      pagine: [],
      intro:
        'Aprendo un documento vedi le sue versioni. Le precedenti restano consultabili e scaricabili: non vengono mai eliminate.',
      procedure: [
        {
          titolo: 'Caricare una nuova versione',
          passi: [
            'Apri il documento e premi [[documenti:nuovaVersione]].',
            'Scegli il file.',
            'Se cambia, scrivi la [[documenti:nuovaScadenza]]. Le [[documenti:note]] sono facoltative.',
            'Premi [[documenti:salvaVersione]].',
          ],
        },
        {
          titolo: 'Approvare o rifiutare una versione',
          passi: [
            'Apri il documento e cerca la versione [[documenti:inApprovazione]] nell’elenco [[documenti:versioni]].',
            'Premi [[documenti:approva]] oppure [[documenti:rifiuta]].',
            'Se rifiuti, scrivi il [[documenti:motivoRifiuto]] e premi [[documenti:continuaFirma]].',
            'Spunta [[firma:confermo]], scrivi [[firma:password]] e premi [[firma:firma]].',
          ],
        },
        {
          titolo: 'Archiviare o ripristinare un documento',
          passi: [
            'Apri il documento.',
            'Premi [[documenti:archivia]].',
            'Per riaverlo, apri il documento archiviato e premi [[documenti:ripristina]].',
          ],
        },
      ],
      daSapere: [
        'Se la categoria richiede l’approvazione, la versione in vigore resta la stessa finché la nuova non è approvata.',
        'Approvare spetta a chi ha l’approvazione sui documenti.',
        'Chi rifiuta deve scrivere il motivo: chi ha caricato la versione lo vede nel documento.',
        'Un documento scritto nel programma ha anche [[testi:modifica]], per cambiare il testo.',
      ],
      parole: 'versione nuova versione approvazione rifiuto archivia ripristina documento firma',
    },
    {
      id: 'piano-modelli',
      titolo: '[[menu:pagine.modelliDocumento]]',
      pagine: ['/t/$tenantId/documenti/modelli'],
      intro:
        'Schede tecniche, procedure e moduli da scaricare vuoti o da compilare. I modelli di esempio sono solo una struttura di partenza: usali come base e falli completare e validare dal consulente.',
      procedure: [
        {
          titolo: 'Usare un modello di esempio come base',
          passi: [
            'Apri [[menu:pagine.modelliDocumento]] e cerca il modello in [[modelliDocumento:piattaforma]].',
            'Premi [[modelliDocumento:usaComeBase]]. Ne nasce una copia dell’azienda.',
            'Cambia sezioni e campi, poi premi [[modelliDocumento:salva]].',
          ],
        },
        {
          titolo: 'Creare un modello nuovo',
          passi: [
            'Premi [[modelliDocumento:nuovo]].',
            'Scrivi il [[modelliDocumento:nuovoTitolo]] e premi [[modelliDocumento:crea]].',
            'Premi [[modelliDocumento:aggiungiSezione]] e scrivi il titolo.',
            'Premi [[modelliDocumento:aggiungiCampo]] e scegli etichetta e tipo.',
            'Premi [[modelliDocumento:salva]].',
          ],
        },
        {
          titolo: 'Compilare un modello e fare il PDF',
          passi: [
            'Apri il modello e premi [[modelliDocumento:compila]].',
            'Scrivi il [[modelliDocumento:titoloDocumento]] e riempi i campi.',
            'Per tenerlo nell’archivio spunta [[modelliDocumento:salvaArchivio]] e scegli la categoria.',
            'Premi [[modelliDocumento:generaPdf]].',
            'Quando è pronto premi [[modelliDocumento:apriPdf]].',
          ],
        },
      ],
      daSapere: [
        'I modelli di esempio si leggono soltanto: per cambiarli usa [[modelliDocumento:usaComeBase]].',
        'Con [[modelliDocumento:scaricaVuoto]] scarichi il modulo vuoto da compilare a mano.',
        'Un modello dell’azienda si può togliere dall’uso con [[modelliDocumento:disattiva]] e rimettere con [[modelliDocumento:riattiva]].',
        'Per usare [[modelliDocumento:compila]] servono il permesso di scrivere i documenti e quello di esportazione.',
        'Se ricompili un documento già nell’archivio, il PDF diventa una nuova versione dello stesso documento.',
      ],
      parole: 'modelli documento schede tecniche moduli compila pdf base esempio campi sezioni',
    },
    {
      id: 'piano-scrivere',
      titolo: 'Scrivere un documento nel programma',
      pagine: [],
      intro:
        'Puoi scrivere un testo a blocchi e salvarlo nell’archivio con le sue versioni. Salvando si crea un file Word; per il PDF usi la stampa.',
      procedure: [
        {
          titolo: 'Scrivere un documento nuovo',
          passi: [
            'Apri [[menu:pagine.documenti]] e scegli [[testi:scrivi]] tra gli strumenti.',
            'Scrivi il [[documenti:campoTitolo]] e scegli la [[documenti:categoria]].',
            'Per aggiungere un blocco premi il tipo che ti serve nella barra dei blocchi (sul telefono sta in basso): [[testi:tipi.titolo]], [[testi:tipi.paragrafo]], [[testi:tipi.elenco]], [[testi:tipi.tabella]] o [[testi:tipi.immagine]].',
            'Scrivi nel blocco. Per spostarlo o eliminarlo usa [[testi:su]], [[testi:giu]] e [[testi:elimina]].',
            'Controlla l’[[testi:anteprima]] e, se vuoi, premi [[testi:stampa]].',
            'Premi [[testi:salvaNuovo]].',
          ],
        },
        {
          titolo: 'Cambiare il testo di un documento scritto',
          passi: [
            'Apri il documento nell’archivio.',
            'Premi [[testi:modifica]].',
            'Cambia i blocchi. Se vuoi, scrivi le [[testi:note]] della versione.',
            'Premi [[testi:salva]]. Diventa una nuova versione.',
          ],
        },
        {
          titolo: 'Partire da un modello',
          passi: [
            'Apri il modello in [[menu:pagine.modelliDocumento]].',
            'Premi [[testi:scriviDaModello]].',
            'Completa ogni voce e togli quelle che non servono.',
          ],
        },
      ],
      daSapere: [
        'La bozza resta su questo dispositivo finché non salvi il documento.',
        'Per il grassetto usa il pulsante [[testi:grassetto]] oppure racchiudi le parole tra due asterischi.',
        'Il modello non cambia: ne usi una copia del testo.',
        'Chi può solo leggere vede il testo ma non lo modifica.',
        'Scrivere e salvare spetta a chi può scrivere i documenti.',
      ],
      parole: 'scrivi documento testo blocchi editor word stampa bozza modello',
    },
    {
      id: 'piano-moduli',
      titolo: '[[altro:moduli]]',
      pagine: ['/t/$tenantId/moduli'],
      intro:
        'Scarica in PDF i moduli vuoti da compilare a mano: i modelli di documento e i fogli dei registri dei punti di controllo della sede.',
      procedure: [
        {
          titolo: 'Scaricare un modulo vuoto',
          passi: [
            'Apri [[altro:moduli]].',
            'Cerca il modulo con [[moduli:cerca]] in [[moduli:documenti]] o in [[moduli:registri]].',
            'Premi [[moduli:scaricaVuoto]] sulla riga del modulo.',
            'Aspetta che il PDF sia pronto e premi [[moduli:apriPdf]].',
          ],
        },
        {
          titolo: 'Scegliere quante righe stampare nei fogli dei registri',
          passi: [
            'Apri [[altro:moduli]].',
            'Scegli il numero in [[moduli:righe]].',
            'Premi [[moduli:scaricaVuoto]] sul foglio del registro.',
          ],
        },
      ],
      daSapere: [
        'Serve il permesso di esportazione: senza, la pagina lo dice e non mostra i moduli.',
        'Le righe per foglio valgono solo per i fogli dei registri.',
        'Se non ci sono punti di controllo attivi nella sede, l’elenco dei registri è vuoto.',
      ],
      parole: 'moduli stampare pdf vuoti fogli registri carta compilare a mano',
    },
    {
      id: 'piano-formazione',
      titolo: '[[altro:formazione]]',
      pagine: ['/t/$tenantId/formazione'],
      intro:
        'Gli attestati di formazione degli addetti, con la scadenza riportata dall’attestato. Il programma non calcola la validità.',
      procedure: [
        {
          titolo: 'Aggiungere un attestato',
          passi: [
            'Apri [[altro:formazione]] e premi [[formazione:nuovo]].',
            'Scegli l’[[formazione:addetto]] e scrivi il [[formazione:tipo]].',
            'Indica [[formazione:rilasciatoIl]]. L’[[formazione:ente]] è facoltativo.',
            'Se l’attestato ha una scadenza, scrivila in [[formazione:scadeIl]]. Con [[formazione:preavviso]] decidi quanti giorni prima avvisare.',
            'Se vuoi, carica il file in [[formazione:file]].',
            'Premi [[formazione:aggiungi]].',
          ],
        },
        {
          titolo: 'Cercare gli attestati',
          passi: [
            'Scrivi una persona o un corso in [[formazione:cerca]].',
            'Scegli un filtro in [[formazione:filtroScadenza]]: per esempio scaduti o in scadenza.',
          ],
        },
        {
          titolo: 'Aprire o archiviare un attestato',
          passi: [
            'Trova la riga dell’attestato.',
            'Tocca l’icona [[formazione:apriFile]] per vedere il file (c’è solo se hai caricato un file).',
            'Tocca l’icona [[formazione:archivia]] per toglierlo dall’elenco.',
          ],
        },
      ],
      daSapere: [
        'In alto vedi quanti attestati sono scaduti o in scadenza.',
        'Chi non legge l’anagrafica vede solo i propri attestati e non può aggiungerne.',
        'In fondo alla pagina trovi [[regionale:requisiti]], in sola lettura.',
        'Senza una scadenza indicata, l’attestato non risulta mai in scadenza.',
      ],
      parole: 'formazione attestati corsi scadenza addetti personale corso haccp',
    },
    {
      id: 'piano-disponibilita',
      titolo: '[[altro:disponibilita]]',
      pagine: ['/t/$tenantId/personale/disponibilita'],
      intro:
        'Chi ha sintomi di una malattia trasmissibile con gli alimenti, ferite infette o diarrea non deve manipolare alimenti. Qui si segna solo che una persona non è disponibile e da quando: niente diagnosi, sintomi o documenti medici.',
      procedure: [
        {
          titolo: 'Segnalare che non puoi manipolare alimenti',
          passi: [
            'Apri [[altro:disponibilita]]. Nella scheda [[igiene:mia]] premi [[igiene:segnala]].',
            'Rispondi a [[igiene:confermaSegnala]] premendo [[igiene:conferma]].',
          ],
        },
        {
          titolo: 'Segnare una persona non disponibile',
          passi: [
            'Apri [[altro:disponibilita]] e trova la persona in [[igiene:personale]].',
            'Premi [[igiene:segnaNonDisponibile]] nella riga. Sul telefono tocca la riga della persona.',
            'Scegli il [[igiene:motivo]] dall’elenco e la data in [[igiene:dal]].',
            'Premi [[igiene:salva]].',
          ],
        },
        {
          titolo: 'Segnare che una persona è di nuovo disponibile',
          passi: [
            'Trova la persona in [[igiene:personale]].',
            'Premi [[igiene:rientro]] nella riga. Sul telefono tocca la riga della persona.',
            'Scrivi la data in [[igiene:al]] e premi [[igiene:salva]].',
          ],
        },
      ],
      daSapere: [
        'Non scrivere sintomi né motivi di salute: il motivo si sceglie da un elenco chiuso. Chi segnala se stesso avvisa il responsabile senza dettagli.',
        'Solo l’amministratore e il responsabile HACCP vedono la disponibilità del personale. Gli altri vedono solo la propria.',
        'Se compare [[igiene:nonCollegato]], chiedi al responsabile di collegare il tuo account a un addetto.',
        'I periodi conclusi restano in [[igiene:storico]]. Dopo i giorni di [[igiene:conservazione]] compaiono come da cancellare: li cancelli con [[igiene:cancella]].',
        'Solo l’amministratore cambia la conservazione, con [[igiene:modificaConservazione]]. Nessuna norma fissa il periodo: lo decide il titolare.',
        'I controlli sull’igiene del personale in servizio si registrano con un modello di registro: guarda l’aiuto della pagina.',
      ],
      parole:
        'disponibilità igiene personale malattia sintomi manipolazione alimenti assenza esclusione',
    },
  ],
};
