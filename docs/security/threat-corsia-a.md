# Modello delle minacce — moduli della corsia A (F-211, 2026-12-12)

Moduli coperti:
- **Produzione e tracciabilità:** lotti di produzione (F-204), clienti e spedizioni (F-205), albero di tracciabilità e simulazione di richiamo (F-206), food cost (F-207), statistiche (F-208), registro richiami (F-244), cruscotto (F-245), profili di permesso (F-248).
- **Emergenze e notifiche:** pulsante di emergenza e regole di notifica (F-209).
- **Manuali e testi:** manuale HACCP della sede (F-174), manuale di autocontrollo con anteprima (F-210), editor di testo con file Word (F-238).
- **Autocontrollo:** procedure (F-231), strumenti (F-221), analisi (F-222), riesame (F-228).
- **Ispezione:** link per l'organo di controllo (F-172) e pacchetto ZIP (F-079, F-252).

Livelli 1 (modello), 2 (revisione statica con tre agenti in sola lettura, uno per gruppo di moduli) e 3 (test automatici di regressione) del §12 bis del piano. Non sostituisce un penetration test professionale.

## Asset
- **Tracciabilità:** lotti, consumi, clienti destinatari e spedizioni. Dati di terzi (clienti) e informazioni decisive in un richiamo.
- **Dati economici:** costi, margini e prezzi del food cost. Riservati, separati dalla produzione con la funzione `food_cost` (F-248).
- **Documenti del sistema di autocontrollo:** manuali, procedure, piano, riesami. La loro integrità e le versioni approvate con firma fanno fede davanti all'organo di controllo.
- **Avvisi di emergenza:** vanno ai responsabili e possono contenere nomi e numeri di telefono.
- **Token dei link per l'ispettore:** chi lo ha legge le sezioni scelte senza account.

## Attori
- Utente di un'altra azienda.
- Utente della stessa azienda limitato ad alcune sedi o con permessi ridotti (dipendente, profilo «Magazzino», override).
- Auditor con accesso scaduto.
- Visitatore anonimo con un link dell'ispettore scaduto, revocato o indovinato.
- Contenuto ostile scritto in un campo libero e poi stampato in un PDF, in un file Word o in un'email.

## Entry point e controlli

| Entry point | Minacce (STRIDE) | Controlli | Test di regressione |
|---|---|---|---|
| Rotte `/t/:t/sedi/:s/lotti-produzione…`, `/spedizioni…`, `/richiami…`, `/clienti…`, `/food-cost…`, `/statistiche…`, `/cruscotto-produzione` | Elevation, Information disclosure (IDOR tra aziende e sedi) | RLS (`tenant_isolation` + `sede_scope`) dentro `withTenant`; `richiedi` con la sede; funzioni separate `produzione`, `spedizioni`, `richiami`, `food_cost`, `report` (F-248) | `apps/api/src/tenant/isolamento.test.ts` (automatico su ogni rotta e metodo), `lotti/permessi-produzione.test.ts`, test di modulo |
| Corpi delle mutazioni | Tampering (mass assignment) | Schemi zod con chiavi note; tenant, sede e autore mai dal corpo | test di modulo; `sicurezza/corsia-a.test.ts` |
| PDF del worker (manuali, pacchetto, report, richiamo) | Tampering/XSS, SSRF, lettura di file locali | Testi escapati (`escapa`); `markdownHtml` senza HTML grezzo; Chromium con `OPZIONI_CONTESTO_PDF` (niente JavaScript, `offline`); `file://` bloccati da Chromium | `apps/worker/src/pdf-sicurezza.test.ts`, test dei modelli in `packages/pdf-templates` |
| Anteprima del manuale (`…/manuale-autocontrollo/anteprima`) | XSS | HTML senza script, CSP propria `default-src 'none'`, `iframe sandbox=""` con `srcdoc` | `manuali/autocontrollo.test.ts` (escape, CSP) |
| Editor di testo (`/documenti/:id/testo…`) e file Word | XSS, Tampering, riferimenti a file altrui | Contenuto JSON validato, mai HTML; XML del docx protetto; immagini solo della stessa sede e caricate | `testi/testi.test.ts`, `testi-documento.test.ts` |
| Pulsante di emergenza | Abuso, Repudiation, Information disclosure negli avvisi | Permessi, doppia conferma, audit sempre scritto | `emergenze/*.test.ts` |
| Link per l'ispettore (`/api/v1/ispezione…`) | Enumerazione, uso dopo la revoca, DoS | Token casuale, scadenza, revoca; limiti per IP; sezioni scelte da chi genera e con la lettura richiesta | `accesso-ispettore/*.test.ts` |
| Export CSV (statistiche, audit) | Formula injection | `apps/api/src/csv.ts`: apostrofo davanti a `= + - @`, tabulazione, ritorno a capo | `apps/api/src/csv.test.ts` |

## Finding corretti in F-211

Revisione statica con tre agenti in sola lettura, uno per gruppo di moduli. Nessun finding critico o alto. Ogni finding corretto ha un test di regressione.

