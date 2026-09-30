# Prompt Fase 2 — Iterazione (da usare a ogni giro del loop)

Versione breve, da incollare in una sessione nuova (o da usare con `loop.sh`):

---

Segui il protocollo di iterazione in `CLAUDE.md`.
Leggi `FEATURES.md` e `PROGRESS.md` e implementa, una alla volta, fino a 5 feature disponibili (prima quelle del "Percorso prioritario" in testa a `FEATURES.md`): per ciascuna verifica la Definition of Done, aggiorna i file di stato e fai commit prima di passare alla successiva. Poi fermati.
Se tutte le feature rimaste sono `[x]` o `[!]`, scrivi in `PROGRESS.md` il riepilogo finale e l'elenco delle domande che bloccano il resto, poi rispondi solo con la parola `BACKLOG_COMPLETATO`.

---

## Consigli d'uso
- Apri una **sessione nuova** (o `/clear`) per ogni feature: il contesto resta pulito e lo stato vive nei file, non nella memoria della chat.
- Ogni 5–10 feature fai un giro di revisione con questo prompt:
  > Rileggi `FEATURES.md`, `PROGRESS.md` e il codice. Cerca regressioni, debito tecnico, violazioni di isolamento tenant o permessi, valori HACCP scritti nel codice invece che configurabili. Aggiungi le correzioni come nuove feature `F-XXX` in cima al backlog. Non implementare nulla.
- Quando rispondi a una domanda in `DOMANDE_CONSULENTE.md`, scrivi la risposta nel file e chiedi a Claude di sbloccare le feature `[!]` collegate.
