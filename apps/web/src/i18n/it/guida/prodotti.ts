/** F-276: guida dell'area «Prodotti ed etichette». Nomi presi dall'interfaccia con [[namespace:chiave]]. */
import type { AreaGuida } from './tipi.js';

export const guidaProdotti: AreaGuida = {
  id: 'prodotti',
  titolo: 'Prodotti ed etichette',
  intro: 'Ricette, materie prime, allergeni, etichette, giacenze e costi dei prodotti.',
  articoli: [
    {
      id: 'prodotti-ricette',
      titolo: '[[ricette:titolo]]',
      pagine: ['/t/$tenantId/impostazioni/ricette'],
      intro:
        'Qui scrivi le ricette dell’azienda: i prodotti che vendi o servi e i semilavorati che usi dentro altre ricette. Da ogni ricetta arrivano gli allergeni, i valori nutrizionali e l’etichetta.',
      procedure: [
        {
          titolo: 'Creare una ricetta',
          passi: [
            'Apri [[ricette:titolo]] e premi [[ricette:nuova]].',
            'Scrivi il [[ricette:nome]] e scegli il [[ricette:tipo]]: [[ricette:tipi.prodotto]] o [[ricette:tipi.semilavorato]].',
            'Premi [[ricette:crea]].',
            'Si apre la ricetta, pronta per gli ingredienti.',
          ],
        },
        {
          titolo: 'Aggiungere gli ingredienti e salvare',
          passi: [
            'Nell’elenco tocca il nome della ricetta per aprirla.',
            'Nella scheda [[ricette:viste.ricetta]] premi [[ricette:aggiungiRiga]].',
            'Scegli l’ingrediente tra le [[ricette:materiePrime]] o i [[ricette:semilavorati]]. Poi scrivi la quantità e scegli l’unità.',
            'Se ti servono, compila [[ricette:resa]], [[ricette:pesoPorzione]] e [[ricette:porzioni]].',
            'Premi [[ricette:salva]].',
          ],
        },
        {
          titolo: 'Cercare, disattivare e riattivare una ricetta',
          passi: [
            'Scrivi una parola in [[ricette:cerca]]. Con [[ricette:filtroTipo]] e [[ricette:filtroStato]] restringi l’elenco.',
            'Nella riga della ricetta apri il menu delle altre azioni e scegli [[ricette:disattiva]].',
            'Per rivedere una ricetta disattivata, scegli nel filtro [[ricette:statiFiltro.disattivate]], poi premi [[ricette:riattiva]].',
          ],
        },
      ],
      daSapere: [
        'Resa e porzioni sono valori della tua azienda: il programma non ne propone.',
        'Un semilavorato usato in altre ricette non si può disattivare: il programma dice in quali ricette è usato. Toglilo da lì prima.',
        'Una ricetta non può contenere sé stessa e i semilavorati uno dentro l’altro hanno un limite di livelli.',
        'Dalla riga di un prodotto raggiungi [[ricette:etichetta]], [[ricette:schedaProdotto]] e [[ricette:etichettaInterna]]. I semilavorati hanno solo l’etichetta interna.',
        'Chi può solo guardare vede l’elenco ma non può creare né aprire le ricette.',
      ],
      parole:
        'ricetta ricette prodotto semilavorato ingredienti composizione resa porzioni disattivare',
    },
    {
      id: 'prodotti-ricette-csv',
      titolo: 'Importare e scaricare le ricette in CSV',
      pagine: [],
      intro:
        'Puoi scaricare l’elenco in un file per Excel, modificarlo e ricaricarlo. L’importazione ha due passi: prima il controllo del file, poi la conferma. La stessa cosa vale per le schede delle materie prime.',
      procedure: [
        {
          titolo: 'Scaricare il file',
          passi: [
            'Apri [[ricette:titolo]].',
            'Nella barra sopra l’elenco scegli [[csvRicette:scarica]].',
            'Il file si apre nel visualizzatore, da cui lo scarichi.',
          ],
        },
        {
          titolo: 'Importare ricette da un file',
          passi: [
            'Nella barra sopra l’elenco scegli [[csvRicette:importaDa]].',
            'Se non hai un file pronto, premi [[csvRicette:modello]] e compilalo.',
            'Scegli il [[csvRicette:file]].',
            'Per aggiornare anche le ricette già presenti con lo stesso nome, spunta [[csvRicette:sovrascrivi]].',
            'Premi [[csvRicette:anteprima]]. Il programma elenca le righe una per una.',
            'Se non ci sono errori, premi [[csvRicette:conferma]].',
          ],
        },
      ],
      daSapere: [
        'Se anche una sola riga ha un errore, non viene importato niente: correggi il file e ricaricalo.',
        'Il file ha una riga per ingrediente: ricetta, tipo, resa, ingrediente (materia prima o ricetta, per nome), quantità e unità.',
        'Senza la casella [[csvRicette:sovrascrivi]] le ricette già presenti vengono saltate.',
        'Chi non può modificare le ricette può solo scaricare il file.',
      ],
      parole: 'csv importa importazione esporta excel file modello ricette caricare',
    },
    {
      id: 'prodotti-ricetta-calcoli',
      titolo: 'Allergeni e valori nutrizionali di una ricetta',
      pagine: [],
      intro:
        'Dalla ricetta aperta vedi gli allergeni e i valori nutrizionali che il programma calcola dagli ingredienti. Sono in sola lettura: per cambiarli si correggono le ricette e le schede delle materie prime.',
      procedure: [
        {
          titolo: 'Vedere gli allergeni',
          passi: [
            'In [[ricette:titolo]] apri la ricetta.',
            'Scegli [[ricette:viste.allergeni]].',
            'Leggi gli allergeni contenuti e le tracce. Sotto trovi gli ingredienti, con in grassetto quelli che contengono un allergene.',
          ],
        },
        {
          titolo: 'Vedere i valori nutrizionali',
          passi: [
            'In [[ricette:titolo]] apri la ricetta.',
            'Scegli [[ricette:viste.nutrizione]].',
            'Leggi la tabella: valori per 100 g e, se hai indicato il peso della porzione, anche per porzione.',
          ],
        },
      ],
      daSapere: [
        'Il calcolo parte dalla ricetta salvata. Se hai cambiato qualcosa, il programma avvisa: salva per aggiornare i valori.',
        'Se per qualche ingrediente gli allergeni non sono indicati, la ricetta risulta con [[ricette:datiIncompleti]]. Completa le schede in [[altro:schedeMaterie]].',
        'Un asterisco accanto a un valore vuol dire valore minimo: mancano dati di alcuni ingredienti.',
        'I valori nutrizionali sono un calcolo automatico: vanno verificati prima di usarli in etichetta.',
      ],
      parole: 'allergeni nutrizione nutrizionali calorie energia tabella calcolo ricetta valori',
    },
    {
      id: 'prodotti-scheda-prodotto',
      titolo: '[[ricette:schedaProdotto]]',
      pagine: [],
      intro:
        'La scheda descrive il prodotto finito e il suo uso previsto, da allegare al piano e al manuale. Composizione e allergeni vengono dalle ricette, durata e conservazione dall’etichetta del prodotto.',
      procedure: [
        {
          titolo: 'Compilare la scheda',
          passi: [
            'In [[ricette:titolo]], nella riga di un prodotto, scegli [[ricette:schedaProdotto]].',
            'Leggi i dati calcolati: composizione, allergeni, durata e conservazione.',
            'In [[ricette:scheda.descrizione]] scrivi i testi, per esempio [[ricette:scheda.campi.origineMaterie]], [[ricette:scheda.campi.trasformazione]], [[ricette:scheda.campi.usoPrevisto]] e [[ricette:scheda.campi.consumatori]].',
            'Premi [[ricette:scheda.salva]].',
          ],
        },
        {
          titolo: 'Scaricare la scheda in PDF',
          passi: [
            'Apri la scheda del prodotto.',
            'Premi [[ricette:scheda.pdf]].',
            'Per avere in un solo file le schede di tutti i prodotti, in [[ricette:titolo]] scegli [[ricette:schedeTuttePdf]].',
          ],
        },
      ],
      daSapere: [
        'La scheda si compila solo per i prodotti, non per i semilavorati.',
        'I testi li scrive l’azienda: il programma non propone valori.',
        'Chi non può modificare le ricette vede i campi bloccati. Il PDF richiede il permesso di esportare.',
      ],
      parole: 'scheda prodotto descrizione uso previsto pdf piano manuale consumatori',
    },
    {
      id: 'prodotti-materie-prime',
      titolo: '[[lotti:materie.titolo]]',
      pagine: ['/t/$tenantId/impostazioni/materie-prime'],
      intro:
        'L’elenco delle materie prime dell’azienda. Le scegli al ricevimento merci per registrare i lotti. Non c’è nessun elenco precaricato: lo scrivi tu.',
      procedure: [
        {
          titolo: 'Aggiungere una materia prima',
          passi: [
            'Apri [[lotti:materie.titolo]] e premi [[lotti:materie.nuova]].',
            'Scrivi il [[lotti:materie.nome]]. Categoria e unità di misura sono facoltative.',
            'Se vuoi, scrivi la [[lotti:materie.durata]] e spunta i [[lotti:materie.fornitori]].',
            'Premi [[lotti:materie.crea]].',
          ],
        },
        {
          titolo: 'Cambiare la durata di una materia prima',
          passi: [
            'Nella riga della materia prima premi [[lotti:materie.modificaDurata]]. Sul telefono tocca la riga.',
            'Scrivi i giorni di durata, oppure lascia vuoto.',
            'Premi [[lotti:materie.salvaDurata]].',
          ],
        },
        {
          titolo: 'Disattivare e riattivare',
          passi: [
            'Nella riga della materia prima premi [[lotti:materie.disattiva]].',
            'Per rivedere quelle disattivate spunta [[lotti:materie.ancheDisattivate]].',
            'Per usarla di nuovo premi [[lotti:materie.riattiva]].',
          ],
        },
      ],
      daSapere: [
        'La durata la decide l’azienda. Al ricevimento il programma propone la scadenza (data di arrivo più la durata) e tu puoi sempre cambiarla.',
        'Una materia disattivata non si sceglie più al ricevimento. I lotti già registrati restano.',
        'Allergeni, valori nutrizionali e costo si scrivono in [[altro:schedeMaterie]].',
        'Chi non può modificare l’anagrafica vede l’elenco senza pulsanti e senza i fornitori.',
      ],
      parole: 'materie prime ingredienti anagrafica fornitori durata scadenza categoria unità',
    },
    {
      id: 'prodotti-schede-materie',
      titolo: '[[schedeMaterie:titolo]]',
      pagine: ['/t/$tenantId/impostazioni/schede-materie'],
      intro:
        'Per ogni materia prima indichi allergeni, valori nutrizionali e costo d’acquisto, come da scheda tecnica del fornitore o da analisi. Servono a calcolare ricette ed etichette.',
      procedure: [
        {
          titolo: 'Compilare la scheda di una materia prima',
          passi: [
            'Apri [[schedeMaterie:titolo]] e tocca il nome della materia prima.',
            'Negli allergeni spunta [[schedeMaterie:allergeniVerificati]]. Per ogni allergene scegli [[schedeMaterie:presenza.assente]], [[schedeMaterie:presenza.contiene]] o [[schedeMaterie:presenza.tracce]].',
            'Scrivi la [[schedeMaterie:fonteAllergeni]].',
            'Nei valori nutrizionali scegli a che cosa si riferiscono ([[schedeMaterie:riferimento]]) e scrivi i numeri.',
            'Nel costo scrivi il [[schedeMaterie:costo]] e scegli l’unità in [[schedeMaterie:costoUnita]].',
            'Premi [[schedeMaterie:salva]].',
          ],
        },
        {
          titolo: 'Riprendere i valori dalla banca dati',
          passi: [
            'Nella scheda, nei valori nutrizionali, scrivi il nome dell’alimento in [[schedeMaterie:bancaDati.cerca]].',
            'Premi [[schedeMaterie:bancaDati.vai]] e scegli l’alimento giusto dai risultati.',
            'I valori vengono scritti nei campi: controllali con la scheda tecnica del fornitore.',
            'Premi [[schedeMaterie:salva]].',
          ],
        },
        {
          titolo: 'Trovare le schede incomplete',
          passi: [
            'Apri [[schedeMaterie:titolo]].',
            'Spunta [[schedeMaterie:soloMancanti]].',
            'Apri ogni materia prima della lista e completa ciò che manca.',
          ],
        },
      ],
      daSapere: [
        'Se non spunti [[schedeMaterie:allergeniVerificati]], gli allergeni restano non indicati e la materia prima risulta incompleta.',
        'Un allergene presente non va indicato anche come traccia.',
        'I valori della banca dati sono medie dell’alimento generico, non del prodotto del tuo fornitore.',
        'Il programma non propone allergeni né costi: sono dati dichiarati dall’azienda o dal fornitore e il programma non li verifica.',
        'Il file CSV della barra sopra l’elenco funziona come quello delle ricette: [[csvRicette:scarica]] e [[csvRicette:importaDa]].',
      ],
      parole:
        'allergeni nutrienti costi scheda tecnica cerca ingrediente valori nutrizionali ciqual banca dati svizzera tracce costo materia prima',
    },
    {
      id: 'prodotti-matrice-allergeni',
      titolo: '[[allergeni:titolo]]',
      pagine: ['/t/$tenantId/allergeni'],
      intro:
        'Per ogni ricetta attiva vedi gli allergeni presenti negli ingredienti, anche attraverso i semilavorati. La pagina ha due viste: la matrice, e i menu con cartelli e schede da stampare.',
      procedure: [
        {
          titolo: 'Leggere la matrice',
          passi: [
            'Apri [[allergeni:titolo]] e resta nella vista [[allergeni:viste.matrice]].',
            'Con [[allergeni:filtro]] scegli se vedere tutte le ricette, solo i prodotti o solo i semilavorati.',
            'Leggi la tabella: X vuol dire contiene, T può contenere tracce. Se accanto al nome della ricetta c’è «dati incompleti», per qualche ingrediente gli allergeni non sono indicati.',
            'Per averla su carta premi [[allergeni:pdfBreve]].',
          ],
        },
        {
          titolo: 'Creare un menu con cartello allergeni',
          passi: [
            'Scegli la vista [[allergeni:viste.menu]] e premi [[allergeni:menu.nuovo]].',
            'Scrivi il [[allergeni:menu.nome]]. Se vuoi, scrivi anche una [[allergeni:menu.note]].',
            'Nei [[allergeni:menu.piatti]] premi [[allergeni:menu.aggiungi]] e scegli una ricetta. Ripeti per ogni piatto.',
            'Accanto a un piatto puoi scrivere le sostituzioni possibili.',
            'Premi [[allergeni:menu.salva]].',
          ],
        },
        {
          titolo: 'Stampare cartello e scheda',
          passi: [
            'Nella vista [[allergeni:viste.menu]] trova il menu.',
            'Nella riga scegli [[allergeni:menu.cartello]] per i piatti con gli allergeni, oppure [[allergeni:menu.scheda]] per gli ingredienti con gli allergeni in grassetto.',
            'Apri il PDF quando è pronto.',
          ],
        },
      ],
      daSapere: [
        'Se una ricetta o una scheda cambia dopo la stampa, il menu compare con [[allergeni:menu.ristampaBreve]]: stampa di nuovo cartello e scheda.',
        'Una ricetta con dati incompleti ha ingredienti senza allergeni indicati: si completano in [[altro:schedeMaterie]].',
        'Gli allergeni delle sostituzioni non si calcolano: li indica l’azienda.',
        'Creare e cambiare i menu richiede il permesso di modificare le ricette. I PDF richiedono il permesso di esportare.',
      ],
      parole:
        'allergeni matrice menu cartello scheda banco vetrina ristorazione piatti glutine latte',
    },
    {
      id: 'prodotti-contaminazione',
      titolo: '[[contaminazione:titolo]]',
      pagine: ['/t/$tenantId/contaminazione'],
      intro:
        'L’elenco delle coppie sorgente e destinazione che in questa sede vanno tenute separate, con le misure e chi le controlla. Le scrive l’azienda: il programma non ne propone e non fissa frequenze o tempi.',
      procedure: [
        {
          titolo: 'Aggiungere una coppia',
          passi: [
            'Apri [[contaminazione:titolo]] e premi [[contaminazione:nuova]].',
            'Scrivi la [[contaminazione:sorgente]] e la [[contaminazione:destinazione]].',
            'Scegli il [[contaminazione:tipo]] e il [[contaminazione:pericolo]]. Se il tipo è allergene, spunta gli [[contaminazione:allergeni]].',
            'In [[contaminazione:misure]] spunta almeno una misura.',
            'Se vuoi, scrivi come si applicano, il [[contaminazione:responsabile]] e collega una voce del piano pulizie e un prodotto di pulizia.',
            'Premi [[contaminazione:salva]].',
          ],
        },
        {
          titolo: 'Cambiare, disattivare o scaricare',
          passi: [
            'Nella riga della coppia apri le altre azioni e scegli [[contaminazione:modifica]], poi [[contaminazione:salva]].',
            'Per toglierla dall’uso scegli [[contaminazione:disattiva]]. Per riprenderla [[contaminazione:riattiva]].',
            'Per averla su carta, da allegare al piano, premi [[contaminazione:pdfBreve]].',
          ],
        },
      ],
      daSapere: [
        'La matrice vale per la sede scelta in alto.',
        'Con utensili o contenitori condivisi per gli allergeni serve la pulizia con il controllo dei residui visibili: il programma lo ricorda e non salva senza.',
        'Il prodotto di pulizia si sceglie dall’elenco dei prodotti: dosaggio e tempo di contatto arrivano dalla loro scheda.',
        'Per aggiungere o cambiare coppie serve il permesso di modificare il piano.',
      ],
      parole:
        'contaminazione crociata crudo cotto separazione utensili allergene coppie misure pulizia',
    },
    {
      id: 'prodotti-etichetta-scrivere',
      titolo: 'Scrivere l’etichetta di un prodotto',
      pagine: [],
      intro:
        'Ogni prodotto ha la sua etichetta. Tu scrivi i dati; il programma mette gli ingredienti in ordine di peso, evidenzia gli allergeni, calcola i valori nutrizionali e ti dice che cosa manca. La verifica finale resta di chi ha la responsabilità dell’etichetta.',
      procedure: [
        {
          titolo: 'Compilare i dati dell’etichetta',
          passi: [
            'In [[ricette:titolo]], nella riga del prodotto, scegli [[ricette:etichetta]].',
            'In [[etichette:dati]] scrivi la [[etichette:denominazione]]. Se la lasci vuota si usa il nome della ricetta.',
            'Scrivi la [[etichette:quantitaNetta]] e scegli l’[[etichette:unitaQuantita]].',
            'Scegli il [[etichette:tipoData]] e scrivi i [[etichette:giorniDurata]]: li stabilisci tu, non ce ne sono di predefiniti.',
            'Scrivi [[etichette:conservazione]], [[etichette:istruzioniUso]], [[etichette:operatore]] e, se previsto, [[etichette:origine]].',
            'Premi [[etichette:salva]].',
          ],
        },
        {
          titolo: 'Indicare la sede dello stabilimento e il marchio',
          passi: [
            'In [[etichette:stabilimento]] scrivi località e indirizzo di dove produci o, se è un altro posto, di dove confezioni.',
            'Se il campo è vuoto e le sedi hanno un indirizzo, il programma offre dei pulsanti con gli indirizzi proposti: premine uno per usarlo.',
            'Se la sede non serve, spunta la casella [[etichette:stabilimentoOmesso]].',
            'Per i prodotti di origine animale di uno stabilimento riconosciuto, scegli il [[etichette:marchioPaese]] e scrivi il [[etichette:marchioNumero]]: vanno indicati insieme.',
            'Premi [[etichette:salva]].',
          ],
        },
        {
          titolo: 'Scegliere i valori nutrizionali e le tracce',
          passi: [
            'Spunta [[etichette:mostraNutrizione]] se vuoi la tabella.',
            'In [[etichette:nutrizionePer]] scegli per 100 g oppure per 100 ml.',
            'Per 100 ml scrivi la [[etichette:densita]], misurata dall’azienda.',
            'Spunta [[etichette:mostraTracce]] se vuoi stampare le tracce dichiarate.',
            'Premi [[etichette:salva]].',
          ],
        },
        {
          titolo: 'Controllare che cosa manca',
          passi: [
            'Guarda l’[[etichette:anteprima]]: gli ingredienti sono in ordine di peso e gli allergeni in grassetto.',
            'Sotto l’anteprima, la riga [[etichette:mancano]] elenca le indicazioni ancora da scrivere.',
            'Completa i campi, premi [[etichette:salva]] e controlla che la riga sia sparita.',
          ],
        },
      ],
      daSapere: [
        'Il programma segnala le mancanze, non sostituisce la verifica: ingredienti, allergeni e valori nutrizionali sono un calcolo automatico, da controllare ogni volta.',
        'L’etichetta si compila solo per i prodotti, non per i semilavorati.',
        'La sede dello stabilimento resta tra le cose da completare finché non la scrivi, non spunti la casella o non indichi il marchio. Vale per l’etichetta in italiano.',
        'Per i valori per 100 ml serve la densità: senza, i valori per 100 ml non si stampano.',
        'Il codice GTIN è facoltativo. Il programma non lo crea: lo assegna l’azienda.',
        'Chi non può modificare le ricette vede i dati bloccati e senza il pulsante per salvare.',
      ],
      parole:
        'etichetta prodotto denominazione ingredienti allergeni quantità netta scadenza tmc stabilimento marchio ovale densità gtin',
    },
    {
      id: 'prodotti-etichetta-stampare',
      titolo: 'Scegliere il modello e stampare l’etichetta',
      pagine: [],
      intro:
        'Nella sezione [[etichette:stampa]] scegli il modello adatto alla confezione, controlli l’anteprima e prepari il PDF, da scaricare o da stampare su fogli e rotoli di etichette.',
      procedure: [
        {
          titolo: 'Scegliere il modello',
          passi: [
            'In [[etichette:stampa]] apri [[etichette:formato]].',
            'Per una confezione che ha già stampato quasi tutto, scegli solo ciò che manca: [[etichette:formati.lotto_data]], [[etichette:formati.ingredienti]] o [[etichette:formati.nutrizione]].',
            'Per un supporto di misura tua, scegli [[etichette:formati.su_misura]].',
            'Con questi modelli scrivi [[etichette:misure.larghezza]] e [[etichette:misure.altezza]] del supporto. Il carattere si adatta.',
            'Se la faccia più grande della confezione è sotto 80 cm², spunta [[etichette:misure.confezionePiccola]].',
            'Leggi il messaggio sotto le misure: dice il carattere usato oppure quali indicazioni resterebbero fuori.',
          ],
        },
        {
          titolo: 'Scaricare il PDF',
          passi: [
            'Scrivi il [[etichette:lotto]] e controlla la [[etichette:dataProduzione]].',
            'Se vuoi un codice, sceglilo in [[etichette:codice]].',
            'Controlla l’[[etichette:anteprima]].',
            'Premi [[etichette:scaricaPdf]].',
            'Aspetta che il file sia pronto e apri il PDF.',
          ],
        },
        {
          titolo: 'Stampare su fogli di etichette o rotolo',
          passi: [
            'Nella sezione [[formatiStampa:prodotto.titolo]] scegli il [[formatiStampa:prodotto.formato]].',
            'Scrivi il [[formatiStampa:prodotto.copie]].',
            'Se usi un foglio già iniziato, scrivi i [[formatiStampa:prodotto.saltaPosti]].',
            'Premi [[formatiStampa:prodotto.registra]].',
            'Quando il PDF è pronto, premi [[moduli:apriPdf]] e stampalo.',
          ],
        },
        {
          titolo: 'Ristampare',
          passi: [
            'Nel [[formatiStampa:prodotto.registro]] trova la stampa da ripetere.',
            'Premi [[formatiStampa:prodotto.ristampa]] sulla sua riga.',
            'Scegli copie e formato e premi [[formatiStampa:prodotto.conferma]].',
          ],
        },
      ],
      daSapere: [
        '[[etichette:formati.lotto_data]], [[etichette:formati.ingredienti]] e [[etichette:formati.nutrizione]] riportano solo la loro parte: il resto deve essere già sulla confezione. Per [[etichette:formati.nutrizione]] i valori ci sono anche se l’etichetta completa è impostata per non mostrarli.',
        'Le misure proposte per ogni modello sono solo un punto di partenza. Su un foglio o un rotolo valgono quelle del formato di stampa.',
        'Il carattere non scende sotto il minimo previsto dal regolamento europeo sull’etichettatura. Se il testo non ci sta, la stampa si rifiuta e la pagina dice che cosa resterebbe fuori.',
        'Se un modello non ha ancora i suoi dati, l’etichetta sarebbe bianca: la pagina lo dice e il pulsante non si può premere.',
        '[[etichette:formati.sfuso]] chiede il [[etichette:prezzoKg]]; [[etichette:formati.peso_variabile]] chiede anche il [[etichette:pesoNetto]].',
        'Il codice a barre o il QR è nel PDF: provane la lettura con uno scanner prima dell’uso.',
        'Ogni stampa resta nel registro, con data, copie, formato, modello e lotto. Per stampare su fogli e rotoli serve il permesso di esportare.',
      ],
      parole:
        'stampa stampare pdf modello formato rotolo foglio lotto data ristampa misure su misura lotto e data solo ingredienti valori nutrizionali supporto',
    },
    {
      id: 'prodotti-etichetta-estero',
      titolo: 'Vendere nel Regno Unito e in Svizzera',
      pagine: [],
      intro:
        'Nella pagina dell’etichetta scegli il paese di vendita. La scelta limita lingue e modelli e fa comparire i dati in più richiesti per quel paese. Le etichette per l’estero vanno fatte vedere a un professionista del paese.',
      procedure: [
        {
          titolo: 'Scegliere il paese di vendita',
          passi: [
            'Apri l’etichetta del prodotto.',
            'In [[etichette:stampa]] scegli il [[etichette:vendita.paese]]: [[etichette:vendita.mercati.ue]], [[etichette:vendita.mercati.uk]] o [[etichette:vendita.mercati.ch]].',
            'Scegli la [[etichette:traduzioni.lingua]]: nel Regno Unito solo inglese, in Svizzera italiano, tedesco o francese.',
            'Leggi la nota sotto la lingua.',
            'Scegli il [[etichette:formato]]: per questi paesi non ci sono [[etichette:formati.sfuso]] e [[etichette:formati.peso_variabile]].',
          ],
        },
        {
          titolo: 'Compilare i dati per il Regno Unito',
          passi: [
            'Nei dati dell’etichetta apri [[etichette:vendita.titolo]]. Si apre da sola se scegli il Regno Unito o la Svizzera.',
            'Sotto [[etichette:vendita.mercati.uk]] scrivi [[etichette:vendita.importatoreUk]], se l’operatore non è stabilito lì.',
            'Premi [[etichette:salva]].',
          ],
        },
        {
          titolo: 'Compilare i dati per la Svizzera',
          passi: [
            'Nei dati dell’etichetta apri [[etichette:vendita.titolo]].',
            'Sotto [[etichette:vendita.mercati.ch]] scegli il [[etichette:vendita.paeseProduzione]].',
            'Se serve, scrivi l’[[etichette:vendita.origineIngredienti]], per esempio il paese di un ingrediente.',
            'In [[etichette:vendita.contaminazioni]] leggi i limiti. Quando hai valutato le contaminazioni, spunta [[etichette:vendita.valutate]].',
            'Dopo la spunta compare l’elenco degli allergeni: se qualcuno supera il limite, spuntalo. Se nessuno lo supera, lascia le caselle vuote.',
            'Premi [[etichette:salva]].',
          ],
        },
      ],
      daSapere: [
        'In Irlanda del Nord valgono le regole dell’Unione: scegli [[etichette:vendita.mercati.ue]]. Il programma non lo controlla.',
        'Il programma non misura le contaminazioni: sei tu a dichiarare di averle valutate. Finché non lo fai, la voce resta tra quelle mancanti.',
        'Il programma non propone un paese di produzione.',
        'L’origine degli ingredienti resta un testo in italiano: in tedesco e francese l’etichetta lo segnala come non tradotto.',
        'Non sono gestiti la zona di pesca, i metodi di produzione da dichiarare in Svizzera, gli OGM e i prodotti con regole proprie, come carne e alcolici.',
        'Nell’anteprima e nel PDF compaiono l’importatore accanto all’operatore e il paese di produzione accanto all’origine. Per la Svizzera [[etichette:mostraTracce]] segue sempre gli ingredienti.',
        'Il registro delle stampe dice per quale paese era ogni stampa.',
      ],
      parole:
        'regno unito uk inghilterra svizzera estero export paese vendita importatore paese di produzione contaminazioni involontarie ch brexit',
    },
    {
      id: 'prodotti-etichetta-altro',
      titolo: 'Lingue, impaginazione e pagina pubblica dell’etichetta',
      pagine: [],
      intro:
        'Dalla pagina dell’etichetta raggiungi altre funzioni: la traduzione dei testi, l’ordine delle indicazioni, la bozza per l’esportazione fuori dall’Europa e la pagina pubblica aperta dal QR.',
      procedure: [
        {
          titolo: 'Tradurre i testi del prodotto',
          passi: [
            'Nella pagina dell’etichetta premi [[etichette:traduzioni.apri]].',
            'Scegli la lingua in [[etichette:traduzioni.linguaTraduzione]].',
            'Scrivi [[etichette:traduzioni.denominazione]], [[etichette:traduzioni.conservazione]] e [[etichette:traduzioni.istruzioniUso]].',
            'In [[etichette:traduzioni.voci]] scrivi i nomi degli ingredienti come devono comparire.',
            'Premi [[etichette:traduzioni.salva]].',
          ],
        },
        {
          titolo: 'Cambiare l’ordine delle indicazioni',
          passi: [
            'Nella pagina dell’etichetta premi [[etichette:impaginazione.apri]].',
            'In [[etichette:impaginazione.blocchi]] sposta le indicazioni su o giù.',
            'Scegli la [[etichette:impaginazione.scala]].',
            'Premi [[etichette:impaginazione.salva]].',
          ],
        },
        {
          titolo: 'Attivare la pagina pubblica',
          passi: [
            'Salva prima i dati dell’etichetta.',
            'Nella sezione [[etichette:pubblica.titolo]] premi [[etichette:pubblica.attivaPulsante]].',
            'Compaiono il link e il QR da mettere in etichetta.',
            'Per cambiare il link premi [[etichette:pubblica.rigenera]]. Per spegnerla premi [[etichette:pubblica.disattiva]].',
          ],
        },
        {
          titolo: 'Preparare la bozza per l’esportazione',
          passi: [
            'Nella pagina dell’etichetta premi [[etichette:esportazione.apri]].',
            'Scegli il [[etichette:esportazione.mercato]].',
            'Leggi [[etichette:esportazione.mancanze]] e correggi ciò che segnala.',
          ],
        },
      ],
      daSapere: [
        'Dove manca una traduzione resta l’italiano e l’etichetta lo segnala.',
        'Nessuna indicazione si può togliere dall’impaginazione. Per cambiarla serve il permesso di modificare la configurazione dei registri.',
        'La pagina pubblica non mostra mai lotto, date, costi o fornitori. È un’informazione in più: non sostituisce l’etichetta sulla confezione.',
        'Se cambi il link o spegni la pagina, i QR già stampati non funzionano più.',
        'La bozza per l’esportazione è un documento di lavoro: va verificata con l’importatore o con un professionista del paese.',
      ],
      parole:
        'traduzione lingua inglese tedesco francese spagnolo impaginazione ordine qr pagina pubblica e-label link esportazione usa canada australia',
    },
    {
      id: 'prodotti-etichette-interne',
      titolo: '[[etichetteInterne:titolo]]',
      pagine: ['/t/$tenantId/etichette-interne'],
      intro:
        'Etichette per le preparazioni conservate in cucina: nome, lotto interno, data di preparazione, data di massimo consumo, conservazione e allergeni. Ogni stampa resta nel registro e si può ripetere.',
      procedure: [
        {
          titolo: 'Stampare le etichette di una preparazione',
          passi: [
            'Apri [[altro:etichetteInterne]] e premi [[etichetteInterne:stampaEtichette]].',
            'Scegli la [[etichetteInterne:preparazione]]: data, conservazione e allergeni arrivano da lì.',
            'Scrivi il [[etichetteInterne:copie]].',
            'Controlla la data in [[etichetteInterne:scadenza]] e la [[etichetteInterne:conservazione]]. Puoi cambiarle.',
            'Scegli il [[formatiStampa:formato]]: foglio, rotolo o A4 a due colonne.',
            'Premi [[etichetteInterne:stampa]]. La stampa viene registrata e si apre la finestra di stampa.',
          ],
        },
        {
          titolo: 'Ristampare dal registro',
          passi: [
            'Apri [[altro:etichetteInterne]].',
            'Nella riga della stampa premi [[formatiStampa:ristampa.apri]].',
            'Scegli quante etichette e il formato.',
            'Premi [[formatiStampa:ristampa.conferma]].',
          ],
        },
        {
          titolo: 'Stabilire durata e conservazione di una ricetta',
          passi: [
            'In [[ricette:titolo]], nella riga della ricetta, scegli [[ricette:etichettaInterna]].',
            'Scrivi la [[etichetteInterne:durata.giorni]] e la [[etichetteInterne:durata.conservazione]].',
            'Premi [[etichetteInterne:durata.salva]].',
          ],
        },
        {
          titolo: 'Scegliere i campi e i formati di stampa',
          passi: [
            'Apri [[altro:etichetteInterne]] e scegli [[etichetteInterne:impostazioni]].',
            'In [[etichetteInterne:campi.titolo]] spunta quello che vuoi stampare e premi [[etichetteInterne:campi.salva]].',
            'In [[formatiStampa:gestione.titolo]] premi [[formatiStampa:gestione.nuovo]] per aggiungere un formato.',
            'Scrivi il nome, scegli foglio o rotolo e scrivi le misure in millimetri.',
            'Premi [[formatiStampa:gestione.salva]].',
          ],
        },
      ],
      daSapere: [
        'Nome, lotto interno, data di preparazione e data di massimo consumo ci sono sempre.',
        'Durata e conservazione le stabilisce l’azienda per ogni ricetta: il programma non propone valori. Se la ricetta non ha una durata, sull’etichetta resta lo spazio da compilare a mano.',
        'Per stampare serve una preparazione già registrata in questa sede. Altrimenti il programma dice [[etichetteInterne:nessunaPreparazione]]',
        'Prova la stampa su un foglio normale prima di usare quelli adesivi.',
        'Per stampare e ristampare serve il permesso di scrivere nei registri. Campi e formati li cambia chi può modificare la configurazione dei registri.',
        'Gli alimenti etichettati finiscono in [[altro:giacenze]].',
      ],
      parole:
        'etichette interne preparazioni stampa ristampa scadenza data massimo consumo lotto interno cucina rotolo foglio durata conservazione',
    },
    {
      id: 'prodotti-giacenze',
      titolo: '[[giacenze:titolo]]',
      pagine: ['/t/$tenantId/giacenze'],
      intro:
        'Gli alimenti con l’etichetta interna stampata restano qui finché non li segni come consumati o eliminati. La data è quella stampata sull’etichetta.',
      procedure: [
        {
          titolo: 'Segnare un alimento come consumato o eliminato',
          passi: [
            'Apri [[altro:giacenze]], nella vista [[giacenze:aperte]].',
            'Trova l’alimento. Puoi cercarlo con [[giacenze:cerca]].',
            'Premi [[giacenze:consumata]] oppure [[giacenze:eliminata]].',
            'Controlla il nome e il lotto nella conferma e premi il pulsante per confermare.',
          ],
        },
        {
          titolo: 'Vedere chi ha chiuso un alimento',
          passi: [
            'Apri [[altro:giacenze]].',
            'Scegli la vista [[giacenze:chiuse]].',
            'Ogni riga dice se è stato consumato o eliminato, quando e da chi.',
          ],
        },
        {
          titolo: 'Scegliere quanti giorni prima avvisare',
          passi: [
            'Apri [[altro:giacenze]] e scegli [[giacenze:impostazioni.titolo]] nella barra.',
            'Scrivi i [[giacenze:impostazioni.giorni]].',
            'Premi [[giacenze:impostazioni.salva]].',
          ],
        },
      ],
      daSapere: [
        'Gli alimenti compaiono qui dopo la stampa di un’etichetta interna.',
        'Lo stato dice se l’alimento è [[giacenze:stati.valido]], [[giacenze:stati.in_scadenza]] o [[giacenze:stati.scaduto]].',
        'La scelta consumato o eliminato non si può annullare: per questo il programma chiede una conferma.',
        'L’anticipo dell’avviso lo decide l’azienda: non c’è un valore predefinito. Se è vuoto, l’avviso arriva solo a data superata.',
        'Segnare gli alimenti richiede il permesso di scrivere nei registri; l’anticipo lo cambia chi può modificare la configurazione dei registri.',
      ],
      parole:
        'giacenze alimenti etichettati scadenza in scadenza consumato eliminato scaduto avviso anticipo',
    },
    {
      id: 'prodotti-food-cost',
      titolo: '[[foodCost:titolo]]',
      pagine: ['/t/$tenantId/food-cost'],
      intro:
        'Il costo di ogni prodotto: materie prime della ricetta più manodopera, energia, spese generali, imballo ed etichetta. Vedi anche margine e prezzo consigliato. Tutti i valori li inserisci tu: quelli vuoti valgono zero.',
      procedure: [
        {
          titolo: 'Inserire i parametri di un prodotto',
          passi: [
            'Apri [[foodCost:titolo]] e tocca il prodotto, oppure premi [[foodCost:modifica]] nella sua riga.',
            'Scrivi [[foodCost:campi.manodoperaKg]], [[foodCost:campi.energiaKg]], [[foodCost:campi.speseGeneraliPerc]], [[foodCost:campi.imballoPezzo]] e [[foodCost:campi.etichettaPezzo]].',
            'Scrivi il [[foodCost:campi.margineObiettivoPerc]], l’[[foodCost:campi.ivaPerc]] e il [[foodCost:campi.prezzoAttuale]].',
            'Premi [[foodCost:salva]].',
          ],
        },
        {
          titolo: 'Trovare i prodotti da sistemare',
          passi: [
            'Apri [[foodCost:titolo]].',
            'In [[foodCost:filtro]] scegli [[foodCost:filtri.incompleti]] o [[foodCost:filtri.sottoObiettivo]].',
            'Apri i prodotti dell’elenco e completa i dati.',
          ],
        },
      ],
      daSapere: [
        'Il costo delle materie prime viene dall’ultimo prezzo d’acquisto dei lotti, oppure dal costo scritto nella scheda della materia prima.',
        'Un prodotto con [[foodCost:incompleto]] ha materie prime senza costo o senza peso: i costi si scrivono in [[altro:schedeMaterie]].',
        'L’unità di vendita è il pezzo se la ricetta ha il peso della porzione, altrimenti il chilogrammo.',
        'Per cambiare i parametri serve il permesso di modificare il food cost: con la sola lettura vedi l’elenco.',
      ],
      parole:
        'food cost costo margine prezzo consigliato iva manodopera energia imballo spese generali ricavo',
    },
  ],
};
