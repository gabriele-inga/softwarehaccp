# TraceLab — Tracciabilità, lotti, spedizioni, richiami (corsia A)

Fonte: discovery del 2026-12-11 (vedi `INDEX.md`). Descrizione funzionale con parole nostre.

## Scopo

Coprire il ciclo "un passo indietro, un passo avanti": fornitore → lotto di materia prima ricevuto → lotto di produzione (anche attraverso semilavorati) → spedizione al cliente, con ricerca istantanea a monte e a valle, blocco dei lotti e richiami.

Flusso tipico: Fornitori → Materie prime → Prodotto con ricetta → Ricevimento merci → Lotto di produzione → Etichette → Spedizione.

---

## 1. Fornitori

**Elenco:** colonne Codice, Fornitore, Città, Certificazioni, Contatto, Stato (qualificato / non qualificato); ricerca; elimina; CSV.

**Modulo "Nuovo fornitore":** Codice · Ragione sociale (obbligatoria) · Partita IVA · Città · Nazione · Indirizzo · Referente · Email · Telefono · Certificazioni (testo libero, es. BRCGS) · **Fornitore qualificato** (sì/no) · Note.

Il fornitore è collegato alle materie prime (fornitore abituale) e ai lotti ricevuti. Il report "Fornitori" (vedi `food-cost-report.md`) riassume consegne, acquistato e non conformità per la qualifica annuale.

## 2. Clienti

Campi (da API): Codice · Nome · Partita IVA · Indirizzo · Città · Nazione · Referente · **Email** · **Telefono** · Note.
Email e telefono servono ad avvisare rapidamente i clienti in caso di richiamo: compaiono nel risultato della tracciabilità a valle. Elenco esportabile in CSV.

## 3. Ricevimento merci (lotti di materia prima)

**Elenco:** Lotto interno (con lotto del fornitore sotto) · Materia prima · Fornitore · Ricevuto il · DDT · Scadenza · Residuo · Stato. Filtro per stato: tutti / con giacenza / accettato / bloccato / respinto / esaurito. Ricerca. CSV.
**Azioni di riga:** Tracciabilità a valle · Stampa etichetta di identificazione del lotto (con QR interno) · Elimina.

**Modulo "Registra arrivo merce":**

| Campo | Tipo | Note |
|---|---|---|
| Materia prima | scelta | obbligatoria |
| Fornitore | scelta | se vuoto usa il fornitore abituale della materia prima |
| Lotto interno | testo | se vuoto è generato col formato configurato in azienda (es. `MP` + data + progressivo) |
| Lotto del fornitore | testo | obbligatorio; può ripetersi tra arrivi, resta ricercabile |
| Documento di trasporto (DDT) | testo | |
| Data ricevimento | data | obbligatoria, oggi di default |
| Scadenza / TMC | data | se vuota = data + durata della materia prima |
| Esito controllo | scelta | accettato / bloccato / respinto |
| Quantità ricevuta | numero | obbligatoria |
| Unità | scelta | se vuota usa l'unità della materia prima |
| Temperatura all'arrivo (°C) | numero | facoltativa |
| Imballo integro | sì/no | |
| Prezzo d'acquisto (€ per unità) | numero | facoltativo; alimenta il food cost effettivo dei lotti e aggiorna il prezzo della materia prima |
| Note / non conformità | testo | |

**Stati del lotto di materia prima:** accettato (utilizzabile in produzione) · bloccato (in verifica, non utilizzabile) · respinto · esaurito (residuo 0). Il residuo scende quando il lotto viene consumato in produzione.

**Scorte:** ogni materia prima ha una scorta minima; la dashboard elenca le materie sotto scorta con giacenza e minimo ("riordina"). La durata (giorni) della materia prima calcola la scadenza dei lotti in arrivo.

## 4. Lotti di produzione

**Elenco:** Lotto (con linea/reparto) · Prodotto (con codice) · Prodotto il · Scadenza/TMC · Quantità prodotta · Giacenza · n. spedizioni · Stato. Filtro stati: rilasciato / aperto / bloccato / richiamato / esaurito. Ricerca. CSV. Azioni: Tracciabilità, Etichette.

**Modulo "Nuovo lotto di produzione":**

| Campo | Tipo | Note |
|---|---|---|
| Prodotto | scelta | obbligatorio |
| Quantità prodotta | numero | obbligatoria |
| Unità | scelta | kg, g, l, ml, pezzi, cartoni |
| Data produzione | data | obbligatoria |
| Scadenza / TMC | data | automatica dalla durata del prodotto |
| Codice lotto | testo | se vuoto generato dal formato configurato |
| N. confezioni | numero | |
| Linea / reparto | testo | |
| Stato | scelta | rilasciato / aperto / bloccato |
| Note | testo | |

