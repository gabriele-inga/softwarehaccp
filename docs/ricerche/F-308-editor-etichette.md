# F-308 — Editor visuale delle etichette (ricerca del 2026-12-11, corsia B)

## Domanda

Che cosa può cambiare l'azienda nell'impaginazione dell'etichetta UE di prodotto (F-304, formati
di F-305) senza togliere o rendere meno leggibili le indicazioni obbligatorie?

## Fonti consultate (URL, data, articolo/punto)

| # | Fonte | URL | Consultata | Punto |
|---|-------|-----|------------|-------|
| 1 | Reg. (UE) n. 1169/2011, testo consolidato IT 01.01.2018 (già letto per F-304 e F-305) | https://eur-lex.europa.eu/legal-content/IT/TXT/HTML/?uri=CELEX:02011R1169-20180101 | 2026-12-10 | art. 9 par. 1, art. 13 par. 1–3 e 5, art. 34 par. 1 |
| 2 | Ricerche F-304 e F-305 (leggibilità, campo visivo, formati) | `docs/ricerche/F-304-etichetta-ue.md`, `docs/ricerche/F-305-formati-etichetta.md` | 2026-12-10 | — |

## Cosa dicono (citazioni brevi)

- Art. 13 par. 1: le informazioni obbligatorie sono apposte in un punto evidente, facilmente
  visibili e chiaramente leggibili, e non sono «in alcun modo nascoste, oscurate, limitate o
  separate da altre indicazioni scritte o grafiche».
- Art. 13 par. 2–3: altezza della x di almeno 1,2 mm, o 0,9 mm sotto gli 80 cm² (fonte 2: i corpi
  dei formati in `pdf-templates/src/etichetta.ts` sono scelti per stare sopra queste altezze).
- Art. 13 par. 5: denominazione, quantità netta (e titolo alcolometrico) nello stesso campo
  visivo.
- Art. 34 par. 1: le indicazioni della dichiarazione nutrizionale figurano nello stesso campo
  visivo.
- Il regolamento non fissa l'ordine delle indicazioni sull'etichetta.

## Cosa NON fissano (resta configurabile)

- L'ordine dei blocchi dell'etichetta.
- Un corpo del carattere più grande del minimo leggibile.

## Scelte per il software

- L'azienda può **solo**:
  - riordinare i blocchi (denominazione, ingredienti, «contiene», tracce, dichiarazione
    nutrizionale, quantità netta, prezzo, data, conservazione, istruzioni, lotto, origine,
    operatore, codice);
  - **ingrandire** il carattere (dal 100% al 200% del corpo del formato).
- Nessun blocco si può nascondere o rimpicciolire sotto il corpo del formato (art. 13 par. 1–3).
  Un ordine salvato incompleto viene completato con i blocchi mancanti nell'ordine standard.
- La dichiarazione nutrizionale resta un'unica tabella (art. 34 par. 1).
- Denominazione e quantità netta restano sulla stessa etichetta. Il formato `retro` le omette e
  conserva l'avviso di F-305 (art. 13 par. 5).
- Il layout vale per tutte le etichette di prodotto dell'azienda, in anteprima e nel PDF. Lo
  modifica chi ha `config_registri` in scrittura, con audit.
- Editor proprio, senza nuove dipendenze npm: elenco dei blocchi con «Su» e «Giù» (usabile al
  tocco e da tastiera) e anteprima dal vivo. Il posizionamento libero con trascinamento, che
  richiederebbe una libreria come `react-konva` (piano, §2), non è stato fatto.

## Limiti e punti da far verificare a un professionista prima della pubblicazione

- Il «campo visivo» dipende dalla confezione reale: con etichette su più facce l'operatore deve
  verificare la posizione di denominazione e quantità netta.
- Corpi più grandi possono far uscire il testo dalla misura minima del formato: l'etichetta si
  allunga in altezza e va verificata sulla stampa.
