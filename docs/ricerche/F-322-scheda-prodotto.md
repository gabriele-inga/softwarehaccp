# F-322 — Scheda prodotto per il manuale e il piano (ricerca del 2026-12-11, corsia B)

## Domanda

1. Che cosa deve contenere la descrizione del prodotto finito nel piano HACCP (principi HACCP,
   fasi preliminari)? E l'uso previsto?
2. La durata (shelf life) ha valori fissati per legge?

## Fonti consultate (URL, data, articolo/punto)

| # | Fonte | URL | Consultata | Punto |
|---|-------|-----|------------|-------|
| 1 | Comunicazione della Commissione relativa all'attuazione dei sistemi di gestione per la sicurezza alimentare (2022/C 355/01), GU UE C 355 del 16.9.2022 — **letta nella versione spagnola della GU** (copia ufficiale su BOE); la versione italiana su EUR-Lex non era raggiungibile dal servizio di consultazione | https://www.boe.es/doue/2022/355/Z00001-00058.pdf | 2026-12-11 | Allegato II, punti 4.2 e 4.3 |
| 2 | Reg. (CE) n. 852/2004, art. 5 (procedure basate sui principi HACCP), testo consolidato IT 24.03.2021 | https://publications.europa.eu/resource/celex/02004R0852-20210324.ITA.xhtml | 2026-12-11 | art. 5 |
| 3 | Ricerche F-303 (allergeni) e F-304 (etichetta: durata, conservazione, istruzioni d'uso) | `docs/ricerche/F-303-allergeni-matrice.md`, `F-304-etichetta-ue.md` | 2026-12-10 | — |

## Cosa dicono (citazioni brevi, tradotte dalla versione spagnola della fonte 1)

- Fonte 1, All. II punto 4.2 «Descrizione del prodotto finale»: va redatta una descrizione
  completa con le informazioni pertinenti per la sicurezza: origine degli ingredienti e delle
  materie prime; composizione (materie prime, ingredienti, additivi, possibili allergeni);
  struttura e caratteristiche chimico-fisiche (solido, liquido, gel, emulsione, umidità, pH,
  attività dell'acqua); trasformazione (riscaldamento, congelamento, essiccazione, salagione,
  affumicatura e in che misura); confezionamento (ermetico, sottovuoto, atmosfera modificata) ed
  etichettatura; condizioni di conservazione e di distribuzione; durata richiesta (data di
  scadenza o termine minimo di conservazione); istruzioni per l'uso; eventuali criteri
  microbiologici o chimici applicabili.
- Fonte 1, punto 4.2, esempio di flessibilità: senza trasformazione la descrizione «può limitarsi
  alle informazioni disponibili sull'etichetta» o ad altre fonti affidabili.
- Fonte 1, All. II punto 4.3 «Determinazione dell'uso previsto»: definire l'uso ragionevolmente
  prevedibile da parte del consumatore e i gruppi di consumatori destinatari, considerando se del
  caso gruppi particolari (ristorazione collettiva, viaggiatori) e gruppi vulnerabili.
- Fonte 2, art. 5: gli operatori predispongono, attuano e mantengono procedure permanenti basate
  sui principi HACCP.

## Cosa NON fissano (resta configurabile)

- **Durata, temperature di conservazione, pH, aw, criteri microbiologici**: nessun valore
  predefinito; dipendono dal prodotto e li stabilisce l'operatore (la durata è già un campo
  configurato in azienda nell'etichetta di F-304).
- **Forma** della scheda: libera, purché completa.

## Scelte per il software (valori di esempio, campi, testi)

- Scheda per ricetta di tipo prodotto con i campi della fonte 1 punto 4.2 e 4.3 in testo libero:
  origine delle materie prime, caratteristiche chimico-fisiche, trasformazione, confezionamento,
  conservazione e distribuzione, criteri microbiologici o chimici, uso previsto, gruppi di
  consumatori (compresi i vulnerabili). Tutti vuoti finché l'operatore non li compila.
- **Composizione e allergeni** calcolati dalle ricette (F-300, F-303), non riscritti a mano.
- **Durata, conservazione e istruzioni per l'uso** presi dall'etichetta del prodotto (F-304)
  quando compilata, per non avere due valori diversi.
- PDF della scheda di un prodotto o di tutti i prodotti attivi (da allegare al manuale e al
  piano). Nessuna dicitura di conformità.

## Limiti e punti da far verificare a un professionista prima della pubblicazione

- Citazioni tradotte dalla versione spagnola della GU: confrontarle con la versione italiana su
  EUR-Lex.
- L'inserimento automatico nel manuale (F-210) e nel piano dipende dalla corsia A (F-324).
