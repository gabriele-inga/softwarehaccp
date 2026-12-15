# Collaudo intensivo da utente — 14 dicembre 2026

Collaudo della demo completa (`pnpm demo`, master `f72ef2d`, dati ricreati il 14/12/2026 alle 19:49)
fatto come un utente vero, con tutti i ruoli, a 1440, 1280 e 360×740 px. Serve a due cose: l'elenco
dei difetti da correggere e la base per il rifacimento della UX (sezione 5).

## 1. Come è stato fatto

- **Browser:** Chrome di Gabriele, sulla demo in `http://localhost:5173`. Le tre larghezze sono state
  provate dentro una cornice della stessa origine (la finestra era massimizzata a 1536 px).
- **Ruoli provati:** Amministratore (Marco), Responsabile HACCP (Giulia), Dipendente (Ahmed),
  Consulente (Anna Rossi), Auditor (invito `ispettore@esempio.it` accettato creando l'account),
  tablet condiviso con PIN (Ahmed e Giulia), account nuovo con avvio guidato.
- **Giro di tutte le pagine:** 82 pagine senza parametri aperte una per una, raccogliendo errori in
  console, risposte dell'API, tempi e sforamenti orizzontali, con Amministratore (1536, 1280 e
  360 px), Dipendente (360 px) e Auditor (1440 px).
- **Flussi provati a mano**, con campi vuoti, valori sbagliati, doppio clic, «indietro» e ricarica:
  accesso, controlli di oggi, valore fuori limite e non conformità automatica, ricevimento merci
  con lotti, giacenze etichettate, emergenza, non conformità dall'apertura alla chiusura con firma,
  correzione di una registrazione, documenti (caricamento, anteprima, nuova versione), approvazione
  del manuale con firma, ricerca globale, notifiche, export PDF dei registri, dati dell'azienda,
  inviti e permessi, lotti di produzione, dispositivo condiviso, cambio azienda del consulente,
  piano HACCP (lettura), registrazione e avvio guidato.

### Esito in breve

- **Nessun errore in console e nessuna risposta 5xx** in tutti i giri. Nessuna pagina rotta.
- **Permessi rispettati dal server:** chi non può riceve sempre 403 e il messaggio «Non hai il
  permesso per questa operazione». I difetti sui permessi sono solo di interfaccia (moduli mostrati
  a chi non può usarli).
- **Nessuno sforamento orizzontale** nelle 82 pagine a 1280 e a 360 px. L'unico è nella pagina di
  compilazione (M-03).
- **API veloce a macchina scarica:** mediana 16 ms, massimo 53 ms su 174 chiamate; la richiesta più
  pesante è il calendario del mese (220 ms, 108 kB).
- I difetti trovati sono 3 di gravità alta, 12 media e 19 bassa, più le osservazioni di UX.

### Cosa non è stato provato

- Fotocamera (scansione QR, foto del DDT), notifiche push, uso senza rete e coda di sincronizzazione.
- Azioni protette da una conferma del browser (`window.confirm`): revoca di una persona,
  eliminazione di lotti e spedizioni, blocco e richiamo dei lotti. La conferma nativa blocca lo
  strumento di collaudo.
- Recupero della password, verifica in due passaggi con codice via email, invito di Luca (secondo
  Dipendente).
- Modifica dei permessi di una persona, editor dei modelli di registro, etichette e schede
  prodotto, food cost, tracciabilità e richiami: solo apertura delle pagine, senza flussi completi.
- Tema scuro: visto solo sul cruscotto.

## 2. Riepilogo per gravità

| ID | Gravità | Titolo | Corsia |
|---|---|---|---|
| A-01 | Alta | Il programma web è un solo file da 2 MB: nessuna divisione per pagina | comune |
| A-02 | Alta | Doppio clic su «Firma»: due firme registrate | A |
| A-03 | Alta | Avvio guidato: la Regione scelta non viene salvata premendo «Avanti» | comune |
| M-01 | Media | Dopo l'accesso lampeggia la vecchia pagina segnaposto | comune |
| M-02 | Media | Pulizia «non eseguita» registrata come «nei limiti» | comune |
| M-03 | Media | Pagina di compilazione a 360 px: scorrimento orizzontale | comune |
| M-04 | Media | Lotti già scaduti accettati e usabili senza alcun segnale | A |
| M-05 | Media | Cruscotto della demo vuoto: «0 controlli su 0 previsti» | comune |
| M-06 | Media | PDF dei registri: l'esito è scritto «Conforme» | B |
| M-07 | Media | Nel profilo non si può cambiare la password | comune |
| M-08 | Media | Lotto di produzione registrabile senza lotti consumati | A |
| M-09 | Media | La ricerca globale non trova non conformità, punti di controllo e persone | A |
| M-10 | Media | Azienda nuova: cruscotto senza guida e «Tutti configurati» con zero punti | comune |
| M-11 | Media | Messaggi d'errore generici che non dicono cosa correggere | comune |
| M-12 | Media | «Altro»: le voci operative stanno sotto «Il tuo account» | A |
| B-01…B-19 | Bassa | Vedi sezione 3.3 | — |

