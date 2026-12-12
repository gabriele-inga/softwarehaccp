# TraceLab — Materie prime, prodotti, nutrizionale, allergeni, etichette (corsia B)

Fonte: discovery del 2026-12-11 (manuale + API in sola lettura; i moduli non sono stati navigati campo per campo, vedi `INDEX.md`).
**Attenzione:** i valori normativi citati da TraceLab (fattori di energia, arrotondamenti, assunzioni di riferimento, altezza minima dei caratteri, soglie export) **non** si copiano: si ricavano dalla ricerca documentata della feature (`docs/ricerche/`), come da `CLAUDE.md`.

## 1. Materie prime

Campi (da API): Codice · Nome · Categoria · Fornitore abituale · Unità · **Testo per l'elenco ingredienti** · Traduzioni (en, de, fr, es) · Allergeni contenuti (14 dell'All. II) · **Tracce dichiarate dal fornitore** (separate) · Dettaglio allergeni per l'export (specie in inglese, es. nocciola, salmone) · Origine · Vegano / vegetariano / biologico · **È acqua aggiunta** · Nutrienti per 100 g (grassi, saturi, monoinsaturi, polinsaturi, carboidrati, zuccheri, polioli, eritritolo, amido, fibre, proteine, sale, alcol, acidi organici, salatrim) · Nutrienti per l'export (grassi trans, colesterolo, zuccheri aggiunti, vitamina D, calcio, ferro, potassio) · Fonte dei valori nutrizionali (scheda fornitore, banche dati) · Durata in giorni · Conservazione · Scorta minima · Costo e data di aggiornamento · Attiva · Note. Derivati: giacenza, lotti aperti.

**Testo in etichetta:**
- il nome dell'allergene racchiuso tra asterischi viene stampato in grassetto;
- senza asterischi il sistema evidenzia da solo i termini noti; se non trova l'allergene nel testo evidenzia tutta la voce e avvisa;
- ingredienti composti con i sotto-ingredienti tra parentesi.

## 2. Prodotti e ricette

**Elenco:** Codice · Prodotto (con denominazione; semilavorati marcati) · Categoria · EAN/GTIN · Formato · n. ingredienti · Giacenza · Stato. Ricerca per nome, codice, EAN. Azioni: Etichette · **Duplica** · Elimina. CSV.

**Scheda prodotto (4 schede):**
1. **Scheda:** nome commerciale · denominazione legale · descrizione · categoria · EAN/GTIN (cifra di controllo verificata) · quantità netta + unità + simbolo ℮ · peso sgocciolato · porzione (g) e descrizione porzione · porzioni per confezione · durata (giorni) e **tipo di data** (TMC o scadenza) · conservazione · modalità d'uso · origine · claim · diciture obbligatorie aggiuntive · **etichettatura ambientale dell'imballaggio** · "può contenere" dovuto allo stabilimento · semilavorato sì/no · prezzo · attivo · **versione** (incrementata a ogni modifica).
2. **Ricetta:** righe con materia prima **oppure** semilavorato, quantità all'impiego, ordine, flag **QUID**; **resa %** (calo peso in cottura). Ordine in etichetta automatico per peso decrescente; percentuale QUID calcolata sul prodotto finito.
3. **Nutrizionale, allergeni e verifica:** anteprima elenco ingredienti, allergeni, tracce, tabella nutrizionale, **verifica di conformità** con errori e avvisi da correggere.
4. **Traduzioni** dei testi del prodotto.

Campi per l'export: misura casalinga (inglese e francese), categoria e quantità di riferimento per il simbolo frontale canadese. Campi di costo: vedi `food-cost-report.md`.

**Semilavorato:** usabile come ingrediente di altri prodotti; in etichetta diventa ingrediente composto con i suoi sotto-ingredienti; i suoi lotti si consumano in produzione mantenendo la catena di tracciabilità.

## 3. Calcolo nutrizionale

- Somma dei nutrienti degli ingredienti diviso per la massa finale (ingredienti × resa). L'API restituisce massa in ingresso, massa finale, valori per 100 g grezzi e arrotondati, per porzione, %AR per 100 g e per porzione, avvisi.
- Energia calcolata con i fattori di conversione del regolamento; arrotondamenti secondo le linee guida UE sulle tolleranze; %AR secondo le assunzioni di riferimento (tutti **da ricerca documentata**, non da TraceLab).
- Monoinsaturi, polinsaturi e amido dichiarati solo se il dato c'è per tutti gli ingredienti che contengono grassi/carboidrati.
- Avvertenza: il calcolo è un metodo ammesso, la responsabilità resta dell'operatore.

