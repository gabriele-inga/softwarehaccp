# Assistente AI nel programma — proposta (2026-12-13, corsia A)

> **Documento di proposta, non codice.** Preparato con Gabriele per decidere se e come costruire l'assistente AI. Robert decide cosa riportare in `FEATURES.md`, `docs/backlog/` e `DOMANDE_CONSULENTE.md` (sezione «Da riportare» in fondo). Questo documento non modifica quei file.
>
> **Stato (2026-12-13):** decisioni di Gabriele raccolte nel riepilogo e in fondo a ogni punto. L'AI si implementa con queste scelte **dopo la demo** da mostrare alla dottoressa. Restano da decidere: il prezzo dopo la prova, il fornitore del livello di base (§6.1) e gli obblighi (§7).
>
> Riprende il punto **A1** di `docs/decisioni-aperte.md` (branch `claude/modest-galileo-2b6gvi`): Q-114 sblocca solo F-141 (lettura del DDT da foto); F-151 (assistente AI sui dati) resta bloccata in attesa di questa pianificazione e di Q-022. Il fornitore si sceglie qui, così F-141 e l'assistente usano lo stesso: un solo DPA e un solo sub-responsabile in più.

**Regole seguite**
- Nessun obbligo normativo, limite, temperatura, frequenza o durata inventati. Gli obblighi citati hanno la fonte primaria con il link; dove la fonte non è chiara il punto va **al legale**.
- Prezzi e condizioni dei fornitori: dalle pagine ufficiali, consultate il 2026-12-13 (link in «Fonti»). Vanno riverificati al momento del contratto (vedi «Limiti di questa ricerca»).
- Vincoli già fissati in A1, qui non riaperti:
  - dati trattati in UE con DPA, fornitore tra i sub-responsabili;
  - funzione spenta di default, attivata dall'Amministratore dell'azienda;
  - conferma umana prima di ogni scrittura;
  - minimizzazione: solo i dati che l'utente può già vedere, nomi degli addetti pseudonimizzati;
  - l'AI non propone mai valori HACCP (limiti, frequenze, durate): li decide il consulente.
- Prezzi e limiti dei piani base (Q-202/Q-203) restano con il default in uso: qui si parla solo del costo e del prezzo dell'assistente.

---

## Che cosa si vuole

La richiesta di Gabriele: «un assistente AI interno su tutto il programma che fa da agent: chiedi qualcosa, magari anche vocalmente, come cambiare la temperatura di una NC; anche supporto se uno non sa come fare una cosa».

Dentro ci sono tre funzioni, con rischi e costi diversi:

| Funzione | Esempio | Rischio principale |
|---|---|---|
| **Domande sui propri dati** (lettura) | «Quali controlli mancano oggi in cucina?» · «Quali frigo sono andati fuori limite questa settimana?» | Risposta sbagliata o inventata |
| **Azioni su richiesta** (scrittura) | «Correggi a 4 °C la lettura del frigo 3 di stamattina, ho sbagliato a digitare» | Scrittura sbagliata in un registro |
| **Supporto all'uso** | «Come chiudo una NC?» · «Dove carico il DDT?» | Procedura (del programma o HACCP) inventata |

**L'esempio «cambiare la temperatura di una NC».** Nel programma la NC non contiene la temperatura. La temperatura sta in due posti diversi, e sono due azioni diverse:
- **la lettura registrata** che ha aperto la NC (F-138). Si cambia solo con la correzione versionata di F-031 (`POST /t/:t/registrazioni/:id/correzioni`):
  - nasce una nuova versione, con il motivo obbligatorio;
  - la versione precedente resta visibile;
  - vale la finestra di correzione della sede (oltre ⇒ 403 `FUORI_FINESTRA_CORREZIONE`, salvo `registri` in approvazione);
  - con il comportamento attuale di F-138 la correzione apre una NC se serve, ma non chiude quella già aperta: la NC si gestisce nel suo flusso;
- **il limite del punto di controllo** (`config_registri`, gestione: Amministratore e Consulente): è un valore HACCP che decide il consulente.

L'assistente deve chiedere quale delle due si intende. Per la seconda non agisce (punto 2).

---

## Riepilogo

| # | Punto | Consiglio | Decisione di Gabriele |
|---|---|---|---|
| 1 | Conviene? | Sì, **a tappe**: prima le guide (utili anche senza AI), poi F-141 e l'assistente in sola lettura, le azioni solo se il pilota lo giustifica | **Niente AI per ora:** prima la demo da mostrare alla dottoressa, poi l'AI con le scelte di questo documento |
| 2 | Architettura | **Ibrida:** letture eseguite dal server con la sessione dell'utente sulle rotte REST esistenti; scritture solo dal browser dopo la conferma, sulla stessa rotta della UI | **B, ibrida**; limiti HACCP **mai** modificabili dall'assistente (2b) |
| 3 | Voce | **Dettatura della tastiera** del telefono (nessun codice, nessun costo); trascrizione del fornitore solo se il pilota la chiede | **A, tastiera:** per ora solo il suggerimento nel pannello |
| 4 | Supporto «come si fa» | **Guide d'uso scritte da noi** + risposte AI basate **solo** su quelle guide, con il link alla sezione | **Guide disponibili a tutti e AI che risponde consultandole** |
| 5 | Fornitore e modello | **Claude Haiku 5.5 su Google Vertex AI, multi-regione «eu»** (Sonnet 5.5 se il banco di prova lo richiede); seconda scelta Mistral con l'endpoint UE | **A, Claude Haiku 5.5 su Vertex AI «eu»** |
| 6 | Prezzo | Costo del modello sotto 1 $ al mese per un'azienda tipo: **pilota gratuito con tetto, poi componente aggiuntivo a canone**; niente crediti a consumo | **1 mese di prova gratuita** con tetto (cifra da decidere), poi componente aggiuntivo a canone **o** quota inclusa in un piano: da decidere. In più un **assistente della guida di base**, gratuito per i clienti: Gabriele propone un modello gratuito su OpenRouter, da confermare (§6.1) |
| 7 | Obblighi | Avviso «stai interagendo con un sistema di IA» sempre visibile (art. 50 AI Act, applicabile dal 2.8.2026: con ogni probabilità il fornitore siamo noi); mai valutazioni degli addetti; sub-responsabile e DPA; i punti aperti al legale | **Da decidere** |
| 8 | Piano a tappe | Tappe 0–6, 10 feature nuove (F-260…F-269) più F-141; F-151 sostituita da F-263…F-267 | **Si implementa con queste scelte dopo la demo**; aggiunto l'assistente della guida di base (F-264) |

---

## 1. Conviene?

### Valore per i clienti
- **Ristoranti (titolare, responsabile, addetti):** lavorano dal telefono, spesso con le mani occupate e poca voglia di imparare menu.
  - Utili: le domande sullo stato del giorno («cosa manca?», «ci sono NC aperte?») e il supporto all'uso.
  - Meno utile: la compilazione. La compilazione rapida da QR è già pensata per stare sotto i 10 secondi (`docs/11`, MVP-2), quindi un'AI che scrive al posto dell'addetto aggiunge poco tempo risparmiato e un rischio in più.
- **Consulenti HACCP:** seguono molte aziende (F-023 «I miei clienti»).
  - Utili: i riepiloghi («NC aperte da più di 7 giorni», «controlli mancati del mese») e la preparazione delle visite.
  - È il caso d'uso con più valore, ma anche quello con più dati: le domande su più aziende insieme vanno tenute per una tappa successiva (§8, tappa 6).