«Corsia» indica di chi sono i file da toccare secondo `.github/CODEOWNERS`: per la corsia B va
aperta una issue, per i file comuni serve l'accordo di Gabriele.

## 3. Difetti

### 3.1 Gravità alta

#### A-01 — Il programma web è un solo file da 2 MB

- **Ruolo:** tutti.
- **Passi:** aprire l'app la prima volta (o dopo un aggiornamento).
- **Atteso:** il telefono scarica solo il codice delle pagine che servono (per un Dipendente:
  accesso, «Oggi», compilazione).
- **Ottenuto:** nella build di master (job «Build della PWA» della CI, commit `f72ef2d`) il file
  `index-*.js` pesa **1.988 kB, 515 kB compressi**, in un unico blocco. Vite lo segnala
  («Some chunks are larger than 500 kB»). `apps/web/src/router.tsx` importa in modo statico tutte
  le 128 pagine e non ha nessun caricamento differito. Sono separati solo i motori di anteprima
  PDF e Word e il lettore di QR.
- **Effetto:** primo avvio lento su telefono e rete mobile, e ogni rilascio fa riscaricare tutto.
- **File probabile:** `apps/web/src/router.tsx` (pagine caricate con `lazy` per area),
  `apps/web/vite.config.ts`.

#### A-02 — Doppio clic su «Firma»: due firme registrate

- **Ruolo:** Responsabile HACCP (vale per ogni firma: chiusura di una non conformità, approvazione
  di documenti e piano).
- **Passi:** non conformità in verifica › «Chiudi la non conformità» › spunta di conferma e
  password › due clic ravvicinati (100 ms) su «Firma».
- **Atteso:** una sola firma e una sola chiusura.
- **Ottenuto:** due `POST /firme` con risposta 201 (due firme nel registro), una transizione
  riuscita e una seconda respinta con 422. A schermo non compare nessun errore.
- **File probabile:** `apps/web/src/componenti/Firma.tsx` (il pulsante non si blocca al primo
  clic), rotta delle firme in `apps/api/src/firme/` (nessuna protezione dal doppio invio).

#### A-03 — Avvio guidato: la Regione scelta non viene salvata

- **Ruolo:** Amministratore di un'azienda nuova.
- **Passi:** registrarsi, creare l'azienda, al passo 1 scegliere la Regione e premere «Avanti».
- **Atteso:** la Regione resta salvata.
- **Ottenuto:** nessuna chiamata all'API; a fine percorso `profilo-regionale` restituisce
  `regione: null`. Per salvarla serve il pulsante separato «Salva la Regione», che sta sopra
  «Avanti» e passa inosservato. Senza Regione mancano i requisiti regionali sulla formazione.
- **File probabile:** `apps/web/src/pagine/avvio/PaginaAvvio.tsx`.

### 3.2 Gravità media

#### M-01 — Dopo l'accesso lampeggia la vecchia pagina segnaposto

- **Ruolo:** tutti (si vede bene con il Dipendente e sul tablet condiviso).
- **Passi:** accedere, oppure scegliere il nome e il PIN sul tablet.
- **Atteso:** un indicatore di caricamento.
- **Ottenuto:** per 1–3 secondi compare la pagina «Le sezioni si attiveranno man mano che vengono
  realizzate. Intanto puoi completare i dati dell'azienda da "Altro"», poi arriva la pagina giusta.
  È la pagina che il `README.md` indica come segno di una copia vecchia.
- **File probabile:** `apps/web/src/pagine/PaginaInizioAzienda.tsx` (il ramo finale viene mostrato
  mentre contesto e sedi stanno ancora caricando).

