# TraceLab → nostro programma: funzioni che mancano

Discovery del **2026-12-11** (vedi `INDEX.md`). Confronto con `FEATURES.md`, `docs/backlog/corsia-a.md` e `docs/backlog/corsia-b.md` (stato ai branch del 2026-12-11) e con il codice del branch `feat/F-174-manuale-haccp`.

Legenda stato da noi: ✅ c'è · 🟡 parziale · ❌ manca. Colonna **Copertura**: feature del backlog che lo copre già (eventualmente da **estendere nei criteri**) oppure **nuova feature proposta** (ID provvisorio da confermare quando si aggiunge al backlog di corsia: corsia A da F-240, corsia B da F-330; non sono ancora nei backlog).

Regola che vale per tutte le righe: valori normativi (arrotondamenti, fattori, soglie, durate, formati di legge) **solo dalla ricerca documentata** della feature, come esempi con fonte e configurabili; mai copiati da TraceLab.

---

## Corsia A — tracciabilità, lotti, spedizioni, richiami, food cost, report

### A1. Ricevimento merci e lotti di materia prima

| Funzione TraceLab | Da noi | Copertura |
|---|---|---|
| Arrivo con materia prima, fornitore, lotto fornitore, DDT, scadenza, quantità, temperatura, imballo, esito | ✅ F-040 + F-139 + F-140 (template a evento con checklist configurabile, lotti, foto DDT) | — |
| **Lotto interno generato in automatico** con formato configurabile per l'azienda (segnaposto data, giorno dell'anno, progressivo) | ❌ | **Nuova A: F-240 "Codici lotto interni configurabili"** (stesso motore di F-204, esteso ai lotti di materia prima) — oppure estendere F-204 |
| **Stato del lotto di materia prima**: accettato / bloccato / respinto / esaurito; un lotto bloccato non è utilizzabile in produzione | ❌ | Estendere **F-206** ("blocco lotti") ai lotti di materia prima; esaurito automatico a residuo 0 |
| **Residuo del lotto** scalato dai consumi in produzione | 🟡 giacenza per sede in F-139, non scalata dai consumi | Estendere **F-204** (consumi con quantità) |
| **Scadenza proposta** = data arrivo + durata della materia prima | ❌ | Nuova A **F-241 "Durata e scorta minima delle materie prime"** (durata configurata dall'azienda, nessun default) |
| **Scorta minima** e lista "sotto scorta / da riordinare" | ❌ | F-241 (+ riquadro in dashboard, vedi A8) |
| **Prezzo d'acquisto per lotto** che aggiorna il prezzo della materia prima | ❌ | **F-207** (già nei criteri: "costo d'acquisto per lotto"); aggiungere l'aggiornamento automatico del prezzo corrente |
| **Etichetta di identificazione del lotto in magazzino** con QR interno | ❌ | Nuova A **F-242 "Etichetta e QR del lotto di materia prima"** (QR di F-036/F-170; stampa con F-145/F-307 di B) |
| Elenco lotti con filtri per stato e "con giacenza", CSV | 🟡 | Dentro F-240/F-206 |

### A2. Lotti di produzione

| Funzione TraceLab | Da noi | Copertura |
|---|---|---|
| Lotto di produzione di un **prodotto finito** con codice da schema, quantità, unità, n. confezioni, linea/reparto, note | 🟡 F-142 (preparazioni con lotto interno) | **F-204** |
| **Scadenza automatica** dalla durata del prodotto | ❌ | F-204 (durata configurata sul prodotto di F-300) |
| **Fabbisogno calcolato dalla ricetta** (con resa) per la quantità da produrre | ❌ | Nuova A **F-243 "Fabbisogno e proposta FEFO dei lotti"** (dipende da F-204, F-300) |
| **Proposta FEFO** dei lotti da consumare, con allocazione su più lotti e **mancanza** evidenziata; modificabile | ❌ | F-243 |
| Semilavorati: i loro lotti si consumano come ingredienti, la catena resta intera | 🟡 F-142 a un livello | F-204 + F-243 (annidamento da F-300) |
| **Stati del lotto**: rilasciato / aperto / bloccato / richiamato / esaurito | ❌ | Estendere **F-204** (stati) e **F-206** (blocco) |
| Lotto bloccato/richiamato **non spedibile né riusabile** | ❌ | **F-206** (già nei criteri) |
| Eliminazione permessa solo se il lotto non è spedito né riusato, con **ripristino delle giacenze** | ❌ | Estendere **F-204** |

### A3. Clienti e spedizioni

| Funzione TraceLab | Da noi | Copertura |
|---|---|---|
| Anagrafica clienti (codice, P.IVA, indirizzo, referente, **email e telefono per i richiami**), CSV | ❌ (i "clienti" di oggi sono le aziende del consulente, F-023) | **F-205** — attenzione al nome: usare un termine diverso dai "clienti" del consulente (es. "clienti dell'azienda" / "destinatari") |
| Spedizione: cliente, lotto, data, quantità, unità, DDT, note; scala la giacenza del lotto | ❌ | **F-205** |
| Elenco spedizioni con CSV | ❌ | F-205 |

### A4. Tracciabilità

| Funzione TraceLab | Da noi | Copertura |
|---|---|---|
| Ricerca per **lotto interno, lotto del fornitore, prodotto, materia prima**; modalità automatica / a monte / a valle | 🟡 F-143 (ricerca di un lotto) | **F-206**: aggiungere ricerca per lotto del fornitore e per prodotto/materia prima |
| Albero **a monte** ricorsivo con fornitore, lotto fornitore, DDT, data, scadenza, quantità | 🟡 F-143 fino alle preparazioni | F-206 |
| Albero **a valle** fino ai **clienti** con contatti e quantità | ❌ | F-206 (già nei criteri) |
| **Riepilogo**: lotti coinvolti, clienti, fornitori, quantità spedita | ❌ | F-206 |
| **Report stampabile/PDF con spazio per le firme** per l'autorità | 🟡 F-143 esporta l'elenco | F-206 (già "esportabile CSV/PDF"); aggiungere il riquadro firme |

### A5. Richiami e simulazioni

| Funzione TraceLab | Da noi | Copertura |
|---|---|---|
| **Registro dei richiami** (codice, titolo, tipo, lotto di partenza, motivo, apertura, stato, chiusura) | ❌ (F-143 apre solo una NC facoltativa) | Nuova A **F-244 "Registro richiami e ritiri"** (consigliato separarla da F-206, che è già L) |
| Tre tipi: **simulazione** (nessun effetto) / **ritiro B2B** / **richiamo al consumatore** (bloccano in automatico tutti i lotti a valle) | 🟡 F-206 prevede simulazione e blocco | F-244 |
| **Cronometro della simulazione** e tempo registrato alla chiusura | ❌ | F-244 |
| **Avviso di richiamo al consumatore** stampabile secondo il modello ministeriale | ❌ | F-244, **ricerca documentata** sul modello del Ministero della Salute (fonte primaria, non TraceLab) |
| Promemoria dell'obbligo di informare l'autorità (art. 19 Reg. 178/2002) | ❌ | F-244 (testo dalla ricerca); collegare a **F-209** pulsante di emergenza |
| Avviso "lotto richiamato" sulla pagina pubblica dell'e-label | ❌ | **F-309** (corsia B) + F-244: B legge lo stato del lotto esposto da A → concordare il contratto |
| Report "richiami e simulazioni con durata" | ❌ | F-208 |

### A6. Fornitori

| Funzione TraceLab | Da noi | Copertura |
|---|---|---|
| Anagrafica (P.IVA, indirizzo, referente, contatti, note) | ✅ F-038 | Aggiungere **codice fornitore** e **nazione** se mancano |
| **Certificazioni** e flag **qualificato** | ❌ | **F-232** / **F-101** (già nel backlog A, più ricche: criteri configurabili, documenti con scadenza) |
| **Report fornitori**: consegne, acquistato, non conformità (per la qualifica annuale) | ❌ | **F-208** (aggiungere il tipo di report) |

### A7. Food cost e report

| Funzione TraceLab | Da noi | Copertura |
|---|---|---|
| Costo materie prime al kg di prodotto finito (resa, semilavorati) | ❌ | **F-207** |
| Parametri per prodotto: **manodopera ed energia €/kg, spese generali %, imballo ed etichetta a pezzo, margine obiettivo %, IVA %, prezzo attuale** | ❌ | Estendere i criteri di **F-207** con questi campi |
| Prezzo consigliato, prezzo IVA inclusa, **margine reale**, **food cost %**, barra di scomposizione del prezzo | ❌ | F-207 |
| Filtri "dati di costo incompleti" e "margine sotto obiettivo" | ❌ | F-207 |
| **Costo effettivo del lotto** dai lotti realmente consumati vs costo teorico | ❌ | F-207 (dipende da F-243 per i consumi) |
| Report: produzione per prodotto con grafico, consumi materie prime con valore, fornitori, clienti, **scadenze lotti con giacenza**, richiami con durata, costi dei lotti; periodi rapidi; CSV e stampa | ❌ | **F-208**: elencare i 7 tipi nei criteri |

### A8. Dashboard di produzione

| Funzione TraceLab | Da noi | Copertura |
|---|---|---|
| Indicatori: prodotti attivi, lotti prodotti 30 gg, spedizioni 30 gg, lotti MP disponibili, richiami aperti, lotti bloccati | ❌ (il nostro cruscotto è HACCP) | Nuova A **F-245 "Cruscotto di produzione e tracciabilità"** (dopo F-204…F-206) |
| Grafico lotti al giorno (30 gg) | ❌ | F-245 |
| Lotti **in scadenza entro N giorni** (MP e prodotto) con residuo | ❌ | F-245 (N configurabile) |
| Ultimi lotti prodotti; **sotto scorta minima** | ❌ | F-245 + F-241 |
| **Azioni rapide**: registra arrivo, nuovo lotto, rintraccia, stampa etichette | 🟡 "Oggi" ha le azioni HACCP | F-245 |

---

## Comuni / piattaforma (decidere la corsia; per default A, che ha la shell F-200)

| Funzione TraceLab | Da noi | Copertura |
|---|---|---|
| **Ricerca globale Ctrl+K** (lotti, prodotti, materie prime, pagine) | ❌ | Nuova A **F-246 "Ricerca globale"** (ogni modulo registra le proprie fonti; isolamento tenant/sede nei risultati) |
| **Tema scuro** | ❌ | Nuova A **F-247 "Tema scuro"** (COULD, token del design system F-200) |
| Ruoli preimpostati **Responsabile qualità / Produzione / Magazzino / Sola lettura** | 🟡 permessi configurabili F-021 | Aggiungere le **capacità dei nuovi moduli** (ricette, lotti di produzione, spedizioni, richiami, food cost, report, etichette) dentro ogni feature nuova + **profili predefiniti** "Produzione" e "Magazzino" (A **F-248**) |
| Azienda: **sede dello stabilimento**, **bollo CE / marchio di identificazione**, **formati dei codici lotto**, **lingue proposte in etichetta**, **indirizzo pubblico per i QR** | 🟡 anagrafica F-017/F-018; titolare/SCIA in F-171 | Stabilimento e bollo CE → **F-171** (A, in corso) o **F-304** (B, servono in etichetta): **concordare chi li aggiunge**; formati lotto → F-240; lingue → F-311 (B); indirizzo QR → F-309 (B) |
| Recupero password via email, blocco dopo tentativi errati, invito con link | ✅ (Better Auth, F-003 e seguenti) | — |
| Registro attività con prima/dopo, export | ✅ F-081 | — |
| **API REST con chiavi** sola lettura / lettura-scrittura, OpenAPI pubblica, pagina di documentazione | ❌ F-112 `[ ]` | **F-112**: allargare i criteri agli endpoint di tracciabilità (lotti, spedizioni, albero, FEFO) e ai dati di etichetta; resta COULD |
| Export completo dell'azienda (ZIP JSON+CSV) | ✅ F-080 | Includere le nuove tabelle (lotti di produzione, clienti, spedizioni, richiami, costi) quando nascono |
| Backup giornaliero con ripristino | 🟡 F-091 `[~]` | — |
| White label, rivenditori, dominio dedicato | ❌ F-110 | COULD (già nel backlog) |
| Piani, abbonamenti, pagamenti, prova gratuita, lucchetti sui moduli | ❌ F-108/F-154 | WON'T in questo piano (deciso nel §2 del piano) |
| Import da Excel | ❌ | **F-312** (B, import/export CSV di materie prime e ricette) |
| **Duplica prodotto** | ❌ | **F-300** (B): aggiungere "duplica" ai criteri |

---

## Corsia B — materie prime, ricette, nutrizionale, allergeni, etichette

(Da passare a Robert; descrizione completa in `prodotti-etichette.md`.)

| Funzione TraceLab | Da noi | Copertura |
|---|---|---|
| Materia prima con **testo per l'elenco ingredienti** (allergeni tra asterischi in grassetto, evidenziazione automatica, avviso se l'allergene non è nel testo), ingredienti composti | ❌ | **F-301** + **F-303**: aggiungere ai criteri |
| Tracce dichiarate dal fornitore separate dagli allergeni contenuti | ❌ | F-301 / F-303 |
| Flag vegano / vegetariano / biologico / **acqua aggiunta** | ❌ | F-301 |
| Nutrienti estesi (monoinsaturi, polinsaturi, polioli, eritritolo, amido, alcol, acidi organici, salatrim) e **fonte del dato** | ❌ | F-301 |
| Ricetta con materie prime **o semilavorati**, **resa %**, **flag QUID** con % sul prodotto finito, ordine ponderale automatico | ❌ | **F-300** / **F-304** |
| Prodotto: denominazione legale, EAN con verifica, ℮, peso sgocciolato, porzione, **tipo di data TMC/scadenza**, conservazione, modalità d'uso, origine, claim, diciture aggiuntive, **etichettatura ambientale dell'imballaggio**, "può contenere" di stabilimento, **versione** | ❌ | **F-300** / **F-304** (etichettatura ambientale: **ricerca** D.Lgs. 116/2020) |
| **Verifica di conformità** dell'etichetta con errori e avvisi | ❌ | **F-304** (attenzione alla regola: mai la parola "conforme" come garanzia; "controlli automatici, da verificare") |
| Calcolo nutrizionale per 100 g e porzione, %AR, nutrienti facoltativi dichiarati solo con dati completi | ❌ | **F-302** |
| Matrice allergeni × prodotti **multilingua** e **informativa per banco/ristorazione** | ❌ | **F-303**, **F-320**, **F-102** |
| 14 tipi di etichetta (tra cui retro, confezione piccola, lotto+data, **peso/prezzo variabile EAN prefisso 2**, **logistica GS1-128**, cartello sfuso, cartello allergeni, **interna di laboratorio**, **identificazione lotto MP**, **scheda tecnica A4**) | ❌ | **F-304**, **F-305**, **F-306**, **F-103**/**F-144**, **F-322** (scheda tecnica); il tipo "identificazione lotto MP" serve a F-242 (A) |
| **Avviso sull'altezza minima dei caratteri** | ❌ | F-304/F-305 (valore dalla ricerca sul Reg. 1169/2011 All. IV) |
| Stampa su **termica** (una per pagina) o **fogli A4 adesivi** configurabili; **modelli di stampa salvati** | ❌ F-145 `[ ]` | **F-307** + **F-145** |
| Etichette multilingua (5 lingue) e traduzioni di materie prime e prodotti | ❌ | **F-311** |
| Editor visuale in mm con segnaposto, controllo del testo che non entra | ❌ | **F-308** (COULD) |
| Export USA / Canada / AU-NZ | ❌ | **F-310** (COULD, ricerca per paese) |
| e-label GS1 Digital Link con pagina pubblica multilingua e **avviso di richiamo** | ❌ | **F-309** (+ stato lotto da F-244) |
| Banca dati ingredienti | ❌ | **F-313** (COULD, licenze) |

---

## Nuove feature proposte (riepilogo da aggiungere ai backlog)

ID provvisori: **non** sono ancora in `docs/backlog/`. Vanno aggiunti dalla corsia proprietaria (corsia A: Gabriele; i punti B vanno proposti a Robert), ricontrollando che gli ID siano liberi.

| ID proposto | Feature | Corsia | Taglia | Pri. | Dipende da |
|---|---|---|---|---|---|
| F-240 | Codici lotto interni configurabili anche per i lotti di materia prima (generazione automatica all'arrivo) | A | S | M | F-139, F-204 |
| F-241 | Durata e scorta minima delle materie prime: scadenza proposta all'arrivo, elenco "sotto scorta" | A | S | S | F-139 |
| F-242 | Etichetta e QR di identificazione del lotto di materia prima | A | S | S | F-139, F-306 (B) |
| F-243 | Fabbisogno dalla ricetta e proposta FEFO dei lotti in produzione, con scarico delle giacenze | A | M | M | F-204, F-300 (B) |
| F-244 | Registro richiami, ritiri e simulazioni con cronometro, blocco automatico a valle, avviso al consumatore (dopo ricerca) | A | M | M | F-206 |
| F-245 | Cruscotto di produzione e tracciabilità | A | M | S | F-204, F-205, F-244 |
| F-246 | Ricerca globale (Ctrl+K) | A | M | S | F-200 |
| F-247 | Tema scuro | A | S | C | F-200 |
| F-248 | Profili di permesso predefiniti "Produzione" e "Magazzino" e capacità dei nuovi moduli | A | S | S | F-021, F-204, F-205 |

**Criteri da aggiungere a feature esistenti** (nessuna feature nuova): F-204 (stati, residuo, scadenza automatica, eliminazione con ripristino), F-205 (contatti per richiamo, nome non in conflitto con i "clienti" del consulente), F-206 (ricerca per lotto fornitore/prodotto/MP, riepilogo, firme nel report, blocco anche dei lotti MP), F-207 (parametri di costo, filtri, costo effettivo), F-208 (7 tipi di report e periodi rapidi), F-038 (codice e nazione), F-112 (endpoint di tracciabilità), F-300 (duplica prodotto) e i punti della tabella di corsia B.

**Da concordare tra le corsie:** chi aggiunge **stabilimento e bollo CE** all'anagrafica (A con F-171 o B con F-304); il contratto **stato del lotto** (A) → e-label (B, F-309); l'**etichetta di identificazione lotto MP** (modello in B, dati e QR in A).