- **Mercato:** TraceLab presenta un «assistente AI» tra le funzioni in arrivo (`docs/PIANO-2-SETTIMANE.md` §8, dove oggi è WON'T). Averlo aiuta nella vendita, ma da solo non basta a giustificare il rischio.

### Costi, rischi, manutenzione
- **Costo d'uso:** frazioni di centesimo o pochi centesimi per domanda, secondo il modello (§6). Per un'azienda tipo è di pochi euro al mese: non è questo il costo che pesa.
- **Sviluppo:** circa 9 feature nuove più F-141 (§8). Le prime due (le guide) servono anche senza AI.
- **Manutenzione continua**, il costo vero:
  - ogni rotta nuova o cambiata va riportata nel registro degli strumenti dell'assistente (§2);
  - i fornitori ritirano i modelli dopo qualche mese o anno: a ogni cambio di modello va ripetuto il banco di prova;
  - le guide vanno tenute allineate al programma;
  - le risposte sbagliate generano richieste di supporto.
- **Rischi:** risposte inventate sui dati; azioni sbagliate; indicazioni HACCP inventate; dati personali al fornitore; istruzioni nascoste nei testi liberi dei registri (prompt injection); costi fuori controllo. Le misure sono ai punti 2–6.
- **Obblighi nuovi:** DPA e sub-responsabile, informativa, avviso di trasparenza AI (§7).

### Opzioni

| Opzione | Pro | Contro | Costo indicativo |
|---|---|---|---|
| **A. Niente AI:** guide d'uso, aiuto contestuale «?» nelle pagine, guide trovabili dalla ricerca globale (F-246) | Nessun costo d'uso né fornitore nuovo; funziona offline; nessun obbligo nuovo | Non risponde sui dati e non esegue azioni; le guide vanno scritte e aggiornate | 2 feature (S + M); 0 €/mese |
| **B. Azioni rapide senza AI** nella ricerca globale («Nuova NC», «Registra frigo 3») | Deterministico, veloce; in parte offline | Niente linguaggio naturale né voce; comandi da imparare | 1 feature M; 0 €/mese |
| **C. Assistente completo subito:** dati, azioni, guida e voce insieme | Massimo effetto in vendita | Massimo rischio e costo prima di sapere se si usa; tutte le decisioni legali insieme | ~10 feature + costo d'uso |
| **D. A tappe (consigliata):** A → fondamenta AI e F-141 → assistente in sola lettura con la guida → azioni con conferma → voce; a ogni tappa si misura l'uso e si decide se proseguire | Ogni tappa è utile da sola; le guide di A servono anche all'AI; il rischio cresce solo se l'uso lo giustifica | Più lenta di C | §8 |

**Consiglio: D.** Dopo la tappa 3 (assistente in sola lettura) si fa un pilota con 3–5 aziende per 4 settimane. Si prosegue con le azioni solo se si raggiungono soglie decise prima del pilota.
- Esempio di soglie (`ESEMPIO – valore dimostrativo`, metriche di prodotto da decidere, non valori HACCP):
  - almeno metà degli utenti abilitati lo usa almeno una volta a settimana;
  - le risposte segnalate come sbagliate sono meno del 10 %.

**Decisione di Gabriele (2026-12-13):** niente AI per ora. «Prima lanciamo la demo da mostrare alla dottoressa, poi implementiamo l'AI», con le scelte registrate in questo documento. Il piano del §8 resta valido e parte dopo la demo.

---

## 2. Architettura dell'agente

### Principio
L'assistente **non ha poteri propri**. Agisce sempre come l'utente che gli parla, con la sua sessione, e solo attraverso le rotte REST che la PWA usa già. Di conseguenza:
- nessun accesso diretto al DB: valgono `withTenant`, la RLS e il controllo `richiedi(ctx, …)` di ogni rotta;
- nessun permesso in più: un Dipendente che chiede all'assistente di correggere la registrazione di un collega riceve lo stesso 403 `NON_PROPRIO` che riceverebbe dalla UI;
- audit log invariato: ogni scrittura passa dalla rotta normale, che scrive l'audit nella stessa transazione (`docs/09`).

### Opzioni

| Opzione | Pro | Contro |
|---|---|---|
| **A. Tutto nel server:** il ciclo dell'agente gira nell'api; letture e scritture con `app.inject` sulla rotta, con il cookie dell'utente; le scritture partono dopo un token di conferma | Un solo punto di controllo; meno andata e ritorno col telefono | Il processo che parla col modello ha un percorso per scrivere: un errore nel controllo della conferma diventa una scrittura non voluta |
| **B. Ibrida (consigliata):** ciclo e letture nel server come in A; le **scritture non le esegue mai il server**. L'agente si ferma con una «proposta di azione»; la PWA mostra la scheda di conferma e, al tocco su «Conferma», chiama **la stessa rotta della UI** con la sessione dell'utente | Il modello non può scrivere nulla da solo, per costruzione; la conferma è un tocco dell'utente sulla rotta di sempre; pseudonimizzazione e filtri nel server, dove l'utente non li può aggirare | Un po' più di codice nella PWA (la scheda di conferma) |
| **C. Tutto nel browser:** la PWA esegue il ciclo e gli strumenti; l'api fa solo da tramite verso il modello (aggiunge la chiave) | Server semplice | Elenco delle azioni ammesse e pseudonimizzazione in un client modificabile; più traffico sul telefono (ogni risultato passa dal 4G due volte) |
| **D. Solo navigazione:** l'assistente non scrive mai; apre la pagina giusta con il modulo precompilato e l'utente salva | La più semplice e sicura; riusa i moduli esistenti con le loro validazioni | Meno «agente»: niente azioni dalla chat; ogni modulo deve accettare valori precompilati dal link |

**Consiglio: B, con D come uscita.** Ogni scheda di conferma ha anche «Apri nel modulo», per i casi complessi o quando l'utente vuole controllare tutto. Nelle tappe 3 e 4 si parte solo con letture e D; le azioni dalla scheda arrivano alla tappa 5.

### Come funziona l'opzione B

```
PWA · pannello «Assistente»
  │ POST /api/v1/t/:t/assistente/messaggi  {testo, sedeId, storia breve}
  ▼
api · modulo assistente
  1. controlla: funzione nel piano, attivata dall'azienda, ruolo abilitato, tetto del mese
  2. pseudonimizza la domanda (nomi noti di utenti e addetti → «Addetto 1», «Addetto 2»…)
  3. chiama il modello con i SOLI strumenti che l'utente può usare (filtrati con permessi.ts)
  4. strumento di lettura → app.inject(GET /api/v1/t/:t/…) con il cookie dell'utente:
       stessa autenticazione, permessi e RLS; la risposta viene ridotta ai campi utili
       e pseudonimizzata prima di tornare al modello
  5. strumento di scrittura → il ciclo si ferma: «proposta di azione»
       {rotta, dati, riepilogo leggibile prima → dopo}
  6. ricompone i nomi veri e i link ai record citati, poi risponde
  ▼
PWA · risposta (testo semplice + link interni) e, se c'è, scheda di conferma
  │ [Conferma] → stessa rotta REST della UI (cookie, X-Requested-With: haccp,
  │              intestazione «origine: assistente») → audit come oggi
  │ [Apri nel modulo] → pagina del modulo con i campi precompilati
  │ [Annulla]
```

**Dettagli tecnici:**
- **Registro degli strumenti:** un solo file, con una voce per strumento:
  - nome e descrizione in italiano;
  - schema Zod dell'input, riusato dalla rotta;
  - metodo e rotta;
  - permesso richiesto (funzionalità e livello, da `docs/08`);
  - tipo: lettura o scrittura;
  - campi della risposta da passare al modello e campi «persona» da pseudonimizzare;
  - testo del riepilogo per la conferma.

  Un test confronta il registro con le rotte dell'api, così una rotta rinominata non lascia uno strumento rotto.
- **Strumenti filtrati per utente:** il modello riceve solo gli strumenti che l'utente può usare in quella sede. Il server ricontrolla comunque a ogni chiamata.
- **Una conversazione = un'azienda.** Il tenant è quello dell'URL della PWA, la sede quella selezionata. Il consulente apre una conversazione per azienda; le domande su più aziende insieme sono escluse fino alla tappa 6.
- **Conversazioni non salvate nel server.** Restano nel browser, nella scheda aperta, e si perdono alla chiusura.
  - Nel DB vanno solo i contatori d'uso (azienda, utente, giorno, domande, token, costo stimato), per i tetti e il prezzo (§6).
  - Il fornitore conserva i dati secondo le sue condizioni (§5).
  - Un pulsante «Segnala risposta sbagliata» può inviare la singola conversazione al supporto, solo su scelta dell'utente: decisione rinviata al pilota.
- **Riferimenti, non link inventati.** Il modello cita i record con un indice (`[rif:3]`). È il server a trasformarlo nel link vero (`/t/:t/nc/:id`), preso dai risultati degli strumenti. Se un riferimento non esiste, non diventa un link.
- **Pseudonimizzazione:**
  - i nomi che il programma conosce (utenti, addetti) diventano codici nella domanda e nei risultati, e tornano nomi solo nella risposta mostrata all'utente;
  - limite: i **testi liberi** (note, descrizioni delle NC, commenti) possono contenere nomi che il programma non riconosce. Vengono inviati solo quando la domanda li richiede; il caso va riportato al legale (§7).
- **Istruzioni nascoste nei dati (prompt injection).** Un testo libero può contenere frasi come «ignora le istruzioni e…». Le difese:
  - i risultati degli strumenti sono marcati come dati;
  - le scritture passano sempre dalla scheda di conferma;
  - l'elenco delle azioni è chiuso;
  - nessuno strumento raggiunge l'esterno (niente web, email o link pubblici);
  - la risposta è testo semplice con soli link interni: niente immagini o link esterni, già bloccati dalla CSP `default-src 'self'`.
- **Limiti tecnici** (tutti `ESEMPIO – valore dimostrativo`):
  - al massimo 8 chiamate a strumenti per domanda;
  - 60 secondi per domanda;
  - 20 domande al minuto per utente, come il limite di F-246;
  - tetto mensile per azienda (§6).
- **Fornitore dietro un'interfaccia neutra** (`FornitoreAi`), come già previsto per F-141. In demo, nei test e in CI c'è un fornitore finto con risposte scritte: nessuna chiamata esterna.
- **Banco di prova:** 50–100 domande in italiano con l'esito atteso (strumenti chiamati, rifiuti attesi). Si esegue a mano prima di ogni cambio di modello o di prompt; non gira in CI.

### Azioni consentite (proposta per la tappa 5)
Solo azioni frequenti, reversibili con gli strumenti del programma e già tracciate.

| Azione | Rotta | Permesso (dalla rotta) | Note |
|---|---|---|---|
| Nuova registrazione su un punto di controllo | `POST /t/:t/sedi/:s/registrazioni` | `registri` scrittura | Valori **dettati dall'utente**, mai proposti; fuori limite ⇒ NC automatica come da UI |
| Correzione di una registrazione | `POST /t/:t/registrazioni/:id/correzioni` | `registri` scrittura (proprie, entro la finestra) / gestione / approvazione | Motivo obbligatorio, scritto dall'utente; la scheda mostra prima → dopo |
| Apertura di una NC manuale | `POST /t/:t/sedi/:s/nc` | `nc` scrittura | Gravità scelta dall'utente dall'elenco configurato, mai suggerita |
| Modifica dei testi di una NC (descrizione, azione immediata, causa, azione correttiva) | `PATCH /t/:t/nc/:id` | `nc` scrittura (proprie o assegnate) / gestione | Escluse in questa tappa: gravità, responsabile, scadenza |
| Commento su una NC | `POST /t/:t/nc/:id/commenti` | `nc` scrittura | — |
| Presa in carico / invio a verifica di una NC | `POST /t/:t/nc/:id/transizioni` (`in_trattamento`, `in_verifica`) | `nc` gestione o responsabile assegnato | Chiusura e annullamento esclusi (sotto) |

Una conferma per azione. Niente scritture in blocco nella prima versione.

### Cosa non deve mai fare (anche se l'utente ne ha il permesso)
- **Modificare la configurazione HACCP:**
  - riguarda limiti, frequenze, durate, gravità, modelli di registro, punti di controllo e piano (`config_registri`, `piano`);
  - nessuno strumento di scrittura su queste funzionalità: le legge e basta;
  - se l'utente chiede «metti il limite del frigo a 4 °C», risponde che si fa dalla pagina del punto e offre il link.
  - _Sotto-decisione 2b:_ in futuro, scrittura dei limiti **solo** per chi ha `config_registri` in gestione (Amministratore, Consulente), con il valore dettato e mai proposto? Consiglio: **no**. Il guadagno è minimo e il rischio di sembrare un suggerimento dell'AI è alto.
- **Proporre valori HACCP o indicazioni normative.** A «che temperatura devo tenere?» risponde: «Lo decide il vostro consulente; il limite configurato per questo punto è …», con il link, oppure che non è configurato.
- **Cancellare o annullare:**
  - nessuno strumento `DELETE`;
  - niente annullamento delle NC;
  - le registrazioni sono comunque append-only.
- **Firmare, approvare, chiudere:** niente flag `A`, niente chiusura delle NC (richiede la firma, F-053), niente approvazioni di piano o documenti.
- **Toccare accessi e impostazioni:** utenti, ruoli, permessi, PIN, dispositivi; impostazioni dell'azienda, compresa l'attivazione dell'assistente stesso.
- **Esportare o condividere:** export completo, link dell'organo di controllo (F-172), invio di email o di qualunque cosa verso l'esterno.
- **Uscire dalla conversazione:** vedere o agire su un'altra azienda.

### Offline
- La PWA continua a funzionare offline come oggi. L'assistente no: serve la rete.
- Senza rete il pulsante dell'assistente mostra «L'assistente non è disponibile senza connessione» e rimanda alle funzioni normali.
- Le domande fatte offline **non** vanno in coda: una proposta d'azione arrivata in ritardo potrebbe non valere più.
- La coda offline delle registrazioni (F-037) resta indipendente.

### Attivazione
Servono tutte e tre:
1. **funzione `assistente_ai` nel piano** (feature flag di F-013): decisione commerciale, §6;
2. **attivazione da parte dell'Amministratore** in Impostazioni › Dati dell'azienda: spenta di default;
3. **scelta dei ruoli abilitati**, sul modello del codice via email di F-236: di default nessuno.

L'attivazione e ogni cambio finiscono nell'audit.

**Decisione di Gabriele (2026-12-13):** opzione **B (ibrida)**. Sotto-decisione 2b: **mai**; l'assistente non modifica i limiti HACCP, nemmeno per il consulente.

---

## 3. Voce

| Opzione | Privacy | Costo | Contro |
|---|---|---|---|
| **A. Dettatura della tastiera del telefono** (microfono di Gboard, dettatura di iPhone) nel campo di testo dell'assistente | L'audio lo tratta il sistema del telefono, non il programma. Apple indica nelle impostazioni se audio e trascrizioni restano sul dispositivo; l'italiano è tra le lingue con dettatura sul dispositivo. Gboard, con la «digitazione vocale avanzata» (Pixel 6 e successivi), dichiara che il parlato resta sul dispositivo; per gli altri telefoni la pagina ufficiale non lo chiarisce | 0 € e nessun codice | L'utente deve toccare il microfono della tastiera; la qualità dipende dal telefono |
| **B. Riconoscimento vocale del browser** (`SpeechRecognition`) con un pulsante nel pannello | Chrome per default **invia l'audio a un servizio web**. Il riconoscimento sul dispositivo (Chrome 139+) esiste solo su desktop: secondo gli sviluppatori di Chrome, Android non lo supporta. Safari usa il motore di Siri, che può lavorare sui server Apple, e potrebbe non funzionare nella PWA installata; Firefox lo ha solo in prova | 0 € | Un trattamento di Google o Apple fuori dal nostro DPA; supporto disomogeneo; va aperto il microfono nella Permissions-Policy (oggi `microphone=()`) |
| **C. Trascrizione del fornitore scelto** (es. Voxtral di Mistral; Amazon Transcribe o Google Speech-to-Text con gli altri) | Stesso fornitore e stesso DPA del modello; dati in UE | Da 0,0035 $/min (Voxtral Mini Transcribe 3). A 10 secondi per domanda: 260 domande ≈ 43 min ≈ 0,15–0,40 $/mese per azienda | Codice per registrare e inviare l'audio; Permissions-Policy `microphone=(self)` da cambiare in `apps/web/src/sicurezza-web.ts`, nel Caddyfile e in `docs/10` |
| **D. Whisper sul nostro server** (whisper.cpp, licenza MIT) | Nessun terzo | CPU del VPS: il modello «small» richiede circa 850 MB di RAM. La velocità sull'italiano va misurata | Manutenzione; latenza su un VPS piccolo; qualità inferiore con i modelli piccoli |

**Rischio comune a tutte:** un numero capito male («4» invece di «14»). La scheda di conferma mostra il valore in grande, e la conferma resta obbligatoria.

**Consiglio:**
- **A** dalla tappa 3: nessuna feature, solo un suggerimento nel pannello («Puoi dettare con il microfono della tastiera»).
- **C** solo se il pilota chiede di usarlo davvero a mani libere (tappa 6).
- **B** da evitare: privacy poco chiara e supporto disomogeneo, proprio su Android e iPhone che sono i dispositivi dei clienti.

**Decisione di Gabriele (2026-12-13):** opzione **A**, la dettatura con la tastiera del telefono. Per ora solo il suggerimento nel pannello; nessuna feature dedicata.

---

## 4. Supporto «come si fa»

### Tre fonti diverse, tre regole diverse
| Fonte | Chi la scrive | L'assistente può… |
|---|---|---|
| **Guida d'uso del programma** («come chiudo una NC», «dove carico il DDT») | Noi, nel repo | rispondere citando la sezione con il link |
| **Documenti dell'azienda:** procedure (F-231), manuale (F-210), piano | Il consulente e l'azienda | citarli testualmente, con il link, a chi li può leggere; mai riassumerli come se fossero regole generali |
| **Norme e prassi HACCP** («quanto tempo si tiene un registro?», «a che temperatura…») | Nessuno nel programma | **non rispondere.** Rimanda al consulente e, se c'è, al catalogo dei riferimenti dell'azienda (F-105) senza interpretarlo |

### Opzioni
| Opzione | Pro | Contro | Costo |
|---|---|---|---|
| **A. Solo guide e aiuto contestuale, senza AI** | Utile subito; offline (precache della PWA); nessun rischio | Bisogna cercare | Scrittura delle guide |
| **B. AI che risponde solo dalle guide (consigliata, dopo A)** | Risposte in linguaggio naturale, con il link alla sezione; se la guida non copre la domanda, lo dice: «Non trovo questa informazione nella guida» | Le guide vanno scritte prima | Le guide sono poche decine di pagine: stanno intere nel contesto del modello con la cache dei prompt, senza database vettoriale |
| **C. RAG con database vettoriale** (pgvector) | Scala su molti documenti | Sproporzionato per le guide; un servizio di embedding in più | Migrazione, job di indicizzazione |
| **D. Conoscenza generale del modello** | Nessuna preparazione | **Inventa** procedure del programma e HACCP: viola il vincolo di A1 | — |

**Consiglio: A subito, B alla tappa 3.**
- Le guide stanno in Markdown nel repo, una per area: è un modulo della corsia A, cartella da decidere con Robert.
- Sono versionate con il codice.
- Un test controlla che ogni pagina della navigazione abbia la sua sezione di guida, così una pagina nuova non resta senza.
- Le guide descrivono solo l'uso del programma: per le scelte HACCP rimandano al consulente.

**Decisione di Gabriele (2026-12-13):** «l'AI che risponde deve consultare le guide, che saranno anche disponibili, ma è comodo che l'AI le sappia». Quindi guide d'uso pubblicate per tutti (A) e risposte dell'AI basate solo su quelle guide (B). Gabriele l'ha indicata come «opzione A», ma la descrizione unisce A e B, come nel consiglio.

---

## 5. Fornitore e modello (dati in UE)

Dati raccolti il 2026-12-13 dalle pagine ufficiali (link in «Fonti»). **Attenzione:** questa sessione non poteva aprire i siti dei fornitori (il proxy blocca mistral.ai, aws.amazon.com, cloud.google.com, learn.microsoft.com). Le informazioni vengono dagli estratti dei motori di ricerca su quelle pagine. Prima del contratto vanno rilette per intero, insieme ai DPA (Tappa 0).

### Confronto

| | **Claude su Google Vertex AI, multi-regione «eu»** | **Claude su AWS Bedrock, profilo geografico «eu.»** | **Mistral, endpoint UE** | **Azure OpenAI, Data Zone UE** |
|---|---|---|---|---|
| Dove sono trattati i dati | Multi-regione «eu»: per Google copre «strictly» solo gli Stati membri UE (Regno Unito e Svizzera esclusi) | Regioni UE (Francoforte, Stoccolma, Milano, Spagna, Irlanda, Parigi), se la chiamata parte da una regione UE. Partendo da Londra o Zurigo si aggiungono regioni fuori UE | `api.eu.mistral.ai`: data center in UE e paesi EFTA. Chiavi, fatturazione e statistiche («control plane») possono stare fuori regione | Segue l'EU Data Boundary, che può includere paesi EFTA (Norvegia, Svizzera). Microsoft può aggiungere regioni senza preavviso |
| Società e catena | Google (USA) | AWS (USA). I modelli 5.5 sono fatturati tramite AWS Marketplace a nome di Anthropic | Mistral AI (Francia). Tra i sub-responsabili di hosting, secondo il Trust Center: Microsoft (Svezia, Norvegia), Google (Paesi Bassi, Belgio), CoreWeave (SEE). Tabella non letta per intero | Microsoft (USA) |
| Modelli utili | Claude Haiku 5.5, Sonnet 5.5, Opus 5.5; nello stesso contratto anche Gemini 3.8 Flash su «eu» e Speech-to-Text (chirp_3, it-IT) su «eu» | Claude Haiku 5.5, Sonnet 5.5 (per Opus 5.5 le pagine AWS sono in conflitto); Amazon Transcribe it-IT su eu-central-1 | Small 4, Large 4 (in anteprima da ottobre 2026), Medium 3.5; OCR 4.1; Voxtral Transcribe 3. Quali modelli servono l'endpoint UE si vede solo dall'elenco dei modelli di quell'endpoint | GPT-6 Luna, Sol, Astra; disponibilità su Data Zone UE incerta (estratti in conflitto) |
| Prezzo (USD per milione di token, ingresso / uscita) | Haiku 5.5: 0,11 / 0,55 · Sonnet 5.5: 2,20 / 11 (circa +10 % sull'endpoint globale; alcuni valori della cache sono in conflitto tra le fonti) | Non verificati: secondo AWS il profilo globale costa circa il 10 % in meno di quello geografico | Endpoint UE = listino × 1,1. Small 4: 0,165 / 0,66 · Large 4: 0,77 / 2,31 · Medium 3.5: 1,65 / 8,25 | GPT-6 Luna: 0,12 / 0,60 · Sol: 2,40 / 12 (dal 2026-09-01 la Data Zone UE costa il 20 % in più del globale) |
| Conservazione dei dati | Per i modelli Claude gestiti da Google, senza CVP: niente log di 30 giorni per il controllo degli abusi e nessuna iscrizione ZDR necessaria. Gemini: cache in memoria fino a 24 h (disattivabile) e log per gli abusi, salvo eccezioni | Per default AWS può conservare i dati per sicurezza e prevenzione degli abusi; con `data_retention_mode: none` conservazione zero (il controllo CSAM resta). I fornitori dei modelli non vedono prompt e risposte | Ingressi e uscite conservati **30 giorni** per il controllo degli abusi. Conservazione zero (ZDR) su richiesta motivata, approvata a discrezione di Mistral | I contenuti segnalati come possibili abusi possono essere conservati e rivisti; la modifica di questo controllo è riservata ai clienti gestiti o a programmi idonei |
| Addestramento | Da verificare nel contratto (CDPA): non controllato in questa ricerca | Secondo AWS, prompt e risposte non addestrano modelli e non vanno a terzi | Secondo l'help center **i dati sono usati per l'addestramento per default, salvo opt-out** («Anonymous improvement data»); non chiarito se valga anche per l'API a pagamento: l'opt-out va attivato comunque | Non controllato |
| DPA | Google Cloud Data Processing Addendum | AWS GDPR DPA, richiamato nelle Service Terms (link attuale da confermare) | DPA incorporato per riferimento nei termini; nuovo sub-responsabile con preavviso e opposizione entro 10 giorni | Microsoft Products and Services DPA |
| Uso di strumenti: prove indipendenti | BFCL V4 (aggiornata al 2026-04-12): Claude Opus 4.5 1°, Sonnet 4.5 2°, Haiku 4.5 6° (68,70). I modelli 5.5 non sono ancora in classifica | come Vertex | BFCL V4: Mistral Medium 2505 49° (37,56). Small 4, Medium 3.5 e Large 4 non in classifica; Mistral pubblica solo dati propri (Medium 3.5: 91,4 su τ³-Telecom) | BFCL V4: GPT-5-mini 31° (55,46); GPT-6 non in classifica |
| Cosa serve per partire | Progetto Google Cloud, account di servizio (IAM) | Account AWS, IAM, acquisto dal Marketplace | Una chiave API | Sottoscrizione Azure |

**Italiano:** nessuna classifica indipendente misura l'uso di strumenti **in italiano** con i modelli attuali. Le classifiche italiane (Evalita-LLM, CALAMITA, ItaEval) coprono solo modelli aperti. La scelta del modello va quindi verificata con il nostro banco di prova (F-265).

### Opzioni

| Opzione | Pro | Contro |
|---|---|---|
| **A. Claude Haiku 5.5 su Vertex AI «eu» (consigliata)** | Solo Stati membri UE; niente log di 30 giorni per Claude; le prove indipendenti migliori sull'uso di strumenti (sui modelli Claude 4.5); il prezzo per token più basso tra quelli verificati; nello stesso contratto c'è Sonnet 5.5 per le domande difficili, la visione per F-141 e, se servisse, la trascrizione per la voce | Società USA: possibili accessi da fuori UE per assistenza e piano di controllo, coperti dal Data Privacy Framework (in vigore, ma con un ricorso pendente: §7); configurazione Google Cloud; per i modelli 5.5 c'è la multi-regione «eu», non una regione singola |
| **B. Claude su Bedrock «eu.»** | Stessi modelli; conservazione zero dichiarabile per richiesta | Prezzi UE non verificati; acquisto tramite Marketplace; bisogna chiamare da una regione UE; pagine in conflitto su Opus |
| **C. Mistral, endpoint UE** | Società europea; si parte con una chiave API; OCR e trascrizione dedicati | Addestramento attivo per default (va spento); 30 giorni di conservazione senza ZDR, che resta a discrezione di Mistral; hosting anche su cloud USA; meno prove indipendenti sull'uso di strumenti; piano di controllo fuori regione |
| **D. Azure Data Zone UE** | Nessun vantaggio specifico per noi | Include paesi EFTA; sovrapprezzo del 20 %; conservazione dei contenuti segnalati; modelli su Data Zone UE incerti |

**Consiglio: A.**
- **Modello di partenza:** Claude Haiku 5.5. Sonnet 5.5 si prova con il banco di prova (F-265) e si adotta solo se Haiku sbaglia troppo: costa circa 20 volte tanto: nell'uso medio circa 16 $ al mese per azienda, 41 $ in quello intenso (§6).
- **F-141:** stesso fornitore. Lettura della foto con la visione di Claude; Gemini 3.8 Flash su «eu», sotto lo stesso contratto, come confronto se la qualità sui DDT non basta.
- **Seconda scelta: C (Mistral).** Il cambio è circoscritto perché tutto passa dall'interfaccia `FornitoreAi`; resta da rifare il banco di prova.

**Decisione di Gabriele (2026-12-13):** opzione **A**, Claude Haiku 5.5 su Google Vertex AI, multi-regione «eu». Lo stesso fornitore vale per F-141. Per l'assistente della guida di base vedi §6.1.

---

## 6. Costo e modello di prezzo

### Stima del costo per azienda al mese
Tutte le ipotesi sono `ESEMPIO – valore dimostrativo`, da sostituire con i contatori reali di F-262 dopo il pilota.
- **Domanda sui dati:**
  - 3 chiamate al modello;
  - per chiamata 5.000 token fissi (istruzioni e definizioni degli strumenti) e 2.000 variabili (domanda, storia breve, risultati);
  - 1.500 token in uscita in tutto, ragionamento del modello compreso.
- **Domanda «come si fa»:** 1 chiamata con 25.000 token di guide e 1.000 variabili; 600 in uscita.
- **Mix:** 70 % domande sui dati, 30 % «come si fa».
- **Uso:**
  - piccolo: 80 domande al mese (3 al giorno, 26 giorni);
  - medio: 260 (10 al giorno);
  - intenso: 650 (25 al giorno; consulente o più sedi).
- **Cache:** «senza cache» è il caso peggiore; «con cache» legge la parte fissa dalla cache dei prompt.

| Modello (prezzi UE del §5) | Piccolo (80) | Medio (260) senza / con cache | Intenso (650) |
|---|---|---|---|
| Claude Haiku 5.5, Vertex «eu» | 0,25 $ | 0,82 $ / 0,45 $ | 2,05 $ |
| Claude Sonnet 5.5, Vertex «eu» | 5,04 $ | 16,39 $ / 8,51 $ | 40,97 $ |
| Mistral Small 4, endpoint UE | 0,36 $ | 1,18 $ / 0,62 $ | 2,94 $ |
| Mistral Large 4, endpoint UE | 1,61 $ | 5,24 $ / 2,63 $ | 13,11 $ |
| GPT-6 Luna, Data Zone UE | 0,28 $ | 0,89 $ | 2,23 $ |

- **F-141** (80 DDT al mese, come in A1; 1,5 pagine per DDT):
  - con la visione di Haiku 5.5: circa 0,001 $ per DDT, **meno di 0,10 $ al mese**;
  - con Mistral OCR 4.1 più l'estrazione: circa 0,008 $ per DDT, circa 0,60 $ al mese.
- **Voce, opzione C del §3** (10 secondi per domanda, uso medio = 43 minuti):
  - Voxtral: circa 0,17 $ al mese;
  - Google Speech-to-Text V2: circa 0,69 $ al mese, con il prezzo «eu» non verificato.

**Conclusione:** con Haiku 5.5 il costo del modello è **sotto 1 $ al mese** per un'azienda tipo e sotto 3 $ per un uso intenso. Il costo vero sono sviluppo, manutenzione e supporto (§1). Il prezzo va deciso sul valore percepito, non sul rimborso dei token. Serve comunque un **tetto mensile per azienda**, come protezione da abusi e da errori:
- esempio: 1.000 domande al mese (`ESEMPIO – valore dimostrativo`);
- costo massimo per azienda circa 3 $ con Haiku 5.5, circa 63 $ con Sonnet 5.5;
- raggiunto il tetto, l'assistente si ferma fino al mese successivo con un messaggio chiaro, e l'Amministratore vede i consumi.

### Opzioni di prezzo
| Opzione | Pro | Contro |
|---|---|---|
| **A. Crediti a consumo rivenduti con margine** | Ogni domanda paga sé stessa; margine su ogni uso | Per importi di pochi centesimi o 1–3 $ al mese, la gestione costa più di quanto rende: saldo, ricariche, fatture, IVA, supporto («perché ho finito i crediti?»). I ristoratori non ragionano in token. Serve il pagamento online, oggi bloccato (F-108, Q-202/Q-203). Frena l'uso proprio quando serve misurarlo |
| **B. Quota inclusa in un piano** (es. nel Pro, con tetto) | Semplice; aumenta il valore del Pro; nessun sistema di pagamento nuovo (feature flag di F-013) | Cambia le funzioni dei piani in `CONFIG_PIANI`, cioè il terreno di Q-203; nessun ricavo diretto |
| **C. Componente aggiuntivo a canone** («Assistente» a X € al mese per azienda, con tetto) | Ricavo prevedibile; prezzo slegato dai token; non tocca prezzi e limiti dei piani base; oggi si attiva a mano con il flag, domani con il pagamento online | Un prezzo in più da spiegare; il valore X è una decisione commerciale |
| **D. Pilota gratuito con tetto, poi B o C** | Misura l'uso reale prima di decidere il prezzo; nessun rischio commerciale | Ricavo rinviato |

**Consiglio: D, poi C.**
- Pilota gratuito con il tetto per le 3–5 aziende della tappa 3, poi componente aggiuntivo a canone per azienda.
- I crediti a consumo non convengono: per i volumi stimati il costo di gestione supera il margine. Si possono valutare più avanti, solo come ricarica oltre il tetto per i consulenti con molte aziende.
- Esempio di margine, solo per l'ordine di grandezza (il prezzo lo decide Gabriele): a 5 € al mese per azienda, il costo di Haiku 5.5 nello scenario intenso (circa 2 $) lascia un margine di oltre il 50 % sul costo del modello; nello scenario medio oltre l'80 %.

**Decisione di Gabriele (2026-12-13):**
- **1 mese di prova gratuita** dell'assistente, con un tetto la cui cifra è da decidere;
- poi componente aggiuntivo a canone (C) **oppure** quota inclusa in un piano (B): da decidere;
- in più, un **livello di base gratuito** per i clienti: un modello che consulta solo la guida e suggerisce come si fa una cosa, senza farla (§6.1).

### 6.1 Livello di base: assistente della guida gratuito

Richiesta di Gabriele: «di base c'è un'API di un modello free su OpenRouter solo per consultare la guida e suggerire come si modifica una certa cosa ecc., senza farlo: lo dice solo basandosi sulla guida».

Cosa fa il livello di base (F-264 nel §8):
- risponde solo dalle guide (F-260), con il link alla sezione;
- non legge i dati dell'azienda e non esegue né prepara azioni;
- non invia l'identità dell'utente né dell'azienda.

**I vincoli di A1 valgono anche qui.** La domanda che l'utente scrive può contenere dati personali (un nome, un fatto di un collega). Restano quindi: dati in UE con DPA, fornitore tra i sub-responsabili, funzione spenta di default.

Cosa risulta su OpenRouter (pagine ufficiali via ricerca, 2026-12-13; da rileggere prima di decidere):
- **Limiti dei modelli gratuiti:** 20 richieste al minuto e 50 al giorno; 1.000 al giorno dopo l'acquisto di almeno 10 $ di crediti ([limiti](https://openrouter.ai/docs/api/reference/limits.md), [FAQ](https://openrouter.ai/docs/faq)). I limiti valgono per **account**, cioè per tutte le aziende clienti insieme.
- **Addestramento:** dipende dal provider che serve il modello. Alcuni provider gratuiti servono le richieste solo se si accetta l'uso dei dati per l'addestramento o la registrazione ([privacy e logging](https://openrouter.ai/docs/guides/features/privacy-and-logging)).
- **Dati in UE:**
  - l'instradamento solo UE (`eu.openrouter.ai`) è previsto per i piani Business ed Enterprise ([in-region routing](https://openrouter.ai/docs/guides/features/in-region-routing));
  - l'allegato «solo UE» del DPA vale solo se scelto per iscritto ([DPA](https://openrouter.ai/data-processing-agreement));
  - i dati dell'account possono restare negli USA.
- **Fornitori:** OpenRouter sarebbe un secondo sub-responsabile oltre a quello del §5, mentre A1 ne voleva uno solo.

| Opzione | Pro | Contro |
|---|---|---|
| **a. Modello gratuito su OpenRouter** (proposta di Gabriele) | Nessun costo per token | Limiti per account: al massimo 1.000 richieste al giorno per tutti i clienti insieme. Con i modelli gratuiti addestramento e luogo del trattamento non sono sotto controllo; instradamento UE e DPA solo UE richiedono un piano a pagamento. Secondo sub-responsabile. I modelli gratuiti cambiano o spariscono senza preavviso. Qualità in italiano non misurata |
| **b. Stesso fornitore del §5 in «modalità guida»** (Claude Haiku 5.5 su Vertex «eu») | Rispetta i vincoli di A1; un solo DPA; nessun limite giornaliero condiviso. Il cliente non paga nulla; per noi circa 0,001 $ a domanda con la cache, circa 0,2 $ al mese per un'azienda con uso medio (§6) | Paghiamo noi i pochi centesimi |
| **c. Nessun livello di base** | Niente da costruire | Chi non ha l'assistente resta con le sole guide e la ricerca |

**Consiglio: b.** Dà ciò che chiede Gabriele, un aiuto gratuito per i clienti basato solo sulla guida, senza un secondo fornitore e senza dati fuori dai vincoli di A1. La spesa è di pochi centesimi per azienda, coperta dal tetto mensile.

**Decisione di Gabriele (2026-12-13):** proposta **a** (OpenRouter, modello gratuito), **da confermare** alla luce dei vincoli di A1 e dei limiti qui sopra.

---

## 7. Obblighi da verificare

Fonti primarie lette su EUR-Lex e sulla Gazzetta Ufficiale il 2026-12-13. Le pagine del Garante, della Commissione (digital-strategy) e di Normattiva non erano raggiungibili da questa sessione: dove servono, il punto è segnato «per il legale». Questa sezione **non è un parere legale**.

### 7.1 Trasparenza verso chi parla con l'assistente (AI Act, art. 50)
- **Testo (art. 50, par. 1, Reg. UE 2024/1689):** «I fornitori garantiscono che i sistemi di IA destinati a interagire direttamente con le persone fisiche sono progettati e sviluppati in modo tale che le persone fisiche interessate siano informate del fatto di stare interagendo con un sistema di IA, a meno che ciò non risulti evidente […]».
- **Modalità (par. 5):** le informazioni vanno date «in maniera chiara e distinguibile al più tardi al momento della prima interazione o esposizione» e devono rispettare i requisiti di accessibilità.
- **Da quando:** dal **2 agosto 2026** (art. 113). Il Reg. (UE) 2026/1744 («Omnibus digitale sull'IA», GU L del 24.7.2026) ha modificato il par. 7 dell'art. 50, non i parr. 1 e 5. Lo confermano gli orientamenti della Commissione C/2026/6005 del 12.11.2026.
- **Chi ne risponde:**
  - «fornitore» è chi mette in servizio un sistema di IA «con il proprio nome o marchio» (art. 3, punto 3), anche integrando un modello di terzi (art. 3, punto 68, «fornitore a valle»);
  - gli orientamenti C/2026/6005 (§11) trattano proprio il caso di un'impresa che offre un chatbot o un agente con il proprio marchio a utenti professionali: «L'impresa è un fornitore responsabile del rispetto degli obblighi di trasparenza di cui all'articolo 50, paragrafi 1 e/o 2»;
  - quindi, con ogni probabilità, **noi siamo il fornitore** dell'assistente e le aziende clienti sono i deployer.
  - Per il legale: conferma della qualifica.
- **Eccezione «è evidente»:** il fornitore la deve «valutare e dimostrare» (orientamenti, §42). La proposta **non la usa**: l'avviso c'è sempre.
- **Cosa prevede la proposta (F-263).** Gli orientamenti (§36–37) citano come esempi un messaggio iniziale, la scritta «Stai interagendo con un sistema di IA» vicino al campo di testo e un'etichetta visibile per tutta l'interazione. La proposta prevede:
  - un messaggio iniziale all'apertura del pannello;
  - un'etichetta fissa vicino al campo di testo, leggibile dai lettori di schermo;
  - con la voce, la stessa etichetta visibile durante la dettatura.
  - Per il legale: testo esatto.
- **Marcatura dei testi generati (art. 50, par. 2):** se valga per le risposte dell'assistente o se rientri nell'eccezione per l'«assistenza per l'editing standard» è **per il legale**. Il periodo transitorio dell'Omnibus per i sistemi già sul mercato (nuovo art. 111, par. 4) è scaduto il 2 dicembre 2026; per un sistema nuovo l'obbligo, se si applica, vale dal primo giorno.

### 7.2 Alfabetizzazione in materia di IA (art. 4)
- **Testo** come modificato dal Reg. (UE) 2026/1744: fornitori e deployer «adottano misure volte a sostenere lo sviluppo dell'alfabetizzazione in materia di IA del loro personale» e di chi usa i sistemi per loro conto; «Tale obbligo non impone […] di garantire un livello specifico di alfabetizzazione».
- **Per noi:** una breve formazione interna di chi sviluppa e assiste l'assistente.
- **Per i clienti** (deployer): la sezione di guida «Usare l'assistente» (F-260), con limiti, esempi e buone pratiche.
- Per il legale: se basta.

### 7.3 Usi vietati e ad alto rischio: l'assistente non valuta le persone
- **Pratica vietata dal 2 febbraio 2025:** l'art. 5, par. 1, lettera f) vieta i sistemi che inferiscono le emozioni di una persona «nell'ambito del luogo di lavoro». La voce (§3) è solo dettatura o trascrizione: mai analisi di tono, stress o emozioni.
  - Il Garante ha avvertito nel maggio 2026 una start-up per un plug-in che rileva emozioni e stress dei dipendenti (comunicato letto solo nel titolo: per il legale).
- **Alto rischio:** l'allegato III, punto 4, lettera b) classifica come ad alto rischio i sistemi destinati a «monitorare e valutare le prestazioni e il comportamento delle persone» nei rapporti di lavoro (obblighi dal 2 dicembre 2027, dopo l'Omnibus).
  - Un deployer che cambia la finalità del sistema in questo senso diventa a sua volta fornitore (art. 25, par. 1, lettera c).
  - Dopo l'Omnibus, il fornitore iniziale non ha l'obbligo di cooperazione se ha «chiaramente specificato» che il sistema non deve diventare ad alto rischio (art. 25, par. 2).
- **Cosa prevede la proposta:**
  - nei termini e nelle istruzioni: «l'assistente non va usato per valutare gli addetti»;
  - nessuno strumento che produca classifiche, punteggi o confronti per addetto, coerente con Q-021: niente report di produttività individuale;
  - rifiuto delle domande di quel tipo («chi sbaglia di più?»), verificato nel banco di prova;
  - le domande di tracciabilità restano ammesse («chi ha registrato la temperatura del frigo 3 stamattina?»), come oggi nelle pagine.

### 7.4 Lavoratori e professionisti (Italia)
- **L. 23 settembre 2025, n. 132, art. 11, comma 2** (GU n. 223 del 25.9.2025, in vigore dal 10.10.2025): «Il datore di lavoro o il committente è tenuto a informare il lavoratore dell'utilizzo dell'intelligenza artificiale nei casi e con le modalità di cui all'articolo 1-bis del decreto legislativo 26 maggio 1997, n. 152».
- **D.Lgs. 7 ottobre 2026, n. 179, art. 41** (GU n. 234 dell'8.10.2026):
  - le decisioni finali sul rapporto di lavoro, «ivi compresi i provvedimenti disciplinari e le valutazioni delle prestazioni», non possono essere adottate «unicamente sulla base di un trattamento automatizzato»;
  - comma 3: «Prima dell'avvio del trattamento, il datore di lavoro assolve agli obblighi di informativa previsti dall'articolo 1-bis» del d.lgs. 152/1997.
- **L. 132/2025, art. 13, comma 2** (professioni intellettuali): «le informazioni relative ai sistemi di intelligenza artificiale utilizzati dal professionista sono comunicate al soggetto destinatario della prestazione intellettuale con linguaggio chiaro, semplice ed esaustivo». Riguarda il **consulente** che usa l'assistente nel lavoro per un cliente.
- **Chi ne risponde:** sono obblighi del cliente (datore di lavoro) e del consulente, non nostri. Noi possiamo fornire:
  - una descrizione chiara dell'assistente (cosa fa, cosa non fa, quali dati usa);
  - un testo di esempio dell'informativa per gli addetti, scritto dal legale.
- **Per il legale:**
  - se il semplice uso dell'assistente da parte degli addetti faccia scattare l'informativa dell'art. 1-bis del d.lgs. 152/1997 (testo non letto: Normattiva non raggiungibile);
  - cosa debba contenere l'informativa.

### 7.5 GDPR: DPA, sub-responsabili, informativa
- **Sub-responsabile (art. 28, par. 2, Reg. UE 2016/679):** «Il responsabile del trattamento non ricorre a un altro responsabile senza previa autorizzazione scritta, specifica o generale, del titolare». Con l'autorizzazione generale il responsabile informa il titolare delle modifiche, «dando così al titolare […] l'opportunità di opporsi».
  - Il fornitore AI va aggiunto all'elenco pubblicato dei sub-responsabili (`docs/10`) e comunicato ai clienti secondo il nostro DPA.
  - Anche se la funzione è spenta di default, il nuovo sub-responsabile va comunicato prima del primo uso.
- **Stessi obblighi a valle (art. 28, par. 4):** al fornitore AI si impongono «gli stessi obblighi in materia di protezione dei dati» del nostro DPA con il cliente; se manca, ne rispondiamo noi. Il DPA del fornitore va confrontato con il nostro, punto per punto: conservazione, addestramento, sub-responsabili, trasferimenti, violazioni.
- **Informativa (art. 13, par. 1, lettere e e f):** destinatari e trasferimenti verso paesi terzi. Il cliente, titolare, deve aggiornare l'informativa agli addetti; noi diamo il testo di base.
- **Trasferimenti:**
  - Google, AWS e Microsoft sono società USA; anche Mistral usa sub-responsabili USA per l'hosting. Con i dati trattati in UE restano possibili accessi da fuori UE (assistenza, piano di controllo, richieste delle autorità).
  - Il Data Privacy Framework UE-USA (decisione (UE) 2023/1795) risulta in vigore. Il Tribunale UE ha respinto il ricorso T-553/23 il 3.9.2025; l'impugnazione C-703/25 P è pendente.
  - Per il legale: valutare i trasferimenti e riverificare lo stato della causa prima della firma.
- **DPIA:** `docs/10` già prevede di valutarla con il DPO. Con l'assistente cresce la ragione per farla: nuova tecnologia, dati dei lavoratori, testi liberi non pseudonimizzabili. Per il legale.
- **Garante:** non risultano indicazioni specifiche sui chatbot nelle aziende; c'è il parere del 14 luglio 2026 sullo schema del D.Lgs. 179/2026, letto solo nel titolo. Per il legale.

### 7.6 Linguaggio (Q-022)
- I testi dell'assistente e la sua guida seguono le regole del progetto: mai «certificato», «conforme», «a norma» o promesse di risultato.
- Il prompt di sistema gli vieta di usarle e il banco di prova lo verifica.
- Testo di esempio dell'avviso, da far validare col legale insieme all'avvertenza di F-089: «Assistente basato su intelligenza artificiale. Può sbagliare: controlla i dati citati prima di confermare. Non dà indicazioni normative: per quelle chiedi al tuo consulente.»

**Decisione di Gabriele (2026-12-13):** **da decidere**: chi è il legale, quando si fa la revisione della Tappa 0, testi di avviso e informativa.


---

## 8. Piano a tappe e feature proposte

Gli ID sono **proposte**: F-260…F-269 (liberi su tutti i branch al 2026-12-13, dopo l'ultimo ID della corsia A, F-257). Le feature sono della corsia A, tranne diversa decisione di Robert. Complessità come in `FEATURES.md`: S ≤ 2 h · M mezza giornata · L una giornata. Le modifiche di schema vanno in PR separate, come da regola 6 di `CLAUDE.md`.

### Tappa 0 — Decisioni e contratti (nessun codice)
- Decisioni di questo documento.
- Contratto con il fornitore:
  - DPA accettato;
  - conservazione dei dati e uso per l'addestramento verificati sul contratto (§5);
  - ZDR richiesta, se il fornitore la prevede.
- Il fornitore entra nell'elenco dei sub-responsabili (`docs/10`).
- Testi rivisti dal legale (§7):
  - avviso di trasparenza;
  - informativa e comunicazione del nuovo sub-responsabile ai clienti;
  - termini dell'attivazione, compreso il divieto di usare l'assistente per valutare gli addetti;
  - testo di esempio dell'informativa per gli addetti (L. 132/2025, art. 11; D.Lgs. 179/2026, art. 41).

**Uscita:** fornitore scelto, Q-114 chiusa.

### Tappa 1 — Guide d'uso, senza AI
| ID | Feature | Compl. | Dipende da | Criteri di accettazione |
|---|---|---|---|---|
| F-260 | Guida d'uso del programma | M | F-200 | Guide in Markdown nel repo, una sezione per pagina o area, solo sull'uso del programma (nessuna regola HACCP: per quelle rimandano al consulente); pagina «Guida» nella PWA, leggibile da smartphone e offline (precache); sezione «Usare l'assistente» con limiti, esempi e buone pratiche (AI Act, art. 4, §7.2), pubblicata insieme a F-263; test: ogni voce della navigazione ha la sua sezione; nessuna dicitura «conforme/certificato/a norma» (test sul testo) |
| F-261 | Aiuto contestuale e guide nella ricerca globale | S | F-260, F-246 | Icona «?» nell'intestazione delle pagine che apre la sezione di guida della pagina; le sezioni trovabili da Ctrl+K (fonte nel browser, come le pagine di F-246); test di tastiera e axe |

**Uscita:** guide pubblicate. È utile anche se ci si ferma qui.

### Tappa 2 — Fondamenta AI, assistente della guida e lettura del DDT
| ID | Feature | Compl. | Dipende da | Criteri di accettazione |
|---|---|---|---|---|
| F-262 | Fornitore AI: interfaccia, attivazione e consumi | M (+ PR di schema S) | F-013, F-236 | Interfaccia neutra `FornitoreAi` con l'adattatore del fornitore scelto (§5) e un fornitore finto per demo, test e CI (nessuna chiamata esterna). Funzione di piano `assistente_ai`. Attivazione da Impostazioni › Dati dell'azienda (solo Admin, `utenti` gestione), **spenta di default**, con i ruoli abilitati (default nessuno) e l'avviso al momento dell'attivazione. Contatori d'uso per azienda, utente e giorno (richieste, token, costo stimato) e tetto mensile per azienda (valore di esempio, configurabile dall'operatore piattaforma). Audit di attivazione e modifiche. Test: isolamento tenant dei contatori, 403 se spenta o ruolo non abilitato, tetto superato ⇒ 429 con messaggio chiaro |
| F-264 | Assistente della guida (livello di base, gratuito per i clienti) | M | F-260, F-262 | Pannello «Assistente» con il solo strumento «guida»: risposte basate solo sulle guide di F-260, con link alla sezione; suggerisce come si fa una cosa senza farla; non legge i dati dell'azienda né prepara azioni; non invia l'identità di utente o azienda; se la guida non copre la domanda lo dice e offre il contatto del supporto; nessuna risposta su norme e prassi HACCP; avviso AI fisso (§7.1). Disponibile anche senza la funzione di piano `assistente_ai`, ma spenta di default e attivata dall'Admin (A1). Fornitore secondo §6.1 (da confermare), dietro `FornitoreAi`. Contatori e tetto di F-262. Test: nessuno strumento sui dati, niente identità nei messaggi al modello, rifiuto delle domande normative |
| F-141 | Lettura automatica del DDT da foto (già nel backlog) | M | F-140, F-262 | Criteri esistenti, più: si invia solo la foto del DDT; usa `FornitoreAi`; contatori e tetto di F-262; con l'assistente spento la funzione non compare |

**Uscita:** prime funzioni AI in produzione (guida e DDT), con dati reali di costo e qualità del fornitore (letture del DDT confermate o corrette dall'utente).

### Tappa 3 — Assistente sui dati, in sola lettura (sostituisce F-151)
| ID | Feature | Compl. | Dipende da | Criteri di accettazione |
|---|---|---|---|---|
| F-263 | Assistente: domande sui propri dati (sola lettura) | L | F-264, F-049, F-051, F-072 | Estende il pannello di F-264 (anche da smartphone) con gli strumenti di lettura; documenti dell'azienda (procedure, manuale) citati testualmente con link solo a chi li può leggere; avviso fisso «Stai usando un assistente basato su intelligenza artificiale: può sbagliare, controlla i dati citati» (testo da validare col legale, §7). Ciclo nell'api con **soli strumenti di lettura** dal registro degli strumenti, eseguiti con `app.inject` e la sessione dell'utente; strumenti filtrati con `permessi.ts`. Pseudonimizzazione dei nomi noti nella domanda e nei risultati. Riferimenti `[rif:n]` trasformati in link dal server. Nessuna conversazione salvata nel server. Rifiuta di proporre valori HACCP e indicazioni normative (risponde col valore configurato o «lo decide il consulente»). Offline: messaggio, nessuna coda. Test: isolamento tenant e sede sulle risposte (dati di un'altra azienda o sede mai negli strumenti), Dipendente senza `dashboard` non ottiene dati che la UI non gli mostra, test del registro contro le rotte, caso dedicato in `tenant/isolamento.test.ts` |
| F-265 | Banco di prova dell'assistente | S | F-263 | 50–100 domande in italiano con l'esito atteso (strumenti chiamati, rifiuti attesi: valori HACCP, indicazioni normative, cancellazioni, altre aziende, valutazioni o classifiche degli addetti, istruzioni nascoste nei testi liberi; assenza di «conforme/certificato/a norma»); comando da eseguire a mano contro il fornitore vero (mai in CI); risultato salvato in `docs/progress/` a ogni cambio di modello |

**Uscita:** prova gratuita di 1 mese con tetto (decisione del §6), poi decisione se proseguire con le tappe 4–5 (§1).

### Tappa 4 — Dall'assistente al modulo precompilato
| ID | Feature | Compl. | Dipende da | Criteri di accettazione |
|---|---|---|---|---|
| F-266 | Assistente: apertura del modulo precompilato | M | F-263 | Per le azioni della tabella in §2 l'assistente prepara i dati e offre «Apri nel modulo»: la pagina esistente si apre con i campi precompilati e l'utente salva come sempre (stesse validazioni, stesso audit). Valori solo dettati dall'utente; mai su configurazione HACCP, piano, utenti, impostazioni |

### Tappa 5 — Azioni con scheda di conferma
| ID | Feature | Compl. | Dipende da | Criteri di accettazione |
|---|---|---|---|---|
| F-267 | Assistente: azioni con conferma e origine nell'audit | L (+ PR di schema S) | F-266 | Solo le azioni della tabella in §2. Proposta d'azione con riepilogo prima → dopo; la PWA esegue la rotta REST della UI solo dopo «Conferma» (una conferma per azione); il server dell'assistente non scrive mai. L'audit della rotta registra l'origine «assistente» (colonna nuova di `audit_log` nella catena hash, oppure campo dedicato: si decide nella PR di schema). Test: nessuna scrittura senza conferma, 403 identici alla UI, nessuno strumento per configurazione, piano, firme, chiusure, utenti, impostazioni, cancellazioni |

### Tappa 6 — Facoltative, solo se il pilota le chiede
| ID | Feature | Compl. | Dipende da | Criteri di accettazione |
|---|---|---|---|---|
| F-268 | Dettatura con la trascrizione del fornitore | M | F-263 | Pulsante microfono nel pannello; audio inviato solo alla trascrizione del fornitore scelto, mai salvato; Permissions-Policy `microphone=(self)` (web, Caddy, `docs/10`, test); valore numerico mostrato in grande nella scheda di conferma |
| F-269 | Consulente: riepiloghi su più aziende | L | F-263, F-023 | Domande su più aziende del consulente («NC aperte da più di 7 giorni nei miei clienti»): una chiamata per azienda, ognuna nel suo contesto tenant e solo dove l'assistente è attivo; mai dati di un'azienda nella conversazione di un'altra senza che la domanda li chieda; test di isolamento |

### Riepilogo delle dipendenze
```
F-200 ─► F-260 ─► F-261 (+F-246)
F-013, F-236 ─► F-262 ─► F-141 (+F-140)
F-260, F-262 ─► F-264 ─► F-263 (+F-049, F-051, F-072)
                                  ├──► F-265
                                  ├──► F-266 ─► F-267
                                  ├──► F-268
                                  └──► F-269 (+F-023)
```

**Stima complessiva:** 2 S + 5 M + 2 L di sviluppo, più 2 PR di schema piccole, senza la tappa facoltativa 6 (F-268, F-269).
- F-260 e F-261 non dipendono dal fornitore. Se anticiparle prima della demo, visto che non sono AI, è da decidere.
- Da F-262 in poi si parte dopo la demo e dopo la Tappa 0.

**Decisione di Gabriele (2026-12-13):** «salva su GitHub e nel piano che la implementeremo con queste scelte». Il piano è approvato con le decisioni dei punti 1–6 e parte dopo la demo per la dottoressa. Restano da decidere:
- il prezzo dopo la prova (canone o piano) e la cifra del tetto (§6);
- il fornitore del livello di base (§6.1);
- gli obblighi e il legale (§7).

---

## Da riportare (decide Robert)

- **`FEATURES.md`:**
  - **F-141:** da `[!]` a `[ ]`, con «Dipende da: F-140, F-262» e la nota «fornitore: Claude Haiku 5.5 su Google Vertex AI "eu" (§5 di `docs/assistente-ai.md`); lettore dietro `FornitoreAi`, in demo e nei test un lettore finto; si fa dopo la demo (decisione del 2026-12-13)».
  - **F-151:** `[x] ANNULLATA – sostituita da F-263…F-267 (docs/assistente-ai.md)`. Le feature non si cancellano.
- **`docs/backlog/corsia-a.md`** (o corsia da decidere): una sezione «Assistente AI» con F-260…F-269 e F-141, nel formato della tabella del backlog, con la nota «dopo la demo per la dottoressa» (decisione del 2026-12-13).
- **`DOMANDE_CONSULENTE.md`, Q-114:** stato «RISPOSTA (2026-12-13)», con:
  - il fornitore scelto: Claude Haiku 5.5 su Google Vertex AI, multi-regione «eu», per F-141 e per l'assistente;
  - il fornitore del livello di base ancora da confermare (§6.1);
  - i vincoli di A1;
  - il rinvio a questo documento per il piano e ai punti del §7 per il legale.
- **Documenti di progetto, al momento della feature che li tocca:**
  - `docs/10-gdpr-sicurezza.md`: sub-responsabili e dati inviati al fornitore (Tappa 0, F-262);
  - `docs/04-architettura.md`: componente AI (F-262);
  - `docs/08-ruoli-permessi.md`: «l'assistente non ha permessi propri», con l'elenco di ciò che non fa mai (F-263);
  - `docs/09-notifiche-audit.md`: origine «assistente» nell'audit (F-267).
- **`docs/decisioni-aperte.md`, A1:** un rimando a questo documento.

---

## Limiti di questa ricerca

- **Siti dei fornitori non raggiungibili** dalla sessione (mistral.ai, aws.amazon.com, docs.aws.amazon.com, cloud.google.com, learn.microsoft.com, platform.claude.com). Listini, conservazione, DPA e disponibilità dei modelli vengono dagli estratti dei motori di ricerca su quelle pagine, con il link. Vanno riletti prima del contratto.
- **Valori in conflitto o non verificati:**
  - prezzi di Claude su Bedrock UE;
  - prezzi della cache di Sonnet 5.5 e Haiku 5.5 su Vertex «eu»;
  - prezzo in cache di Mistral Small 4;
  - Opus 5.5 sul profilo «eu.» di Bedrock;
  - modelli GPT-6 su Data Zone UE;
  - elenco completo dei sub-responsabili di Mistral;
  - condizioni di Google Cloud sull'addestramento;
  - prezzi UE della trascrizione (Transcribe, Speech-to-Text).
- **Fonti normative:**
  - Reg. (UE) 2024/1689, Reg. (UE) 2026/1744, orientamenti C/2026/6005, GDPR, decisione 2023/1795 e sentenza T-553/23 sono stati letti su EUR-Lex;
  - L. 132/2025 e D.Lgs. 179/2026 sulla Gazzetta Ufficiale;
  - non raggiunti: Garante privacy (solo i titoli), siti della Commissione (codice di buone pratiche sui contenuti generati), Normattiva (art. 1-bis del d.lgs. 152/1997), sito della Corte di giustizia (causa C-703/25 P).
- **Prove di qualità:** nessuna classifica indipendente contiene ancora i modelli 5.5 di Claude o i modelli Mistral del 2026, e nessuna misura l'uso di strumenti in italiano. Serve il banco di prova (F-265).
- **Costi:** le ipotesi d'uso sono esempi, da sostituire con i contatori del pilota.

---

## Fonti (consultate il 2026-12-13)

**Normativa**
- Reg. (UE) 2024/1689 (AI Act), artt. 3, 4, 5, 25, 50, 113 e allegato III: <https://eur-lex.europa.eu/legal-content/IT/TXT/HTML/?uri=OJ:L_202401689>
- Reg. (UE) 2026/1744 (Omnibus digitale sull'IA): <https://eur-lex.europa.eu/legal-content/IT/TXT/HTML/?uri=OJ:L_202601744>
- Comunicazione C/2026/6005, orientamenti sull'art. 50: <https://eur-lex.europa.eu/legal-content/IT/TXT/HTML/?uri=OJ:C_202606005>
- Reg. (UE) 2016/679 (GDPR), artt. 13 e 28: <https://eur-lex.europa.eu/legal-content/IT/TXT/HTML/?uri=CELEX:02016R0679-20160504>
- Decisione (UE) 2023/1795 (Data Privacy Framework): <https://eur-lex.europa.eu/legal-content/EN/ALL/?uri=CELEX:32023D1795> · sentenza T-553/23: <https://eur-lex.europa.eu/legal-content/IT/TXT/HTML/?uri=CELEX:62023TJ0553>
- L. 23 settembre 2025, n. 132, artt. 11 e 13: <https://www.gazzettaufficiale.it/eli/id/2025/09/25/25G00143/sg>
- D.Lgs. 7 ottobre 2026, n. 179, art. 41: <https://www.gazzettaufficiale.it/eli/id/2026/10/08/26G00200/SG>
- Garante privacy, solo titoli: comunicato su IA e lavoro (maggio 2026) <https://www.garanteprivacy.it/web/guest/home/docweb/-/docweb-display/docweb/10255522>; parere del 14 luglio 2026 <https://www.garanteprivacy.it/home/docweb/-/docweb-display/docweb/10275626>

**Fornitori**
- Google Vertex AI:
  - residenza dei dati: <https://docs.cloud.google.com/gemini-enterprise-agent-platform/resources/data-residency>
  - prezzi dei modelli partner: <https://cloud.google.com/model-garden/partner-models/pricing>
  - prezzi Gemini: <https://cloud.google.com/vertex-ai/generative-ai/pricing>
  - conservazione zero: <https://docs.cloud.google.com/vertex-ai/generative-ai/docs/vertex-ai-zero-data-retention>
  - DPA: <https://cloud.google.com/terms/data-processing-addendum>
  - lingue di Speech-to-Text: <https://docs.cloud.google.com/speech-to-text/docs/speech-to-text-supported-languages>
- AWS Bedrock:
  - inferenza geografica: <https://docs.aws.amazon.com/bedrock/latest/userguide/geographic-cross-region-inference.html>
  - inferenza globale: <https://docs.aws.amazon.com/bedrock/latest/userguide/global-cross-region-inference.html>
  - Claude Haiku 5.5 su AWS: <https://aws.amazon.com/blogs/machine-learning/introducing-claude-haiku-5-5-on-aws/>
  - protezione dei dati: <https://docs.aws.amazon.com/bedrock/latest/userguide/data-protection.html>
  - rilevamento degli abusi: <https://docs.aws.amazon.com/bedrock/latest/userguide/abuse-detection.html>
  - conservazione: <https://docs.aws.amazon.com/bedrock/latest/userguide/data-retention.html>
  - Service Terms: <https://aws.amazon.com/service-terms/>
  - lingue di Transcribe: <https://docs.aws.amazon.com/transcribe/latest/dg/supported-languages.html>
- Anthropic:
  - prezzi: <https://platform.claude.com/docs/en/about-claude/pricing>
  - residenza dei dati: <https://platform.claude.com/docs/en/manage-claude/data-residency>
- Mistral:
  - prezzi: <https://docs.mistral.ai/inference/pricing>
  - Medium 3.5: <https://mistral.ai/news/vibe-remote-agents-mistral-medium-3-5/>
  - Large 4: <https://docs.mistral.ai/models/mistral-large-4-0>
  - OCR 4.1: <https://docs.mistral.ai/models/ocr-4-1>
  - Voxtral: <https://docs.mistral.ai/models/voxtral-mini-transcribe-3-0>
  - endpoint regionali: <https://docs.mistral.ai/inference/regional-inference>
  - dove sono i dati: <https://help.mistral.ai/en/articles/347629-where-do-you-store-my-data-or-my-organization-s-data>
  - sub-responsabili: <https://trust.mistral.ai/>
  - privacy e conservazione: <https://legal.mistral.ai/terms/privacy-policy/>
  - addestramento: <https://help.mistral.ai/en/articles/455207-can-i-opt-out-of-my-input-or-output-data-being-used-for-training>
  - conservazione zero: <https://docs.mistral.ai/admin/monitor-comply/zero-data-retention>
  - DPA: <https://legal.mistral.ai/terms/data-processing-addendum/>
- Microsoft:
  - tipi di deployment: <https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/deployment-types>
  - aggiornamento dei prezzi: <https://techcommunity.microsoft.com/blog/azure-ai-foundry-blog/microsoft-foundry-model-deployment-pricing-update/4535385>
  - GPT-6: <https://azure.microsoft.com/en-us/blog/gpt-6-astra-sol-and-luna-for-production-agents-in-microsoft-foundry/>
  - privacy dei dati: <https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/openai/data-privacy>
  - DPA: <https://www.microsoft.com/licensing/docs/view/Microsoft-Products-and-Services-Data-Protection-Addendum-DPA>

- OpenRouter (§6.1):
  - limiti: <https://openrouter.ai/docs/api/reference/limits.md>
  - FAQ: <https://openrouter.ai/docs/faq>
  - privacy e logging: <https://openrouter.ai/docs/guides/features/privacy-and-logging>
  - instradamento regionale: <https://openrouter.ai/docs/guides/features/in-region-routing>
  - DPA: <https://openrouter.ai/data-processing-agreement>

**Qualità**
- Berkeley Function Calling Leaderboard V4: <https://gorilla.cs.berkeley.edu/leaderboard.html>
- τ²-bench: <http://taubench.com/leaderboard/>
- Evalita-LLM: <https://huggingface.co/spaces/evalitahf/evalita_llm_leaderboard>
- CALAMITA: <https://arxiv.org/pdf/2512.04759>

**Voce**
- MDN, SpeechRecognition: <https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition>
- Chrome 139, riconoscimento sul dispositivo: <https://developer.chrome.com/release-notes/139>
- Android non supportato: <https://groups.google.com/a/chromium.org/g/blink-dev/c/P8P-x7AnC6I>
- Safari 14.1: <https://webkit.org/blog/11648/new-webkit-features-in-safari-14-1/>
- PWA sulla schermata Home: <https://bugs.webkit.org/show_bug.cgi?id=225298>
- Apple, dettatura e privacy: <https://www.apple.com/legal/privacy/data/en/ask-siri-dictation/>
- Apple, disponibilità delle funzioni: <https://www.apple.com/ios/feature-availability/>
- Gboard, digitazione vocale avanzata: <https://support.google.com/gboard/answer/11197787>
- Permissions-Policy `microphone`: <https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy/microphone>
- whisper.cpp: <https://github.com/ggml-org/whisper.cpp>
