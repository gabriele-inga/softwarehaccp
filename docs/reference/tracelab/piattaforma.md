# TraceLab — Dashboard, azienda, utenti, API, piattaforma

Fonte: discovery del 2026-12-11 (vedi `INDEX.md`).

## 1. Dashboard

- Saluto e **azioni rapide**: registra arrivo merce · nuovo lotto di produzione · rintraccia un lotto · stampa etichette.
- **Indicatori:** prodotti attivi · lotti prodotti negli ultimi 30 giorni (con n. spedizioni nello stesso periodo) · lotti di materia prima disponibili (con n. materie prime) · richiami aperti (con n. lotti bloccati o richiamati).
- **Grafico:** lotti di produzione al giorno negli ultimi 30 giorni.
- **In scadenza entro 7 giorni:** lotti (materia prima e prodotto) con quantità residua.
- **Ultimi lotti prodotti** con stato; **sotto scorta minima** con giacenza e minimo; **attività recenti** (utente, azione, entità, ora).

## 2. Ricerca globale e interfaccia

- **Ctrl+K** in ogni pagina: ricerca al volo di lotti, prodotti, materie prime e pagine.
- Tema chiaro/scuro.
- Menu raggruppato: Produzione (ricevimento, lotti, spedizioni, tracciabilità) · Prodotti & etichette (prodotti, materie prime, allergeni, etichette, editor, food cost) · Qualità (richiami, fornitori, clienti, report) · Amministrazione (azienda, utenti, API, abbonamento, registro attività) · Aiuto (manuale, documentazione API).
- Funzioni non incluse nel piano mostrate con lucchetto e invito all'upgrade.

## 3. Azienda e branding

Ragione sociale · Partita IVA · sede/indirizzo stampato in etichetta · **sede dello stabilimento** · **bollo CE / marchio di identificazione** (alimenti di origine animale) · telefono · email · sito · **formato del codice lotto di produzione** e **di materia prima** (segnaposto: codice prodotto, anno, mese, giorno, giorno dell'anno, progressivo) · **lingue proposte in etichetta** · **indirizzo pubblico per i QR** · logo · nome mostrato nel portale · colore principale e secondario · sottotitolo · testo a piè di menu.

## 4. Utenti e ruoli

Elenco: utente, ruolo, ultimo accesso, stato. Ruoli fissi: super amministratore (piattaforma), amministratore azienda, **responsabile qualità**, **produzione**, **magazzino**, **sola lettura** (descrizione nel manuale, §3).
Accesso: "ricordami" 14 giorni · **blocco dopo 5 tentativi errati per 15 minuti** · cambio password obbligatorio al primo accesso se creata dall'amministratore · **recupero password via email** con link monouso di 60 minuti · **invito via email** con link di attivazione valido 7 giorni e "reinvia invito".

## 5. Registro attività

Ogni operazione (creazione, modifica con valori prima/dopo, eliminazione, accesso, esportazione) registrata con utente, azione, entità, ora. Ultime attività anche in dashboard.

## 6. API e integrazioni

- Chiavi create dall'amministratore, **sola lettura** o **lettura/scrittura**; conservate solo come impronta.
- Endpoint REST (`/v1`): CRUD di fornitori, clienti, materie prime, lotti di materia prima, prodotti, lotti di produzione, spedizioni (con ricerca `q`, `limit`, `offset`); sostituzione della ricetta; dichiarazione nutrizionale calcolata (per lingua); dati completi per l'etichetta (per lingua e lotto, anche per stampanti termiche); suggerimento FEFO; tracciabilità da codice lotto, albero a monte e a valle, ricerca lotti; elenco allergeni; matrice allergeni; richiami; export CSV di ogni risorsa; indicatori della dashboard. Risposta uniforme `{ ok, data, total }` / `{ ok, error }`.
- Pagina **Documentazione API** con esempi e file OpenAPI scaricabile.
- Import da Excel: solo via API o caricamento iniziale fatto dall'assistenza.

## 7. White label, piani, pagamenti (super amministratore)

Aziende clienti con piano, limiti di utenti e prodotti, scadenza licenza, sospensione, dominio dedicato con marchio sulla pagina di accesso; marchio della piattaforma; rivenditori con sconto e propri incassi; piani annuali/mensili con moduli inclusi e lucchetti; scadenze con avvisi, tolleranza e sospensione automatica; pagamenti con carta, PayPal, bonifico; registrazione autonoma con prova gratuita; email di servizio via SMTP; tracciamento della provenienza delle registrazioni. → per noi F-108/F-154 (WON'T in questo piano) e F-110 (COULD).

## 8. Backup e dati

Backup automatico giornaliero (ultime N copie), scarico e ripristino dal pannello del super amministratore; **Esporta dati** dell'azienda (ZIP con JSON e CSV) disponibile anche ad abbonamento scaduto. → per noi F-080 (fatto) e F-091.
