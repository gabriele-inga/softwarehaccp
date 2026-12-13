# F-104 — Pacchetti di partenza per tipologia di attività (ricerca del 2026-12-12, corsia A)

## Domanda
Esistono fonti ufficiali che indicano quali **programmi di prerequisiti (PRP), procedure e registrazioni** tipiche proporre a un ristorante, bar, gastronomia, laboratorio, negozio o produzione, così da preparare in fase di avvio un "pacchetto" di partenza? (Era Q-205: "template per tipologia validati dal consulente partner".)

## Fonti consultate (URL, data, articolo/punto)
Tutte consultate il **2026-12-12** tramite ricerca sui domini ufficiali (EUR-Lex, EFSA, Ministero della Salute).

| Fonte | Indirizzo | Punto usato |
|---|---|---|
| Comunicazione della Commissione 2022/C 355/01 sui sistemi di gestione per la sicurezza alimentare (prassi igieniche e procedure HACCP, flessibilità) | https://eur-lex.europa.eu/legal-content/IT/ALL/?uri=CELEX:52022XC0916(01) | Allegato I (elenco dei PRP), Allegato III (flessibilità per le piccole imprese) |
| Reg. (CE) n. 852/2004, art. 5 e artt. 7–9 (manuali di corretta prassi) | https://eur-lex.europa.eu/legal-content/IT/ALL/?uri=CELEX:32004R0852 | Obbligo delle procedure basate sui principi HACCP; manuali nazionali di corretta prassi come strumento volontario |
| EFSA, "Hazard analysis approaches for certain small retail establishments in view of the application of their food safety management systems", EFSA Journal 2017;15(3):4697 | https://www.efsa.europa.eu/en/efsajournal/pub/4697 | "Approccio semplificato" per macelleria, panetteria, pescheria, ortofrutta/drogheria, gelateria |
| EFSA, "Hazard analysis approaches for certain small retail establishments and food donations: second scientific opinion", EFSA Journal 2018;16(11):5432 | https://www.efsa.europa.eu/en/efsajournal/pub/5432 | Stesso approccio esteso a centri di distribuzione, supermercati, ristoranti (pub e altra ristorazione inclusi) e donazioni |
| Ministero della Salute, "Validazione manuali di corretta prassi operativa" | https://www.salute.gov.it/new/it/servizi-online/sal-ia-vmghp/validazione-manuali-di-corretta-prassi-operativa/ | Procedura con cui le associazioni di settore fanno validare i propri manuali |

## Cosa dicono (citazioni brevi, parafrasi)
- **Comunicazione 2022/C 355/01, Allegato I:** elenca i PRP che ogni operatore deve avere in proporzione all'attività: infrastrutture, pulizia e disinfezione, lotta agli infestanti, manutenzione tecnica e taratura, contaminazione fisica e chimica dall'ambiente, allergeni, gestione dei rifiuti, controllo dell'acqua e dell'aria, personale (igiene, salute), materie prime (selezione dei fornitori, specifiche), controllo delle temperature dell'ambiente di stoccaggio, metodologia di lavoro, oltre alla rintracciabilità e alla formazione.
- **Comunicazione 2022/C 355/01, Allegato III:** per le piccole imprese le procedure HACCP possono essere semplificate; le registrazioni sono proporzionate alla natura e alle dimensioni dell'impresa; per le temperature conta che siano rispettate più che annotate in modo sistematico, e le registrazioni possono limitarsi alle anomalie e alle azioni correttive.
- **EFSA 2017 e 2018:** per i piccoli esercizi al dettaglio considerati (macelleria, panetteria, pescheria, ortofrutta, gelateria, poi supermercati, ristoranti e pub) l'EFSA propone un **approccio semplificato**: si parte dal diagramma di flusso del singolo esercizio, si individuano le fasi e le attività che aumentano il pericolo, e una tabella unica associa a ogni fase i PRP che lo tengono sotto controllo. Il parere del 2018 aggiunge PRP su controllo della shelf-life e gestione dei resi. L'EFSA precisa che ogni esercizio deve individuare **le proprie** fasi e attività e adattare il sistema a tutti i pericoli che vi si presentano.
- **Reg. 852/2004 e Ministero della Salute:** i manuali di corretta prassi operativa sono elaborati dai settori e validati dal Ministero; il loro uso è **volontario** (art. 7–9).

## Cosa NON fissano (resta configurabile)
- **Nessuna fonte fissa un pacchetto per tipologia**: né quali registri tenere, né quali procedure scrivere per "bar" o "ristorante". L'elenco dei PRP è uno solo, da applicare in proporzione all'attività; i pareri EFSA lavorano per fasi di processo (ricevimento, stoccaggio, preparazione, cottura, raffreddamento, esposizione/somministrazione), non per etichetta commerciale.
- Le tipologie dell'app (`TIPOLOGIE_ATTIVITA` di F-231) non sono categorie giuridiche: un "bar" che cucina ha le fasi di un ristorante.
- Limiti, frequenze, temperature e tempi non sono oggetto di questa ricerca e **non** entrano nei pacchetti: restano ai punti di controllo, a cura del consulente del cliente.
- Non è stato trovato un elenco di manuali di corretta prassi validati, consultabile online, per ognuna delle sei tipologie: il pacchetto non può dichiararsi "conforme a un manuale".

## Scelte per il software (valori di esempio, campi, testi)
- Un pacchetto è una **proposta strutturale** costruita per **fasi di attività**, come nei pareri EFSA: le procedure del catalogo F-231 proposte alla tipologia (filtro `tipologie`, che già segue le fasi: preparazione, cottura, somministrazione) e i template di registro che quelle procedure usano per il monitoraggio, più i registri dei PRP senza procedura dedicata (igiene del personale, rifiuti) e l'olio di frittura dove si frigge di solito.
- La copertura dei PRP dell'Allegato I è verificata da un test: ogni PRP ha almeno una procedura del catalogo che lo tratta.
- Dati in `packages/shared/src/dati-normativi/pacchetti-tipologia.ts`, marcati `// ESEMPIO – fonte: docs/ricerche/F-104-template-tipologia.md`; nessun numero.
- In avvio (passo 4) si sceglie la tipologia: il pacchetto **preseleziona** registri e procedure, che restano tutti modificabili (si tolgono e si aggiungono); le procedure nascono **in bozza** come copia del modello, da completare e approvare con firma (F-058). Senza tipologia scelta non si preseleziona nulla, come prima.
- Testo in pagina: proposta di partenza basata sulle fasi tipiche, da adattare con il consulente; nessuna dicitura di conformità o di validazione.

## Limiti
- La validazione "del consulente partner" chiesta dal criterio originale non è disponibile: il pacchetto è dichiarato proposta di partenza e la scelta finale resta al consulente del cliente.
- La corrispondenza tipologia → fasi è una semplificazione: chi ha fasi diverse (es. un negozio che prepara) toglie o aggiunge voci.
- Ricerca fatta tramite i domini ufficiali; i testi integrali dei pareri EFSA non sono stati letti tabella per tabella (riferimento: abstract e conclusioni).