## 4. Allergeni

- Allergeni del prodotto ricavati da materie prime e semilavorati; tracce da dichiarazioni dei fornitori + contaminazioni crociate di stabilimento indicate nel prodotto.
- Pagina **Allergeni**: matrice prodotti × 14 allergeni in 5 lingue; stampa dell'**informativa allergeni** per banco, gastronomia e ristorazione.
- Etichetta: elenco ingredienti con allergeni in grassetto, riepilogo "Contiene", icone per allergene, flag vegano/vegetariano.

## 5. Studio etichette

**14 tipi di etichetta:** completa per preimballati · retro (da abbinare a un fronte prestampato) · solo tabella nutrizionale (tabellare o lineare) · ingredienti e allergeni · confezione piccola · lotto + data in linea · **peso/prezzo variabile** (EAN-13 in-store con prefisso 2, prezzo/kg, peso, importo) · **logistica GS1-128** (GTIN, scadenza o TMC, peso netto, pezzi, lotto) · **QR e-label** · cartello prodotto sfuso (con prezzo facoltativo) · cartello allergeni del prodotto · **interna di laboratorio** (prodotto il, scade il, lotto, allergeni, operatore) · **identificazione lotto di materia prima** con QR interno · **scheda tecnica A4** per clienti e capitolati.

**Come si stampa:** tipo, prodotto, lotto (facoltativo), una o più lingue (più lingue ⇒ etichetta multilingua) → formato predefinito o dimensioni personalizzate → testo che si adatta; **avviso se il carattere scende sotto l'altezza minima** → modalità **stampante per etichette** (una per pagina: termiche) o **fogli A4 adesivi** (colonne, righe, margini, spaziature) → Stampa / PDF dal browser. Combinazioni ricorrenti salvabili come **modelli**. Pannello **controlli di conformità** sotto l'anteprima (indicazioni obbligatorie mancanti).

Dati in etichetta (da API `/products/{id}/label`): denominazione, ingredienti (HTML con grassetti e testo maiuscolo per stampanti), righe ingrediente con % in ricetta e % sul finito e flag QUID, allergeni, tracce, nutrizionale, lotto, data di produzione, data con dicitura corretta (TMC "entro fine" mese/anno o "entro il" giorno, oppure scadenza), produttore e stabilimento, bollo CE, quantità netta con ℮, link GS1 Digital Link, didascalie tradotte, avvisi e flag "conforme".

## 6. Etichette export (USA, Canada, Australia/NZ)

Sette modelli dalla stessa ricetta: tabella nutrizionale nel formato del paese con i suoi arrotondamenti e valori giornalieri, dicitura allergeni del paese (con specie per frutta a guscio, pesce, crostacei), quantità netta nelle unità del paese, data nel formato del paese, tabella bilingue per il Canada con simbolo frontale, pannello nutrizionale per porzione e 100 g per AU/NZ. Richiede traduzioni, nutrienti export e importatore/distributore locale. → F-310 (COULD), solo dopo ricerca sulle norme di ciascun paese.

## 7. Editor etichette

Tela in millimetri (da modello o vuota); elementi: testo libero con segnaposto (prodotto, denominazione, lotto, scadenza, peso, codice, EAN, data di produzione), ingredienti, allergeni, tabelle nutrizionali UE ed export, simbolo frontale, quantità netta, data, lotto, bollo CE, EAN, QR GS1 Digital Link, GS1-128, logo, immagini, riquadri, linee. Trascinamento con passo 0,5 mm, ridimensionamento, scorciatoie (frecce, Maiusc, Canc, Ctrl+D), pannello proprietà (posizione, carattere, allineamento, grassetto, negativo, bordo, angoli). Anteprima con dati di un prodotto/lotto; elementi che non entrano bordati di rosso; avvisi su carattere minimo e indicazioni mancanti. Modelli salvati per l'azienda, riusati nello studio etichette.

## 8. QR ed etichetta digitale (e-label)

QR nel formato GS1 Digital Link con GTIN, lotto e scadenza; per prodotti senza GTIN un codice anonimo del prodotto (token pubblico nel modello dati). La pagina pubblica, nella lingua del consumatore, mostra allergeni, ingredienti, nutrizionale, conservazione, produttore; **se il lotto è richiamato mostra un avviso rosso**. Indirizzo pubblico per i QR configurabile in Azienda.