#### M-02 — Pulizia «non eseguita» registrata come «nei limiti»

- **Ruolo:** Dipendente.
- **Passi:** «Controlli di oggi» › «Affettatrice» › «Pulizia eseguita: No» › «Conferma».
- **Atteso:** l'esito non deve risultare positivo: o fuori limite, o almeno un esito neutro.
- **Ottenuto:** «Registrazione salvata: nei limiti» con la spunta verde; nei registri la riga è
  «✓ nei limiti».
- **Causa:** i punti di pulizia della demo non hanno il limite «atteso: Sì» e
  `valutaLimiti` considera nei limiti ogni campo senza limite.
- **File probabile:** `demo/dati/haccp.ts` (punti di pulizia), `packages/shared/src/punti.ts`
  (`valutaLimiti`), testo dell'esito in `apps/web/src/pagine/compila/`. Da decidere: limite
  nei dati demo, oppure esito «registrato» quando il punto non ha limiti.

#### M-03 — Pagina di compilazione a 360 px: scorrimento orizzontale

- **Ruolo:** Dipendente, da telefono.
- **Passi:** aprire la compilazione di un punto con valori di esempio (Frigo carni, Ricevimento
  merci).
- **Atteso:** nessuno scorrimento orizzontale.
- **Ottenuto:** l'etichetta «Valori di ESEMPIO – da definire dal consulente HACCP» non va a capo:
  la pagina diventa larga 434 px su 360 e scorre di lato.
- **File probabile:** `apps/web/src/pagine/compila/ModuloCompilazione.tsx`,
  `apps/web/src/pagine/punti/StatoPunto.tsx`.

#### M-04 — Lotti già scaduti accettati e usabili senza alcun segnale

- **Ruolo:** Dipendente, Amministratore.
- **Passi:** ricevimento merci con «Scadenza del prodotto» 01/01/2020 › lotto con scadenza
  01/01/2020.
- **Atteso:** un avviso alla registrazione e il lotto segnato come scaduto negli elenchi.
- **Ottenuto:** «Registrazione salvata: nei limiti». In «Lotti in giacenza» il lotto compare come
  «scade il 01/01/2020 · 5 kg», senza evidenza, conta nella giacenza e nella scorta minima ed è
  proposto tra i lotti consumabili in «Lotti di produzione».
- **File probabile:** `apps/web/src/pagine/lotti/LottiRicevimento.tsx`, `PaginaLotti.tsx`,
  `PaginaLottiProduzione.tsx`.

#### M-05 — Cruscotto della demo vuoto

- **Ruolo:** Amministratore, Responsabile HACCP, Consulente, Auditor.
- **Passi:** aprire il cruscotto subito dopo `pnpm demo`; provare «Oggi», «7 giorni», «30 giorni».
- **Atteso:** l'indice di completamento del mese di registrazioni demo, come promette il `README.md`.
- **Ottenuto:** «Nessun controllo previsto nel periodo — 0 controlli eseguiti su 0 previsti» e
  grafico dell'indice vuoto. I controlli previsti si contano dalla creazione dei punti, che nella
  demo è il momento dell'avvio. Il periodo scelto non sta nell'indirizzo: ricaricando si perde.
- **File probabile:** `demo/dati/haccp.ts` (punti creati con data nel passato), calcolo in
  `apps/api/src/dashboard/`.

#### M-06 — PDF dei registri: l'esito è scritto «Conforme»

- **Ruolo:** chi esporta (Amministratore, Responsabile HACCP, Consulente, Auditor).
- **Passi:** «Le mie esportazioni» › «Registri dei controlli (PDF)» › aprire il PDF.
- **Atteso:** la stessa dicitura dell'app, «Nei limiti» / «Fuori limite».
- **Ottenuto:** colonna «Esito» con «Conforme». Le regole del progetto vietano «conforme».
- **File probabile:** `packages/pdf-templates/src/registri.ts` riga 49 (corsia B: issue).

#### M-07 — Nel profilo non si può cambiare la password

- **Ruolo:** tutti.
- **Passi:** «Altro» › «Profilo e sicurezza».
- **Atteso:** cambio della password da dentro l'app.
- **Ottenuto:** la pagina mostra nome ed email in sola lettura e, sotto «I miei accessi», dice «Se
  ne vedi uno che non riconosci, cambia la password», ma non c'è modo di farlo. Resta solo
  «Password dimenticata?» dalla pagina di accesso. Non si può modificare nemmeno il nome.
