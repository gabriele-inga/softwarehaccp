# Esplorazione del programma di riferimento (TraceLab): sintesi per la corsia A

Data della sintesi: 2026-12-13. L'esplorazione è del **2026-12-11**: account di prova e azienda dimostrativa, sola lettura, nessun dato creato o modificato.
Il materiale completo è su master in `docs/reference/tracelab/` (PR #84):
- `INDEX.md`: metodo e pagine esplorate.
- `tracciabilita.md`, `food-cost-report.md`, `prodotti-etichette.md`, `piattaforma.md`: le funzioni.
- `modello-dati.md`: entità e campi.
- `gap-analysis.md`: confronto con il nostro programma, riga per riga.

Questo file è un indice operativo per chi riprende il lavoro (anche la sessione cloud «Corsia A in autonomia»). Descrive le funzioni con parole nostre. Non contiene credenziali, dati personali, testi, grafica o valori copiati dal programma. I valori normativi non si prendono mai da TraceLab: vengono solo dalla ricerca documentata di ogni feature (`docs/ricerche/`).

## 1. Funzioni osservate (per area)

- **Ricevimento merci.**
  - Arrivo con fornitore, lotto del fornitore, DDT, scadenza, quantità, temperatura ed esito.
  - Lotto interno generato da un formato configurabile.
  - Stato del lotto (accettato, bloccato, respinto, esaurito) e residuo scalato dai consumi.
  - Scadenza proposta dalla durata della materia prima; scorta minima.
  - Etichetta del lotto in magazzino con QR.
- **Lotti di produzione.**
  - Codice da schema, quantità, confezioni, linea o reparto.
  - Scadenza dalla durata del prodotto.
  - Fabbisogno dalla ricetta e dalla resa; proposta FEFO dei lotti, su più lotti.
  - Stati del lotto; eliminazione solo se il lotto non è stato usato.
- **Clienti e spedizioni:** anagrafica con i contatti per i richiami; spedizione per lotto, che scala la giacenza; CSV.
- **Tracciabilità.**
  - Ricerca per lotto interno, lotto del fornitore, prodotto o materia prima.
  - Albero a monte e a valle fino ai clienti, con riepilogo.
  - Report stampabile con spazio per le firme.
- **Richiami e simulazioni.**
  - Registro con tre tipi: simulazione, ritiro B2B, richiamo al consumatore.
  - Ritiro e richiamo bloccano i lotti a valle.
  - Cronometro della simulazione.
  - Avviso al consumatore e promemoria per l'autorità.
- **Food cost e report.**
  - Costo al kg dalla ricetta.
  - Manodopera, energia, spese generali, imballo, margine obiettivo, IVA.
  - Margine reale; costo effettivo del lotto.
  - Report di produzione, consumi, fornitori, clienti, scadenze, richiami e costi, con CSV e stampa.
- **Piattaforma.**
  - Cruscotto di produzione.
  - Ricerca globale da tastiera e tema scuro.
  - Ruoli predefiniti per produzione e magazzino.
  - Dati dello stabilimento.
  - API con chiavi, export completo, backup.
- **Prodotti ed etichette (corsia B).** Materie prime e ricette, calcolo nutrizionale, allergeni, molti tipi di etichetta, stampa, multilingua, e-label. Dettaglio in `prodotti-etichette.md`; le feature sono nel backlog della corsia B.

## 2. Funzioni già nel nostro backlog (corsia A)

| Area | Feature | Stato al 2026-12-13 |
|---|---|---|
| Lotti di produzione con codice da schema | F-204 | fatta |
| Codice lotto interno anche per le materie prime | F-240 | da fare |
| Durata e scorta minima delle materie prime | F-241 | PR #135 (schema) e #136 (codice) aperte |
| Etichetta e QR del lotto di materia prima | F-242 | PR #140 aperta (dipende da F-306 di B per la stampa) |
| Fabbisogno dalla ricetta e proposta FEFO | F-243 | da fare |
| Clienti e spedizioni con lotti | F-205 | da fare |
| Albero di tracciabilità, simulazione, blocco lotti | F-206 | da fare |
| Registro richiami, ritiri e simulazioni | F-244 | da fare |
| Food cost | F-207 | da fare |
| Report e statistiche | F-208 | da fare |
| Pulsante di emergenza (collegato ai richiami) | F-209 | da fare |
| Cruscotto di produzione e tracciabilità | F-245 | da fare |
| Ricerca globale | F-246 | da fare |
| Tema scuro | F-247 | da fare |
| Profili «Produzione» e «Magazzino» e capacità dei nuovi moduli | F-248 | da fare |
| Qualifica dei fornitori (certificazioni, «qualificato») | F-232 | PR #117 e #118 aperte |
| Anagrafica fornitori | F-038 | fatta; mancano codice fornitore e nazione |
| API con chiavi | F-112 | da fare (COULD) |
| Export completo, registro attività, backup | F-080, F-081, F-091 | fatte (backup in corso) |

Criteri da aggiungere a feature già esistenti (nessun ID nuovo), elencati in fondo alla sezione 4 di `docs/backlog/corsia-a.md`:
- **F-204:** stati del lotto, residuo, scadenza automatica, eliminazione con ripristino.
- **F-205:** contatti per i richiami; nome diverso dai «clienti» del consulente.
- **F-206:** ricerca per lotto del fornitore, prodotto e materia prima; riepilogo; firme nel report; blocco anche dei lotti di materia prima.
- **F-207:** parametri di costo, filtri, costo effettivo.
- **F-208:** sette tipi di report e periodi rapidi.
- **F-038:** codice fornitore e nazione.
- **F-112:** endpoint di tracciabilità.

## 3. Funzioni mancanti: nuove feature

Tutte le funzioni mancanti della corsia A emerse dall'esplorazione hanno già un ID (F-240…F-248, aggiunte il 2026-12-11). Non serve proporne altre. Restano fuori, per scelta del piano:
- Abbonamenti, pagamenti e prova gratuita (F-108/F-154): WON'T in questo piano.
- White label e rivenditori (F-110): COULD.
- Import da Excel: è F-312 della corsia B.

Possibili aggiunte da valutare solo se le chiede un utente (nessun ID per ora):
- Aggiornamento automatico del prezzo della materia prima dall'ultimo arrivo: da mettere nei criteri di F-207 quando si prende.
- Avviso «lotto richiamato» sulla pagina pubblica dell'e-label: è F-309 di B, che legge lo stato esposto da F-244.

## 4. Domande aperte

1. **Stabilimento e bollo CE** nell'anagrafica: li aggiunge la corsia A (estensione di F-171) o la corsia B (F-304, servono in etichetta)? Da concordare con Robert.
2. **Contratto sullo stato del lotto:** la corsia A espone lo stato (F-204/F-244), la corsia B lo usa nell'e-label (F-309). Servono i nomi degli stati e la rotta, decisi insieme.
3. **Etichetta del lotto di materia prima:** il modello di stampa è della corsia B (F-306), i dati e il QR della corsia A (F-242). Da confermare il punto di aggancio.
4. **Avviso di richiamo al consumatore** (F-244): serve una ricerca sul modello pubblicato dal Ministero della Salute, su fonte primaria. Va fatta prima di implementare.
5. **Obbligo di informare l'autorità** (art. 19 Reg. CE 178/2002): il testo del promemoria in F-244 e il collegamento al pulsante di emergenza F-209 vanno presi dalla ricerca, non dal programma di riferimento.
6. **Valori normativi** visti nel programma (arrotondamenti, durate, soglie): nessuno va riusato. Ogni feature li ricava dalla sua ricerca, come esempi configurabili con la fonte.
