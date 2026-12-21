# 08 — Ruoli e permessi

## Modello
- Un **utente** ha 0..N **membership** (una per azienda). Ogni membership ha **un ruolo** e un **ambito di sedi** (`tutte_le_sedi` oppure un elenco).
- Permesso effettivo su (funzionalità, sede):
  `override(membership, sede, funz) ?? override(membership, *, funz) ?? default(ruolo, funz)`, poi limitato dal **tetto del ruolo**.
- **Livelli** (gerarchici): `—` nessuno < `L` lettura < `S` scrittura < `G` gestione (configurazione).
  **Approvazione** `A` è un flag separato (approvare/firmare piano, documenti, chiusura NC, correzioni fuori finestra).
- Verificato **sempre lato server** (`can(ctx, funz, livello, sedeId)` nel service), poi di nuovo dalla RLS per l'ambito sede. La UI nasconde soltanto.
- Implementazione unica in `packages/shared/src/permessi.ts` (tabelle sotto come dati), con test di matrice completi.

## Funzionalità
| Chiave | Cosa copre |
|---|---|
| `anagrafica` | Azienda, sedi, locali, addetti, fornitori |
| `utenti` | Membri, inviti, ruoli, permessi, PIN, dispositivi |
| `piano` | Piano HACCP e revisioni, matrice rischio, riferimenti normativi |
| `config_registri` | Modelli di registro, punti di controllo, limiti, frequenze, QR |
| `registri` | Compilazione e consultazione delle registrazioni, correzioni |
| `nc` | Non conformità, gravità |
| `documenti` | Archivio, versioni, categorie |
| `formazione` | Attestati |
| `manutenzioni` | Attrezzature, piani, interventi |
| `notifiche` | Regole di notifica aziendali (le preferenze personali le gestisce sempre ciascuno) |
| `dashboard` | Dashboard, scadenze, andamento |
| `export` | PDF, pacchetto ispezione, export completo (quest'ultimo solo Admin) |
| `audit` | Consultazione dell'audit log |
| `produzione` | Lotti di produzione, consumi, fabbisogno e proposta FEFO (F-204, F-243, F-248) |
| `spedizioni` | Spedizioni della sede (F-205, F-248) |
| `richiami` | Albero di tracciabilità fino ai clienti, blocco dei lotti, registro di simulazioni, ritiri e richiami (F-206, F-244, F-248) |
| `food_cost` | Food cost dei prodotti e costo effettivo dei lotti (F-207, F-248) |
| `report` | Statistiche e cruscotto di produzione (F-208, F-245, F-248) |

## Matrice default ruolo × funzionalità
| Funzionalità | Amministratore | Responsabile HACCP | Dipendente | Consulente esterno | Auditor |
|---|---|---|---|---|---|
| anagrafica | G | L | — | S | L |
| utenti | G | L (+ reset PIN dipendenti) | — | L | — |
| piano | G + A | S + A | L (solo versione in vigore) | G | L |
| config_registri | G | S | — | G | L |
| registri | G + A | S + A | S (proprie registrazioni; correzione solo entro la finestra) | L | L |
| nc | G + A | G + A | S (apertura, azione immediata) | S | L |
| documenti | G + A | S + A | L (categorie visibili ai dipendenti) | S | L |
| formazione | G | S | L (solo propri attestati) | L | L |
| manutenzioni | G | S | S (registra interventi) | L | L |
| notifiche | G | G (proprie sedi) | — | S | — |
| dashboard | L | L | — (vede solo "Oggi") | L | L |
| export | S (+ export completo) | S | — | S | S (ogni export PDF, compreso il pacchetto ispezione; niente export completo) |
| audit | L | L (proprie sedi) | — | L | — |
| produzione | G + A | S + A | S | L | L |
| spedizioni | G + A | S + A | S | L | L |
| richiami | G + A | S + A | S | L | L |
| food_cost | G | L | — | S | L |
| report | L | L | L | L | L |

F-248: le ultime cinque righe replicano i permessi che quei moduli usavano prima (`registri` per produzione, spedizioni e richiami; `anagrafica` per il food cost; `registri` in lettura per statistiche e cruscotto), così il passaggio non cambia nulla a chi non ha override. Gli override su `registri` o `anagrafica` non valgono più per questi moduli.

## Tetti per ruolo (un override non può superarli)
| Ruolo | Tetto |
|---|---|
| Amministratore | nessun tetto |
| Responsabile HACCP | `utenti` ≤ L (tranne il reset PIN); niente export completo |
| Dipendente | tutto ≤ S; niente `A`; `utenti`, `audit`, `config_registri` = — |
| Consulente | niente export completo, niente gestione di `utenti`; `A` sul piano solo se concessa esplicitamente (Q-018) |
| Auditor | tutto ≤ L tranne `export` = S (ogni export PDF; l'export completo resta del solo Amministratore — decisione di Robert e Gabriele, 2026-12-14, issue #186); `utenti` e `audit` = —; **`valido_al` obbligatorio**; la scadenza revoca l'accesso in automatico |

## Ambito sede
- `tutte_le_sedi = true` → accesso alle sedi presenti e future.
- Altrimenti solo le sedi elencate in `membership_sede`. Le liste e le dashboard aggregate includono solo quelle.
- I dati **aziendali** (senza `sede_id`, es. il piano aziendale o i documenti aziendali) sono visibili a chiunque abbia `L` sulla funzionalità in almeno una sede.
- Il **dispositivo condiviso** è legato a una sede: anche un Admin che fa login con PIN lì vede solo quella sede.
- Per i dati aziendali, scrittura/gestione/approvazione usano il permesso valido per tutte le sedi (override senza sede o default), non gli override di una singola sede. Una membership con `tutte_le_sedi = false` e nessuna sede non accede a nulla (F-004).

## Capacità puntuali (F-004)
Azioni che non si esprimono con un livello, legate al ruolo e non concedibili con override: `export_completo` (solo Amministratore; dal F-106 anche le durate di conservazione dei dati e il loro report, `GET/PUT /conservazione`), `reset_pin_dipendenti` (Amministratore, Responsabile HACCP), disponibilità del personale alla manipolazione (F-220: elenco, apertura e chiusura dei periodi per Amministratore e Responsabile HACCP nelle sedi che vedono, conservazione solo Amministratore; ognuno vede e segnala solo la propria — è un dato sanitario, `docs/ricerche/F-220-igiene-personale.md`).

## Regole di sicurezza
1. Solo un Amministratore può creare altri Amministratori o assegnare `G` su `utenti`.
2. Non si può rimuovere o declassare l'**ultimo** Amministratore attivo.
3. Nessuno può modificare la propria membership (ruolo, sedi, permessi).
4. Chi concede permessi non può concedere più di quanto possiede.
5. La revoca di una membership chiude subito tutte le sessioni legate a quel tenant.
6. Tutte le modifiche a ruoli, permessi, sedi e PIN finiscono nell'audit log (prima/dopo).
7. ~~2FA obbligatoria per Amministratore e Consulente~~ — sospesa da F-235 (2026-12-10). **Dal 2026-12-11 (F-236)** la verifica in due passaggi è un **codice monouso inviato via email** al login, richiesto per i ruoli che l'Amministratore sceglie per la propria azienda (Impostazioni › Dati dell'azienda; `utenti: gestione`, solo Admin). Di default nessun ruolo: è una scelta dell'azienda, non un obbligo del software. Chi lavora in più aziende lo riceve se almeno una lo richiede per il suo ruolo (regola più severa). L'accesso con PIN sui dispositivi condivisi non chiede il codice (il dispositivo è abbinato da un Admin); Amministratore e Consulente restano esclusi dal PIN.
8. **Operatore piattaforma** (il nostro staff): gestisce tenant, stato e piano da una console separata; **non ha accesso ai dati HACCP** dei tenant. Accesso di supporto solo con consenso esplicito del tenant, a tempo e con audit (F-116, Enterprise). La console è il CRM interno (`docs/12-crm.md`): ogni cambio di stato, piano o funzioni incluse compare nel registro delle attività dell'azienda come «veloCCP», con una causale fissa (F-352).

## Organo di controllo senza account (F-172, corsia A)
- Il link con QR in sola lettura lo generano e revocano **solo Admin e Responsabile HACCP** della sede (oltre a `registri` in lettura e alla lettura di ogni sezione scelta; il pacchetto PDF richiede anche `export` in scrittura). Consulente, Dipendente e Auditor ⇒ 403.
- Chi apre il link non è un utente: nessun ruolo né membership; vede solo le sezioni incluse della sola sede del link, in sola lettura (solo GET, transazione di sola lettura). Nell'audit compare come attore `sistema` con l'id del link.


## Strumenti di misura (F-221, corsia A)
- Vedere strumenti e verifiche: come le attrezzature (`manutenzioni` o `config_registri` in lettura sulla sede).
- Anagrafica (nuovo, modifica, tolleranza, intervallo, disattivazione): `config_registri` **o** `manutenzioni` in gestione.
- Registrare tarature e verifiche: `manutenzioni` in scrittura; aprire la NC (con la verifica o dalla scheda): anche `nc` in scrittura.
- Indicare lo strumento in una registrazione segue il permesso dei registri (nessun permesso aggiuntivo).

## Analisi di laboratorio (F-222, corsia A)
- Vedere piano di campionamento ed esiti: `piano` **o** `registri` in lettura sulla sede (anche l'Auditor e il Dipendente).
- Configurare le voci (pericolo, parametri e criteri, frequenza, disattivazione): `piano` in scrittura (Admin, Responsabile HACCP, Consulente). Elenco dei pericoli collegabili: `piano` in lettura.
- Registrare un esito con il referto: `registri` in scrittura. Completare la valutazione di un esito "da valutare": `piano` in scrittura.
- Aprire la NC (con l'esito, la valutazione o dalla scheda): anche `nc` in scrittura.
- Link dell'organo di controllo: la sezione `analisi` richiede `registri` in lettura a chi genera il link.

## Lotti di produzione (F-204, corsia A)
- Vedere lotti, consumi e CSV: `produzione` in lettura sulla sede (F-248; prima `registri`).
- Registrare un lotto con i consumi: `produzione` in scrittura (anche il Dipendente).
- Cambiare lo stato (rilascio, blocco, richiamo…) ed eliminare un lotto non riusato: approvazione su `produzione` (Admin, Responsabile HACCP).
- Formato del codice lotto e codici prodotto: `config_registri` in scrittura; lettura anche con `produzione` o `registri` in scrittura (per sapere se il codice si genera).
- Fabbisogno dalla ricetta e lotti proposti (F-243): `produzione` in lettura sulla sede; lo scarico resta la registrazione del lotto (`produzione` in scrittura).
- Il costo effettivo nel dettaglio del lotto: in più `food_cost` in lettura.

## Clienti delle spedizioni e spedizioni (F-205, corsia A)
- Vedere i clienti delle spedizioni: `anagrafica` in lettura, oppure `spedizioni` in scrittura in una sede (chi spedisce sceglie il cliente). CSV: `anagrafica` in lettura.
- Aggiungere, modificare, disattivare un cliente: `anagrafica` in scrittura (Admin, Consulente).
- Vedere le spedizioni della sede e il CSV: `spedizioni` in lettura (F-248; prima `registri`); registrarle: `spedizioni` in scrittura (anche il Dipendente); eliminarle: approvazione su `spedizioni`.

## Codici lotto interni delle materie prime (F-240, corsia A)
- Formato del codice interno dei lotti ricevuti e codici delle materie prime: `config_registri` in scrittura; lettura anche con `registri` in scrittura.
- Scrivere a mano il codice interno all'arrivo (o lasciarlo generare): `registri` in scrittura sulla sede, come gli altri dati del lotto ricevuto.

## Tracciabilità fino ai clienti e richiamo (F-206, corsia A)
- Vedere l'albero, cercare i lotti, scaricare il CSV (anche di simulazione): `richiami` in lettura sulla sede (F-248; prima `registri`).
- Bloccare i lotti coinvolti, bloccare o sbloccare un lotto ricevuto: approvazione su `richiami` (Admin, Responsabile HACCP; il Dipendente no).
- Registro dei richiami (F-244): vederlo con `richiami` in lettura; aprire una simulazione, un ritiro o un richiamo e chiuderli con l'approvazione su `richiami` (ritiro e richiamo bloccano i lotti).
- Avviso al consumatore e di revoca di un richiamo (F-249): leggerlo con `richiami` in lettura; compilarlo, caricare le foto e stamparlo con l'approvazione su `richiami`. Le foto si caricano con `richiami` in scrittura sulla sede.

## Food cost (F-207, corsia A)
- Vedere il food cost dei prodotti e il costo effettivo nel dettaglio dei lotti di produzione: `food_cost` in lettura (F-248; prima `anagrafica`; i costi sono dati aziendali, non di sede).
- Modificare i parametri (manodopera, energia, spese generali, imballo, etichetta, margine obiettivo, IVA, prezzo attuale): `food_cost` in scrittura o gestione.
- Scrivere il costo d'acquisto di un lotto ricevuto: `registri` in scrittura sulla sede, come gli altri dati del lotto.

## Statistiche (F-208, corsia A)
- Vedere le statistiche della sede e scaricarne il CSV: `report` in lettura sulla sede (F-248; prima `registri`).
- Valori in euro (consumi, acquistato) e statistica dei costi dei lotti: in più `food_cost` in lettura.

## Cruscotto di produzione (F-245, corsia A)
- Vedere il cruscotto della sede: `report` in lettura sulla sede (F-248). Sola lettura: le azioni rapide portano alle pagine dei moduli, ognuna con i suoi permessi.

## Profili "Produzione" e "Magazzino" (F-248, corsia A)
- Nell'editor dei permessi di un membro (F-021) si può **partire da un profilo**: compila gli override dell'ambito scelto (tutte le sedi o una sede), ridotti al tetto del ruolo; ogni voce si cambia prima di salvare. Non sono ruoli nuovi: il ruolo resta (di solito Dipendente) e il salvataggio segue le regole di sicurezza (chi concede non supera quanto possiede, audit prima/dopo).
- **Produzione**: `registri` S, `produzione` S, `spedizioni` L, `richiami` L, `report` L, `food_cost` —.
- **Magazzino**: `registri` S (ricevimento merci), `produzione` L, `spedizioni` S, `richiami` L, `report` L, `food_cost` —.
- Sono valori dimostrativi (`packages/shared/src/permessi.ts`, `VOCI_PROFILI_PERMESSI`): l'organizzazione del lavoro è dell'azienda, nessun obbligo normativo.

## Documenti scritti nel software (F-238, corsia A)
- Leggere il testo di un documento: `documenti` in lettura, con le regole dell'archivio (sede e categorie visibili ai dipendenti). La bozza non salvata la vede solo chi può scrivere.
- Scrivere, salvare la bozza e salvare il testo come nuova versione: `documenti` in scrittura sulla sede del documento (o aziendale), come il caricamento di una versione; l'approvazione delle versioni resta quella di F-058.

## Pulsante di emergenza (F-209, corsia A)
- Vedere il pulsante, le emergenze della sede e i tipi: `registri` in lettura.
- Attivare un'emergenza (due passaggi), segnare i passi, aggiungere note e foto: `registri` in scrittura sulla sede (anche il Dipendente e il dispositivo condiviso).
- Chiudere l'emergenza con l'esito: approvazione su `registri`. La verifica firmata è quella della NC aperta dall'emergenza (permessi `nc`, F-053).
- Scrivere e modificare i tipi di emergenza (passi, contatti, gravità, chi avvisare): `config_registri` in scrittura (es. Consulente, Amministratore).

## Test obbligatori (per ogni endpoint)
- Ruolo senza permesso → 403.
- Stessa risorsa ma sede fuori ambito → 404.
- Risorsa di un altro tenant → 404.
- Auditor scaduto → 404 alla richiesta successiva (la membership non è più attiva: stesso esito di un tenant di cui non si è membri, F-004).

## Riesame periodico del piano (F-228, corsia A)
- Vedere scadenza e registro dei riesami: `piano` in lettura sulla sede del piano (piano aziendale: in almeno una sede). Le versioni del manuale selezionabili richiedono anche `documenti` in lettura sulla sede (non al Dipendente).
- Configurare la scadenza (intervallo, prossimo riesame, preavviso): `piano` in **gestione** (Admin, Consulente; il Responsabile HACCP no, salvo override).
- Registrare e modificare il riesame in bozza: `piano` in scrittura (Admin, Responsabile HACCP, Consulente).
- Confermarlo con la firma: approvazione `A` sul piano (Admin, Responsabile HACCP; il Consulente solo se concessa).

## Procedure operative (F-231, corsia A)
- Area `piano`. Vedere: `piano` in lettura sulla sede della procedura (aziendale: in almeno una sede). Il **Dipendente** vede solo le procedure con una versione approvata, e solo il testo approvato (come "solo versione in vigore" del piano); l'Auditor vede anche le bozze.
- Adottare un modello, modificare, archiviare e ripristinare: `piano` in scrittura (Admin, Responsabile HACCP, Consulente). Per le procedure aziendali vale il permesso aziendale (docs/08 "Ambito sede").
- Approvare con la firma (nuova versione in vigore): approvazione `A` sul piano (Admin, Responsabile HACCP; il Consulente solo se concessa).

## Manuale di autocontrollo (F-210, corsia A)
- Area `documenti`. Comporre la bozza (vedere i capitoli composti, scegliere la tipologia, modificare i testi): `documenti` in **scrittura** sulla sede (Admin, Responsabile HACCP, Consulente). Chi ha solo la lettura (Dipendente, Auditor) non vede la bozza: vede il manuale approvato dalla pagina del manuale HACCP (F-174), che è il documento in vigore.
- Generare il PDF: `documenti` in scrittura **e** `export` in scrittura sulla sede.
- Approvare la versione generata con la firma: approvazione `A` su `documenti` (come ogni versione del manuale HACCP, F-058).

## Piano «solo versione in vigore» per il Dipendente (F-332, corsia B)
- Il Dipendente (`L (solo versione in vigore)` nella riga `piano`) vede solo i piani con una versione **approvata**, e solo quella: elenco dei piani, dettaglio (di default la versione in vigore), versioni, schede dei prodotti, riesame (solo la versione in vigore, nessuna proposta; nel registro dei riesami niente bozze, `proposte` vuote e `pianoVersione` solo se è quella in vigore — F-258) e PDF (se ha l'export). Bozze, versioni in approvazione, rifiutate e superate, confronto tra versioni e proposte di aggiornamento rispondono `404 NON_TROVATO`, come se non esistessero; un piano senza versione approvata non compare. Controllo sul server (`apps/api/src/piano/in-vigore.ts`, per ruolo come le procedure); le pagine mostrano solo ciò che il server restituisce.
- L'Auditor e gli altri ruoli con `piano` in lettura vedono tutte le versioni.

## Descrizione dei prodotti nel piano (F-330, F-331, corsia B)
- Vedere le schede dei prodotti finiti di una versione del piano (riquadro «Descrizione dei prodotti», scheda completa in sola lettura, sezione del PDF, confronto tra versioni): `piano` in lettura sulla sede del piano (piano aziendale: in almeno una sede). **Non** servono i permessi delle ricette (`config_registri` in lettura o `registri` in scrittura). Con i default dei ruoli non cambia nulla, perché chi ha `piano` in lettura vede già le ricette; la differenza riguarda solo chi ha override che tolgono le ricette ma lasciano il piano.
- Decisione (2026-12-13, F-331): la descrizione del prodotto e l'uso previsto sono un passo preliminare del piano HACCP (Comunicazione 2022/C 355/01, All. II punti 4.2–4.3, vedi `docs/ricerche/F-322-scheda-prodotto.md`) e chi legge il piano deve leggerla per intero, come nel capitolo del manuale (F-324). Le informazioni sugli allergeni servono anche al personale che le comunica al cliente (Reg. UE 1169/2011 art. 9 e 44, `docs/ricerche/F-102-matrice-allergeni.md`). La scheda riporta solo nomi degli ingredienti e allergeni: quantità, rese e costi delle ricette restano visibili solo con i permessi delle ricette e del food cost.
- Modificare le schede: dalle ricette, con i loro permessi (F-322). Dal piano non si modifica nulla; le versioni approvate mostrano la scheda congelata e firmata.
## Qualifica fornitori (F-232, corsia A)
- Vedere impostazioni, criteri, scheda del fornitore con stato, valutazioni e storico NC: `anagrafica` in lettura (Admin, Responsabile HACCP, Consulente, Auditor; il Dipendente no).
- Configurare la qualifica, i criteri e registrare una valutazione (cambio di stato con motivazione obbligatoria): `anagrafica` in scrittura (Admin, Consulente; il Responsabile HACCP no, salvo override).
- Documenti del fornitore nella scheda: solo con `documenti` in lettura e per le categorie visibili; caricarli segue `documenti` in scrittura.
- Al ricevimento lo stato del fornitore scelto lo vede chi compila (permesso dei registri); la motivazione richiesta con l'azione `blocco` non chiede permessi aggiuntivi.
## Cultura della sicurezza alimentare (F-233, corsia A)
- Vedere la pagina della sede (riepilogo, evidenze, comunicazioni per il proprio ruolo, proprie segnalazioni) e confermare la presa visione: `piano` in lettura (tutti i ruoli).
- Registrare, modificare ed eliminare evidenze, pubblicare comunicazioni, cambiare le impostazioni, gestire le segnalazioni, aggiungere la sezione al piano in bozza: `piano` in scrittura (Admin, Responsabile HACCP, Consulente). Chi gestisce vede tutte le comunicazioni e le prese visione.
- Inviare una segnalazione: `nc` in scrittura (anche il Dipendente; non l'Auditor). Trasformarla in NC: anche `nc` in scrittura.