- **File probabile:** `apps/web/src/pagine/PaginaProfilo.tsx`, `apps/api/src/auth/rotte.ts`.

#### M-08 — Lotto di produzione registrabile senza lotti consumati

- **Ruolo:** Amministratore (vale per chi registra la produzione).
- **Passi:** «Lotti di produzione» › prodotto «Pizza margherita», quantità 10, codice a mano ›
  lasciare vuoti i lotti degli ingredienti (scrivendo anche una quantità senza scegliere il lotto)
  › «Registra il lotto».
- **Atteso:** un avviso che la tracciabilità a monte resta vuota, e un errore sulla quantità senza
  lotto.
- **Ottenuto:** «Lotto registrato: PIZ-COLL-01», senza alcun lotto consumato; la quantità scritta
  viene ignorata in silenzio.
- **File probabile:** `apps/web/src/pagine/lotti/PaginaLottiProduzione.tsx`,
  `apps/api/src/lotti/`. Da valutare con Gabriele se è voluto.

#### M-09 — La ricerca globale non trova non conformità, punti di controllo e persone

- **Ruolo:** tutti.
- **Passi:** Ctrl+K e cercare «NC-2026-0010», «guarnizione», «frigo», «ahmed».
- **Atteso:** la non conformità, i punti «Frigo carni» e «Frigo latticini», l'addetto.
- **Ottenuto:** «Nessun risultato» per i primi due e per «ahmed»; «frigo» trova solo un documento.
  La ricerca copre pagine, lotti, preparazioni, fornitori e documenti.
- **File probabile:** `apps/web/src/componenti/RicercaGlobale.tsx`, rotta `ricerca` dell'API.

#### M-10 — Azienda nuova: cruscotto senza guida

- **Ruolo:** Amministratore di un'azienda appena creata.
- **Passi:** finire l'avvio guidato.
- **Atteso:** il passo successivo in evidenza (creare i punti di controllo).
- **Ottenuto:** «Nessun controllo previsto nel periodo» a caratteri grandi e «Configurazione dei
  punti: ✓ Tutti configurati» con zero punti.
- **File probabile:** `apps/web/src/pagine/PaginaDashboard.tsx`.

#### M-11 — Messaggi d'errore generici

Stesso difetto in più punti: il server rifiuta, l'app mostra una frase che non dice cosa correggere.

| Dove | Passi | Messaggio |
|---|---|---|
| Persone › invito | email vuota o non valida | «Alcuni dati non sono validi: controlla i campi evidenziati», ma nessun campo è evidenziato |
| Persone › invito Auditor | senza «Accesso valido fino al» | come sopra |
| Persone › invito Auditor | data nel passato | «L'operazione non è consentita nello stato attuale» |
| Dispositivo condiviso | codice di abbinamento sbagliato | «L'operazione non è consentita nello stato attuale» |
| Nuovo documento | file di tipo non ammesso | «Alcuni dati non sono validi…», campo del file non evidenziato |

- **File probabile:** `apps/web/src/api/errori.ts` (`mappaErrore`), `apps/web/src/i18n/it/comune.ts`
  riga 124, più le singole pagine (`persone/PaginaPersone.tsx`, `dispositivi/PaginaDispositivo.tsx`,
  `documenti/PaginaNuovoDocumento.tsx`).

#### M-12 — «Altro»: le voci operative stanno sotto «Il tuo account»

- **Ruolo:** tutti.
- **Passi:** aprire «Altro».
- **Ottenuto:** sotto il titolo «Il tuo account» ci sono 20 voci operative (Lotti in giacenza,
  Archivio DDT, Preparazioni, Lotti di produzione, Spedizioni, Richiami, Food cost, Statistiche,
  Etichette interne, Giacenze, Moduli da stampare, Audit interni, Calendario, Tracciabilità,
  Registro delle attività, Esportazioni…) prima di «Profilo e sicurezza». «Impostazioni
  dell'azienda» ha 37 voci in fila che mescolano impostazioni e moduli di lavoro (Piano HACCP,
  Formazione, Analisi).
- **File probabile:** `apps/web/src/pagine/PaginaAltro.tsx` (da riga 453). Si risolve con la nuova
  navigazione (sezione 5).

