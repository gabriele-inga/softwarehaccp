# F-103 — Etichette interne delle preparazioni (ricerca del 2026-12-11, corsia B)

## Domanda

1. Che cosa riporta di solito l'etichetta interna di una preparazione (semilavorato o piatto
   conservato in cucina, non venduto preconfezionato)?
2. La durata interna (data di massimo consumo) e la temperatura di conservazione hanno valori
   fissati per legge?

## Fonti consultate (URL, data, articolo/punto)

| # | Fonte | URL | Consultata | Punto |
|---|-------|-----|------------|-------|
| 1 | «Buone pratiche di igiene per le microimprese alimentari», V edizione, maggio 2018 — Istituto Zooprofilattico Sperimentale delle Venezie, progetto con Az. ULSS 2 / Regione del Veneto (manuale pubblicato, fonte secondaria istituzionale) | https://www.izsvenezie.it/documenti/comunicazione/materiale-editoriale/2-manuali/piccole-produzioni-locali/buone-pratiche-igiene-microimprese.pdf | 2026-12-11 | capitoli sulla conservazione dei prodotti preparati |
| 2 | Reg. (CE) n. 178/2002, art. 18 (rintracciabilità), testo consolidato IT | https://publications.europa.eu/resource/celex/02002R0178-20240701.ITA.xhtml | 2026-12-11 | art. 18 |
| 3 | Reg. (CE) n. 852/2004, art. 5 e All. II cap. IX, testo consolidato IT 24.03.2021 | https://publications.europa.eu/resource/celex/02004R0852-20210324.ITA.xhtml | 2026-12-11 | art. 5; All. II cap. IX |
| 4 | Reg. (UE) n. 1169/2011, art. 44 (alimenti non preimballati) e ricerca F-320 sulla comunicazione degli allergeni | `docs/ricerche/F-320-allergeni-comunicazione.md` | 2026-12-11 | art. 44 |

## Cosa dicono (citazioni brevi)

- Fonte 1, sui prodotti preparati e conservati: devono stare in «confezioni chiuse, correttamente
  etichettate con nome del prodotto, data di preparazione, data di massimo consumo e temperatura di
  conservazione. Questi ultimi due dati vengono stabiliti dall'Operatore del Settore
  Alimentare».
- Fonte 1, in un altro punto: «L'etichetta deve riportare nome del prodotto, data di
  preparazione, data di scadenza, temperatura di conservazione».
- Fonte 2, art. 18: l'operatore deve poter individuare da chi ha ricevuto e a chi ha fornito un
  alimento. Il lotto interno della preparazione (F-142) collega l'etichetta ai lotti delle materie
  prime (F-143).
- Fonte 3: il Reg. 852/2004 chiede procedure basate sui principi HACCP (art. 5) e la protezione
  degli alimenti dalla contaminazione (All. II cap. IX). Non stabilisce né il formato né il
  contenuto dell'etichetta interna.
- Fonte 4: per i prodotti non preimballati gli allergeni vanno comunicati al consumatore. Riportarli
  anche sull'etichetta interna è prassi utile per il personale, non un obbligo di quel
  regolamento sull'etichetta interna.

## Cosa NON fissano (resta configurabile)

- **Durata interna** (giorni dalla preparazione): la stabilisce l'operatore (fonte 1). Nessun
  valore precaricato; il campo resta **vuoto** finché l'azienda non lo configura per ricetta.
  Senza durata, l'etichetta ha uno spazio da compilare a mano.
- **Temperatura o modalità di conservazione**: la stabilisce l'operatore (fonte 1). Testo
  libero per ricetta, vuoto di default.
- Formato, dimensioni e numero di copie delle etichette.

## Scelte per il software

- Contenuto dell'etichetta (dalla fonte 1, più il lotto per la fonte 2 e gli allergeni per la
  fonte 4): nome della preparazione, lotto interno, data di preparazione, data di massimo
  consumo, conservazione, allergeni e possibili tracce dalla ricetta (F-303).
- Configurazione per «tipo di preparazione» = per **ricetta** (semilavorato o prodotto): durata
  in giorni e conservazione, entrambe facoltative. Le modifica chi ha `config_registri` in
  scrittura.
- Data di massimo consumo = giorno di preparazione + durata, nel fuso della sede. Al momento della
  stampa la si può correggere, o lasciare vuota da compilare a mano.
- Ogni stampa si registra (registro di sede `etichetta_interna`): preparazione, copie, data e
  conservazione stampate, chi e quando, con l'audit log. Può stampare chi registra le preparazioni
  (`registri` in scrittura), anche il Dipendente. Per questo si stampa dal browser e non con un
  export PDF del worker, che richiede il permesso `export`.
- Nessun testo dice che l'etichetta è «a norma» o «conforme».

## Limiti e punti da far verificare a un professionista prima della pubblicazione

- La fonte 1 è un manuale regionale per le microimprese. I manuali di corretta prassi della
  ristorazione validati dal Ministero (per esempio quello FIPE) non sono stati consultati in
  questa ricerca: il consulente verifichi che i contenuti dell'etichetta interna corrispondano al
  manuale adottato dall'azienda.
- Le durate e le temperature restano a cura dell'azienda. Andrebbero validate con il piano HACCP,
  per esempio con prove di conservabilità.
