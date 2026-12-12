# TraceLab — Food cost, prezzi e report (corsia A)

Fonte: discovery del 2026-12-11 (vedi `INDEX.md`).

## 1. Food cost e prezzi

Modulo dei piani superiori (con lucchetto nei piani base). Tre schede: **Prezzi materie prime** · **Prodotti e prezzi** · **Costo effettivo dei lotti**.

### Prezzi delle materie prime
- Prezzo in € per unità di magazzino nella scheda della materia prima, oppure in €/kg nella scheda di costo del prodotto.
- Si aggiorna **da solo** quando un arrivo merce registra il prezzo d'acquisto; se manca si usa l'ultimo prezzo registrato su un lotto. Data dell'ultimo aggiornamento conservata.
- Conversioni automatiche kg↔g e l↔ml (1 l = 1 kg); materie prime a pezzi: prezzo al kg indicato a mano.

### Prodotti e prezzi
**Filtri:** tutti · dati di costo incompleti · margine sotto obiettivo · solo prodotti finiti.

**Colonne:** Prodotto (semilavorati marcati) · Materie prime €/kg · Costo pieno €/kg · Costo a pezzo · Prezzo consigliato (con margine obiettivo) · Prezzo attuale · Margine reale · Food cost %.

**Parametri di costo per prodotto** (dal modello dati): costo di imballo ed etichetta a pezzo · manodopera ed energia €/kg · spese generali % · margine obiettivo % · aliquota IVA % · prezzo di vendita attuale.

**Calcolo (descrizione funzionale):**
1. costo delle materie prime al kg di prodotto finito, dalla ricetta, tenendo conto di resa e semilavorati (il costo del semilavorato si calcola dalla sua ricetta);
2. + manodopera ed energia (€/kg) + spese generali (%) = costo pieno al kg;
3. × quantità netta della confezione + imballo ed etichetta = costo a pezzo;
4. prezzo consigliato = costo a pezzo diviso (1 − margine obiettivo); mostrato anche IVA inclusa;
5. margine reale al prezzo attuale e food cost % (incidenza delle materie prime sul prezzo);
6. barra colorata che scompone il prezzo in materie prime, manodopera, spese generali, imballo, margine.

Esempio osservato: un prodotto con margine reale negativo (prezzo attuale sotto il costo) viene evidenziato e rientra nel filtro "margine sotto obiettivo".

### Costo effettivo dei lotti
Per ogni lotto di produzione: somma dei lotti di materia prima **realmente consumati** con il loro prezzo d'acquisto → costo al kg reale, confrontato con quello teorico della ricetta.

## 2. Report

**Tipi:** Produzione (per prodotto, con grafico della quantità prodotta al giorno) · Consumi di materie prime (con valore) · Fornitori (consegne, acquistato, non conformità: utile alla qualifica annuale) · Clienti · Scadenze dei lotti con giacenza · Richiami e simulazioni (con durata) · Costi dei lotti.

**Periodo:** dal / al, oppure rapidi: 30 giorni, questo mese, 90 giorni, quest'anno. Filtro testuale sulla tabella.

**Export:** Excel (CSV) e stampa.

**Esempio di colonne (report Produzione):** Prodotto · n. lotti · quantità prodotta · pezzi · quantità spedita · lotti bloccati.