### 3.3 Gravità bassa

| ID | Ruolo | Passi e risultato | File probabile |
|---|---|---|---|
| B-01 | Dipendente | Un controllo «più tardi 23:00–01:00» si compila subito: viene salvato, resta in «Da fare» e compare anche in «Fatti oggi». Nessun avviso che è fuori finestra | `pagine/compila/`, `PaginaOggi.tsx` |
| B-02 | Dipendente | Commento su una non conformità: due clic nello stesso istante creano due commenti uguali (con 120 ms tra i clic ne parte uno) | `pagine/nc/PaginaDettaglioNc.tsx` |
| B-03 | Responsabile | Anteprima di un PDF aperta: «indietro» del browser cambia pagina invece di chiudere l'anteprima | `componenti/anteprima/AnteprimaFile.tsx` |
| B-04 | Responsabile | Dopo aver creato un documento, «indietro» riporta al modulo vuoto «Nuovo documento» | `pagine/documenti/PaginaNuovoDocumento.tsx` |
| B-05 | Amministratore | Abbinando un tablet in un browser con una sessione aperta, il primo caricamento usa i permessi di prima (richiesta al cruscotto respinta con 403) | `pagine/dispositivi/PaginaDispositivo.tsx` |
| B-06 | Consulente | Pagina del piano HACCP: errore React «two children with the same key» in console | `pagine/piano/` |
| B-07 | Dipendente (corsia B) | Giacenze etichettate: «Consumato» ed «Eliminato» agiscono subito, senza conferma né annulla | `pagine/giacenze/` |
| B-08 | tutti | Date con anno a due cifre («14/12/26, 20:31») in giacenze, esportazioni e «I miei accessi»; altrove a quattro | formattazione condivisa |
| B-09 | Responsabile | Dettaglio registrazione: la versione in vigore è in fondo, dopo quelle sostituite | `pagine/registri/` |
| B-10 | Responsabile | Dettaglio non conformità: «✓ Modifiche salvate.» resta visibile dopo le azioni successive; titolo «Verifica di efficacia» ripetuto due volte; «Scadenza dell'azione» nel passato accettata | `pagine/nc/PaginaDettaglioNc.tsx` |
| B-11 | Responsabile | Correzione di una registrazione fuori limite: compare «Verrà aperta una non conformità» anche se esiste già | `pagine/compila/ModuloCompilazione.tsx` |
| B-12 | Dipendente | Ricevimento merci: «Prodotto» e «Lotto» sono caselle a più righe; il modulo «Lotti ricevuti con questa consegna» non riprende lotto e scadenza appena scritti | `packages/shared/src/registri.ts`, `pagine/lotti/LottiRicevimento.tsx` |
| B-13 | Amministratore | «Crea e mostra il codice» (dispositivi) e «Aggiungi la sede» (avvio guidato) con il nome vuoto: non succede nulla e non compare nessun messaggio | `pagine/dispositivi/PaginaDispositivi.tsx`, `pagine/avvio/PaginaAvvio.tsx` |
| B-14 | Dipendente, Auditor | Aprendo l'indirizzo a mano si vedono moduli che poi danno 403: `/avvio`, `/documenti/nuovo`, `/documenti/scrivi`, `/nc/nuova` (Auditor), `/emergenze/tipi`, `/impostazioni/notifiche`, `/organigramma` | pagine indicate |
| B-15 | Auditor | Dopo aver accettato l'invito arrivato per email, l'app chiede ancora di confermare l'indirizzo; l'avviso giallo è più largo della colonna del contenuto | `componenti/AvvisoEmailNonConfermata.tsx` |
| B-16 | — | La registrazione dice «Esiste già un account con questa email»: rivela chi è registrato. Da valutare | `apps/api/src/auth/rotte.ts` |
| B-17 | tutti | Dieci azioni usano la conferma nativa del browser (`window.confirm`), le altre una conferma in pagina | `cultura`, `dati-legali`, `dispositivi`, `lotti`, `persone`, `spedizioni`, `PaginaSincronizzazione.tsx` |
| B-18 | Amministratore | Fine dell'avvio guidato: 46 chiamate una dopo l'altra (una per registro e procedura), circa 2 secondi; se una fallisce resta uno stato a metà | `pagine/avvio/PaginaAvvio.tsx` |
| B-19 | Amministratore | Registri a 1440 px: i valori lunghi sono tagliati a metà parola sotto la colonna «Esito» | `pagine/registri/` |

