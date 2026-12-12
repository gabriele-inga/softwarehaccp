# F-153 — Piano HACCP guidato da questionario (ricerca del 2026-12-12, corsia A)

## Domanda
Quali parti del piano di autocontrollo si possono **preparare** in automatico dalle risposte a un questionario sull'attività (tipo di attività, fasi di lavoro, attrezzature, prodotti), senza che il software scriva testi normativi o scelte che spettano al consulente? (Era Q-205, insieme a F-104.)

## Fonti consultate (URL, data, articolo/punto)
Consultate il **2026-12-12** tramite ricerca sui domini ufficiali; si appoggia anche alla ricerca di F-104 (`docs/ricerche/F-104-template-tipologia.md`).

| Fonte | Indirizzo | Punto usato |
|---|---|---|
| Comunicazione della Commissione 2022/C 355/01 | https://eur-lex.europa.eu/legal-content/IT/TXT/HTML/?uri=CELEX:52022XC0916(01) | Allegato III: attività preliminari (gruppo HACCP, descrizione del prodotto, uso previsto, diagramma di flusso, conferma sul posto) e sette principi; i PRP vanno messi in atto prima delle procedure HACCP |
| EFSA, EFSA Journal 2017;15(3):4697 e 2018;16(11):5432 | https://www.efsa.europa.eu/en/efsajournal/pub/4697 · https://www.efsa.europa.eu/en/efsajournal/pub/5432 | L'"approccio semplificato" parte dal diagramma di flusso del singolo esercizio: fasi tipiche ricevimento, stoccaggio, preparazione, cottura, raffreddamento, esposizione/vendita, somministrazione |
| Reg. (CE) n. 852/2004, art. 5 | https://eur-lex.europa.eu/legal-content/IT/ALL/?uri=CELEX:32004R0852 | Le procedure basate sui principi HACCP sono a carico dell'operatore |

## Cosa dicono (citazioni brevi, parafrasi)
- Comunicazione 2022/C 355/01: le attività preliminari non sono imposte espressamente dalla legislazione UE, ma sono considerate essenziali; con i sette principi formano un percorso in dodici passi. Prima delle procedure HACCP devono essere in atto le prassi igieniche e gli altri PRP. In verifica si controlla che esista una descrizione per ogni prodotto e che l'uso previsto sia indicato, e il diagramma di flusso si confronta sul posto, dal ricevimento alla spedizione.
- EFSA: ogni esercizio individua le **proprie** fasi e attività; l'elenco delle fasi è un punto di partenza, non uno schema obbligatorio.

## Cosa NON fissano (resta configurabile)
- Nessuna fonte fornisce testi del piano per tipologia: la descrizione dell'attività e dei prodotti, il gruppo di lavoro, l'analisi dei pericoli, i punti critici, i limiti e le verifiche sono **scelte dell'operatore e del consulente**.
- L'elenco delle fasi non è chiuso: ogni attività aggiunge, toglie e rinomina le sue.

## Scelte per il software (valori di esempio, campi, testi)
- Questionario con: tipo di attività (`TIPOLOGIE_ATTIVITA`), fasi di lavoro scelte da un elenco di partenza per fasi EFSA (preselezionate per tipologia, modificabili), attrezzature presenti, descrizione libera dei prodotti. Dati in `packages/shared/src/questionario-piano.ts`, marcati `// ESEMPIO – fonte: docs/ricerche/F-153-piano-questionario.md`.
- La bozza riporta **solo** ciò che l'utente ha risposto e la struttura già decisa in F-104: fasi del diagramma (in fila, modificabili), elenco di attrezzature e prodotti nella descrizione dell'attività, PRP con la procedura di riferimento del pacchetto, registri del pacchetto. Ogni sezione compilata dice che è una bozza da rivedere con il consulente.
- **Non** si generano: analisi dei pericoli, punti critici, limiti, frequenze, gruppo di lavoro, verifica. Nessun numero nei testi generati (verificato da un test).
- Si applica solo a una versione in bozza senza fasi, e compila solo le sezioni vuote: non sovrascrive il lavoro già fatto. La versione resta da approvare con il flusso di F-064.

## Limiti
- Il criterio originale parlava di "template scritti e validati dal consulente partner": non disponibili. Il questionario quindi non produce testi propri, solo l'ordinamento delle risposte e le istruzioni su cosa completare.
- Testo della Comunicazione letto tramite ricerca sui domini ufficiali, non riga per riga.
