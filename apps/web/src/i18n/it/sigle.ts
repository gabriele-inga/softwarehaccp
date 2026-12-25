// Testi UI in italiano: le sigle spiegate al primo uso e il glossario della guida (F-438, corsia
// A). Ricomposti in ../it.ts; il glossario della guida (`guida/glossario.ts`) li riprende da qui.
// Le definizioni con un riferimento di legge vengono dalle fonti di
// docs/ricerche/F-438-glossario.md (consultate il 2026-12-25): `fonte` dice quale. Dove `fonte`
// manca la sigla è tecnica o di uso comune, non di legge. Ordine alfabetico: è quello del
// glossario.
export const testiSigle = {
  sigle: {
    domanda: 'Che cosa vuol dire {{sigla}}?',
    titolo: '{{sigla}}: {{estesa}}',
    leggi: 'Leggi nel glossario',
    fonte: 'Riferimento: {{fonte}}.',
    glossario: {
      titolo: 'Glossario',
      intro: 'Le sigle che trovi nel programma, spiegate in parole semplici.',
    },
    voci: {
      ASL: {
        estesa: 'azienda sanitaria locale',
        definizione:
          'L’ente pubblico della tua zona che fa i controlli ufficiali sugli alimenti: i suoi ispettori possono visitare l’azienda e chiedere di vedere i registri. In alcune regioni ha un altro nome, per esempio ATS o AUSL.',
        fonte: 'D.Lgs. 2 febbraio 2021, n. 27 (autorità competenti per i controlli ufficiali)',
      },
      CCP: {
        estesa: 'punto critico di controllo',
        definizione:
          'Una fase del lavoro in cui un controllo è indispensabile per evitare un pericolo per chi mangia, eliminarlo o ridurlo a un livello accettabile. Un esempio tipico è la cottura. Quali sono i CCP lo decide l’azienda, con il consulente, nell’analisi dei pericoli.',
        fonte: 'Reg. (CE) n. 852/2004, art. 5, paragrafo 2, lettera b)',
      },
      CP: {
        estesa: 'punto di controllo',
        definizione:
          'Una fase che l’azienda decide di tenere sotto controllo anche se non è un punto critico (CCP). È un modo di lavorare diffuso tra i consulenti, non un termine di legge.',
      },
      CSV: {
        estesa: 'valori separati da virgola',
        definizione:
          'Un file di testo con una tabella dentro: si apre con Excel o con un altro foglio di calcolo. Serve per portare dati dentro o fuori dal programma.',
      },
      DDT: {
        estesa: 'documento di trasporto',
        definizione:
          'Il foglio che accompagna la merce consegnata dal fornitore: dice chi la manda, che cosa c’è e in che quantità. Nel programma si collega al lotto ricevuto.',
      },
      EAN: {
        estesa: 'codice a barre europeo',
        definizione:
          'Il codice a barre a 13 cifre stampato sulle confezioni. Contiene il GTIN, il numero che identifica il prodotto.',
        fonte: 'GS1 Italy',
      },
      FEFO: {
        estesa: 'prima scade, prima esce',
        definizione:
          'Il modo di usare le scorte partendo dal lotto che scade prima (dall’inglese «first expired, first out»). Il programma lo propone quando scegli i lotti da usare; è una buona prassi, non un obbligo di legge.',
      },
      GTIN: {
        estesa: 'numero globale dell’articolo commerciale',
        definizione:
          'Il numero che identifica un prodotto in tutto il mondo, lo stesso che il codice a barre EAN porta sulla confezione. Si costruisce con il prefisso aziendale dato da GS1.',
        fonte: 'GS1 Italy',
      },
      HACCP: {
        estesa: 'analisi dei pericoli e punti critici di controllo',
        definizione:
          'Il metodo con cui chi lavora gli alimenti trova i pericoli per chi mangia e li tiene sotto controllo. La legge chiede alle aziende alimentari procedure basate sui suoi principi: è il cuore dell’autocontrollo.',
        fonte: 'Reg. (CE) n. 852/2004, art. 5',
      },
      MOCA: {
        estesa: 'materiali e oggetti a contatto con gli alimenti',
        definizione:
          'Tutto ciò che è fatto per toccare il cibo: imballaggi, pellicole, vaschette, stoviglie, taglieri, attrezzi e macchine. La legge europea li chiama «materiali e oggetti destinati a venire a contatto con i prodotti alimentari»; la sigla MOCA si usa in Italia.',
        fonte: 'Reg. (CE) n. 1935/2004, art. 1',
      },
      NC: {
        estesa: 'non conformità',
        definizione:
          'Qualcosa che non è andato come previsto: un valore fuori dal limite, una merce arrivata rovinata, una pulizia saltata. Nel programma si apre una NC, si decide che cosa fare per rimediare (l’azione correttiva) e poi si chiude.',
        fonte: 'Reg. (CE) n. 852/2004, art. 5, paragrafo 2, lettera e) (azioni correttive)',
      },
      OSA: {
        estesa: 'operatore del settore alimentare',
        definizione:
          'La persona o l’impresa responsabile di un’attività alimentare: chi produce, trasforma, trasporta, vende o somministra alimenti. È l’OSA che risponde dell’autocontrollo.',
        fonte: 'Reg. (CE) n. 178/2002, art. 3, punto 3',
      },
      PDF: {
        estesa: 'formato di documento portatile',
        definizione:
          'Un tipo di file che si apre su qualsiasi computer o telefono e si stampa sempre uguale. Il programma prepara così registri, manuali ed etichette.',
      },
      PEC: {
        estesa: 'posta elettronica certificata',
        definizione:
          'Un sistema di posta elettronica che dà a chi scrive la prova che il messaggio è stato inviato e consegnato.',
        fonte: 'D.P.R. 11 febbraio 2005, n. 68, art. 1, comma 2, lettera g)',
      },
      PIN: {
        estesa: 'numero personale di identificazione',
        definizione:
          'Un codice di poche cifre, solo tuo, con cui entri dal tablet condiviso dell’azienda. Non dirlo ai colleghi: le registrazioni fatte con il tuo PIN portano il tuo nome.',
      },
      QR: {
        estesa: 'codice a risposta rapida',
        definizione:
          'Il quadratino a puntini che si inquadra con la fotocamera del telefono. Nel programma apre subito la pagina giusta: un punto di controllo, un’attrezzatura o la scheda di un lotto.',
      },
      QUID: {
        estesa: 'quantità degli ingredienti',
        definizione:
          'La percentuale di un ingrediente scritta in etichetta, per esempio «fragole 30%». La legge la chiede in alcuni casi, per esempio quando l’ingrediente compare nel nome del prodotto.',
        fonte: 'Reg. (UE) n. 1169/2011, art. 22',
      },
      SCIA: {
        estesa: 'segnalazione certificata di inizio attività',
        definizione:
          'La comunicazione con cui si avvia un’attività al posto di un’autorizzazione, mandata attraverso lo sportello unico del Comune (SUAP). Le aziende alimentari devono anche notificare ogni sede all’autorità sanitaria: come si fa, e se insieme alla SCIA, lo stabilisce la Regione.',
        fonte: 'Legge 7 agosto 1990, n. 241, art. 19; Reg. (CE) n. 852/2004, art. 6',
      },
      SUAP: {
        estesa: 'sportello unico per le attività produttive',
        definizione:
          'L’unico punto di accesso, presso il Comune e di solito online, per le pratiche di chi apre o cambia un’attività produttiva, come la SCIA.',
        fonte: 'D.P.R. 7 settembre 2010, n. 160, art. 1, comma 1, lettera m)',
      },
      TMC: {
        estesa: 'termine minimo di conservazione',
        definizione:
          'La data scritta come «da consumarsi preferibilmente entro»: fino a quel giorno il prodotto, conservato bene, mantiene le sue qualità. È diversa dalla data di scadenza («da consumare entro»), che si usa per i prodotti molto deperibili.',
        fonte: 'Reg. (UE) n. 1169/2011, art. 2, paragrafo 2, lettera r), e art. 24',
      },
    },
  },
} as const;