## 4. Prestazioni

| Misura | Valore |
|---|---|
| File principale dell'app (build di master) | 1.988 kB, 515 kB compressi, un solo blocco |
| Foglio di stile | 43,8 kB, 9,3 kB compressi |
| File tenuti in copia dal service worker | 23, per 2,4 MB |
| API a macchina scarica (174 chiamate a `/contesto`) | mediana 16 ms, 95° percentile 34 ms, massimo 53 ms |
| Richieste più pesanti | calendario del mese 220 ms e 108 kB; manuale di autocontrollo 130 ms; ispezione 110 ms |
| Cambio pagina dentro l'app (sviluppo) | 170–800 ms |
| Export PDF dei registri (15 pagine) | pronto in meno di 8 secondi |

- **Da fare:** dividere il file principale per aree (A-01).
- **Da tenere d'occhio:** durante due giri automatici tutte le chiamate all'API sono rimaste ferme
  per 20–25 secondi. Non si è ripetuto misurando a macchina scarica, e le singole richieste sono
  veloci. Il PC aveva 3 GB liberi su 16 con la compressione della memoria attiva: la causa più
  probabile è la macchina, ma non è dimostrato.
- **Non è un difetto:** in sviluppo ogni richiesta parte due volte (modalità `StrictMode` di
  React, la prima viene annullata). In produzione non succede.
- **Caricamenti senza indicatore:** elenco delle non conformità e dettaglio mostrano la pagina
  vuota finché i dati non arrivano, senza «Caricamento…» (visto al primo caricamento, 1–4 secondi
  in sviluppo).

## 5. Osservazioni di UX (base per la fase 2)

**Navigazione**

- Su desktop la barra laterale ha 4 voci più «Altro»; tutto il resto (circa 60 pagine) è un elenco
  di sole scritte dentro «Altro», senza icone né gruppi sensati (M-12).
- Fuori da un'azienda (`/clienti`, `/profilo`) non c'è nessun menu, né il nome dell'utente, né un
  modo per tornare indietro: resta solo il nome dell'app.
- L'utente non compare da nessuna parte: per sapere chi è connesso o per uscire bisogna aprire
  «Altro» e scorrere fino in fondo.
- Le funzioni personali (tema, notifiche, accessi, dati personali) sono in «Profilo e sicurezza»,
  raggiungibile solo dal fondo di «Altro».

**Impostazione delle pagine su desktop**

- Quasi tutte le pagine sono una colonna unica larga 470–900 px al centro di uno schermo da 1440:
  cruscotto, non conformità, documenti, persone, dettagli. Solo «Registri» usa una tabella larga.
- Le pagine di dettaglio impilano le schede (non conformità: stato, verifica, commenti, dettagli,
  storico) invece di affiancare contenuto e riepilogo.
- Il piano HACCP è una sola pagina lunghissima (proposte, versioni, riesame, nove sezioni,
  prodotti, fasi, pericoli, punti critici) senza indice.
- «Persone» è una fila di schede con tre pulsanti di testo ciascuna: su desktop serve una tabella
  con le azioni.
- Molte pagine aprono con un paragrafo lungo di spiegazione prima del contenuto.

**Cruscotto**

- Il primo riquadro è una frase a caratteri grandi; gli indicatori sono etichette colorate piccole;
  non ci sono azioni rapide («Registra un controllo», «Nuova non conformità», «Carica un
  documento») né un elenco di scadenze con data.

**Documenti**

- In alto cinque pulsanti uguali (Manuale HACCP, Modelli, Moduli, Scrivi, Nuovo), poi i filtri,
  poi «In scadenza o scaduti» che mescola documenti, attestati, manutenzioni e riesami, poi un
  elenco unico di tutti i tipi.

**Telefono**

- Barra in alto a 360 px: il selettore dell'azienda si riduce a «T.» e la sede a «Via R…».
- Barra in basso: «Non con…» e «Docume…» tagliati.
- «Altro» è un elenco di circa 60 righe senza icone.
- Tablet condiviso: «Chi sei?» elenca i nomi in righe piccole e il PIN è una casella di testo,
  senza il tastierino grande usato per le temperature.
- Emergenza: i contatti utili non sono numeri da toccare per chiamare.

## 6. Dati creati nella demo durante il collaudo

