# Backlog Percorso 6 — Corsia A (Gabriele)

Design system e restyling · tracciabilità (lotti di produzione, clienti, spedizioni, richiami) · food cost e report · pulsante di emergenza · manuali · moduli HACCP del §8 bis · feature sbloccate con ricerca (§8 ter).

Regole: `CLAUDE.md` → "Lavoro in parallelo di due persone". Questo file lo modifica **solo la corsia A**. Specifiche e contesto: `docs/PIANO-2-SETTIMANE.md` (§8, §8 bis, §8 ter, §9).
Legenda: `[ ]` da fare · `[~]` in corso · `[x]` completata (data, PR) · `[!]` attende una feature dell'altra corsia non ancora su `main`.
Taglie: S ≤ 2 h · M ≈ mezza giornata · L ≈ una giornata. Priorità: M = MUST, S = SHOULD, C = COULD.
Claude espande i criteri in plan mode nel formato di `FEATURES.md` (dipende da, criteri, test, file) prima di implementare.

## 1. TraceLab e funzioni richieste (§8)

| Stato | ID | Feature | Taglia | Pri. | Dipende da | Criteri essenziali |
|---|---|---|---|---|---|---|
| [x] | F-200 | Design system: token, tipografia, primitive `packages/ui`, nuova shell (2026-12-10, branch `feat/F-200-design-system`; `packages/ui/src/*`, `componenti/Shell.tsx`, `stili.css`, `docs/design/`) | L | M | — | Token documentati; shell nuova mobile + desktop; E2E esistenti verdi; screenshot confrontati |
| [x] | F-201 | Restyling: Oggi, compilazione, registri (2026-12-10, branch `feat/F-201-restyling-operativo`; `PaginaOggi`, `compila/*`, `registri/*`, primitive `Avviso`, `ElencoRighe`, `classiTabella`) | M | M | F-200 | Nessuna regressione E2E; contrasto e accessibilità verificati |
| [x] | F-202 | Restyling: NC, documenti, cruscotto, lotti (2026-12-10, branch `feat/F-202-restyling-gestione`; `nc/*`, `documenti/*`, `PaginaDashboard`, `Andamento`, `TutteLeSedi`, `PaginaInizioAzienda`, `lotti/*`) | M | M | F-200 | Idem |
| [x] | F-203 | Restyling: piano HACCP, formazione, impostazioni, onboarding (2026-12-10, branch `feat/F-203-restyling-impostazioni`; tutte le pagine rimanenti) | M | S | F-200 | Idem |
| [x] | F-174 | Manuale HACCP dell'azienda (dettaglio in `FEATURES.md`) (2026-12-11, branch `feat/F-174-manuale-haccp`; `packages/db/src/manuali.ts`, `apps/api/src/manuali/rotte.ts`, `apps/web/src/pagine/manuali/PaginaManuale.tsx`, `packages/shared/src/manuali.ts`, `apps/worker/src/export-pacchetto.ts`, `demo/dati/manuali.ts`) | M | M | F-055, F-056, F-058, F-164, F-166 | Come da `FEATURES.md`; base di F-210 |
| [x] | F-170 | QR sul frigorifero leggibile con la fotocamera del telefono (percorso 4; 2026-12-11, branch `feat/F-170-qr-fotocamera`; `apps/api/src/registri/qr.ts`, `apps/web/src/pagine/qr/*`, `PaginaCompila.tsx`, `e2e/test/qr-fotocamera.spec.ts`) | S | M | F-036, F-169 | Come da `FEATURES.md` |
| [x] | F-171 | Dati del titolare, SCIA e visura camerale (percorso 4; 2026-12-11, branch `feat/F-171-titolare-scia`; migrazioni 0114–0115, `apps/api/src/dati-legali/rotte.ts`, `packages/db/src/dati-legali.ts`, `apps/web/src/pagine/dati-legali/*`) | M | M | F-017, F-018, F-055 | Come da `FEATURES.md` |
| [x] | F-172 | Accesso dell'organo di controllo con QR in sola lettura (percorso 4; 2026-12-11, branch `feat/F-172-accesso-ispettori`; migrazioni 0116–0117, `apps/api/src/accesso-ispettore/rotte.ts`, `apps/web/src/pagine/ispezione/{PaginaIspettore,PannelloAccessoIspettore,sezioni}.tsx`; sezione pulizie aggiunta sopra F-173) | M | M | F-148, F-079, F-171 | Come da `FEATURES.md`; Q-208 default: decide l'azienda, minimo indispensabile |
| [x] | F-173 | Storico di pulizie e sanificazioni per addetto (percorso 4; 2026-12-11, branch `feat/F-173-storico-pulizie`; `packages/db/src/piano-pulizie.ts`, `apps/api/src/registri/piano-pulizie.ts`, `apps/web/src/pagine/pulizie/PaginaStoricoPulizie.tsx`, PDF registri e ispezione) | S | M | F-168 | Come da `FEATURES.md` |
| [ ] | F-204 | Lotti di produzione con codice lotto da schema configurabile | M | M | F-142, F-300 (B) | Schema codice per azienda (data, progressivo, prodotto); unicità per tenant; test concorrenza sul progressivo |
| [ ] | F-205 | Clienti e spedizioni con lotti | M | M | F-204, F-300 (B) | Anagrafica clienti; spedizione con righe prodotto/lotto/quantità; isolamento tenant/sede; audit |
| [ ] | F-206 | Albero di tracciabilità fino ai clienti, simulazione di richiamo, blocco lotti | L | M | F-143, F-205 | Monte e valle su più livelli fino ai clienti; elenco esportabile CSV/PDF; blocco lotto impedisce selezione in produzione/spedizione; simulazione marcata come tale |
| [ ] | F-207 | Food cost: costo ricetta/lotto, margini, prezzo consigliato | M | M | F-300 (B), F-301 (B), F-204 | Calcolo con `decimal.js`; costo d'acquisto per lotto; margine obiettivo configurabile; test sugli arrotondamenti |
| [ ] | F-208 | Report e statistiche (produzione, fornitori, spedizioni) + CSV/PDF | M | S | F-205, F-207 | Filtri per periodo/sede; export con isolamento tenant |
| [ ] | F-209 | **Pulsante di emergenza** (specifica §9.1) | L | M | F-148, F-206 (F-094 opzionale) | Vedi §9.1 |
| [ ] | F-210 | **Manuale di autocontrollo** per tipologia di attività (specifica §9.2) | L | M | F-174, F-060…F-064 | Vedi §9.2 |
| [ ] | F-234 | Test web degli upload di nuovo verdi (7 test rossi già su master: logo, foto/allegati in compilazione, documenti, planimetria) | S | M | — | Causa individuata (probabile stato di scansione di F-100) e corretta nel codice o nei test; `pnpm test` verde |
| [x] | F-235 | Verifica in due passaggi con app di autenticazione (TOTP) tolta dall'interfaccia e non più obbligatoria (2026-12-10, branch `feat/F-235-senza-totp`) | S | M | — | Admin e Consulente entrano con email e password; nessuna pagina di attivazione; demo senza codici; seconda fase del login e gestione dal profilo solo per chi l'aveva già attiva |
| [ ] | F-236 | Verifica in due passaggi con **codice via email** (sostituisce la TOTP) e rimozione del codice TOTP (rotte `/auth/2fa/*`, tabella `due_fattori`, chiave `DUE_FATTORI_CHIAVE`) | M | M | F-235 | Codice monouso a scadenza inviato per email al login; obbligatorietà per ruolo configurabile; limiti di tentativi; audit; migrazione che toglie la tabella TOTP in una PR solo-migrazione |
| [ ] | F-237 | **Anteprima di ogni file scaricabile** dentro il software (PDF, immagini, Word, export, pacchetti) con scelta se scaricarlo (richiesta 2026-12-11) | M | M | F-055, F-076 | Visualizzatore unico a schermo intero (anche da smartphone): PDF e immagini nel browser, Word/testo convertiti in anteprima; pulsanti "Scarica" e "Chiudi"; nessun download automatico; stessi permessi e isolamento dei file; test web ed E2E |
| [ ] | F-238 | **Editor di testo integrato** per documenti, manuale e modelli (richiesta 2026-12-11) | L | S | F-237, F-174 | Editor ricco (titoli, elenchi, tabelle, grassetto, immagini) per creare e modificare documenti nel software; salvataggio come nuova versione (F-056) ed export PDF/Word; bozza salvata automaticamente; permessi `documenti`, audit; testo sanificato (niente script) |
| [—] | F-145 | Stampa delle etichette — **passata alla corsia B** (accordo del 2026-12-11: la fa Robert insieme a F-307; misure configurabili dall'azienda). Corsia A aggiunge poi solo il collegamento «Stampa etichetta» in `PaginaPreparazioni` quando B comunica la rotta | — | — | F-144 (B) | Non in carico alla corsia A |
| [ ] | F-211 | **Hardening di sicurezza dei moduli di A** con agente dedicato (§12 bis) | M | M | F-206, F-209, F-210 | Modello delle minacce; suite avversariale su permessi/IDOR/tenant; scansioni senza finding alti aperti; un test di regressione per ogni finding corretto |

## 2. Moduli HACCP dalle Linee guida (§8 bis.3)

Vincolo comune: valori normativi solo dopo la **ricerca documentata** della feature (§8 ter, `docs/ricerche/`), sempre come esempi con fonte e **configurabili per azienda/sede**; nessuna dicitura "a norma", "conforme" o "certificato".

| Stato | ID | Feature | Taglia | Pri. | Criteri essenziali |
|---|---|---|---|---|---|
| [—] | F-220 | Igiene del personale: procedura e registro — **passata alla corsia B** (accordo del 2026-12-11: la fa Robert) | M | S | Template di registro (igiene, abbigliamento, ferite) e stato "idoneo/non idoneo alla manipolazione" con data; **dati di salute ridotti al minimo** (niente diagnosi), visibili solo a chi ha il permesso; avviso al responsabile; NC facoltativa. Ricerca su cosa si può conservare (art. 9 GDPR, Garante) |
| [x] | F-221 | Taratura e verifica degli strumenti di misura (2026-12-11, branch `feat/F-221-taratura-strumenti`; migrazioni 0118–0119, `apps/api/src/strumenti/rotte.ts`, `packages/db/src/strumenti.ts`, `apps/web/src/pagine/strumenti/*`) | M | M | Anagrafica strumenti (termometri, sonde, bilance) collegata alle attrezzature (F-047); verifica con data, esito, tolleranza **configurabile**, certificato allegato; scadenza nel cruscotto e notifiche (F-070); strumento scaduto o fuori tolleranza ⇒ avviso e NC; i registri di temperatura mostrano lo strumento usato |
| [ ] | F-222 | Analisi microbiologiche e di laboratorio | L | M | Piano di campionamento (alimento, tampone, acqua, ambiente; punto o prodotto; frequenza configurabile; **motivazione collegata a un pericolo** di F-062); registro esiti con referto allegato; valutazione sui criteri configurati (riferimenti dal Reg. 2073/2005 solo come esempi con fonte); esito non soddisfacente ⇒ NC; scadenze; test di isolamento |
| [ ] | F-223 | Template a evento: scongelamento, mantenimento caldo/esposizione, trasporto | M | S | Tre template strutturali sul motore di F-026, senza limiti precaricati; durata calcolata dove serve; temperatura facoltativa; collegabili a lotti (F-142) |
| [—] | F-224 | Gestione rifiuti: piano e registro — **passata alla corsia B** (accordo del 2026-12-11: la fa Robert) | S | C | Contenitori, frequenza di svuotamento (configurabile), deposito, pulizia; registro degli svuotamenti sul motore dei registri |
| [—] | F-225 | Piano pulizie: prodotti, dosaggi e verifica — **passata alla corsia B** (la fa Robert; dipende da F-173, PR #91: parte quando F-173 è su master o impilata sopra #91 se Gabriele lo decide) | S | S | Anagrafica detergenti/sanificanti (nome, scheda allegata, dosaggio e tempo di contatto configurati in azienda); collegamento alle voci di F-041; risciacquo e verifica come campi; storico per addetto (F-173) |
| [ ] | F-226 | Planimetria della sede con flussi e attrezzature | M | C | Pianta per locale (riusa F-156), posizionamento di attrezzature e punti, frecce di flusso; inclusa nel manuale e nell'ispezione |
| [—] | F-227 | Organigramma e responsabilità — **passata alla corsia B** (accordo del 2026-12-11: la fa Robert) | S | C | Vista generata da addetti e ruoli (F-019); esportabile nel manuale |
| [x] | F-228 | Riesame periodico documentato del piano/manuale (2026-12-11, branch `feat/F-228-riesame-periodico`; migrazioni 0120–0121, `apps/api/src/riesame/rotte.ts`, `apps/web/src/pagine/riesame/PaginaRiesame.tsx`) | S | M | Scadenza del riesame **configurabile (nessun default)**, registro del riesame (esito, modifiche, firma), avviso (F-070), collegato alle proposte di F-152 |
| [x] | F-229 | Preparazione al controllo (autovalutazione) (2026-12-11, branch `feat/F-229-autovalutazione`; `packages/shared/src/preparazione-controllo.ts`, `apps/api/src/preparazione/rotte.ts`, `apps/web/src/pagine/preparazione/*`; 27 voci, collegate a F-221 e F-228) | M | M | Voci della checklist §26 del Word calcolate dai dati (piano approvato e aggiornato, registri eseguiti, attestati e strumenti in corso, NC aperte, documenti in scadenza…); dove non automatizzabile "da verificare a mano"; **mai** etichette come "conforme" (regola di F-073) |
| [—] | F-230 | Profilo regionale — **passata alla corsia B** (accordo del 2026-12-11: la fa Robert) | S | C | Regione dell'azienda; requisiti formativi e adempimenti regionali configurabili (testo, link, allegato, scadenza), con esempi dalla ricerca sulle normative regionali; mostrati in formazione e onboarding |
| [ ] | F-231 | Catalogo delle procedure operative | M | M | Le 26 procedure del §22 del Word come modelli strutturali marcati "esempio", collegati a registri e sezioni del piano; base di F-210; applicabili per tipologia di attività (alimenta F-104) |
| [ ] | F-232 | Qualifica fornitori (sblocca F-101) | M | S | Criteri di qualifica **configurabili** (identificazione, autorizzazioni e documenti con scadenza, tipologia prodotti, trasporto, valutazione, storico NC); stato del fornitore; il ricevimento (F-040) mostra lo stato |
| [ ] | F-233 | Cultura della sicurezza alimentare (sblocca F-107) | S | C | Sezione del piano con evidenze, comunicazioni e verifiche strutturali; esempi dalla ricerca sul Reg. (UE) 2021/382; inclusa nell'export del piano |

## 3. Feature bloccate in `FEATURES.md`, da sbloccare con ricerca (§8 ter)

Si prendono **solo quando arriva il loro turno** in questo file: prima la ricerca documentata (`docs/ricerche/F-XXX-<tema>.md`), poi l'implementazione. Criteri di partenza: quelli della feature in `FEATURES.md`, dove "definito/validato dal consulente" diventa "ricavato dalla ricerca, con fonte, configurabile". Lo stato si tiene **qui**, non in `FEATURES.md`.

| Stato | ID | Feature (in `FEATURES.md`) | Era bloccata da | Dipende da | Oggetto della ricerca |
|---|---|---|---|---|---|
| [ ] | F-101 | Qualifica e valutazione fornitori | Q-012 | F-232 | Criteri di qualifica fornitori usati nei manuali di autocontrollo e nelle linee guida di settore (Reg. 852/2004, Reg. 178/2002 art. 18) |
| [ ] | F-107 | Cultura della sicurezza alimentare | Q-023 | F-233 | Evidenze e verifiche richieste dal Reg. (UE) 2021/382 e dalle linee guida applicative |
| [ ] | F-105 | Catalogo riferimenti normativi precaricato | Q-001 | F-065 | Elenco dei riferimenti (UE, nazionali, Ministero della Salute) con link ufficiale e data di verifica |
| [ ] | F-104 | Template per tipologia di attività | Q-205 | F-231 | Prerequisiti e registri tipici per ristorante, bar, gastronomia, laboratorio, negozio (linee guida di settore validate dal Ministero) |
| [ ] | F-153 | Piano HACCP guidato da questionario | Q-205 | F-104 | Struttura del piano per tipologia; i testi generati restano bozze da approvare |
| [ ] | F-106 | Retention configurabile e archiviazione | Q-005 | F-080 | Tempi di conservazione di registri e documenti (norme HACCP, civilistiche, GDPR) |
| [ ] | F-084 | Gestione utente cessato e pseudonimizzazione | Q-024, Q-005 | F-106 | Obblighi di conservazione vs. minimizzazione (GDPR, provvedimenti del Garante) |
| [ ] | F-089 | Disclaimer definitivo in onboarding ed export | Q-022 | — | Formulazioni di limitazione di responsabilità usate da software gestionali HACCP in Italia; resta da far rileggere a un legale prima della pubblicazione |

## 4. Funzioni di TraceLab che mancano (discovery del 2026-12-11)

Dalla gap analysis `docs/reference/tracelab/gap-analysis.md` (dettaglio delle funzioni in `docs/reference/tracelab/tracciabilita.md`, `food-cost-report.md`, `piattaforma.md`). Si prendono **dopo** le feature delle sezioni precedenti da cui dipendono. Valori normativi solo da ricerca documentata, mai copiati da TraceLab.

| Stato | ID | Feature | Taglia | Pri. | Dipende da | Criteri essenziali |
|---|---|---|---|---|---|---|
| [ ] | F-240 | Codici lotto interni configurabili anche per i lotti di materia prima | S | M | F-139, F-204 | Formato per azienda con segnaposto (codice, anno, mese, giorno, giorno dell'anno, progressivo); lotto interno generato all'arrivo se vuoto; lotto del fornitore ripetibile e ricercabile; unicità per tenant; test di concorrenza sul progressivo |
| [ ] | F-241 | Durata e scorta minima delle materie prime | S | S | F-139 | Durata (giorni) e scorta minima configurate dall'azienda, nessun default; scadenza proposta all'arrivo = data + durata; elenco "sotto scorta" con giacenza e minimo; isolamento tenant/sede |
| [ ] | F-242 | Etichetta e QR di identificazione del lotto di materia prima | S | S | F-139, F-306 (B) | Etichetta con lotto interno, materia prima, fornitore, scadenza e QR interno che apre il lotto; stampa con il motore di B (F-145/F-307); audit della stampa |
| [ ] | F-243 | Fabbisogno dalla ricetta e proposta FEFO dei lotti in produzione | M | M | F-204, F-300 (B) | Fabbisogno per ingrediente dalla ricetta e dalla resa; proposta dei lotti in ordine di scadenza su più lotti, con mancanza evidenziata; modificabile; alla conferma scarico delle giacenze; lotti bloccati/respinti/scaduti esclusi; semilavorati con i loro lotti; test con `decimal.js` |
| [ ] | F-244 | Registro richiami, ritiri e simulazioni | M | M | F-206 | Tipi simulazione / ritiro B2B / richiamo al consumatore; ritiro e richiamo bloccano in automatico i lotti a valle; cronometro della simulazione con tempo registrato; report stampabile; avviso al consumatore e promemoria verso l'autorità solo dopo ricerca documentata (modello del Ministero della Salute, art. 19 Reg. 178/2002); stato del lotto esposto a F-309 (B); audit |
| [ ] | F-245 | Cruscotto di produzione e tracciabilità | M | S | F-204, F-205, F-244 | Indicatori (prodotti attivi, lotti e spedizioni 30 gg, lotti MP disponibili, richiami aperti, lotti bloccati); grafico lotti al giorno; lotti in scadenza entro N giorni configurabili; sotto scorta (F-241); azioni rapide; usabile da smartphone |
| [ ] | F-246 | Ricerca globale (Ctrl+K) | M | S | F-200 | Ricerca di lotti, prodotti, materie prime, fornitori e pagine da ogni schermata (anche da smartphone); ogni modulo registra le sue fonti; risultati filtrati per tenant, sede e permessi (test) |
| [ ] | F-247 | Tema scuro | S | C | F-200 | Token scuri del design system; preferenza dell'utente e del sistema; contrasto verificato (axe) |
| [ ] | F-248 | Profili di permesso "Produzione" e "Magazzino" e capacità dei nuovi moduli | S | S | F-021, F-204, F-205 | Capacità per lotti di produzione, spedizioni, richiami, food cost, report; profili predefiniti modificabili; verifica lato backend (test) |

**Criteri da aggiungere a feature già nel backlog** (si fanno dentro quelle feature, nessun ID nuovo):
- **F-204:** stati del lotto (rilasciato / aperto / bloccato / richiamato / esaurito); residuo scalato dai consumi; scadenza automatica dalla durata del prodotto; n. confezioni e linea/reparto; eliminazione solo se non spedito né riusato, con ripristino delle giacenze.
- **F-205:** email e telefono del cliente per i richiami; nome che non si confonda con i "clienti" del consulente (F-023); CSV.
- **F-206:** ricerca anche per lotto del fornitore, prodotto e materia prima; riepilogo di lotti, clienti, fornitori e quantità spedita; riquadro firme nel report; blocco anche dei lotti di materia prima.
- **F-207:** manodopera ed energia €/kg, spese generali %, imballo ed etichetta a pezzo, margine obiettivo %, IVA %, prezzo attuale; margine reale e food cost %; filtri "dati incompleti" e "sotto obiettivo"; prezzo della materia prima aggiornato dall'ultimo arrivo; costo effettivo del lotto (con F-243).
- **F-208:** report produzione, consumi con valore, fornitori (consegne, acquistato, NC), clienti, scadenze con giacenza, richiami con durata, costi dei lotti; periodi rapidi; CSV e stampa.
- **F-038:** codice fornitore e nazione, se mancano. **F-112:** endpoint di tracciabilità (lotti, spedizioni, albero, FEFO) e dati di etichetta.

**Da concordare con la corsia B:** chi aggiunge stabilimento e bollo CE all'anagrafica (F-171 o F-304); il contratto sullo stato del lotto (F-244 → F-309); il modello dell'etichetta del lotto di materia prima (F-242 ↔ F-305/F-307). Le funzioni di B mancanti sono elencate nella gap analysis, sezione "Corsia B", da passare a Robert.
