import type { AreaGuida } from './tipi.js';

export const guidaImpostazioni: AreaGuida = {
  id: 'impostazioni',
  titolo: 'Impostazioni',
  intro:
    'Ciò che si imposta una volta: azienda, sedi, persone, punti di controllo, fornitori e avvisi.',
  articoli: [
    {
      id: 'impostazioni-azienda',
      titolo: '[[altro:datiAzienda]]',
      pagine: ['/t/$tenantId/impostazioni/azienda'],
      intro:
        'Qui trovi la ragione sociale, la partita IVA e il logo dell’azienda. Qui scegli anche a quali ruoli chiedere il codice via email all’accesso.',
      procedure: [
        {
          titolo: 'Cambiare i dati dell’azienda',
          passi: [
            'Apri [[altro:datiAzienda]] dalle impostazioni.',
            'Cambia [[azienda:ragioneSociale]], [[azienda:piva]], [[azienda:codiceFiscale]] o [[azienda:tipologiaAttivita]].',
            'Tocca [[azienda:salva]].',
            'Compare il messaggio [[azienda:salvato]].',
          ],
        },
        {
          titolo: 'Mettere o togliere il logo',
          passi: [
            'Nella scheda [[azienda:logo]] tocca [[azienda:caricaLogo]].',
            'Scegli un’immagine PNG, JPEG o WebP.',
            'Per toglierlo tocca [[azienda:rimuoviLogo]].',
          ],
        },
        {
          titolo: 'Scegliere chi riceve il codice via email',
          passi: [
            'Nella scheda [[verificaAccesso:titolo]] guarda l’elenco [[verificaAccesso:legenda]].',
            'Spunta i ruoli che devono usare il codice dopo email e password.',
            'Tocca [[verificaAccesso:salva]].',
          ],
        },
      ],
      daSapere: [
        'Se in alto leggi [[azienda:soloLettura]], puoi guardare i dati ma non cambiarli.',
        'La scelta dei ruoli vale dal prossimo accesso. Solo l’Amministratore la può cambiare.',
        'Chi lavora anche in altre aziende riceve il codice se almeno una di loro lo chiede per il suo ruolo.',
      ],
      parole:
        'ragione sociale partita iva codice fiscale logo anagrafica due passaggi codice email sicurezza',
    },
    {
      id: 'impostazioni-dati-legali',
      titolo: '[[altro:datiLegali]]',
      pagine: ['/t/$tenantId/impostazioni/dati-legali'],
      intro:
        'Qui tieni a portata di mano i dati del titolare, la visura e la SCIA della sede, per esempio per un’ispezione. Sono tutti facoltativi.',
      procedure: [
        {
          titolo: 'Inserire i dati del titolare e dell’impresa',
          passi: [
            'Apri [[altro:datiLegali]].',
            'Compila le schede [[datiLegali:titolare.titolo]], [[datiLegali:sedeLegale.titolo]] e [[datiLegali:registro.titolo]]: solo i campi che ti servono.',
            'Tocca [[datiLegali:salva]].',
          ],
        },
        {
          titolo: 'Allegare la visura',
          passi: [
            'Nella scheda [[datiLegali:visura.titolo]] scegli il [[datiLegali:allegato.file]].',
            'Se vuoi, indica la [[datiLegali:allegato.data]].',
            'Tocca [[datiLegali:allegato.allega]]. Se c’è già un documento, il pulsante si chiama [[datiLegali:allegato.sostituisci]].',
            'Per vedere le versioni tocca [[datiLegali:allegato.apriArchivio]].',
          ],
        },
        {
          titolo: 'Compilare la SCIA della sede',
          passi: [
            'Scegli la sede con il selettore [[comune:sede]] in alto.',
            'In fondo alla pagina, nella scheda [[datiLegali:scia.titolo]], scrivi numero o protocollo, data di presentazione, comune o SUAP e attività dichiarate.',
            'Se c’è un riconoscimento, scrivi numero e data.',
            'Tocca [[datiLegali:salva]].',
            'Per la ricevuta usa la scheda [[datiLegali:scia.ricevuta]] e tocca [[datiLegali:allegato.allega]].',
          ],
        },
        {
          titolo: 'Scaricare o cancellare i dati personali del titolare',
          passi: [
            'Nella scheda [[datiLegali:personali.titolo]] tocca [[datiLegali:personali.scarica]] per avere una copia.',
            'Per cancellarli tocca [[datiLegali:personali.cancella]].',
            'Leggi la domanda e conferma con [[datiLegali:personali.confermaCancella]].',
          ],
        },
      ],
      daSapere: [
        'La cancellazione dei dati del titolare non si può annullare.',
        'Il pulsante di cancellazione compare solo se ci sono dati da cancellare e se puoi modificare la pagina.',
        'Visura e ricevuta finiscono nell’archivio documenti. Se la categoria chiede l’approvazione, la nuova versione resta in attesa finché non è approvata.',
        'Le modifiche restano nel registro delle attività, senza riportare i valori.',
      ],
      parole:
        'titolare scia visura camerale legale rappresentante rea pec suap sede legale dati personali privacy',
    },
    {
      id: 'impostazioni-regione',
      titolo: '[[altro:regione]]',
      pagine: ['/t/$tenantId/impostazioni/regione'],
      intro:
        'La formazione del personale e alcuni adempimenti cambiano da Regione a Regione. Qui indichi la Regione e inserisci i requisiti che valgono per te: compaiono in Formazione.',
      procedure: [
        {
          titolo: 'Indicare la Regione',
          passi: [
            'Apri [[altro:regione]].',
            'Nel campo [[regionale:regione]] scegli la tua Regione.',
            'Tocca [[regionale:salvaRegione]].',
          ],
        },
        {
          titolo: 'Aggiungere un requisito',
          passi: [
            'Tocca [[regionale:nuovo]].',
            'Scegli il [[regionale:tipo]]: [[regionale:tipi.formazione]] o [[regionale:tipi.adempimento]].',
            'Scrivi il [[regionale:titoloCampo]]. Gli altri campi sono facoltativi: descrizione, collegamento all’atto, atto di riferimento, allegato, scadenza e giorni di preavviso.',
            'Tocca [[regionale:aggiungi]].',
          ],
        },
        {
          titolo: 'Usare gli esempi della tua Regione',
          passi: [
            'Dopo aver scelto la Regione, guarda il riquadro con gli esempi.',
            'Apri l’atto con [[regionale:apriLink]] e controlla che sia ancora in vigore.',
            'Se ti serve, tocca [[regionale:aggiungiEsempio|titolo=nome dell’esempio]].',
          ],
        },
        {
          titolo: 'Spegnere un requisito che non vale più',
          passi: [
            'Nella riga del requisito tocca [[regionale:disattiva]].',
            'Per rivederlo accendi [[regionale:mostraDisattivati]] e tocca [[regionale:riattiva]].',
          ],
        },
      ],
      daSapere: [
        'Gli esempi nascono da una ricerca sugli atti regionali. Non si aggiungono da soli e vanno verificati sull’atto in vigore.',
        'Se per la tua Regione non ci sono esempi, inserisci tu i requisiti.',
        'Per cambiare Regione e requisiti serve il permesso di gestione dei registri. Gli altri ruoli vedono solo l’elenco.',
      ],
      parole:
        'regione provincia autonoma adempimenti regionali formazione alimentaristi atto delibera',
    },
    {
      id: 'impostazioni-conservazione',
      titolo: '[[altro:conservazione]]',
      pagine: ['/t/$tenantId/impostazioni/conservazione'],
      intro:
        'Qui scegli per quanti mesi tenere ogni tipo di dato. La durata la decide la tua azienda, se serve con il consulente HACCP e con il consulente privacy.',
      procedure: [
        {
          titolo: 'Scegliere le durate',
          passi: [
            'Apri [[altro:conservazione]].',
            'Per ogni categoria scrivi la [[conservazione:mesi]], con un numero intero da 1 a 1200.',
            'Lascia il campo vuoto se non vuoi un limite.',
            'Tocca [[conservazione:salva]].',
          ],
        },
        {
          titolo: 'Vedere quanti dati hanno superato la durata',
          passi: [
            'Sotto ogni campo leggi la situazione: il dato più vecchio e quanti dati sono oltre il periodo.',
            'In alto trovi la data del calcolo.',
          ],
        },
      ],
      daSapere: [
        'Il programma non cancella nulla da solo: ti mostra soltanto quanti dati hanno superato la durata scelta.',
        'Il [[conservazione:categorie.audit.nome]] deve durare almeno quanto gli altri dati, e non può avere una durata se un’altra categoria è senza limite.',
        'Le non conformità aperte e il piano HACCP in vigore non si contano mai.',
        'Questa pagina la vede e la cambia solo l’Amministratore.',
      ],
      parole: 'conservazione dati durata mesi cancellazione archivio privacy tempo',
    },
    {
      id: 'impostazioni-sedi',
      titolo: '[[altro:sedi]]',
      pagine: ['/t/$tenantId/impostazioni/sedi'],
      intro:
        'Qui trovi le sedi dell’azienda e, per ognuna, i locali o le aree (cucina, magazzino, sala). Da qui imposti anche le regole delle registrazioni di ogni sede.',
      procedure: [
        {
          titolo: 'Aggiungere una sede',
          passi: [
            'Apri [[altro:sedi]] e tocca [[sedi:nuova]].',
            'Scrivi il [[sedi:nome]]. Indirizzo, comune, provincia, CAP, numero di registrazione e telefono sono facoltativi.',
            'Tocca [[sedi:crea]].',
          ],
        },
        {
          titolo: 'Aggiungere e mettere in ordine i locali',
          passi: [
            'Nell’elenco tocca il nome della sede per aprirla.',
            'Nella scheda [[sedi:locali]] tocca [[sedi:nuovoLocaleBreve]].',
            'Scrivi il [[sedi:nuovoLocale]] e tocca [[sedi:aggiungiLocale]].',
            'Per cambiare l’ordine usa le frecce, per esempio [[sedi:sposta_su|nome=Cucina]].',
            'Per togliere un locale dall’elenco usa [[sedi:archiviaLocale|nome=Cucina]].',
          ],
        },
        {
          titolo: 'Cambiare le regole delle registrazioni',
          passi: [
            'Apri la sede.',
            'Nella parte [[sedi:regole]] scrivi i minuti di [[sedi:sogliaTardiva]] e di [[sedi:finestraCorrezione]], e i giorni di [[sedi:giorniIspezione]].',
            'Lascia vuoto dove non vuoi una regola.',
            'Tocca [[sedi:salva]].',
          ],
        },
        {
          titolo: 'Archiviare una sede',
          passi: [
            'Apri la sede.',
            'Nella scheda [[sedi:archivio]] tocca [[sedi:archivia]].',
            'Per riaverla tocca [[sedi:ripristina]].',
          ],
        },
      ],
      daSapere: [
        'Una sede archiviata resta nello storico con i suoi registri ma non compare nei controlli.',
        'Nuove sedi può aggiungerne solo chi può scrivere l’anagrafica e ha accesso a tutte le sedi.',
        'I minuti di inserimento tardivo e di correzione li definisci con il consulente HACCP. Se li lasci vuoti, non c’è soglia e ogni correzione va approvata.',
        'Per cercare una sede o un locale usa [[sedi:cerca]].',
      ],
      parole:
        'sede sedi locale locali stabilimento indirizzo archivio negozio punto vendita nuova sede',
    },
    {
      id: 'impostazioni-planimetrie',
      titolo: '[[altro:planimetrie]]',
      pagine: ['/t/$tenantId/impostazioni/planimetrie'],
      intro:
        'Per ogni locale puoi preparare la pianta con attrezzature, punti di controllo e note, e le frecce dei percorsi. La pianta compare nella modalità ispezione e nel manuale HACCP.',
      procedure: [
        {
          titolo: 'Aprire la pianta di un locale',
          passi: [
            'Scegli la sede con il selettore [[comune:sede]] in alto.',
            'Apri [[altro:planimetrie]].',
            'Nel campo [[planimetrie:locale]] scegli il locale.',
          ],
        },
        {
          titolo: 'Mettere un’immagine di sfondo',
          passi: [
            'Nella scheda [[planimetrie:immagine]] tocca [[planimetrie:caricaImmagine]].',
            'Scegli un file PNG, JPEG o WebP.',
            'Se la sede ha già una planimetria, puoi usarla con [[planimetrie:usaPlanimetriaSede]].',
            'Per tornare al foglio bianco tocca [[planimetrie:togliImmagine]].',
          ],
        },
        {
          titolo: 'Mettere un elemento sulla pianta',
          passi: [
            'Nella parte [[planimetrie:aggiungi]] scegli [[planimetrie:tipoElemento]]: attrezzatura, punto di controllo o nota.',
            'Scegli l’elemento dall’elenco, oppure scrivi il [[planimetrie:testoNota]].',
            'Tocca [[planimetrie:posiziona]].',
            'Tocca la pianta nel punto in cui si trova.',
          ],
        },
        {
          titolo: 'Disegnare una freccia di flusso',
          passi: [
            'Nella parte [[planimetrie:flusso]] scegli il [[planimetrie:tipoFlusso]] e, se vuoi, la descrizione.',
            'Tocca [[planimetrie:disegnaFlusso]].',
            'Tocca la pianta dalla partenza all’arrivo, una tappa alla volta.',
            'Tocca [[planimetrie:terminaFlusso]].',
          ],
        },
        {
          titolo: 'Salvare il lavoro',
          passi: [
            'Per spostare o togliere un elemento usa [[planimetrie:spostaBreve]] o [[planimetrie:eliminaBreve]] nell’elenco [[planimetrie:elementi]].',
            'Tocca [[planimetrie:salva]].',
            'Compare il messaggio [[planimetrie:salvata]].',
          ],
        },
      ],
      daSapere: [
        'Se ci sono cambiamenti non salvati, la pagina te lo ricorda.',
        'Chi non può modificare vede soltanto la pianta già salvata.',
        'Se la sede non ha locali, aggiungili prima nella pagina della sede.',
        'Le frecce hanno bisogno di almeno due tappe.',
      ],
      parole: 'planimetria pianta flussi frecce locale mappa disegno layout percorsi',
    },
    {
      id: 'impostazioni-persone',
      titolo: '[[altro:persone]]',
      pagine: ['/t/$tenantId/impostazioni/persone'],
      intro:
        'Qui inviti chi deve usare il programma, scegli il suo ruolo e le sedi, regoli i permessi e togli l’accesso quando serve.',
      procedure: [
        {
          titolo: 'Invitare una persona',
          passi: [
            'Apri [[altro:persone]] e tocca [[persone:invita]].',
            'Scrivi l’[[persone:email]] della persona.',
            'Scegli il [[persone:ruolo]]. Per l’Auditor indica anche [[persone:fineAccesso]].',
            'Scegli le [[persone:sedi]]: tutte, oppure solo alcune.',
            'Tocca [[persone:inviaInvito]].',
          ],
        },
        {
          titolo: 'Cambiare ruolo o sedi',
          passi: [
            'Tocca il nome della persona, oppure [[persone:modificaBreve]] nella riga.',
            'Cambia il ruolo o le sedi.',
            'Tocca [[persone:salva]].',
          ],
        },
        {
          titolo: 'Regolare i permessi di una persona',
          passi: [
            'Nel menu della riga scegli [[persone:permessiBreve]].',
            'In [[permessi:ambito]] scegli tutte le sedi oppure una sede sola.',
            'Per ogni funzione lascia il predefinito o scegli un livello più basso o più alto, nei limiti del ruolo e dei tuoi.',
            'Se serve, spunta la colonna dell’approvazione.',
            'Tocca [[permessi:salva]].',
          ],
        },
        {
          titolo: 'Togliere l’accesso o annullare un invito',
          passi: [
            'Per una persona, nel menu della riga scegli [[persone:revoca]] e conferma.',
            'Per un invito non ancora accettato, nella tabella [[persone:inviti]] tocca [[persone:annullaInvito]] e conferma.',
          ],
        },
      ],
      daSapere: [
        'L’invito vale 7 giorni e arriva per email con un collegamento. L’invitato deve entrare con quell’indirizzo.',
        'Se togli l’accesso a una persona, le sue registrazioni restano nei registri.',
        'Non puoi cambiare il tuo ruolo né le tue sedi. Solo un Amministratore può modificare un altro Amministratore.',
        'Serve sempre almeno un Amministratore attivo.',
        'Per invitare, cambiare i permessi e togliere l’accesso serve il livello di gestione su [[permessi:funzioni.utenti]].',
      ],
      parole:
        'persone utenti invito invitare ruolo ruoli permessi revoca accesso auditor dipendente consulente amministratore',
    },
    {
      id: 'impostazioni-addetti',
      titolo: '[[altro:addetti]]',
      pagine: ['/t/$tenantId/impostazioni/addetti'],
      intro:
        'Gli addetti sono il personale dell’azienda, anche senza account. Qui li inserisci e indichi chi è il Responsabile HACCP.',
      procedure: [
        {
          titolo: 'Aggiungere un addetto',
          passi: [
            'Apri [[altro:addetti]] e tocca [[addetti:nuovo]].',
            'Scrivi [[addetti:nome]] e [[addetti:cognome]]. Sono obbligatori.',
            'Se vuoi, scrivi la [[addetti:mansione]], scegli le [[addetti:sedi]] in cui lavora e l’[[addetti:utente]] collegato.',
            'Tocca [[addetti:salva]].',
          ],
        },
        {
          titolo: 'Segnare che un addetto ha lasciato l’azienda',
          passi: [
            'Apri l’addetto dall’elenco.',
            'Scrivi la [[addetti:cessazione]].',
            'Tocca [[addetti:salva]].',
          ],
        },
        {
          titolo: 'Indicare il Responsabile HACCP',
          passi: [
            'Nella scheda [[addetti:responsabili]] tocca [[addetti:nomina]].',
            'Scegli l’[[addetti:addetto]], l’ambito in [[addetti:ambito]] (tutta l’azienda o una sede) e la data in [[addetti:dal]].',
            'Tocca [[addetti:salvaNomina]].',
          ],
        },
      ],
      daSapere: [
        'Un addetto non si elimina. Se ha lasciato l’azienda lo trovi con [[addetti:ancheCessati]].',
        'Il Responsabile precedente per lo stesso ambito resta nello storico fino al giorno prima.',
        'L’[[addetti:utente]] collegato è facoltativo: puoi sceglierlo solo se vedi l’elenco delle persone.',
        'Per aggiungere o cambiare un addetto serve il permesso di scrittura sull’anagrafica.',
      ],
      parole: 'addetti personale dipendenti responsabile haccp nomina mansione cessazione',
    },
    {
      id: 'impostazioni-organigramma',
      titolo: '[[altro:organigramma]]',
      pagine: ['/t/$tenantId/organigramma'],
      intro:
        'Qui vedi chi ha quali responsabilità, per azienda e per sede. Lo prepara il programma dall’anagrafica degli addetti.',
      procedure: [
        {
          titolo: 'Leggere l’organigramma',
          passi: [
            'Apri [[altro:organigramma]].',
            'In alto trovi il [[organigramma:responsabileAziendale]], poi una scheda per ogni sede.',
            'Sotto ogni sede gli addetti attivi sono raggruppati per mansione.',
          ],
        },
        {
          titolo: 'Cambiare chi compare',
          passi: [
            'Tocca [[organigramma:vaiAddetti]].',
            'Modifica gli addetti o indica un nuovo Responsabile HACCP.',
            'Torna all’organigramma: è già aggiornato.',
          ],
        },
        {
          titolo: 'Avere l’organigramma in PDF',
          passi: [
            'Apri il menu delle azioni in alto.',
            'Scegli [[organigramma:scaricaPdf]].',
            'Aspetta che sia pronto: si apre da solo.',
          ],
        },
      ],
      daSapere: [
        'L’organigramma non si scrive a mano: cambia insieme agli addetti.',
        'Se non c’è un responsabile vedi la scritta [[organigramma:nonNominato]].',
        'Il PDF lo vede solo chi ha il permesso di esportare.',
      ],
      parole: 'organigramma responsabilità responsabile haccp ruoli mansioni pdf',
    },
    {
      id: 'impostazioni-dispositivi',
      titolo: '[[altro:dispositivi]]',
      pagine: ['/t/$tenantId/impostazioni/dispositivi'],
      intro:
        'Un tablet condiviso, per esempio in cucina, si abbina a una sede. Chi lavora sceglie il suo nome, scrive il PIN e vede solo quella sede.',
      procedure: [
        {
          titolo: 'Creare il codice per un tablet',
          passi: [
            'Scegli la sede con il selettore [[comune:sede]] in alto.',
            'Apri [[altro:dispositivi]] e tocca [[dispositivo:nuovo]].',
            'Scrivi il [[dispositivo:nome]], per esempio Tablet cucina.',
            'Tocca [[dispositivo:crea]].',
            'Leggi il codice che compare: vale una volta sola e per poco tempo.',
          ],
        },
        {
          titolo: 'Abbinare il tablet',
          passi: [
            'Sul tablet apri la pagina indicata dal messaggio sopra il codice.',
            'Scrivi il codice nel campo [[dispositivo:codice]].',
            'Tocca [[dispositivo:abbina]].',
          ],
        },
        {
          titolo: 'Entrare dal tablet',
          passi: [
            'Tocca il tuo nome nell’elenco.',
            'Scrivi il tuo PIN di 4, 5 o 6 cifre.',
            'Tocca [[dispositivo:entra]].',
            'Se hai scelto il nome sbagliato, tocca [[dispositivo:nonSonoIo]].',
          ],
        },
        {
          titolo: 'Dare un PIN a una persona',
          passi: [
            'Apri [[altro:persone]].',
            'Nel menu della riga della persona scegli [[persone:pinBreve]].',
            'Scrivi il [[dispositivo:nuovoPin]] e tocca [[dispositivo:salvaPin]].',
          ],
        },
        {
          titolo: 'Revocare un tablet',
          passi: ['Nella riga del tablet tocca [[dispositivo:revocaBreve]].', 'Conferma.'],
        },
      ],
      daSapere: [
        'Il PIN si dà alle persone con un account che non siano Amministratori né Consulenti.',
        'Se revochi un tablet, le sessioni aperte si chiudono: per usarlo di nuovo va abbinato.',
        'La sessione sul tablet si chiude dopo un periodo di inattività.',
        'Se in elenco non c’è nessun nome, vuol dire che nessuno ha ancora un PIN per quella sede.',
        'Per creare o revocare i dispositivi serve il livello di gestione su [[permessi:funzioni.utenti]].',
      ],
      parole: 'tablet condiviso dispositivo pin codice abbinamento cucina revoca',
    },
    {
      id: 'impostazioni-punti',
      titolo: '[[altro:punti]]',
      pagine: ['/t/$tenantId/impostazioni/punti-controllo'],
      intro:
        'Ogni frigorifero, attrezzatura o attività da controllare è un punto di controllo. Qui imposti limiti, frequenza e che cosa fare se un valore è fuori limite.',
      procedure: [
        {
          titolo: 'Creare i punti di controllo',
          passi: [
            'Scegli la sede con il selettore [[comune:sede]] in alto.',
            'Apri [[altro:punti]] e tocca [[punti:nuovo]].',
            'Scegli il [[punti:template]].',
            'Scrivi un punto per riga nel campo [[punti:apparecchi]].',
            'Se serve, scegli il [[punti:locale]].',
            'Tocca [[punti:crea]].',
          ],
        },
        {
          titolo: 'Impostare limiti e frequenza',
          passi: [
            'Tocca il nome del punto nell’elenco.',
            'Nella parte [[punti:limiti]] scrivi minimo e massimo dove servono. Lascia vuoto dove non c’è un limite.',
            'Nella parte [[punti:frequenza]] scegli [[punti:tipoFrequenza]]: [[punti:aEvento]] oppure [[punti:ricorrente]].',
            'Se è ricorrente, scegli la [[punti:periodo]], gli orari o i giorni e il tempo per eseguirlo.',
            'Tocca [[punti:salva]].',
          ],
        },
        {
          titolo: 'Decidere che cosa succede fuori limite',
          passi: [
            'Apri il punto.',
            'Scrivi le [[punti:azioni]], una per riga.',
            'Per avere una non conformità automatica, spunta [[punti:apreNc]] e scegli la [[punti:gravitaNc]].',
            'Tocca [[punti:salva]].',
          ],
        },
        {
          titolo: 'Stampare le etichette QR',
          passi: [
            'Nella barra sopra l’elenco apri le azioni.',
            'Scegli [[punti:etichetteBreve]].',
            'Stampa il foglio e incolla ogni codice sul suo punto: aprendolo parte il controllo di quel punto.',
          ],
        },
      ],
      daSapere: [
        'Limiti, frequenze e azioni correttive vanno definiti dal consulente HACCP: il programma non propone valori.',
        'I punti nascono senza limiti né frequenza. Finché mancano, il punto risulta [[punti:incompleto]].',
        'Se vedi [[punti:esempioBreve]], i valori sono solo un esempio e vanno sostituiti.',
        'Per togliere un punto dai controlli togli la spunta a [[punti:attivo]]: non si elimina.',
        'Puoi cambiare i punti solo con il livello di gestione sulla [[permessi:funzioni.config_registri]]. Gli altri li guardano soltanto.',
        'Per trovare un punto usa [[punti:cerca]] o il filtro [[punti:soloDaCompletare]].',
      ],
      parole:
        'punti controllo limiti frequenza temperatura frigorifero qr etichette azioni correttive configurazione',
    },
    {
      id: 'impostazioni-plausibilita',
      titolo: '[[altro:plausibilita]]',
      pagine: ['/t/$tenantId/impostazioni/plausibilita'],
      intro:
        'Qui scegli quando un valore scritto in un registro sembra un errore di battitura. Fuori da questi intervalli il programma chiede di ricontrollare prima di salvare.',
      procedure: [
        {
          titolo: 'Cambiare un intervallo',
          passi: [
            'Apri [[altro:plausibilita]].',
            'Nella scheda del tipo di registro scrivi [[plausibilitaAzienda:minimo]] e [[plausibilitaAzienda:massimo]].',
            'Per le date scrivi [[plausibilitaAzienda:giorniPrima]] e [[plausibilitaAzienda:giorniDopo]].',
            'Tocca [[plausibilitaAzienda:salva]].',
          ],
        },
        {
          titolo: 'Tornare al valore di esempio',
          passi: [
            'Nella scheda tocca [[plausibilitaAzienda:tornaEsempio]], oppure svuota i due campi.',
            'Tocca [[plausibilitaAzienda:salva]].',
          ],
        },
      ],
      daSapere: [
        'Non sono limiti critici: i limiti si impostano nei [[altro:punti]].',
        'Un valore fuori intervallo si può salvare lo stesso, dopo averlo ricontrollato.',
        'I valori impossibili, sotto lo zero assoluto o percentuali fuori da 0–100, restano sempre bloccati.',
        'Puoi cambiare gli intervalli solo con il livello di gestione sulla [[permessi:funzioni.config_registri]].',
      ],
      parole:
        'valori poco plausibili errore battitura intervallo temperatura date ricontrollare esempio',
    },
    {
      id: 'impostazioni-modelli',
      titolo: '[[altro:modelli]]',
      pagine: ['/t/$tenantId/impostazioni/modelli'],
      intro:
        'Un modello dice quali dati si scrivono in un controllo: campi e tipi. Limiti e frequenze si impostano poi sul punto di controllo.',
      procedure: [
        {
          titolo: 'Creare un modello',
          passi: [
            'Apri [[altro:modelli]] e tocca [[modelli:nuovo]].',
            'Scrivi il [[modelli:nome]] e scegli il [[modelli:tipoModello]].',
            'Tocca [[modelli:aggiungiCampo]] e scegli il nome e il tipo di ogni campo.',
            'Per i campi con scelta scrivi le [[modelli:opzioni]], una per riga. Per i numeri puoi indicare unità e decimali.',
            'Se un campo va sempre compilato, spunta [[modelli:obbligatorio]].',
            'Tocca [[modelli:salva]].',
          ],
        },
        {
          titolo: 'Cambiare un modello',
          passi: [
            'Tocca il modello nell’elenco.',
            'Cambia nome, campi o ordine dei campi con le frecce.',
            'Per vedere come sarà il modulo tocca [[modelli:mostraAnteprima]].',
            'Tocca [[modelli:salva]].',
          ],
        },
      ],
      daSapere: [
        'Il modello contiene solo la struttura: nessun limite e nessun valore HACCP.',
        'Ogni salvataggio crea una nuova versione. Le registrazioni già fatte restano legate alla versione con cui sono state compilate.',
        'Il tipo di registro si sceglie solo quando il modello nasce.',
        'I modelli di sistema si riconoscono dalla scritta [[modelli:daTemplate]].',
        'Per creare e cambiare i modelli serve il livello di gestione sulla [[permessi:funzioni.config_registri]].',
      ],
      parole: 'modelli registro campi template struttura versione tipo registro',
    },
    {
      id: 'impostazioni-piano-pulizie',
      titolo: '[[altro:pianoPulizie]]',
      pagine: ['/t/$tenantId/impostazioni/piano-pulizie'],
      intro:
        'Il piano elenca le superfici e le attrezzature da pulire o sanificare in una sede. Ogni voce diventa un punto di controllo.',
      procedure: [
        {
          titolo: 'Aggiungere una voce',
          passi: [
            'Scegli la sede con il selettore [[comune:sede]] in alto.',
            'Apri [[altro:pianoPulizie]] e tocca [[pulizie:nuovaVoce]].',
            'Scegli se è una [[pulizie:attivitaNomi.pulizia]] o una [[pulizie:attivitaNomi.sanificazione]].',
            'Scrivi la [[pulizie:superficie]]. È obbligatoria.',
            'Se vuoi, scegli il [[pulizie:locale]], il [[prodottiPulizia:prodottoAnagrafica]], il [[pulizie:metodo]] e la verifica.',
            'Tocca [[pulizie:aggiungi]].',
          ],
        },
        {
          titolo: 'Impostare la frequenza',
          passi: [
            'Nella riga della voce tocca l’icona [[pulizie:frequenzaBreve]].',
            'Si apre il punto di controllo della voce.',
            'Imposta la frequenza come spiegato in [[altro:punti]].',
          ],
        },
        {
          titolo: 'Cambiare una voce',
          passi: [
            'Tocca la voce, oppure [[pulizie:modificaBreve]] nella riga.',
            'Cambia i dati.',
            'Tocca [[pulizie:salvaModifiche]].',
          ],
        },
      ],
      daSapere: [
        'Finché manca la frequenza la voce risulta [[pulizie:daConfigurare]].',
        'La frequenza si imposta con il consulente HACCP.',
        'Il tipo della voce (pulizia o sanificazione) si sceglie solo quando la voce nasce.',
        'Con [[pulizie:cerca]] e con il filtro [[pulizie:attivita]] trovi più in fretta una voce.',
        'Le pulizie si registrano poi da [[menu:pagine.pulizie]].',
      ],
      parole: 'pulizie sanificazioni piano superfici detergenti metodo verifica frequenza voci',
    },
    {
      id: 'impostazioni-prodotti-pulizia',
      titolo: '[[prodottiPulizia:titolo]]',
      pagine: [],
      intro:
        'Qui tieni l’elenco di detergenti e sanificanti, con dosaggio, tempo di contatto e scheda tecnica. Poi li scegli nelle voci del piano pulizie.',
      procedure: [
        {
          titolo: 'Aggiungere un prodotto',
          passi: [
            'Apri [[altro:pianoPulizie]] e tocca [[prodottiPulizia:vaiProdotti]] nella barra sopra l’elenco.',
            'Tocca [[prodottiPulizia:nuovo]].',
            'Scrivi il [[prodottiPulizia:nome]] e scegli il [[prodottiPulizia:tipo]].',
            'Copia dalla scheda tecnica il [[prodottiPulizia:dosaggio]], il [[prodottiPulizia:tempoContatto]] e il [[prodottiPulizia:risciacquo]].',
            'Se vuoi, allega la [[prodottiPulizia:scheda]].',
            'Tocca [[prodottiPulizia:aggiungi]].',
          ],
        },
        {
          titolo: 'Non usare più un prodotto',
          passi: [
            'Nella riga del prodotto tocca l’icona [[prodottiPulizia:disattiva]].',
            'Per riaverlo tocca [[prodottiPulizia:riattiva]].',
          ],
        },
      ],
      daSapere: [
        'Il programma non propone valori: dosaggio, tempo di contatto e risciacquo si copiano dalla scheda tecnica del prodotto.',
        'Un prodotto disattivato non si propone più nelle voci nuove del piano.',
        'Per tornare al piano usa [[prodottiPulizia:torna]].',
      ],
      parole:
        'prodotti pulizia detergente sanificante dosaggio tempo di contatto scheda tecnica sicurezza risciacquo',
    },
    {
      id: 'impostazioni-infestanti',
      titolo: '[[altro:infestanti]]',
      pagine: ['/t/$tenantId/impostazioni/infestanti'],
      intro:
        'Ogni postazione di monitoraggio è un punto di controllo. Qui le aggiungi e carichi la planimetria con la loro posizione.',
      procedure: [
        {
          titolo: 'Aggiungere le postazioni',
          passi: [
            'Scegli la sede con il selettore [[comune:sede]] in alto.',
            'Apri [[altro:infestanti]] e tocca [[infestanti:nuove]].',
            'Scrivi i [[infestanti:nomi]], uno per riga.',
            'Se serve, scegli il [[infestanti:locale]].',
            'Tocca [[infestanti:crea]].',
          ],
        },
        {
          titolo: 'Impostare la frequenza dei controlli',
          passi: [
            'Tocca il nome della postazione nell’elenco.',
            'Si apre il punto di controllo: imposta la frequenza come spiegato in [[altro:punti]].',
          ],
        },
        {
          titolo: 'Caricare la planimetria delle postazioni',
          passi: [
            'Nella scheda [[infestanti:planimetria]] tocca [[infestanti:carica]].',
            'Scegli un file PNG, JPEG o WebP.',
            'Per cambiarla tocca [[infestanti:sostituisci]], per toglierla [[infestanti:togli]].',
          ],
        },
      ],
      daSapere: [
        'Con l’esito “Attività rilevata” il controllo segna un problema e apre una non conformità.',
        'La frequenza la imposti su ogni postazione, con il consulente HACCP.',
        'Per aggiungere postazioni e planimetria serve il livello di gestione sulla [[permessi:funzioni.config_registri]].',
      ],
      parole:
        'infestanti derattizzazione disinfestazione postazioni trappole esche monitoraggio roditori insetti',
    },
    {
      id: 'impostazioni-rifiuti',
      titolo: '[[altro:rifiuti]]',
      pagine: ['/t/$tenantId/impostazioni/rifiuti'],
      intro:
        'Ogni contenitore dei rifiuti ha il suo registro degli svuotamenti. Qui aggiungi i contenitori e ne imposti la frequenza.',
      procedure: [
        {
          titolo: 'Aggiungere un contenitore',
          passi: [
            'Scegli la sede con il selettore [[comune:sede]] in alto.',
            'Apri [[altro:rifiuti]] e tocca [[rifiuti:nuovo]].',
            'Scrivi il nome del contenitore, per esempio bidone organico cucina.',
            'Se vuoi, scegli il [[rifiuti:locale]] e scrivi il [[rifiuti:tipoRifiuto]] e il [[rifiuti:deposito]].',
            'Indica se il contenitore è chiudibile con [[rifiuti:chiudibile]].',
            'Tocca [[rifiuti:aggiungi]].',
          ],
        },
        {
          titolo: 'Impostare la frequenza di svuotamento',
          passi: [
            'Nella riga del contenitore tocca l’icona [[rifiuti:frequenzaBreve]].',
            'Si apre il punto di controllo: imposta la frequenza come spiegato in [[altro:punti]].',
          ],
        },
        {
          titolo: 'Cambiare un contenitore',
          passi: [
            'Tocca il contenitore, oppure [[rifiuti:modificaBreve]] nella riga.',
            'Cambia i dati.',
            'Tocca [[rifiuti:salvaModifiche]].',
          ],
        },
      ],
      daSapere: [
        'Gli svuotamenti si registrano da [[menu:pagine.controlliOggi]], come gli altri controlli.',
        'Il regolamento non fissa una frequenza di svuotamento: la scegli tu sul punto di controllo.',
        'Finché la frequenza manca, il contenitore risulta [[rifiuti:daConfigurare]].',
        'Per aggiungere o cambiare i contenitori serve il livello di gestione sulla [[permessi:funzioni.config_registri]].',
      ],
      parole: 'rifiuti contenitori bidone svuotamenti raccolta deposito organico indifferenziata',
    },
    {
      id: 'impostazioni-fornitori',
      titolo: '[[altro:fornitori]]',
      pagine: ['/t/$tenantId/impostazioni/fornitori'],
      intro:
        'Qui tieni l’anagrafica dei fornitori. Quelli attivi si scelgono nei registri, per esempio al ricevimento delle merci.',
      procedure: [
        {
          titolo: 'Aggiungere un fornitore',
          passi: [
            'Apri [[altro:fornitori]] e tocca [[fornitori:nuovo]].',
            'Scrivi la [[fornitori:ragioneSociale]]. È obbligatoria.',
            'Se vuoi, scrivi partita IVA, categorie separate da virgole, referente, telefono, email e note.',
            'Tocca [[fornitori:salva]].',
          ],
        },
        {
          titolo: 'Cambiare un fornitore o metterlo da parte',
          passi: [
            'Tocca [[fornitori:modificaBreve]] nella riga del fornitore.',
            'Cambia i dati. Per non usarlo più togli la spunta a [[fornitori:attivo]].',
            'Tocca [[fornitori:salva]].',
          ],
        },
        {
          titolo: 'Vedere un fornitore e il suo stato',
          passi: [
            'Tocca il nome del fornitore nell’elenco.',
            'Si apre la scheda con anagrafica, documenti e storico.',
          ],
        },
      ],
      daSapere: [
        'Un fornitore non si elimina: si disattiva. Per vedere anche i disattivati accendi [[fornitori:ancheDisattivati]].',
        'Con [[csv:esporta]] scarichi tutti i fornitori in un file CSV; con [[csv:importa]] ne carichi uno con le stesse colonne: prima vedi il controllo riga per riga, poi confermi. Un import non cancella fornitori.',
        'La partita IVA si controlla solo nel formato: 11 cifre.',
        'Per aggiungere o cambiare fornitori serve il permesso di scrittura sull’anagrafica.',
        'La qualifica dei fornitori è facoltativa: se ti serve, leggi l’articolo [[qualificaFornitori:titoloImpostazioni]].',
      ],
      parole: 'fornitori anagrafica partita iva produttore grossista categorie disattivare',
    },
    {
      id: 'impostazioni-qualifica-fornitori',
      titolo: '[[qualificaFornitori:titoloImpostazioni]]',
      pagine: [],
      intro:
        'La qualifica è facoltativa. Criteri e stati li decide l’azienda o il suo consulente: lo stato è una scelta dell’azienda, non un’attestazione sul fornitore.',
      procedure: [
        {
          titolo: 'Accendere la qualifica',
          passi: [
            'Apri [[altro:fornitori]] e tocca [[qualificaFornitori:vediImpostazioni]] nella barra sopra l’elenco.',
            'Spunta [[qualificaFornitori:attiva]].',
            'Scegli come comportarti al ricevimento da un fornitore sospeso o non qualificato.',
            'Se vuoi, indica dopo quante NC proporre un riesame e ogni quanto rivalutare.',
            'Tocca [[qualificaFornitori:salvaConfigurazione]].',
          ],
        },
        {
          titolo: 'Preparare i criteri',
          passi: [
            'Tocca [[qualificaFornitori:nuovoCriterio]].',
            'Scrivi il [[qualificaFornitori:nome]] e scegli il [[qualificaFornitori:tipoRisposta]].',
            'Se un criterio deve essere soddisfatto per essere qualificato, spunta [[qualificaFornitori:obbligatorio]].',
            'Tocca [[qualificaFornitori:salvaCriterio]].',
          ],
        },
        {
          titolo: 'Valutare un fornitore',
          passi: [
            'Apri la scheda del fornitore dall’elenco di [[altro:fornitori]].',
            'Nella scheda [[qualificaFornitori:statoAttuale]] tocca [[qualificaFornitori:valuta]].',
            'Scegli il [[qualificaFornitori:nuovoStato]] e rispondi ai criteri.',
            'Scrivi la [[qualificaFornitori:motivazione]]: è obbligatoria.',
            'Tocca [[qualificaFornitori:salvaValutazione]].',
          ],
        },
      ],
      daSapere: [
        'Se vuoi un punto di partenza, usa [[qualificaFornitori:caricaEsempio]]: i criteri arrivano disattivati e li attivi tu.',
        'Poter risalire a chi ti ha fornito ogni prodotto vale anche senza qualifica.',
        'Nessuna norma fissa quante NC servono per un riesame né ogni quanto rivalutare: se non scrivi nulla, non c’è proposta.',
        'La motivazione resta nello storico e nel registro delle attività.',
        'Nella scheda del fornitore puoi anche caricare i suoi documenti con [[qualificaFornitori:caricaDocumento]].',
      ],
      parole:
        'qualifica fornitori criteri valutazione stato sospeso qualificato riserva rivalutazione documenti',
    },
    {
      id: 'impostazioni-gravita',
      titolo: '[[altro:gravita]]',
      pagine: ['/t/$tenantId/impostazioni/gravita'],
      intro:
        'Le gravità sono i livelli con cui classifichi le non conformità. Le definisce l’azienda con il consulente HACCP: il programma non propone un elenco.',
      procedure: [
        {
          titolo: 'Preparare l’elenco delle gravità',
          passi: [
            'Apri [[altro:gravita]].',
            'Tocca [[gravita:aggiungi]].',
            'Scrivi il nome e scegli il [[gravita:colore]]: [[gravita:colori.giallo]] o [[gravita:colori.rosso]].',
            'Usa le frecce per mettere le gravità in ordine.',
            'Tocca [[gravita:salva]].',
          ],
        },
        {
          titolo: 'Togliere una gravità',
          passi: [
            'Tocca il pulsante di rimozione della riga, per esempio [[gravita:rimuovi|nome=Lieve]].',
            'Tocca [[gravita:salva]].',
          ],
        },
      ],
      daSapere: [
        'Puoi tenere al massimo 10 gravità.',
        'Ogni gravità deve avere un nome.',
        'Una gravità tolta resta sulle non conformità che la usano.',
        'Le gravità si scelgono poi sul punto di controllo, per le non conformità automatiche.',
        'La pagina si modifica solo con il livello di gestione sulle non conformità.',
      ],
      parole: 'gravità non conformità livelli colore rosso giallo classificazione',
    },
    {
      id: 'impostazioni-checklist-verifica',
      titolo: '[[altro:checklistVerifica]]',
      pagine: ['/t/$tenantId/impostazioni/checklist-verifica'],
      intro:
        'Una checklist raccoglie le voci da verificare in un audit interno. Le voci le definisce il consulente HACCP.',
      procedure: [
        {
          titolo: 'Creare una checklist',
          passi: [
            'Apri [[altro:checklistVerifica]] e tocca [[verifiche:configura.nuova]].',
            'Scrivi il [[verifiche:configura.nome]].',
            'Nel campo [[verifiche:configura.voci]] scrivi una voce per riga.',
            'Per aprire una sezione scrivi una riga che inizia con il segno #.',
            'Tocca [[verifiche:configura.crea]].',
          ],
        },
        {
          titolo: 'Non usare più una checklist',
          passi: [
            'Nella riga della checklist tocca l’icona [[verifiche:configura.disattiva]].',
            'Per riaverla tocca [[verifiche:configura.riattiva]].',
          ],
        },
      ],
      daSapere: [
        'Una checklist disattivata non si propone più per gli audit nuovi.',
        'Per creare le checklist serve il permesso di scrittura sul piano HACCP.',
        'La pagina compare solo se il piano dell’azienda prevede gli audit interni.',
      ],
      parole: 'checklist audit interni verifiche voci sezioni lista controllo',
    },
    {
      id: 'impostazioni-notifiche',
      titolo: '[[altro:regoleNotifica]]',
      pagine: ['/t/$tenantId/impostazioni/notifiche'],
      intro: 'Qui scegli chi viene avvisato per ogni evento, in che modo e con quanto anticipo.',
      procedure: [
        {
          titolo: 'Cambiare una regola',
          passi: [
            'Apri [[altro:regoleNotifica]].',
            'Nella riga dell’evento tocca [[regoleNotifica:modifica]].',
            'Spunta i [[regoleNotifica:ruoli]] che devono ricevere l’avviso.',
            'Spunta i [[regoleNotifica:canali]]: [[regoleNotifica:canaliNomi.in_app]], [[regoleNotifica:canaliNomi.email]] e, se il piano la prevede, [[regoleNotifica:canaliNomi.push]].',
            'Dove serve, scrivi l’[[regoleNotifica:anticipo]].',
            'Tocca [[regoleNotifica:salva]].',
          ],
        },
        {
          titolo: 'Tornare ai destinatari di partenza',
          passi: [
            'Nella riga dell’evento tocca l’icona [[regoleNotifica:ripristina]]. Compare solo se per quell’evento c’è una regola tua.',
          ],
        },
        {
          titolo: 'Fare una regola solo per una sede',
          passi: [
            'Scegli la sede con il selettore [[comune:sede]] in alto.',
            'Nella pagina cambia l’ambito delle regole: da tutta l’azienda a solo quella sede.',
            'Cambia le regole come sopra.',
          ],
        },
      ],
      daSapere: [
        'Senza una regola valgono i destinatari predefiniti. Considerali un esempio da adattare.',
        'La regola della sede vale più di quella di tutta l’azienda.',
        'Per spegnere gli avvisi di un evento togli la spunta a [[regoleNotifica:attiva]].',
        'Alcuni eventi restano spenti finché non crei una regola con l’anticipo.',
        'La pagina si modifica solo con il livello di gestione sulle regole di notifica.',
      ],
      parole: 'notifiche avvisi regole destinatari email push anticipo scadenze eventi',
    },
    {
      id: 'impostazioni-categorie-documento',
      titolo: '[[altro:categorieDocumento]]',
      pagine: ['/t/$tenantId/impostazioni/categorie-documento'],
      intro:
        'Le categorie mettono in ordine l’archivio dei documenti. Per ognuna decidi l’avviso di scadenza, l’approvazione e chi la può vedere.',
      procedure: [
        {
          titolo: 'Aggiungere una categoria',
          passi: [
            'Apri [[altro:categorieDocumento]] e tocca [[documenti:nuovaCategoria]].',
            'Scrivi il [[documenti:nomeCategoria]].',
            'Se vuoi un avviso, scrivi i giorni in [[documenti:preavviso]].',
            'Spunta [[documenti:richiedeApprovazione]] o [[documenti:visibileDipendenti]] se servono.',
            'Tocca [[documenti:salvaCategoria]].',
          ],
        },
        {
          titolo: 'Cambiare o spegnere una categoria',
          passi: [
            'Tocca la categoria, oppure [[documenti:modificaBreveCategoria]] nella riga.',
            'Cambia i dati. Per non usarla più togli la spunta a [[documenti:attiva]].',
            'Tocca [[documenti:salvaCategoria]].',
          ],
        },
      ],
      daSapere: [
        'Il preavviso è un numero di giorni da 1 a 365. Da definire con il consulente HACCP; vuoto vuol dire nessun avviso.',
        'Con l’approvazione, la versione in vigore resta la stessa finché la nuova non viene approvata.',
        'Le categorie si modificano solo con il livello di gestione sui documenti.',
      ],
      parole: 'categorie documenti archivio preavviso scadenza approvazione dipendenti visibilità',
    },
    {
      id: 'impostazioni-codici-lotto',
      titolo: '[[altro:codiciLotto]]',
      pagine: ['/t/$tenantId/codici-lotto'],
      intro:
        'Qui scegli come si compongono i codici dei lotti di produzione e dei lotti ricevuti. Il formato non è stabilito da una norma: scegli quello che rende ogni lotto riconoscibile.',
      procedure: [
        {
          titolo: 'Scegliere il formato dei lotti di produzione',
          passi: [
            'Apri [[altro:codiciLotto]].',
            'Nella scheda [[codiciLotto:sezioneProduzione]] scrivi il [[codiciLotto:formato]].',
            'Aggiungi i segnaposto che ti servono: l’elenco è sotto [[codiciLotto:segnaposto]].',
            'Scegli quando il progressivo riparte in [[codiciLotto:azzeramento]].',
            'Controlla l’anteprima.',
            'Tocca [[codiciLotto:salva]].',
          ],
        },
        {
          titolo: 'Scegliere il formato dei lotti ricevuti',
          passi: [
            'Nella scheda [[codiciLotto:sezioneMaterie]] scrivi il formato.',
            'Controlla l’anteprima.',
            'Tocca [[codiciLotto:salva]].',
          ],
        },
        {
          titolo: 'Dare un codice a ogni prodotto o materia prima',
          passi: [
            'Nella scheda [[codiciLotto:prodotti]] o [[codiciLotto:materie]] scrivi il codice accanto al nome.',
            'Tocca [[codiciLotto:salvaCodice]] nella riga.',
          ],
        },
      ],
      daSapere: [
        'Il formato ha bisogno di un solo progressivo.',
        'Con il progressivo che riparte ogni giorno servono giorno e mese, oppure il giorno dell’anno.',
        'Con il progressivo separato per prodotto serve il segnaposto del codice prodotto.',
        'I codici dei prodotti e delle materie prime usano lettere, cifre, punto e trattino, al massimo 20 caratteri.',
        'Se non scrivi nessun formato, i lotti si registrano con il codice indicato a mano.',
        'Per cambiare i formati serve almeno il permesso di scrittura sulla [[permessi:funzioni.config_registri]].',
      ],
      parole:
        'codici lotto formato progressivo numerazione segnaposto etichetta produzione materie prime',
    },
  ],
};
