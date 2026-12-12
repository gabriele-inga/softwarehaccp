# Discovery TraceLab — indice

Esplorazione del portale TraceLab (account di prova, azienda dimostrativa) fatta il **2026-12-11** con Claude in Chrome, metodo del §4 di `docs/PIANO-2-SETTIMANE.md`.
Solo **lettura**: nessun dato creato, modificato o cancellato (i moduli "Nuovo …" sono stati aperti e chiusi senza salvare). I dati del modello sono stati letti dalle API REST del portale in sola lettura (GET) con la sessione dell'account di prova.

Regole d'uso (§5 del piano): qui si descrivono **funzioni** con parole nostre. Non si copiano testi, grafica, nomi, modelli di etichetta né dati del servizio. I valori normativi che TraceLab dichiara di usare (arrotondamenti, fattori di energia, assunzioni di riferimento…) **non** sono una fonte: vanno ricavati dalla ricerca documentata della feature (`docs/ricerche/`).

## File

| File | Contenuto | Corsia |
|---|---|---|
| [`tracciabilita.md`](tracciabilita.md) | Fornitori, clienti, ricevimento merci, lotti di produzione (FEFO), spedizioni, tracciabilità, richiami e simulazioni | A |
| [`food-cost-report.md`](food-cost-report.md) | Food cost e prezzi, costo effettivo dei lotti, report | A |
| [`prodotti-etichette.md`](prodotti-etichette.md) | Materie prime, prodotti e ricette, calcolo nutrizionale, allergeni, studio etichette, editor, export, QR/e-label | B |
| [`piattaforma.md`](piattaforma.md) | Dashboard, ricerca globale, azienda e branding, utenti e ruoli, registro attività, API, white label, abbonamenti, backup | A/B/entrambi |
| [`modello-dati.md`](modello-dati.md) | Entità e campi dedotti dalle API del portale | — |
| [**`gap-analysis.md`**](gap-analysis.md) | **Le funzioni che mancano al nostro programma**, con la feature del backlog che le copre o la nuova feature proposta | A e B |

## Pagine esplorate

| Pagina | Come |
|---|---|
| Manuale d'uso | testo completo (riassunto con parole nostre nei file sopra) |
| Dashboard | pagina + API `/dashboard` |
| Ricevimento merci | elenco, filtri, modulo "Registra arrivo" + API `/raw-lots` |
| Lotti di produzione | elenco, filtri, modulo "Nuovo lotto" + API `/production-lots`, `/production-lots/suggest` |
| Spedizioni | elenco + API `/shipments` |
| Tracciabilità | pagina (modalità automatica / a monte / a valle) + API `/trace/lot/{codice}` |
| Richiami e simulazioni | elenco (vuoto), modulo "Nuovo richiamo / simulazione" |
| Fornitori | elenco, modulo "Nuovo fornitore" + API `/suppliers` |
| Clienti | API `/customers` |
| Prodotti e ricette | elenco + API `/products`, `/products/{id}` (ricetta), `/products/{id}/label`, `/products/{id}/nutrition` |
| Materie prime | API `/raw-materials` |
| Food cost e prezzi | pagina (tabella prodotti e prezzi, schede) |
| Report | pagina (tipi di report, periodi, export) |
| Azienda e branding | modulo completo |
| Utenti e ruoli | elenco |
| Documentazione API | elenco degli endpoint dall'OpenAPI del portale |

## Pagine non raggiunte o viste solo dal manuale

- **Scheda prodotto** (pagina separata), **Materie prime** (modulo), **Allergeni** (matrice), **Etichette** (studio), **Editor etichette**: descritti da manuale e API, non navigati campo per campo. La corsia B li completa se le servono i dettagli dei moduli.
- **Clienti** (modulo), **Registro attività**, **API e integrazioni** (gestione chiavi), **Abbonamento**: non aperte (funzioni note dal manuale).
- **Piattaforma / Aziende clienti / Piani e pagamenti / Backup e manutenzione**: riservate al super amministratore, non visibili con l'account di prova.
- **Pagina pubblica dell'e-label** (QR GS1 Digital Link): non aperta.
- Nessuno screenshot salvato in `img/`: se servono, vanno fatti a mano.
