# Proposta: nuova impostazione di Registri HACCP su desktop e telefono

Dicembre 2026 · corsia A · **in attesa dell'approvazione di Gabriele: nessun codice è stato scritto.**

Anteprima da aprire nel browser: [`anteprima.html`](anteprima.html) (cruscotto e Documenti su desktop
a 1440 e 1280 px, tre schermate del telefono, due palette a confronto). È una pagina statica con dati
di esempio, non l'app.

Riferimenti dati da Gabriele: il gestionale di Shopify e la dashboard di TraceLab, presi per
impostazione e qualità, non per il marchio. Base di partenza: le osservazioni del collaudo
(`docs/collaudo/2026-12-collaudo-intensivo.md`, sezione 5).

## 1. In breve

- **Desktop:** barra laterale scura con tutte le pagine raggruppate in cinque sezioni con icone;
  barra in alto con ricerca, emergenza, notifiche e l'utente; pagine a tutta larghezza.
- **Telefono:** stessa grafica e stessi gruppi; «Altro» diventa «Menu» con ricerca, voci più usate
  e sezioni con icone; la pagina iniziale ha le azioni rapide.
- **Profilo:** avatar con nome e ruolo in alto a destra, su desktop e telefono; lì dentro tutto ciò
  che è personale. «Altro» resta solo per le pagine dell'azienda.
- **Cosa non cambia:** i flussi (compilazione, firma, non conformità), i permessi, i testi con
  valore normativo, il contenuto delle pagine della corsia B, il tema scuro.

## 2. Il menu

Lo stesso menu vale per la barra laterale del desktop e per la pagina «Menu» del telefono. Ogni
voce si vede solo se il ruolo ha il permesso, come oggi. Le pagine che oggi sono voci separate di
«Altro» diventano schede dentro la voce indicata.

| Sezione | Voce | Pagine di oggi che contiene |
|---|---|---|
| — | **Cruscotto** | Cruscotto (per il Dipendente: Controlli di oggi) |
| Oggi | Controlli di oggi | Controlli di oggi, Scansiona QR, Pulizie da fare |
| | Registri | Registri, Storico delle pulizie |
| | Non conformità | Non conformità, Emergenze |
| | Calendario | Calendario attività |
| Produzione e lotti | Ricevimento e lotti | Lotti in giacenza, Scorta minima, Archivio DDT |
| | Preparazioni | Preparazioni |
| | Lotti di produzione | Lotti di produzione |
| | Spedizioni | Spedizioni, Clienti delle spedizioni |
| | Tracciabilità e richiami | Tracciabilità e richiamo, Tracciabilità fino ai clienti, Registro dei richiami |
| Prodotti ed etichette | Ricette e prodotti | Ricette (schede, etichette, traduzioni) |
| | Materie prime e allergeni | Materie prime, Allergeni nutrienti e costi, Matrice degli allergeni, Contaminazione crociata |
| | Etichette e giacenze | Etichette interne, Giacenze etichettate |
| | Food cost | Food cost |
| Piano e documenti | Piano HACCP | Piano HACCP e revisioni, Matrice del rischio, Riferimenti normativi |
| | Manuale e procedure | Manuale HACCP, Manuale di autocontrollo, Procedure operative, Cultura della sicurezza alimentare |
| | Documenti | Documenti, Modelli di documento, Moduli da stampare, Scrivi un documento |
| | Formazione | Formazione del personale, Igiene del personale e disponibilità |
| Verifiche e manutenzioni | Audit e analisi | Audit interni, Analisi di laboratorio |
| | Attrezzature e strumenti | Attrezzature e manutenzioni, Strumenti di misura |
| | Preparazione al controllo | Preparazione al controllo, Ispezione in corso |
| | Statistiche e report | Cruscotto di produzione, Statistiche, Confronto tra sedi, Esportazioni, Registro delle attività |
| (in fondo) | **Impostazioni** | vedi sotto |

**Impostazioni** diventa una pagina a card, una per argomento:

| Card | Pagine di oggi |
|---|---|
| Azienda | Dati dell'azienda, Titolare SCIA e visura, Regione e adempimenti, Conservazione dei dati |
| Sedi e locali | Sedi e locali, Planimetrie e flussi |
| Persone | Persone e permessi, Addetti e Responsabile HACCP, Organigramma, Dispositivi condivisi |
| Registri e controlli | Punti di controllo, Modelli di registro, Piano pulizie, Prodotti di pulizia, Controllo infestanti, Gestione rifiuti |
| Fornitori | Fornitori, Qualifica fornitori |
| Non conformità ed emergenze | Gravità, Tipi di emergenza, Checklist degli audit |
| Notifiche dell'azienda | Regole di notifica |
| Documenti, lotti ed etichette | Categorie dei documenti, Formato dei codici lotto, Impaginazione delle etichette |