**Fabbisogno e FEFO:** scelti prodotto e quantità, il sistema calcola il fabbisogno di ogni ingrediente dalla ricetta (tenendo conto della resa) e **propone i lotti da consumare in ordine di scadenza** (primo a scadere, primo a uscire), con quantità da prelevare per lotto, disponibilità e **mancanza** se la giacenza non basta. I semilavorati compaiono come ingredienti e propongono i loro lotti di produzione. L'utente può cambiare lotti e quantità.
(API: `GET /production-lots/suggest?productId&qty` → per ogni ingrediente: fabbisogno, mancanza, lotti disponibili, allocazione proposta.)

**Alla conferma:** codice e scadenza automatici, le giacenze dei lotti consumati vengono scalate.

**Regole:**
- Un lotto **bloccato o richiamato** non può essere spedito né usato in altre produzioni.
- Il lotto si può eliminare solo se non è stato spedito né riusato; l'eliminazione **ripristina le giacenze** consumate.

**Formato del codice lotto** (in Azienda): segnaposto per codice prodotto, anno a 4 o 2 cifre, mese, giorno, giorno dell'anno, progressivo (es. codice + anno + giorno dell'anno + `-` + progressivo). Formato separato per i lotti di materia prima.

## 5. Spedizioni

**Elenco:** Data · Cliente · Lotto (con prodotto) · Documento · Quantità. CSV.
**Dati di una spedizione:** cliente · lotto di produzione · data · quantità · unità · documento di trasporto · note. Ogni spedizione scala la giacenza del lotto. Un lotto bloccato/richiamato non si può spedire.

## 6. Tracciabilità

**Ricerca** per lotto interno, lotto del fornitore, prodotto o materia prima; modalità: automatica / solo a monte / solo a valle.

**A monte** (albero): per ogni ingrediente e semilavorato usato → lotto interno, lotto e nome del fornitore, data di ricevimento, scadenza, stato, quantità consumata, DDT; i semilavorati si espandono ricorsivamente.

**A valle** (albero): tutti i lotti di produzione che contengono quel lotto (anche attraverso più livelli di semilavorati) e le spedizioni ai clienti con città, email, telefono, data, quantità, DDT.

**Riepilogo:** lotti coinvolti con stato, clienti coinvolti (n. spedizioni e quantità), fornitori coinvolti, quantità totale spedita.

**Report:** documento stampabile / PDF con spazio per le firme, da conservare o consegnare all'autorità di controllo.

## 7. Richiami e simulazioni

**Elenco:** Codice · Titolo · Tipo · Aperto il · Tempo impiegato · Stato. Ricerca, CSV. Stato vuoto con invito a fare simulazioni periodiche.

**Modulo "Nuovo richiamo / simulazione":**

| Campo | Tipo | Note |
|---|---|---|
| Tipo | scelta | Simulazione (nessun effetto sui lotti) · Ritiro dal mercato verso clienti professionali (blocca i lotti) · Richiamo al consumatore (blocca i lotti) |
| Lotto di partenza | scelta | lotti di produzione e di materia prima |
| Titolo | testo | obbligatorio |
| Motivo | testo | |

**Comportamento:**
- **Simulazione (mock recall):** cronometro che misura il tempo dall'apertura alla chiusura, registrato nel richiamo (verifica periodica dell'efficacia del sistema, chiesta dagli standard privati tipo IFS/BRCGS).
- **Ritiro / richiamo:** tutti i lotti a valle vengono **bloccati/richiamati automaticamente**; la pagina pubblica dell'e-label mostra un avviso rosso per i lotti richiamati.
- **Dal dettaglio:** report completo stampabile e **avviso di richiamo al consumatore** impaginato secondo lo schema ministeriale (con l'avvertenza di farlo verificare all'autorità).
- Promemoria nell'interfaccia dell'obbligo di informare subito l'autorità competente in caso di alimento non conforme.

## Modello dati dedotto

Fornitore 1—N MateriaPrima (abituale) · MateriaPrima 1—N LottoMP · Fornitore 1—N LottoMP · Prodotto 1—N RigaRicetta (→ MateriaPrima **oppure** Prodotto semilavorato) · Prodotto 1—N LottoProduzione · LottoProduzione N—N LottoMP/LottoProduzione (consumi, con quantità) · LottoProduzione 1—N Spedizione N—1 Cliente · Richiamo N—1 lotto di partenza (+ lotti coinvolti, tempo). Dettaglio dei campi in `modello-dati.md`.

## Casi limite osservati

- Lotto del fornitore ripetuto in arrivi diversi: ammesso; il lotto interno resta univoco.
- Giacenza insufficiente in produzione: il suggerimento FEFO mostra la mancanza per ingrediente.
- Materia prima scaduta in giacenza: compare tra "in scadenza" in dashboard (anche se già scaduta).

## Domande aperte (per la nostra implementazione)

- Unità miste (kg/pezzi/cartoni) nei consumi: TraceLab converte kg↔g e l↔ml (1 l = 1 kg); per i pezzi chiede il prezzo al kg. Da decidere da noi.
- Contenuto dell'avviso di richiamo al consumatore: serve la **ricerca documentata** sul modello del Ministero della Salute (non copiare quello di TraceLab).
