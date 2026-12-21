# Modello delle minacce — CRM interno (2026-12-20)

Riguarda il CRM interno di veloCCP: il pannello, separato dal programma, in cui gli operatori della piattaforma seguono le aziende clienti, vedono quanto usano il programma e ne gestiscono stato e piano. È la «console separata» di `docs/08-ruoli-permessi.md` (regola 8). Progetto in `docs/12-crm.md`.

Questo documento elenca che cosa si protegge, da chi, e i **requisiti di sicurezza numerati** (`S-01`…). Ogni requisito ha una **prova automatica** che lo dimostra: il CRM è finito solo quando tutte le prove sono verdi. Livelli 1 (modello) e 3 (prove automatiche) del §12 bis del piano, più un attacco manuale in locale prima della consegna. Non sostituisce un penetration test professionale.

Il repository è pubblico: chi attacca legge tutto il codice. Nessuna difesa qui sotto dipende da qualcosa di nascosto, tranne password, chiavi e indirizzi, che stanno solo nei file d'ambiente del server.

Nomi usati nel testo (quelli definitivi sono in `docs/12-crm.md`): `crm_app` è il ruolo del database con cui gira il servizio; `crm_lettore` e `crm_scrittore` sono i ruoli senza accesso che possiedono le funzioni di lettura e di scrittura; `crm_ops` è il ruolo dei comandi sul server.

## Beni da proteggere

- **L'accesso stesso.** Nel CRM entrano solo gli operatori della piattaforma. Chi entra vede tutte le aziende e può sospenderle.
- **Stato e piano delle aziende.** Una sospensione o una disdetta sbagliata ferma il lavoro di un cliente.
- **Dati dei clienti.** Il CRM vede solo il livello 1 (anagrafica, conteggi di utilizzo, referente). I contenuti dei registri, i documenti, i valori `prima`/`dopo`/`motivo` dell'audit e i dati dei singoli dipendenti non devono arrivarci mai, nemmeno per errore.
- **Dati commerciali nostri.** Note, promemoria, etichette, referenti: dati personali di cui il fornitore è titolare.
- **Credenziali degli operatori.** Password, segreti TOTP, codici di recupero, sessioni, collegamenti di attivazione.
- **Il registro del CRM.** Deve restare completo e non modificabile: è la prova di chi ha fatto che cosa.
- **Il programma principale.** Il CRM non deve diventare una strada per entrare nei dati delle aziende, né il programma una strada per entrare nel CRM.

## Attori

| Chi attacca | Che cosa prova |
|---|---|
| Sconosciuto da internet | Indovinare password, scoprire quali account esistono, cercare rotte senza protezione, sfruttare errori e messaggi troppo ricchi |
| Cliente con un account nel programma | Usare la sessione dell'app nel CRM; scrivere testo ostile nei propri dati (ragione sociale, referente) per colpire chi li apre nel CRM o nel CSV |
| Chi ha rubato la password di un operatore | Entrare senza il secondo fattore; riusare un codice appena visto; usare un codice di recupero già speso |
| Chi ha rubato una sessione | Usarla a lungo, da un altro dispositivo, dopo l'uscita |
| Sito ostile aperto nel browser di un operatore | Richieste da un'altra origine, pagine in cornice, indirizzi che puntano alla macchina locale |
| Programma principale compromesso | Leggere lo schema `crm` con il ruolo `app_user`; fingersi «sistema» con l'utente `0000…`; leggere i file d'ambiente del CRM |
| CRM compromesso | Leggere dal database più del livello 1; scrivere nelle tabelle delle aziende; creare un operatore |
| Chi ha una copia del database o di un backup | Ricavare password, codici, sessioni o segreti TOTP |
| Chi ha accesso al server | Lanciare i comandi di gestione senza lasciare traccia |
| Errore nostro | Segreti, email, indirizzi o nomi veri finiti nel repository pubblico; una modalità di prova rimasta attiva in produzione |

## Superfici

| Superficie | Minacce (STRIDE) | Difese | Requisiti |
|---|---|---|---|
| Pagina e rotte di accesso, attivazione | Spoofing, enumerazione, forza bruta, fissazione della sessione | Due fattori sempre, limiti e blocco, risposte uguali, nuovo identificativo a ogni accesso | S-01…S-12, S-20…S-22 |
| Cookie e sessioni | Furto e riuso, sessione dell'app usata nel CRM | Sessioni sul server, solo hash nel database, cookie `__Host-`, scadenze, uscita ovunque | S-13…S-19 |
| Tutte le altre rotte | Elevation (rotta dimenticata), CSRF, richieste da altre origini | Controllo di sessione prima di tutto, origine e intestazione obbligatorie, nessun CORS | S-23…S-28 |
| Risposte e pagine | XSS, cornici, risorse esterne, dettagli negli errori | CSP rigida, intestazioni, errori generici, log senza segreti | S-29…S-32 |
| Testi in ingresso (note, ricerca, filtri, dati scritti dai clienti) | Injection SQL, HTML e script, formule nel CSV, testi enormi | Validazione, query con parametri, testo mai interpretato, celle CSV protette | S-33…S-37 |
| Database | Information disclosure e Tampering nei due sensi, abuso delle funzioni `SECURITY DEFINER` | Ruoli separati, permessi per colonna, `search_path` fisso, nessun permesso basato sul contesto di sessione | S-38…S-49 |
| Cambio di stato e piano | Tampering, Repudiation | Una sola funzione stretta, valori da elenco, conferma, doppio registro | S-50…S-55 |
| Registro del CRM | Repudiation, Tampering, fuga di segreti | Solo aggiunte, catena di hash, verifica periodica, niente segreti | S-56…S-60 |
| Comandi sul server | Creazione di account, azzeramenti non tracciati | Ruolo a parte, sempre registrati, niente segreti sulla riga di comando | S-02, S-61, S-62 |
| Rete e server | Esposizione su internet, lettura dei file d'ambiente, backup | Solo indirizzo locale, utente di sistema dedicato, backup cifrato | S-63…S-69 |
| Repository, demo, dipendenze | Segreti pubblicati, modalità di prova in produzione, pacchetti vulnerabili | Scansione automatica, nessun interruttore che spegne le difese, revisione delle dipendenze | S-70…S-74 |

## Requisiti e prove

Colonna «Piano»: il punto della sezione 3 del piano del CRM («Sicurezza: requisiti che non si discutono») che il requisito copre; «+» indica una difesa aggiunta da questo modello.

Dove stanno le prove:

- `apps/crm/src/server/**/*.sicurezza.test.ts`: prove del servizio (Vitest, database vero ricreato da zero).
- blocchi della corsia B di `packages/db/src/isolamento.test.ts` (catalogo: ruoli, permessi, funzioni) e `packages/db/src/rls.test.ts` (comportamento con connessioni vere dei ruoli).
- `e2e/crm/sicurezza/`: prove nel browser (Playwright).
- `infra/vps/prova.sh`: prova di installazione sulla macchina usa e getta della CI.

Regola comune: le prove **elencano da sole** rotte, tabelle e funzioni (dal servizio avviato e dal catalogo del database). Una rotta, una tabella o una funzione nuova è coperta senza toccare la prova; un'eccezione va aggiunta a un elenco fisso, con il motivo.

### A. Account e accesso

| ID | Requisito | Piano | Prova |
|---|---|---|---|
| S-01 | Nessuna rotta crea operatori. Non esistono iscrizione né recupero della password via web. Le sole rotte raggiungibili senza sessione sono: i due passi dell'accesso, l'attivazione, il controllo di salute e i file statici della pagina. | 1, 8 | `rotte.sicurezza.test.ts`: l'elenco automatico delle rotte pubbliche è uguale all'elenco fisso `ROTTE_PUBBLICHE`; una rotta pubblica in più fa fallire la prova. |
| S-02 | Gli operatori si creano solo con un comando sul server. `crm_app` non ha `INSERT` né `DELETE` sulla tabella degli operatori; il comando usa il ruolo `crm_ops`, con credenziali in un file che l'utente del servizio non può leggere. | 1, 5 | `rls.test.ts` (B): con una connessione `crm_app`, `INSERT` e `DELETE` sugli operatori falliscono per permesso negato. `prova.sh`: l'utente del servizio non legge il file d'ambiente dei comandi. |
| S-03 | Gli operatori non sono utenti del programma: stanno in una tabella dello schema `crm`, senza chiavi esterne verso `utente`, `membership` o `sessione`, e l'elenco dei ruoli del programma non cambia. | 3 | `isolamento.test.ts` (B): nel catalogo nessuna chiave esterna parte dallo schema `crm` verso quelle tabelle; il vincolo dei ruoli di `membership` è invariato. |
| S-04 | Attivazione dell'account: collegamento con un codice casuale di almeno 256 bit, di cui nel database c'è solo lo SHA-256; vale al massimo 24 ore e una volta sola (consumo atomico); un collegamento nuovo annulla i precedenti. Il codice viaggia nel frammento dell'indirizzo e nel corpo della richiesta, mai nel percorso né nei log. L'account diventa attivo solo dopo aver scelto la password **e** confermato un codice TOTP valido. | 1, 2 | `accesso.sicurezza.test.ts`: collegamento scaduto, già usato, sostituito o inventato ⇒ stessa risposta di rifiuto; due richieste insieme ⇒ una sola riesce; senza la conferma TOTP l'accesso resta chiuso; il codice non compare nei log né nel database in chiaro. |
| S-05 | Password di almeno 15 caratteri e al massimo 128; rifiutate quelle della lista locale di password compromesse e quelle che contengono l'email. Hash argon2id con `@node-rs/argon2` e parametri scritti nel codice, non inferiori al minimo OWASP (19 MiB, 2 passaggi). | 2 | `accesso.sicurezza.test.ts`: 14 caratteri e password nota rifiutate; il valore salvato inizia con `$argon2id$` e dichiara parametri non inferiori ai minimi; la password non compare in nessuna tabella. |
| S-06 | Due fattori sempre. Nessuna sessione nasce senza un codice TOTP valido (RFC 6238, 30 secondi, 6 cifre, tolleranza di un intervallo) o un codice di recupero. Non esistono «ricorda questo dispositivo» né impostazioni che spengono il secondo fattore. | 2 | `accesso.sicurezza.test.ts`: password giusta senza codice, con codice sbagliato o con codice di un intervallo lontano ⇒ nessun cookie di sessione e 401 su tutte le rotte protette. `config.sicurezza.test.ts`: nessuna variabile d'ambiente riconosciuta disattiva il secondo fattore. |
| S-07 | Un codice TOTP vale una volta sola: il servizio ricorda l'ultimo intervallo accettato per operatore e rifiuta lo stesso intervallo e i precedenti, in modo atomico. | + | `accesso.sicurezza.test.ts`: lo stesso codice presentato due volte, anche in due richieste contemporanee, apre una sola sessione. |
| S-08 | Il segreto TOTP è casuale (almeno 160 bit), salvato cifrato (AES-256-GCM di `node:crypto`) con una chiave che sta solo nel file d'ambiente del CRM. Si mostra una sola volta, durante l'attivazione; dopo non esce più da nessuna rotta. | 2, + | `accesso.sicurezza.test.ts`: il segreto in chiaro non è in nessuna colonna; dopo l'attivazione nessuna risposta lo contiene. |
| S-09 | Codici di recupero: dieci, casuali (almeno 80 bit ciascuno), salvati solo come hash, monouso con consumo atomico. Rigenerarli annulla i vecchi. L'uso di un codice di recupero manda un avviso a tutti gli operatori. | 2 | `accesso.sicurezza.test.ts`: un codice entra una volta sola, anche con due richieste insieme; i vecchi codici non valgono dopo la rigenerazione; nel database non ci sono codici in chiaro. |
| S-10 | Tra la password e il codice non c'è una sessione: c'è solo una «sfida» con un cookie diverso, valida 5 minuti e per 5 codici sbagliati al massimo. Con la sola sfida ogni rotta protetta risponde 401. | 2, 6, 8 | `accesso.sicurezza.test.ts` e `rotte.sicurezza.test.ts`: tutte le rotte protette, elencate in automatico, rispondono 401 con il solo cookie della sfida; sfida scaduta o esaurita ⇒ si riparte dalla password. |
| S-11 | Cambiare la password, il secondo fattore o i codici di recupero richiede la password attuale e un codice TOTP valido, chiude tutte le altre sessioni dell'operatore e manda un avviso a tutti gli operatori. | 6, + | `sessioni.sicurezza.test.ts`: senza password o senza codice ⇒ rifiuto; dopo il cambio le altre sessioni rispondono 401. |
| S-12 | Chi prova un'email non scopre se l'account esiste: stessa risposta (stato, corpo, intestazioni, cookie) e tempi simili per email esistente, inesistente, non ancora attivata o bloccata. Per le email inesistenti il servizio verifica comunque un hash finto. | 7 | `accesso.sicurezza.test.ts`: confronto delle risposte campo per campo; la verifica argon2 viene eseguita in tutti i casi; la differenza tra le mediane dei tempi resta sotto una soglia larga. |