Chi usa la stessa demo li trova. `pnpm demo:reset` li cancella.

- Registrazioni di Ahmed delle 20:25–20:31 (Affettatrice «No», Frigo carni 9 °C poi corretta a
  3 °C, Ricevimento merci con scadenza 01/01/2020).
- Non conformità NC-2026-0010 (chiusa con firma, con due firme per A-02), NC-2026-0011 (titolo di
  prova con HTML), NC-2026-0012 (emergenza «Guasto del freddo»).
- Lotto ricevuto `L-COLL-01` (scadenza 01/01/2020) e lotto di produzione `PIZ-COLL-01`.
- Giacenza «Brodo vegetale» segnata come eliminata.
- Documento «Contratto analisi acqua (collaudo)» con due versioni; versione 2 del manuale HACCP
  approvata.
- Invito a `luca@esempio.it` rinnovato (il collegamento nuovo è nel terminale della demo).
- Account «Ilaria Ispettrice» (`ispettore@esempio.it`, Auditor) e «Carla Collaudo»
  (`carla.collaudo@esempio.it`) con l'azienda «Pasticceria Collaudo S.n.c.»; entrambi con la
  password della demo.
- Dispositivo «Tablet collaudo», revocato.
- Un'esportazione PDF dei registri; tutte le notifiche di Giulia segnate come lette.

## 7. Stato delle correzioni

| ID | Stato | Dove | Data |
|---|---|---|---|
| A-03 | Corretto: «Avanti» salva la Regione scelta; errore ⇒ si resta sul passo | `apps/web/src/pagine/avvio/PaginaAvvio.tsx` | 2026-12-15 |
| M-03 | Corretto: l'etichetta dei valori di esempio va a capo (testo invariato) | `apps/web/src/pagine/compila/ModuloCompilazione.tsx`, `apps/web/src/pagine/punti/StatoPunto.tsx` | 2026-12-15 |
| M-11 | Corretto: controlli prima dell'invio con messaggio sul campo, errori per campo dell'api accanto al campo, messaggi specifici per codice di abbinamento, fine accesso e tipo di file | `apps/web/src/api/errori.ts`, `pagine/persone/`, `pagine/dispositivi/PaginaDispositivo.tsx`, `pagine/documenti/` | 2026-12-15 |
| Barra in alto a 1024 px | Corretto: il pulsante del profilo resta nella finestra da 768 a 1440 px | `apps/web/src/componenti/RicercaGlobale.tsx`, `apps/web/src/componenti/MenuProfilo.tsx` | 2026-12-15 |
| M-02 | Corretto: nei dati demo le pulizie hanno il limite di esempio «atteso: Sì» («No» è fuori limite); un punto senza limiti mostra l'esito neutro «l'esito non è valutato» dopo il salvataggio (l'esito salvato resta `conforme`: lo storico dei registri mostra ancora «nei limiti» per quei punti) | `demo/dati/haccp.ts`, `apps/web/src/pagine/compila/PaginaCompila.tsx` | 2026-12-15 |
| M-04 | Corretto: avviso prima della conferma se la scadenza è passata (ricevimento e righe dei lotti), etichetta «Scaduto»/«TMC superato» e lotti scaduti in fondo, esclusi dalla giacenza della scorta minima e dai lotti consumabili (api e pagina) | `packages/shared/src/lotti.ts`, `apps/api/src/lotti/scorte.ts`, `apps/api/src/lotti/produzione.ts`, `packages/db/src/lotti-produzione.ts`, `apps/web/src/pagine/lotti/`, `apps/web/src/pagine/compila/ModuloCompilazione.tsx` | 2026-12-15 |
| M-08 | Corretto (senza blocco): quantità senza lotto ⇒ errore sul campo; nessun lotto consumato ⇒ avviso sulla tracciabilità a monte e casella di conferma esplicita | `apps/web/src/pagine/lotti/PaginaLottiProduzione.tsx` | 2026-12-15 |
| M-09 | Corretto: la ricerca trova non conformità (codice e titolo), punti di controllo (con la sede) e persone (solo con il permesso sulle persone), per sede e azienda | `apps/api/src/ricerca/fonti.ts`, `packages/db/src/ricerca.ts`, `packages/shared/src/ricerca.ts`, `apps/web/src/componenti/RicercaGlobale.tsx` | 2026-12-15 |
