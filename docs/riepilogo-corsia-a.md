# Riepilogo della corsia A per Gabriele (13 dicembre 2026)

Scritto per chi non programma. «Su master» vuol dire che la funzione è già nel programma ufficiale. «In PR» vuol dire che è pronta ma aspetta la revisione e l'unione di Robert. Le PR della corsia A sono «impilate», cioè una sopra l'altra: vanno unite in ordine, dalla più vecchia alla più nuova.

Tutte le PR aperte della mia catena, dalla #141 alla #158, hanno i controlli automatici verdi. Gli E2E falliti della notte su #152–#155 sono stati rilanciati dopo l'una e sono passati. Il motivo è un dato della demo (i ravioli preparati 2 ore prima) che a cavallo della mezzanotte cambia giorno; quei file sono della corsia B.

## a) Cosa è stato fatto

### Registri e controlli HACCP
- Su master:
  - QR sul frigorifero da leggere con il telefono (F-170);
  - storico delle pulizie per addetto (F-173);
  - taratura degli strumenti di misura (F-221);
  - analisi di laboratorio (F-222);
  - riesame periodico del piano (F-228);
  - autovalutazione prima di un controllo (F-229);
  - catalogo delle procedure operative (F-231).
- In PR:
  - modelli di registro per scongelamento, mantenimento a caldo e trasporto (F-223, #105);
  - planimetria della sede con attrezzature e percorsi (F-226, #106 e #107);
  - qualifica dei fornitori (F-232 con F-101, #117 e #118);
  - cultura della sicurezza alimentare (F-233 con F-107, #119 e #120).

### Lotti, produzione e tracciabilità
- Su master: lotti di produzione con codice lotto configurabile (F-204).
- In PR:
  - clienti e spedizioni con i lotti (F-205, #141);
  - albero di tracciabilità fino al cliente, prova di richiamo e blocco dei lotti (F-206, #142);
  - codici lotto interni per le materie prime (F-240, #144);
  - fabbisogno della ricetta e scelta dei lotti che scadono prima (F-243, #145);
  - registro di richiami, ritiri e simulazioni (F-244, #146);
  - avviso di richiamo al consumatore e di revoca, con promemoria verso l'autorità (F-249, #163, base #158);
  - food cost con margini e prezzo consigliato (F-207, #147);
  - statistiche della sede con CSV e stampa (F-208, #148);
  - pulsante di emergenza (F-209, #149);
  - cruscotto di produzione (F-245, #150);
  - profili di permesso «Produzione» e «Magazzino» (F-248, #151);
  - durata e scorta minima delle materie prime (F-241, #135 e #136);
  - etichetta con QR del lotto di materia prima (F-242, #140).

### Manuale e documenti
- Su master:
  - manuale HACCP dell'azienda (F-174);
  - dati del titolare, SCIA e visura (F-171).
- In PR:
  - manuale di autocontrollo per tipo di attività (F-210, #137);
  - anteprima di ogni file dentro il programma (F-237, #138 e #139);
  - pacchetti di partenza per tipo di attività (F-104, #131);
  - piano HACCP guidato da un questionario (F-153, #133);
  - catalogo dei riferimenti normativi (F-105, #129 e #130);
  - editor di testo con versione Word (F-238, #152);
  - schede prodotto nel manuale (F-324, #153);
  - procedure, strumenti, analisi e riesami nel pacchetto per l'ispezione (F-252, #154);
  - manuale e modelli scritti nell'editor (F-251, #156);
  - ricerche su conservazione dei dati e avvertenze (#143);
  - tempi di conservazione dei dati e archiviazione (F-106, schema in #160 e codice in #161, controlli in corso; #159 era una prima versione della sola tabella).

### Accesso dell'organo di controllo
- Su master: accesso in sola lettura con QR (F-172).
- In PR: procedure e strumenti visibili anche all'ispettore (F-253, #157).

### Sicurezza
- Su master:
  - test di caricamento dei file di nuovo funzionanti (F-234);
  - app di autenticazione tolta (F-235);
  - codice di accesso via email (F-236).
- In PR: controllo di sicurezza di tutti i moduli della corsia A (F-211, #155).

### Interfaccia
- Su master: nuovo aspetto grafico e restyling di tutte le pagine (F-200, F-201, F-202, F-203).
- In PR:
  - ricerca globale con Ctrl+K (F-246, #125);
  - tema scuro (F-247, #122).

## b) Cosa manca

### Corsia A
- F-250: «sotto scorta» nel cruscotto. Parte quando F-241 e F-245 sono su master.
- F-084: utente che lascia l'azienda e pseudonimizzazione. Si può fare quando F-106 (#160 e #161) è su master.
- F-089: avvertenze definitive nell'onboarding e nelle stampe. La ricerca è in #143; il testo va fatto rileggere a un legale prima di pubblicare.

### Corsia B
- F-328: esempi regionali di Marche, Molise e Basilicata (residuo).
- F-324 è segnata `[!]` nel backlog di B, ma l'ha già fatta la corsia A in #153: Robert deve solo aggiornare la riga.

### Pubblicazione (percorso 5)
- F-091: backup e ripristino provati, in corso.
- F-092: monitoraggio, da fare.

### Dopo la pubblicazione, da fare
- F-110: studio di consulenza con il proprio marchio.
- F-111: accesso aziendale unico (SSO).
- F-112: API pubblica.
- F-116: accesso dell'assistenza con consenso.
- F-117: database separato per azienda.
- F-149: sensori a registro continuo.
- F-150: avvisi anticipati sulle temperature.

### Bloccate `[!]`, con la domanda di `DOMANDE_CONSULENTE.md`
- **F-093** Pubblicazione su internet con certificato (Q-113, aperta): «Il server di casa/ufficio va esposto via Cloudflare Tunnel o con IP pubblico, port forwarding e DNS dinamico? Dove vanno i backup off-site? C'è un UPS?»
- **F-108** Abbonamenti a pagamento e **F-154** Piano gratuito e prova PRO (Q-202 e Q-203, default in uso): «Canone per sede, per utente o a fasce? Mensile o annuale? È prevista una prova gratuita?» e «Quali limiti distinguono i piani?»
- **F-109** Altre lingue (Q-109): «Solo italiano o anche altre lingue?»
- **F-113** Sensori di temperatura (Q-107): «Vuoi integrare sonde wireless? Con quali dispositivi?»
- **F-114** Firma elettronica avanzata o qualificata (Q-016, aperta): «Su quali atti serve una firma? Basta una firma elettronica semplice o serve una firma avanzata?»
- **F-115** SMS e WhatsApp (Q-108): «Bastano email, push web e notifiche in dashboard?»
- **F-118** Alta disponibilità e livelli di servizio (Q-206): «Quali livelli di servizio vuoi garantire (uptime, tempi di ripristino, orari di supporto)?»
- **F-141** Lettura del DDT da foto (Q-114, aperta) e **F-151** Assistente AI (Q-114 e Q-022, aperte): «Possiamo inviare a un servizio AI esterno le foto dei DDT e i dati aziendali? Con quale fornitore, regione, accordo sul trattamento dei dati e informativa?» e «Quali avvertenze vanno mostrate? Come si descrive correttamente il prodotto?»

### Note di esplorazione del programma di riferimento
Le note sono nel file `docs/ricerche/esplorazione-programma-di-riferimento.md`, sul ramo `docs/esplorazione-programma-riferimento`. Tutte le funzioni mancanti trovate hanno già un numero (F-240…F-248, quasi tutte in PR). Due idee restano da valutare solo se le chiede un utente:
- aggiornare in automatico il prezzo della materia prima dall'ultimo arrivo, dentro F-207;
- avviso «lotto richiamato» sulla pagina pubblica dell'etichetta, cioè F-309 della corsia B, che legge lo stato del lotto.

Domande aperte delle note, da decidere con Robert:
1. **Stabilimento e bollo CE** nell'anagrafica: li aggiunge la corsia A (estensione di F-171) o la corsia B (F-304, servono in etichetta)?
2. **Stato del lotto per la pagina pubblica dell'etichetta (F-309):** nomi degli stati e indirizzo da cui B li legge, decisi insieme.
3. **Etichetta del lotto di materia prima:** il modello di stampa è di B (F-306), i dati e il QR sono di A (F-242, #140). Va confermato il punto di aggancio.
4. **Modello ministeriale di richiamo e art. 19** per F-244 e F-249: risolta con la ricerca di #158, da rileggere sui PDF originali.
5. **Valori normativi** visti nel programma di riferimento: non se ne riusa nessuno; ogni feature li prende dalla sua ricerca.

## c) Cosa deve fare Gabriele

1. **PR #132:** è già chiusa e il suo ramo è cancellato, non serve fare nulla.
2. **Sessioni cloud:** archiviare quelle chiuse: F-204, F-246, F-247 quando ha finito, e l'esplorazione, che ha già consegnato le note.
3. **Domande al consulente** ancora aperte, da decidere:
   - Q-113: come esporre il server e dove tenere i backup;
   - Q-016: tipo di firma;
   - Q-114: uso di un servizio AI esterno;
   - Q-022: testo delle avvertenze.

   Le altre (Q-202, Q-203, Q-109, Q-107, Q-108, Q-206) hanno una risposta provvisoria già in uso: confermarla o cambiarla.
4. **Scelte per il codice via email (F-236), prima di pubblicare:**
   - in ogni azienda l'Amministratore sceglie quali ruoli devono ricevere il codice, per esempio Amministratore e Consulente; oggi nessuno lo riceve;
   - decidere se cancellare dalla coda delle email il messaggio con il codice subito dopo l'invio;
   - avvisare chi usava l'app di autenticazione che ora entra con email e password.
5. **F-249:** il codice è nella #163. Resta da rileggere su EUR-Lex l'art. 19 (la nota del 2016 dice «non siano sufficienti», il testo trovato «siano insufficienti»): se cambia, si aggiornano solo i testi.
6. **F-089:** far rileggere a un legale il testo delle avvertenze prima della pubblicazione.
7. **Con Robert:**
   - rivedere e unire le PR della corsia A in ordine. La catena principale va dalla #129 alla #158. Ci sono anche le catene #105; #106–#107; #108, #117–#120; #135–#136 e #140; #122; #125; #143, #160–#161 (F-106); #159, da chiudere se #160–#161 la sostituiscono;
   - rinumerare le migrazioni del database quando si uniscono: i numeri nelle PR sono provvisori;
   - aggiornare la riga F-324 nel backlog di B;
   - decidere le tre domande aperte delle note di esplorazione (bollo CE, stato del lotto, etichetta della materia prima);
   - sistemare il dato demo dei ravioli, che fa fallire un test tra le 23 e l'una;
   - controllare le piccole modifiche ai file in comune segnalate nelle PR, per esempio la pagina del modello di documento in #156.
8. **Pubblicazione:** decidere quando chiudere F-091 (backup) e F-092 (monitoraggio).

## d) A che punto è il software

Ho contato tutte le feature di `FEATURES.md` e dei due backlog di corsia, con le PR aperte lette dai loro rami. Le annullate contano come chiuse, le feature spostate da un file all'altro contano una volta sola.

| | Fatte / totali | Percentuale |
|---|---|---|
| Su master | 188 / 245 | **77%** |
| Su master + PR aperte | 221 / 245 | **90%** |
| Su master + PR aperte, escluse le 10 bloccate `[!]` | 221 / 235 | **94%** |

- **Percorso 4, programma completo in locale:** 71 / 71, cioè **100%** già su master.
- **Percorso 5, pubblicazione:** 9 / 11, cioè **82%**. Mancano F-091 (backup, in corso) e F-092 (monitoraggio). La pubblicazione su internet (F-093) è bloccata da Q-113.
- Il resto che manca sono soprattutto le funzioni «dopo la pubblicazione» e le bloccate dalle domande qui sopra.

## e) PR #156, #157 e #158

Le ha aperte la sessione Claude della corsia A, cioè questa. Su GitHub risultano a nome dell'account `Roby2708`, perché la sessione usa quel collegamento a GitHub. Nessuna è unita.

- **#156** F-251, editor per il manuale e i modelli: aperta, controlli verdi, pronta per la revisione dopo #155.
- **#157** F-253, procedure e strumenti per l'ispettore: aperta, controlli verdi, pronta per la revisione dopo #156.
- **#158** ricerca F-249 sui richiami, solo documentazione: aperta, controlli verdi. Il modello e la nota del Ministero sono verificati sui PDF originali; l'art. 19 resta da rileggere su EUR-Lex.
- **#163** F-249, avviso di richiamo al consumatore (aperta dopo il riepilogo, su richiesta di Gabriele): controlli verdi, base #158.

Aggiornamento della sera: master è stato unito in #137 e a cascata fino a #158, poi in #122 e #125; tutte verdi. La #159 è chiusa (duplicava la #160), la CI della #136 è stata rilanciata ed è verde, e i test E2E che dipendono dal fuso orario sono registrati come F-257 (#162). Il commento per Robert con l'ordine di merge è sulla #137.