### B. Sessioni

| ID | Requisito | Piano | Prova |
|---|---|---|---|
| S-13 | Le sessioni stanno sul server. L'identificativo è casuale (almeno 256 bit); nel database c'è solo il suo SHA-256; il cookie non contiene altro. | 6 | `sessioni.sicurezza.test.ts`: il valore del cookie non compare in nessuna tabella; con il solo contenuto del database non si ricostruisce un cookie valido. |
| S-14 | Cookie di sessione con prefisso `__Host-`, `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, senza `Domain`, con un nome diverso da quelli dell'app. Lo stesso vale per il cookie della sfida. | 6, 3 | `sessioni.sicurezza.test.ts`: lettura di ogni `Set-Cookie` emesso dal servizio. |
| S-15 | A ogni accesso nasce un identificativo nuovo. Un identificativo scelto o ottenuto prima dell'accesso non diventa mai una sessione valida (fissazione). | 6, + | `sessioni.sicurezza.test.ts`: un cookie inventato o di una sessione precedente presentato all'accesso viene ignorato e sostituito; due accessi danno due identificativi diversi. |
| S-16 | Scadenze controllate dal server: 30 minuti senza attività e 12 ore dall'accesso, non prolungabili. Le richieste che la pagina fa da sola (controllo della sessione) non contano come attività. | 6 | `sessioni.sicurezza.test.ts` con orologio comandato: 401 dopo 30 minuti fermi, anche se nel frattempo arriva il controllo automatico della sessione; 401 dopo 12 ore anche con attività continua. |
| S-17 | L'uscita elimina la sessione sul server. «Esci da tutti i dispositivi» e il comando sul server chiudono tutte le sessioni dell'operatore. Una sessione chiusa smette di valere alla richiesta successiva: nessuna copia in memoria. | 6 | `sessioni.sicurezza.test.ts`: dopo l'uscita il vecchio cookie dà 401; dopo «esci da tutti» anche le altre sessioni. `comandi.sicurezza.test.ts`: lo stesso con il comando. |
| S-18 | Le due identità non si mescolano: il cookie di sessione dell'app nel CRM dà 401, e il cookie del CRM nell'api del programma dà 401. Il CRM ha un suo segreto, con un nome di variabile suo. | 3 | `sessioni.sicurezza.test.ts`: una sessione vera dell'app, creata nella prova, è respinta dal CRM e viceversa. `e2e/crm/sicurezza/sessione-app.spec.ts`: lo stesso nel browser. |
| S-19 | La sessione è legata al programma di navigazione con cui è nata: se lo `User-Agent` cambia, la sessione si chiude e l'evento va nel registro. L'operatore vede le proprie sessioni attive e può chiuderle una per una. | 6, + | `sessioni.sicurezza.test.ts`: stesso cookie con `User-Agent` diverso ⇒ 401 e sessione eliminata. |

### C. Tentativi e avvisi

| ID | Requisito | Piano | Prova |
|---|---|---|---|
| S-20 | Limiti per indirizzo su accesso, codice e attivazione, con risposta 429 e `Retry-After`. L'indirizzo è quello della connessione: le intestazioni inoltrate valgono solo se un proxy fidato è configurato. La soglia per indirizzo si può solo stringere: in produzione un valore più largo di quello predefinito ferma l'avvio. Il blocco per account (S-21) non è regolabile. | 7 | `limiti.sicurezza.test.ts`: oltre la soglia 429; un altro indirizzo non è toccato; un `X-Forwarded-For` inventato non aggira il limite. `config.sicurezza.test.ts`: in produzione una soglia più larga di quella predefinita è rifiutata. |
| S-21 | Dopo 5 errori (password o codice, sommati) l'account è bloccato per 15 minuti, anche se gli errori arrivano da indirizzi diversi o tutti insieme: i tentativi sullo stesso account vanno in fila e il blocco si rilegge prima di ognuno. Durante il blocco anche le credenziali giuste sono respinte. Il blocco sta nel database: un riavvio non lo azzera. Vale allo stesso modo, con la stessa risposta, per le email che non esistono. | 7 | `limiti.sicurezza.test.ts`: quinto errore ⇒ blocco; credenziali giuste respinte; servizio ricreato ⇒ blocco ancora attivo; dopo 15 minuti (orologio comandato) si rientra. `insieme.sicurezza.test.ts`: con sei connessioni vere, 20 tentativi insieme ⇒ 5 verificati, con la stessa risposta per un'email inesistente; lo stesso per le conferme di S-11 e S-37. |
| S-22 | A ogni accesso riuscito e a ogni blocco parte un'email a tutti gli operatori. È solo testo, senza segreti e senza dati dei clienti; dice da dove solo se l'indirizzo della connessione non è locale, mai quello dichiarato da un'intestazione; i destinatari vengono solo dal file d'ambiente. Per i blocchi, al massimo un'email per account e per finestra, e un tetto orario complessivo: chi prova molte email diverse non riempie le caselle. Se l'invio fallisce, il fatto va nel registro. | funzione 8 | `avvisi.sicurezza.test.ts`: accesso ⇒ un'email per destinatario; cento errori ⇒ un solo avviso di blocco per finestra; blocchi su cento email diverse ⇒ avvisi entro il tetto orario; il testo non contiene codici, password, identificativi di sessione. |

### D. Rotte e richieste

| ID | Requisito | Piano | Prova |
|---|---|---|---|
| S-23 | Ogni rotta, tranne quelle di S-01, risponde 401 senza una sessione valida. | 8 | `rotte.sicurezza.test.ts`: le rotte si raccolgono con l'aggancio `onRoute` del servizio, come in `apps/api/src/sicurezza.test.ts`; per ognuna e per ogni metodo: senza cookie, con cookie inventato, con sessione scaduta ⇒ 401. |
| S-24 | Il controllo della sessione viene prima di tutto il resto: senza sessione non si arriva né alla validazione né al database dei dati. | 8 | `rotte.sicurezza.test.ts`: corpo non valido o identificativo inesistente senza sessione ⇒ 401, mai 400 o 404. |
| S-25 | Ogni modifica (`POST`, `PUT`, `PATCH`, `DELETE`, accesso compreso) richiede: `Origin` uguale all'origine configurata del CRM, l'intestazione anti-CSRF del CRM e corpo JSON. Le `GET` non modificano mai nulla. | 11 | `rotte.sicurezza.test.ts`: per ogni modifica elencata in automatico, senza intestazione, con `Origin` diversa o assente, o con un corpo da modulo ⇒ 403 prima di ogni altro controllo. |
| S-26 | Il servizio risponde solo se l'intestazione `Host` è una di quelle configurate. Così un sito ostile non può raggiungerlo facendo puntare un proprio nome alla macchina locale. | 10, + | `rotte.sicurezza.test.ts`: `Host` sconosciuto ⇒ rifiuto su tutte le rotte, anche quelle pubbliche. |
| S-27 | Nessun CORS: nessuna risposta contiene intestazioni `access-control-*`, nemmeno a una richiesta `OPTIONS` con `Origin`. | 11 | `intestazioni.sicurezza.test.ts`: tutte le rotte, con e senza `Origin`. |
| S-28 | Il CRM non ha caricamento di file: nessuna rotta accetta corpi `multipart`. | + | `rotte.sicurezza.test.ts`: `multipart/form-data` respinto su ogni rotta. |

### E. Risposte, pagine e log

| ID | Requisito | Piano | Prova |
|---|---|---|---|
| S-29 | Su tutte le risposte (dati, pagina, file statici, errori): CSP senza origini esterne e senza `unsafe-inline`/`unsafe-eval` per gli script, con `default-src 'none'`, `base-uri 'none'`, `form-action 'self'`, `frame-ancestors 'none'`; `X-Frame-Options: DENY`; `X-Content-Type-Options: nosniff`; `Referrer-Policy: no-referrer`; `X-Robots-Tag: noindex, nofollow`; `Permissions-Policy` con tutto spento; `Cross-Origin-Opener-Policy` e `Cross-Origin-Resource-Policy: same-origin`; `Cache-Control: no-store` su dati e pagina; HSTS quando l'origine configurata è HTTPS. | 11 | `intestazioni.sicurezza.test.ts`: valori esatti su una rotta per tipo, sul 404 e sul 401, con e senza HTTPS configurato. |
| S-30 | Nessuna risorsa esterna: caratteri, icone, script e stili sono serviti dal CRM. Niente service worker, niente dati dei clienti salvati nel browser. | 11 | `e2e/crm/sicurezza/intestazioni.spec.ts`: durante accesso, elenco e scheda tutte le richieste del browser vanno alla sola origine del CRM, non ci sono violazioni della CSP in console, nessun service worker è registrato e `localStorage` non contiene dati delle aziende. |
| S-31 | Gli errori hanno il formato comune e nessun dettaglio interno: niente tracce, testo SQL, percorsi di file, nome o versione del software; il 404 non ripete il percorso richiesto. | 11, + | `intestazioni.sicurezza.test.ts`: errori provocati (JSON rotto, rotta inesistente, errore interno simulato) non contengono le stringhe vietate; assenti `Server` e `X-Powered-By`. |
| S-32 | I log del servizio non contengono cookie, corpi delle richieste, password, codici, collegamenti di attivazione né la parte dell'indirizzo dopo `?`. | 12, + | `registro.sicurezza.test.ts`: log catturati durante attivazione, accesso e cambio password; nessuno dei segreti usati nella prova vi compare. |

### F. Dati in ingresso

| ID | Requisito | Piano | Prova |
|---|---|---|---|
| S-33 | Ogni rotta valida corpo, parametri e ricerca con uno schema che ha lunghezze massime e rifiuta le chiavi sconosciute; il corpo ha una dimensione massima. Autore e operatore vengono dalla sessione, mai dalla richiesta. | + | `ingressi.sicurezza.test.ts`: testi enormi, tipi sbagliati, chiavi in più (anche `operatoreId`, `aziendaId` dove non previsti) ⇒ 400 o 413, mai 500; nulla viene salvato. |
| S-34 | Solo query con parametri. Ordinamento e filtri si scelgono da elenchi chiusi; i caratteri jolly della ricerca sono neutralizzati; le pagine hanno un numero massimo di righe. Il testo cercato può contenere dati di persone: viaggia solo nel corpo di una `POST` di sola lettura, mai in un indirizzo, nei log o nel registro. | + | `ingressi.sicurezza.test.ts`: frammenti di SQL in ricerca, filtri, ordinamento e paginazione ⇒ risultato vuoto o 400, mai 500; il numero di righe delle tabelle non cambia. |
| S-35 | Nessun testo è interpretato come HTML: né quelli scritti dagli operatori (note, promemoria, etichette, motivi) né quelli scritti dai clienti (ragione sociale, referente, nomi delle sedi), che vanno trattati come ostili. | + | Prova statica in `ingressi.sicurezza.test.ts`: in `apps/crm/src/web` non compaiono `dangerouslySetInnerHTML` né `innerHTML`. `e2e/crm/sicurezza/testi-ostili.spec.ts`: un'azienda e una nota con `<script>` e `<img onerror>` si vedono come testo, senza finestre di avviso né violazioni della CSP. |
| S-36 | Esportazione CSV: ogni cella che inizia con `=`, `+`, `-`, `@`, tabulazione o ritorno a capo riceve l'apostrofo di difesa, come in `apps/api/src/csv.ts`; vale anche per i dati scritti dai clienti. Risposta con `Content-Disposition: attachment` e nome fisso. Contiene solo dati di livello 1. | funzione 6, + | `ingressi.sicurezza.test.ts`: un'azienda chiamata `=HYPERLINK(…)` e una nota che inizia con `@` escono protette; le colonne del file sono quelle dell'elenco fisso. |
| S-37 | L'esportazione è una modifica (`POST`, con S-25) ed è scritta nel registro con filtri usati e numero di righe. Del testo cercato si scrive solo se c'era. | 9 | `registro.sicurezza.test.ts`: dopo un'esportazione il registro ha la riga con filtri e conteggio. |

### G. Database

| ID | Requisito | Piano | Prova |
|---|---|---|---|
| S-38 | `crm_app` ha accesso ma non è superutente, non ha `BYPASSRLS`, non crea database né ruoli, non è membro di altri ruoli e nessun ruolo è membro suo. Ha un limite di connessioni e un tempo massimo per le query, così un calcolo pesante non ferma il programma. Sul database ha solo `CONNECT`. | 5 | `isolamento.test.ts` (B): attributi letti da `pg_roles`, appartenenze da `pg_auth_members`, impostazioni del ruolo, permessi sul database. |
| S-39 | Il CRM usa solo la propria variabile di connessione: mai `DATABASE_ADMIN_URL` né quella dell'app. All'avvio controlla con chi è collegato e si ferma se il ruolo non è quello previsto, è superutente o ha `BYPASSRLS`. | 5 | `config.sicurezza.test.ts`: avvio con il ruolo dell'app o con il superutente ⇒ il servizio non parte. Prova statica: `apps/crm` non legge quelle variabili. |
| S-40 | `crm_app` non ha alcun permesso, di tabella o di colonna, su nessuna tabella o sequenza del programma (schemi `public` e della coda dei lavori). Nello schema `crm` ha solo i permessi dell'elenco `GRANT_ATTESI_CRM`. | 5 | `isolamento.test.ts` (B): tutte le tabelle elencate dal catalogo; un permesso nuovo o più largo fa fallire la prova. `rls.test.ts` (B): una `SELECT` vera su `tenant`, `utente`, `audit_log`, `sessione` fallisce. |
| S-41 | Verso opposto: `app_user` e `PUBLIC` non hanno `USAGE` sugli schemi del CRM, nessun permesso sulle sue tabelle e nessun `EXECUTE` sulle sue funzioni. | 5 | `isolamento.test.ts` (B): catalogo, per ogni schema, tabella e funzione del CRM. `rls.test.ts` (B): con una connessione `app_user`, lettura di una tabella `crm` e chiamata di ogni funzione del CRM ⇒ permesso negato. |
| S-42 | L'utente «di sistema» `0000…` non è mai un permesso. Le funzioni del CRM non leggono il contesto di sessione dell'utente; `app_user` non le esegue nemmeno dopo aver impostato `0000…`; `crm_app` non può eseguire nessuna funzione `SECURITY DEFINER` del programma, quindi impostare quel valore non gli dà nulla. | 5 | `rls.test.ts` (B): `app_user` dentro `withUtente` con `0000…` ⇒ ancora permesso negato su funzioni e tabelle del CRM. `isolamento.test.ts` (B): l'elenco delle funzioni `SECURITY DEFINER` che `crm_app` può eseguire, letto dal catalogo, coincide con quelle del CRM; il testo delle funzioni del CRM non contiene `app.user_id`. |
| S-43 | Ogni funzione degli schemi di lettura e delle azioni, cioè ogni funzione che tocca dati del programma, è `SECURITY DEFINER` con `search_path` fisso (schemi nominati, `pg_temp` per ultimo), appartiene a un ruolo senza accesso dedicato (non il proprietario delle tabelle, non superutente, senza `BYPASSRLS`), è eseguibile solo da `crm_app`, non usa SQL costruito a pezzi e nomina ogni oggetto con il suo schema. Le funzioni interne dello schema `crm` (catena e verifica del registro, pulizia) hanno lo stesso `search_path` fisso, nessun SQL costruito a pezzi, sono eseguibili solo dai ruoli del CRM elencati e non nominano nessun oggetto del programma. | 5 | `isolamento.test.ts` (B): per ogni funzione letta da `pg_proc`: `prosecdef`, `proconfig`, proprietario, permessi, assenza di `EXECUTE` dinamico nel testo; per quelle dello schema `crm`, assenza di riferimenti allo schema `public`. Una funzione nuova è controllata da sola. |
| S-44 | Il ruolo che possiede le funzioni di lettura ha `SELECT` solo sulle **colonne** dell'elenco `COLONNE_LETTE_CRM`, uguale a quello di `docs/12-crm.md`, e nessun permesso di scrittura. Non ha permessi sulle colonne `prima`, `dopo`, `motivo`, `entita_id`, `ip`, `user_agent` di `audit_log`, sulle email e i nomi di `utente`, sul codice fiscale del titolare, né su tabelle di registri, documenti, file, credenziali e sessioni. | 5, livello 3 | `isolamento.test.ts` (B): i permessi di colonna letti dal catalogo sono esattamente quelli dell'elenco; le colonne vietate sono controllate una per una. |
| S-45 | Le regole RLS aggiunte per far leggere le funzioni del CRM valgono solo per i ruoli del CRM, mai per `PUBLIC` o `app_user`. Le regole che valgono per `app_user` restano identiche. | 5 | `isolamento.test.ts` (B): ogni regola senza condizione ha come destinatario solo un ruolo del CRM. Le prove di isolamento esistenti continuano a passare senza modifiche. |
| S-46 | Le funzioni di lettura restituiscono solo anagrafica dell'azienda, referente e conteggi. Mai contenuti dei registri, testi, valori `prima`/`dopo`/`motivo`, né identificativi, nomi o email di utenti e dipendenti. | livelli 1 e 3 | `rls.test.ts` (B): si inseriscono dati «sentinella» (stringhe uniche) in registrazioni, note, `prima`/`dopo`/`motivo`, nomi ed email di utenti e addetti; si chiamano tutte le funzioni di lettura elencate dal catalogo; nessuna sentinella e nessun identificativo di utente compare nei risultati. |
| S-47 | Lo stesso vale per le risposte del servizio: conteggi per azienda, mai il singolo dipendente; dei contatti solo il referente. | livelli 1 e 3 | `dati.sicurezza.test.ts`: con le stesse sentinelle, ogni rotta di lettura elencata in automatico e il CSV non contengono sentinelle né identificativi di utenti. |
| S-48 | Le tabelle del CRM usano `azienda_id` e non `tenant_id`, e stanno fuori dallo schema `public`: le prove di isolamento del programma non cambiano significato. Le password dei ruoli del database non sono nelle migrazioni: nascono all'installazione. | 5, 12 | `isolamento.test.ts`: l'elenco esistente delle tabelle con `tenant_id` resta uguale. `repository.sicurezza.test.ts`: nessuna migrazione contiene `PASSWORD`. |
| S-49 | Una copia del database non basta per entrare: password, codici di recupero, collegamenti di attivazione e sessioni sono solo hash; il segreto TOTP è cifrato con una chiave che non sta nel database. | 2, 6, + | `accesso.sicurezza.test.ts`: dopo uno scenario completo, lo scarico di tutte le tabelle `crm` non contiene nessuno dei valori segreti usati. |

### H. Stato e piano delle aziende

| ID | Requisito | Piano | Prova |
|---|---|---|---|
| S-50 | Stato, piano ed eccezioni si cambiano solo con le funzioni dello schema delle azioni, eseguibili solo da `crm_app`. Il loro proprietario può aggiornare solo le colonne `stato`, `piano`, `feature_flags` e la data di aggiornamento di `tenant`, leggerne solo l'identificativo e quelle tre colonne, e aggiungere righe ad `audit_log`. Ha inoltre la lettura di cinque colonne di `membership` (`tenant_id`, `utente_id`, `stato`, `valido_dal`, `valido_al`), solo perché le consulta la regola `tenant_membro` del programma: le funzioni non la leggono mai. Nessun'altra lettura o scrittura fuori dallo schema `crm`. | 5, funzione 5 | `isolamento.test.ts` (B): permessi di colonna del proprietario letti dal catalogo, uguali all'elenco fisso. `rls.test.ts` (B): `crm_app` non riesce a fare `UPDATE` diretto su `tenant`. |
| S-51 | Valori solo da elenco: quattro stati, tre piani, eccezioni solo con chiavi note e valori vero/falso. Un valore fuori elenco è rifiutato e nulla cambia. | funzione 5 | `stato-piano.sicurezza.test.ts`: valori inventati, chiavi sconosciute, tipi sbagliati ⇒ errore; riga di `tenant` e registri invariati. |
| S-52 | Ogni cambio richiede sessione del CRM, un motivo di 10-500 caratteri e la conferma: il nome dell'azienda riscritto e il codice dell'app (un codice di recupero non vale). La richiesta dichiara il valore attuale, e se nel frattempo è cambiato viene respinta. Il nome si confronta senza i caratteri invisibili: lo sceglie il cliente e non deve poter impedire la sospensione. Cinque codici sbagliati, contati insieme per tutte le conferme, chiudono la sessione; se il cambio fallisce, codice e tentativi restano com'erano. | funzione 5 | `stato-piano.sicurezza.test.ts`: sessione chiusa o operatore disattivato, anche durante un'attesa ⇒ rifiutato; cinque tentativi in tutto fra le tre rotte. `cambi.test.ts`: senza motivo o senza conferma 400; valore attuale sbagliato ⇒ conflitto, nulla cambia; nomi con caratteri invisibili. |
| S-53 | Doppio registro nella stessa transazione: una riga nel registro del CRM e una nell'`audit_log` dell'azienda con attore `piattaforma`, senza utente, con i soli campi cambiati in `prima`/`dopo`. Se una delle due scritture fallisce, lo stato non cambia. | 9 | `stato-piano.sicurezza.test.ts`: dopo un cambio esistono entrambe le righe; con un errore simulato su una delle due non cambia nulla; la catena dell'azienda resta valida (`verificaCatenaAudit`). |
| S-54 | L'attore `piattaforma` può essere scritto solo dalla funzione del CRM. `app_user` non può usarlo, nemmeno con l'utente `0000…`; la funzione del CRM non può scrivere come `utente` o `sistema`. Il controllo usa il ruolo con cui è aperta la connessione, non un valore di sessione. | 9, 5 | `rls.test.ts` (B): `INSERT` in `audit_log` con attore `piattaforma` da `app_user`, in ogni contesto ⇒ rifiutato dal database. |
| S-55 | Nell'`audit_log` dell'azienda, che il cliente può leggere, vanno solo il cambio e una causale da elenco chiuso, ammessa per quel passaggio; indirizzo e browser restano vuoti. Il motivo scritto dall'operatore, il suo nome, il suo indirizzo e il suo browser restano nel registro del CRM; il motivo non va mai nei log. | 9, + | `stato-piano.sicurezza.test.ts`: la riga dell'azienda non contiene il testo del motivo né dati dell'operatore; il motivo si legge solo in `GET /api/registro`, sulle righe dei tre cambi. `registro.sicurezza.test.ts`: motivo assente dai log. |

### I. Registro del CRM

| ID | Requisito | Piano | Prova |
|---|---|---|---|
| S-56 | Tutto va nel registro: accessi riusciti e falliti (anche una password sbagliata a cui non segue il codice), blocchi, uscite, attivazioni, schede aperte, modifiche, esportazioni, cambi delle impostazioni di sicurezza, comandi sul server. Solo le letture possono essere raggruppate: una lettura identica (stessa sessione, stessa rotta, stessi parametri) ripetuta entro 5 minuti non aggiunge una riga. Modifiche, esportazioni, accessi ed errori non si raggruppano mai. Chi scrive una riga non può sceglierne l'attore: il servizio non può scrivere righe «da comando» e i comandi non possono scriverne «da operatore». Conta come lettura anche una `POST` che non modifica nulla, se compare in un elenco fisso con il motivo; la chiave in memoria usa un'impronta dei parametri, mai il testo. | 9 | `registro.sicurezza.test.ts`: per ogni rotta protetta elencata in automatico, la prima chiamata riuscita aggiunge almeno una riga; la stessa lettura da un'altra sessione o con un parametro diverso ne aggiunge un'altra; ogni modifica ripetuta aggiunge sempre la sua riga; le eccezioni stanno in un elenco fisso con il motivo. `rls.test.ts` (B): riga con l'attore dell'altro ruolo ⇒ rifiutata dal database. |
| S-57 | La riga del registro è scritta nella stessa transazione dell'azione. Se il registro non si può scrivere, l'azione fallisce: nessun accesso riuscito senza traccia. | 9 | `registro.sicurezza.test.ts`: con la scrittura del registro fatta fallire, accesso e modifica rispondono errore e non lasciano effetti (nessuna sessione, nessun dato cambiato). |
| S-58 | Il registro si può solo allungare: `crm_app` ha `INSERT` e `SELECT`, e un vincolo del database rifiuta `UPDATE`, `DELETE` e `TRUNCATE` a chiunque. `crm_app` non può scrivere la testa della catena. | 9 | `rls.test.ts` (B): i tre comandi falliscono sia come `crm_app` sia come proprietario; scrittura diretta della testa negata. |
| S-59 | Catena di hash come `audit_accessi`: ogni riga contiene lo SHA-256 della precedente più il proprio contenuto, con numero progressivo. Una funzione di verifica trova riga alterata, catena interrotta e coda mancante; la verifica gira a intervalli e salva la testa fuori dal database. I comandi sul server leggono le teste salvate ma non le scrivono; se mancano o non si leggono, la verifica lo dice, non dichiara il confronto riuscito e il comando non esce con 0 (unica eccezione: un'installazione nuova, dove il registro non ha mai salvato una testa). Un allarme, e anche una verifica che si interrompe per un errore, avvisa i titolari pure se la riga di registro non si può scrivere. | 9 | `rls.test.ts` (B): il superutente di prova altera una riga, ne toglie una in mezzo, toglie l'ultima ⇒ la verifica segnala ogni caso con il progressivo giusto. |
| S-60 | Il registro non contiene segreti (password, codici, collegamenti, identificativi di sessione, segreto TOTP) né dati di livello 3. Di un accesso fallito con un'email che non corrisponde a nessun operatore si salva solo un'impronta, non il testo digitato. | 12, livello 3 | `registro.sicurezza.test.ts`: dopo uno scenario completo, lo scarico del registro non contiene nessuno dei segreti né delle sentinelle usate; una password digitata per sbaglio nel campo email non vi compare. Nemmeno la risposta di `GET /api/registro` li contiene, né mostra sessioni, impronte o email degli operatori. |

### J. Comandi sul server

| ID | Requisito | Piano | Prova |
|---|---|---|---|
| S-61 | Ogni comando (crea operatore, azzera password, azzera secondo fattore, chiudi sessioni, ultimi accessi) scrive nel registro chi lo ha lanciato e con quale esito, nella stessa transazione dell'effetto. Se non può scrivere, non fa nulla. Azzeramenti e creazioni chiudono le sessioni dell'operatore interessato e avvisano tutti gli operatori. | 9, 1 | `comandi.sicurezza.test.ts`: ogni comando lascia la sua riga; con il registro non scrivibile non ha effetto; dopo un azzeramento le sessioni sono chiuse e l'avviso è partito. |
| S-62 | I comandi non ricevono né stampano password. Il collegamento di attivazione esce solo sullo schermo di chi lancia il comando, mai nei log del sistema; i segreti non passano dagli argomenti della riga di comando. | 12, + | `comandi.sicurezza.test.ts`: un argomento con una password è rifiutato; l'uscita del comando contiene il collegamento una volta sola e i log catturati non lo contengono. |

### K. Rete e server

| ID | Requisito | Piano | Prova |
|---|---|---|---|
| S-63 | Il CRM è un servizio a parte (`apps/crm`): il programma non ha rotte del CRM e i due pacchetti non si importano a vicenda. Il CRM non usa `withTenant`, `withUtente` né il contesto di sistema. | 4, 5 | `repository.sicurezza.test.ts` (prova statica sugli `import`): nessun file di `apps/crm` importa `apps/api` o quelle funzioni; nessun file di `apps/api` e `apps/worker` importa `apps/crm`. |
| S-64 | Il servizio ascolta solo su indirizzo locale e non parte se configurato su un altro indirizzo. | 10 | `config.sicurezza.test.ts`: indirizzo non locale ⇒ errore di configurazione. `prova.sh`: la porta del CRM compare solo su `127.0.0.1` / `::1`. |
| S-65 | Il CRM non si raggiunge dal sito dell'app: la configurazione di Caddy non nomina il CRM e il firewall resta quello di prima (SSH, 80, 443). | 10 | `prova.sh`: attraverso Caddy i percorsi del CRM non rispondono con il CRM; regole del firewall invariate. Prova statica: nel `Caddyfile` non compare la porta del CRM. |
| S-66 | Il servizio gira con un utente di sistema suo, diverso da quello del programma, e con le stesse restrizioni di systemd degli altri servizi (`NoNewPrivileges`, `ProtectSystem=strict`, `ProtectHome`, `PrivateTmp`, `PrivateDevices`). Il suo file d'ambiente è leggibile solo da root o da lui; l'utente del programma non lo legge, e l'utente del CRM non legge i file d'ambiente del programma, delle migrazioni e del backup. | 3, 12, + | `prova.sh`: proprietario e permessi `600` dei file; lettura incrociata tentata con i due utenti ⇒ negata; proprietà dell'unità lette con `systemctl show`. |
| S-67 | La configurazione rifiuta l'avvio in produzione con valori segnaposto, segreti corti (meno di 32 caratteri), origine o `Host` mancanti. | 12, + | `config.sicurezza.test.ts`: ogni caso ⇒ errore con il nome della variabile, mai il suo valore. |
| S-68 | Backup: lo schema `crm` è nel backup cifrato del database e il ripristino ricrea ruoli e permessi del CRM. Il file d'ambiente del CRM, con la chiave che cifra i segreti TOTP, **non** è nello stesso backup del database. Le teste salvate della catena del registro sono nel backup. | 12, + | `prova.sh`: dopo backup e ripristino il CRM riparte, `crm_app` legge lo schema `crm` e non legge `tenant`; l'elenco dei file del backup non contiene il file d'ambiente del CRM. |
| S-69 | Le email del CRM partono dal CRM, con la sua configurazione SMTP: il CRM non usa la coda dei lavori del programma. | 3, 5 | Coperto da S-40 (nessun permesso sullo schema della coda) e da `avvisi.sicurezza.test.ts`. |

### L. Repository, demo e dipendenze

| ID | Requisito | Piano | Prova |
|---|---|---|---|
| S-70 | Nel repository non entrano segreti, email vere, indirizzi del CRM, nomi di clienti veri né problemi di sicurezza ancora aperti. Il file d'ambiente di esempio ha solo segnaposto. | 12 | `repository.sicurezza.test.ts`: nei file del CRM tracciati da git le email hanno solo domini di esempio, non ci sono indirizzi IP pubblici, chiavi private, hash o segreti con forma riconoscibile; l'esempio d'ambiente ha solo valori segnaposto. Prima della consegna: ricerca di segreti in tutta la storia dei rami. |
| S-71 | Nessuna modalità di prova in produzione: il servizio non ha alcuna impostazione che crea account, spegne il secondo fattore, i limiti o i controlli di origine, né che in produzione li allarga (S-20). L'operatore della demo nasce dallo script della demo con credenziali casuali generate al momento, mai scritte nel repository. | 1, 12, 13 | `config.sicurezza.test.ts`: le variabili sconosciute sono rifiutate e l'elenco delle variabili accettate non ne contiene di quel tipo. `repository.sicurezza.test.ts`: lo script della demo non contiene credenziali fisse. |
| S-72 | Mai dati veri: demo, dati di esempio e prove usano solo il database temporaneo che avviano loro stessi. Non prendono l'indirizzo del database dall'ambiente e si rifiutano in produzione. Vale in particolare per il caricamento dei dati di esempio con date nel passato, che sospende i controlli del registro: sta solo nella cartella della demo e alla fine verifica tutte le catene. | 13 | `config.sicurezza.test.ts`: lo script della demo e il caricamento dei dati falliscono con `NODE_ENV=production` e ignorano un indirizzo di database passato dall'ambiente. Prova statica: il codice che sospende i controlli compare solo sotto `demo/` e nelle prove. |
| S-73 | Ogni dipendenza nuova è approvata per scritto prima di entrare (chi la mantiene, quanto è usata, vulnerabilità note, alternative già nel repository). Nessuna crittografia scritta a mano: solo `node:crypto` e librerie note. | + | `pnpm audit --audit-level high` nella CI copre `apps/crm`; l'approvazione è nella descrizione della PR delle dipendenze. |
| S-74 | Prima della consegna il CRM avviato in locale viene attaccato da fuori (rotte, parametri, sessioni, accesso, testi enormi). Ogni problema trovato si chiude solo con una prova automatica che lo ripete. | + | Sezione «Problemi corretti» di questo documento, con il nome della prova di ciascuno. |

### M. Lavoro in due: note condivise e aggiornamento da solo

Le prove indicate qui entrano insieme al codice che descrivono.

| ID | Requisito | Piano | Prova |
|---|---|---|---|
| S-75 | La pagina si aggiorna da sola senza indebolire sessione e registro. Il segnale (`GET /api/novita`) dice solo che cosa rileggere: un numero, le parti e l'identificativo dell'azienda, mai nomi, testi o autori; per questo non scrive righe. Segnale e riletture automatiche non rinnovano mai la sessione, e un 401 riporta subito all'accesso e svuota la memoria della pagina. Le riletture si dichiarano con un'intestazione, ammessa solo su un elenco fisso di letture: altrove, o con un altro valore, 400. Ognuna lascia la sua riga nel registro prima di rispondere, distinta da un gesto; una riga automatica non copre mai un'apertura fatta dall'operatore, né il contrario. Nella pagina del registro si possono nascondere, e la pagina lo dice. Limiti per sessione separati, che non bloccano mai i gesti. | 6, 7, 9 | `tempo-reale.sicurezza.test.ts`, con orologio comandato: solo segnale e riletture ⇒ 401 dopo 30 minuti e dopo 12 ore; sessione chiusa o operatore disattivato ⇒ 401 alla richiesta dopo; intestazione su ogni altra rotta, elencate in automatico ⇒ 400, e 401 senza sessione; il segnale contiene solo i campi previsti; registro non scrivibile ⇒ nessun dato; oltre il limite 429, e i gesti funzionano ancora. `richieste-automatiche.test.ts`: solo i file ammessi hanno un timer. |
| S-76 | Note condivise: ogni operatore attivo può modificare ed eliminare le note di tutti. L'autore non cambia mai; chi ha modificato per ultimo viene dalla sessione e si vede. Il registro dice chi, quale nota, di quale autore e quali campi, mai il testo. Nessuno copre senza saperlo il lavoro dell'altro: per salvare o eliminare note e referenti, e per salvare o annullare promemoria, la richiesta porta la versione vista. Se manca, 400; se è vecchia, 409 senza testi e non cambia niente. Nessun parametro salta il controllo: «Salva lo stesso» rimanda la versione appena mostrata. Se ciò che si salva è già così non si scrive niente e la risposta non contiene dati, qualunque versione porti. | 9, + | `note-condivise.sicurezza.test.ts`: autore invariato dopo la modifica dell'altro; `autoreId` e `modificataDa` nella richiesta ⇒ 400; il 409 e la ripetizione di ciò che è già così non contengono testi né recapiti; nel registro nessun testo. `lavoro/lavoro.test.ts`: versione mancante, vecchia e giusta sui tre tipi. `lavoro/insieme.test.ts`: salvataggi insieme ⇒ uno solo riesce. `isolamento.test.ts` (B): `crm_app` non può cambiare l'autore di una nota né la versione. |

## Copertura della sezione 3 del piano

| Punto del piano | Requisiti |
|---|---|
| 1. Entrano solo gli operatori, account solo da comando | S-01, S-02, S-04, S-61, S-71 |
| 2. Due fattori sempre, argon2id, codici di recupero | S-05…S-10, S-49 |
| 3. Identità separata dall'app | S-03, S-14, S-18, S-66, S-69 |
| 4. Processo separato | S-63 |
| 5. Database: ruolo proprio, funzioni strette, mai `0000…` | S-02, S-38…S-48, S-50, S-54 |
| 6. Sessioni | S-10, S-11, S-13…S-19, S-75 |
| 7. Tentativi | S-12, S-20, S-21, S-75 |
| 8. Ogni rotta richiede l'accesso | S-01, S-10, S-23, S-24 |
| 9. Registro di tutto, doppio registro per stato e piano | S-37, S-53…S-62, S-75, S-76 |
| 10. Rete | S-26, S-64, S-65 |
| 11. Intestazioni, CORS, origine, anti-CSRF | S-25, S-27, S-29…S-31 |
| 12. Repository pubblico | S-32, S-48, S-60, S-62, S-66…S-68, S-70, S-71 |
| 13. Mai dati veri | S-71, S-72 |

## Scelte e limiti noti

- **Chi è superutente del database o amministratore del server** può leggere tutto e riscrivere la catena del registro in modo coerente. La difesa è la testa della catena salvata fuori dal database (S-59), non un permesso.
- **Chi controlla il processo del CRM** agisce con i permessi di `crm_app`: vede il livello 1 di tutte le aziende e può cambiare stato e piano. Per questo `crm_app` non può creare operatori (S-02), le letture passano da funzioni strette (S-44, S-46) e ogni azione lascia traccia e avviso (S-22, S-56).
- **Accesso da tunnel o rete privata:** tutte le richieste arrivano dallo stesso indirizzo locale, quindi il limite per indirizzo (S-20) conta poco e la difesa vera sono il blocco per account (S-21) e i due fattori. Un indirizzo locale non compare negli avvisi, quindi con il tunnel non dicono da dove si è entrati.
- **Blocco per account come disturbo:** chi raggiunge la pagina di accesso e conosce un'email può tenere bloccato un operatore. Il comando sul server lo sblocca e ogni blocco genera un avviso.
- **Limiti per indirizzo in memoria**, come nel programma (F-082): con una sola istanza del servizio bastano; il blocco per account invece è nel database.
- **Aziende molto piccole:** con un solo utente attivo, il conteggio per azienda coincide di fatto con l'attività di una persona. Per questo la scheda mostra solo modulo e numero di operazioni per giorno, senza ora, tipo di dato né azione. Il CRM non mostra comunque chi è, e non offre confronti tra persone.
- **Note e referenti eliminati:** spariscono subito dalle pagine e dopo 30 giorni anche dal database (`crm.pulizia()`). Nelle copie di sicurezza cifrate restano fino alla scadenza delle copie: circa 90 giorni in più con i valori di `infra/vps/backup.env.example`. Dopo un ripristino, la prima pulizia toglie di nuovo quelli eliminati da più di 30 giorni; un'eliminazione fatta dopo la copia ripristinata va invece ripetuta a mano.

## Problemi corretti

Nessuno ancora: questa sezione si riempie durante lo sviluppo e dopo l'attacco finale. Per ogni problema: che cosa era, come è stato corretto, quale prova lo ripete.