## 3. Barra in alto e menu del profilo

Barra in alto (desktop): ricerca globale con Ctrl+K · «Emergenza» · ispezione in corso · notifiche ·
utente con avatar, nome e ruolo.

**Divisione tra personale e aziendale.** Oggi «Profilo e sicurezza» sta in fondo ad «Altro» e
contiene: nome ed email, tema, preferenze di notifica, notifiche push, i miei accessi, i miei dati.
In «Altro» ci sono anche «I miei clienti», «Crea un'altra azienda» ed «Esci».

| Nel menu del profilo (personale) | Resta nel menu principale (azienda) |
|---|---|
| Il mio profilo: nome, email | Persone, addetti, organigramma |
| Password e accesso: cambio della password (oggi manca, difetto M-07) e codice via email quando l'azienda lo richiede | Verifica in due passaggi per ruolo (Impostazioni › Azienda) |
| Le mie notifiche: email, riepilogo, push su questo dispositivo | Regole di notifica dell'azienda |
| Aspetto: chiaro, scuro, come il sistema | — |
| I miei accessi e i miei dati | Registro delle attività, Conservazione dei dati |
| I miei clienti (solo consulente) | — |
| Cambia azienda, Crea un'altra azienda | Dati dell'azienda |
| Sincronizzazione di questo dispositivo | — |
| Esci | — |

Su telefono il menu del profilo si apre toccando l'avatar, come pannello dal basso.

## 4. Il telefono

- **Barra in alto:** un solo riquadro con azienda e sede (oggi a 360 px diventano «T.» e «Via R…»),
  che toccato apre la scelta; poi ricerca, emergenza, notifiche, avatar. L'ispezione passa nel Menu.
- **Barra in basso, cinque voci:** Inizio · Registri · Non conformità · Documenti · Menu. Le
  etichette vanno su due righe invece di essere tagliate. Per il Dipendente «Inizio» è la pagina dei
  controlli di oggi.
- **Inizio:** saluto con i numeri del giorno, otto azioni rapide con icona (Scansiona QR, Controlli
  di oggi, Nuova NC, Ricevi merce, Pulizie, Etichette, Carica documento, Calendario; cambiano con
  il ruolo), due indicatori, «Da fare oggi».
- **Menu (oggi «Altro»):** campo di ricerca delle pagine, «Più usate», poi le stesse cinque sezioni
  del desktop, ognuna apribile, con icona per ogni voce; in fondo «Impostazioni». Niente più voci
  personali: sono nell'avatar.

Alternativa per la barra in basso, se preferisci: un pulsante centrale «+» che apre le azioni
rapide da ogni pagina, al posto di «Documenti» (che resterebbe nel Menu). La consiglio meno: toglie
una voce usata da tutti i ruoli.

## 5. Struttura delle pagine

| Tipo di pagina | Su desktop | Su telefono |
|---|---|---|
| Cruscotto | Banner di benvenuto con le azioni rapide; quattro indicatori con icona, numero grande e riga di dettaglio; grafico degli ultimi 30 giorni accanto a «In scadenza» con le date; «Da fare oggi» accanto a «Non conformità da gestire» | Una colonna: banner, azioni rapide, due indicatori, da fare |
| Elenco (registri, non conformità, lotti, persone…) | Tutta la larghezza fino a 1320 px; titolo con l'azione principale a destra; filtri su una riga; tabella con righe cliccabili | Le righe diventano schede, come oggi |
| Dettaglio (non conformità, documento, lotto…) | Due colonne: contenuto a sinistra; a destra stato, responsabile, scadenze, azioni e storico | Una colonna |
| Documenti | Una card per tipo con icona, numero di documenti e avviso di scadenza; cliccando si apre l'elenco di quel tipo. Sotto: strumenti (modelli, moduli da stampare) e ultimi modificati | Card su due colonne |
| Pagine lunghe (piano HACCP, manuale) | Indice delle sezioni a sinistra che resta fermo, contenuto a destra | Indice in alto, richiudibile |
| Impostazioni | Card per argomento | Elenco con icone |

Le spiegazioni lunghe in testa alle pagine si accorciano a una riga, con il resto dietro
«Come funziona».