1. **Media: costo d'acquisto dei lotti ricevuti visibile senza `food_cost`.** `GET /sedi/:s/lotti` e i lotti di una registrazione restituivano `costo` a chi ha soltanto `registri` (per esempio il Dipendente), contro la regola di F-248. Ora il costo arriva solo a chi ha `food_cost` in lettura; chi registra il ricevimento può ancora scriverlo. Test: `lotti/food-cost.test.ts`.
2. **Media: calcolo del costo effettivo esponenziale (DoS).** `costoEffettivo` ricalcolava ogni lotto consumato per ogni percorso: 10 livelli con 3 lotti ciascuno sono 3^10 percorsi in una transazione, e lo stesso valeva per la statistica dei costi. Ora c'è una memoria per richiesta, così ogni lotto si calcola una volta. Test: `sicurezza/corsia-a.test.ts`, che senza la correzione supera i 60 secondi.
3. **Bassa: stati dei lotti oltre le approvazioni.** Un lotto poteva nascere «rilasciato» con la sola scrittura, e con l'approvazione della produzione si poteva annullare un richiamo. Ora «rilasciato» alla creazione richiede `produzione:approvazione`, ed entrare in «richiamato» o uscirne richiede `richiami:approvazione`. Il modulo web nasconde «rilasciato» a chi non approva. Test: `sicurezza/corsia-a.test.ts`.
4. **Media: attivazioni di emergenza senza limite.** Un account o un dispositivo fuori controllo poteva aprire in sequenza emergenze, NC e avvisi. Ora il limite è di 5 attivazioni ogni 10 minuti per utente e sede, oltre le quali la risposta è 429 `TROPPI_TENTATIVI` (parametro tecnico, `LIMITI_EMERGENZE`). Test: `sicurezza/corsia-a.test.ts`.
5. **Bassa/media: motivo dell'emergenza nel testo dell'avviso push.** Il motivo può contenere dati sulla salute di clienti o addetti e compariva sul telefono bloccato. Ora l'avviso ha un testo fisso (`CORPO_AVVISO_EMERGENZA`) e il motivo resta nell'app. Test: `sicurezza/corsia-a.test.ts`.
6. **Bassa: timeline dell'emergenza senza limite.** Ora le voci sono al massimo 500 per emergenza; oltre, la risposta è 409 `TROPPI_EVENTI`. Test: `sicurezza/corsia-a.test.ts`.
7. **Media: file segnalati dall'antivirus dentro lo ZIP dell'ispezione e nei PDF.** Il worker controllava solo `stato = 'caricato'`. Ora usa `fileAllegabile`, che esclude anche i file `infetto` come fanno i download dell'api. Vale per documenti, DDT, rapporti, referti e diagramma del piano. Test: `apps/worker/src/export-pacchetto.test.ts`.
8. **Media: testo di una versione non approvata mostrato a chi legge soltanto (F-238).** Chi ha solo la lettura vedeva il testo salvato per una versione in attesa di approvazione o rifiutata. Ora lo vede solo se è quello della versione in vigore, altrimenti riceve 404. Test: `testi/testi.test.ts`.

Verifica aggiunta, senza finding: il Chromium dei PDF non esegue script, non raggiunge la rete (nemmeno 127.0.0.1 o i metadati del cloud) e non legge `file://`. Test: `apps/worker/src/pdf-sicurezza.test.ts`.

## Verificato senza problemi (dalle revisioni)
- **Isolamento.** Ogni rotta per id confronta la sede dell'URL o filtra per sede nella query: lotti, richiami, spedizioni, tracciabilità, emergenze, strumenti, analisi.
- **Corpi e audit.** Gli schemi zod scartano le chiavi sconosciute, e tenant e autore arrivano dal contesto. L'audit è scritto su ogni mutazione e su ogni export CSV. Non c'è SQL concatenato: i `sql.raw` sono costanti.
- **Link per l'ispettore.** Token di 32 byte del quale si salva solo lo SHA-256, nell'header e mai nel percorso. Solo GET, in transazione di sola lettura, con limiti per IP e 404 uniforme.
- **Profili di permesso (F-248).** Applicati solo dal client. La rotta degli override impone il tetto del ruolo e i permessi di chi concede.
- **Testi generati.** PDF: `escapa` e `markdownHtml` senza HTML grezzo. Word: XML protetto e nomi fissi nello ZIP. Anteprima dei file (F-237): HTML ricostruito da un elenco di elementi permessi. Non c'è `dangerouslySetInnerHTML` nel web.

## Rischi accettati o rinviati
- **Download dei file e categorie di documenti (da verificare).** `GET /file/:id/download` controlla la funzione e la sede, non la visibilità della categoria del documento. Un dipendente che conosce l'id di un file di una categoria riservata potrebbe scaricarlo. Nessuna risposta per i dipendenti sembra esporre questi id; resta da confermare e correggere come `puoAprireFileFormazione`.
- **Testo di una sola versione per documento (F-238).** Salvando il testo di una versione in attesa, chi legge non vede più il testo precedente (404) finché la nuova non è approvata. Conservare il testo per versione è un miglioramento possibile.
- **Contatti dei clienti visibili con `spedizioni:scrittura` o `richiami:lettura`.** È una scelta di progetto (chi spedisce sceglie il cliente, chi gestisce un richiamo lo contatta), da rivedere se servono profili più stretti.
- **Link nell'avviso di emergenza senza sede.** Chi lo apre da un'altra sede corrente riceve 404, che è un difetto d'uso e non una fuga di dati.
- **Livello 4 (OWASP ZAP) e scansioni gitleaks/Semgrep/Trivy** non eseguiti in questa sessione, perché qui non sono installati e Docker non è attivo. Da fare prima della pubblicazione, insieme al penetration test di una terza parte.
- **Limitatori in memoria**, come per F-082 e F-314: con più istanze dell'api vanno spostati in un archivio condiviso (Percorso 5).