## 6. Colori e tipografia

Due palette nell'anteprima, stessa struttura:

| | A · Blu notte e petrolio (consigliata) | B · Indaco e viola |
|---|---|---|
| Barra laterale | dal blu notte `#0a1a2a` al petrolio scuro `#0b2c34` | dal blu notte `#0d102e` all'indaco scuro `#1c1a4c` |
| Colore principale (pulsanti, voce attiva, link) | petrolio `#0f766e` | indaco `#4f46e5` |
| Banner | sfumatura blu → petrolio → verde acqua | sfumatura indaco → viola |
| Perché | È il verde petrolio che l'app usa già per marchio, link e icona: resta riconoscibile e non somiglia a TraceLab | È la più vicina a TraceLab; è anche la combinazione più diffusa tra i gestionali |

Comuni alle due:

- **Fondo** grigio freddo molto chiaro `#f3f5f8`, **schede** bianche con bordo leggero e angoli da
  14 px, **barra in alto** bianca.
- **Stati** invariati: verde nei limiti, giallo attenzione, rosso fuori limite, sempre con icona e
  testo.
- **Icone degli indicatori** su riquadro colorato tenue (petrolio, blu, ambra, rosso): il colore
  distingue il tipo di informazione, non lo stato.
- **Carattere:** resta Inter. Titolo di pagina 26 px, titolo di scheda 15 px, testo 14 px, numeri
  degli indicatori 31 px con cifre allineate, titoletti di sezione 11 px in maiuscolo spaziato.
- **Tema scuro:** resta, con gli stessi token.
- Contrasti del testo almeno 4,5:1, verificati dal test esistente `packages/ui/src/tema.test.ts`.

Tecnicamente cambia il blocco dei token in `packages/ui/src/tema.css`: le pagine prendono i colori
da lì, quindi il grosso del cambio di grafica arriva senza toccarle una per una.

## 7. Realizzazione a passi

PR piccole verso master, ognuna verificata a 1440, 1280 e 360 px. Gli ID si registrano in
`docs/backlog/corsia-a.md` dopo l'approvazione.

| Passo | Contenuto | File principali |
|---|---|---|
| 1 | Guscio: barra laterale a sezioni, barra in alto con utente, telefono con barra in alto compatta, barra in basso e pagina «Menu». Pagine caricate per area (difetto A-01) | `componenti/Shell.tsx`, `navigazione.ts`, `router.tsx`, `pagine/PaginaAltro.tsx` |
| 2 | Token di colore e tipografia, tema scuro, documento del design system | `packages/ui/src/tema.css`, `tema.test.ts`, `docs/design/design-system.md` |
| 3 | Cruscotto e pagina iniziale del telefono, con dati demo che riempiono l'indice (M-05) e stato vuoto per l'azienda nuova (M-10) | `pagine/PaginaDashboard.tsx`, `demo/dati/` |
| 4 | Documenti a card per tipo | `pagine/documenti/` |
| 5 | Menu del profilo completo e cambio della password (M-07; la rotta dell'API in una PR a parte) | `pagine/PaginaProfilo.tsx`, `apps/api/src/auth/` |
| 6 | Impostazioni a card | pagina nuova |
| 7 | Elenchi e dettagli a tutta larghezza, un'area per PR (non conformità, persone, piano con indice…) | pagine delle aree |

**Corsia B.** Il menu elenca anche le pagine di Robert (ricette, materie prime, allergeni,
etichette, giacenze, contaminazione): ne cambia solo la posizione, non il contenuto.
`navigazione.ts` e `router.tsx` sono file comuni con i blocchi di corsia: serve l'accordo di Robert
sul raggruppamento delle sue voci prima del passo 1.

## 8. Decisioni che servono da Gabriele

1. **Palette:** A (consigliata) oppure B.
2. **Telefono:** barra in basso a cinque voci come descritta, oppure la variante con il «+» centrale.
3. **Nomi e gruppi del menu:** vanno bene le cinque sezioni e i nomi delle voci? Due punti
   discutibili: «Attrezzature e strumenti» sotto «Verifiche e manutenzioni» invece che nelle
   Impostazioni; «Fornitori» nelle Impostazioni invece che in «Produzione e lotti».
4. **Corsia B:** via libera a posizionare nel menu anche le voci di Robert, d'accordo con lui.

Nota sul metodo: i fatti sul prodotto vengono dai documenti del repository e dal collaudo, non da
un'intervista; approvando la proposta li confermi.
