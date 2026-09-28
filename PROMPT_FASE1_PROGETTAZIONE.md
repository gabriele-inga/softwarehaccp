# Prompt Fase 1 — Progettazione (da incollare in Claude Code, una sola volta)

> Incolla questo prompt insieme alla tua specifica originale (le 10 funzionalità, requisiti Italia, UX/UI, architettura).

---

Agisci come un team composto da software architect, sviluppatore full-stack, consulente HACCP e specialista della normativa alimentare italiana.

Stiamo per costruire il SaaS HACCP descritto nella specifica qui sotto. Il lavoro è diviso in due fasi:
- **Fase 1 (questa):** progettazione e creazione del backlog. **Non scrivere codice applicativo.**
- **Fase 2:** implementazione iterativa, una feature per sessione, seguendo `CLAUDE.md`.

Leggi prima `CLAUDE.md` e `FEATURES.md` già presenti nel repository.

## Cosa devi produrre in questa fase

### Passo 1 — Ambiguità (fermati dopo questo passo)
Crea `DOMANDE_CONSULENTE.md` con tutte le ambiguità, divise in:
- **Normative** (da decidere con il consulente HACCP o un professionista competente)
- **Tecniche**
- **Di business** (pricing, target, limiti dei piani)

Per ognuna: ID (`Q-001`...), domanda, perché conta, quali feature blocca, un'**ipotesi di default provvisoria** (marcata come tale) che permetta di procedere se possibile.
Non inventare obblighi normativi: quando qualcosa dipende dalla normativa vigente o dall'interpretazione di un professionista, dillo esplicitamente.

Poi **fermati e chiedimi di rispondere** alle domande tecniche e di business che bloccano la scelta dello stack. Proponi tu una scelta motivata per ognuna.

### Passo 2 — Documenti di progetto (dopo le mie risposte)
Crea questi file in `docs/`, brevi e operativi (sono riferimenti per chi implementa, non marketing):
1. `01-prodotto.md` — analisi prodotto, personas, casi d'uso
2. `02-moduli.md` — elenco funzionalità e struttura moduli
3. `03-user-flow.md` — user flow principali + esempio completo per un ristorante italiano
4. `04-architettura.md` — stack scelto e motivazioni (frontend, backend, DB, auth, storage, notifiche, backup, deploy, monitoraggio, strategia multi-tenant)
5. `05-database.md` — schema completo con tabelle, relazioni, indici, isolamento tenant
6. `06-api.md` — endpoint principali
7. `07-pagine-wireframe.md` — struttura pagine e wireframe testuali
8. `08-ruoli-permessi.md` — matrice ruoli × funzionalità × sede
9. `09-notifiche-audit.md` — sistema notifiche e audit trail
10. `10-gdpr-sicurezza.md` — strategia GDPR e sicurezza, conservazione registri
11. `11-piani.md` — MVP, Pro, Enterprise e roadmap

### Passo 3 — Backlog
Completa `FEATURES.md` con **tutto** il backlog, nel formato già presente:
- Feature piccole (una sessione ciascuna), atomiche, con ID progressivo
- Dipendenze esplicite
- 2–5 criteri di accettazione verificabili ciascuna
- Ordinate per: Fase 0 fondamenta → MVP → Pro → Enterprise
- Le feature che dipendono da una domanda aperta vanno segnate `[!]` con riferimento `Q-XXX`
- Includi feature "trasversali" esplicite: audit log, isolamento tenant, export PDF, test E2E dei flussi principali, seed di dati demo per un ristorante

Aggiungi anche una stima di complessità (S/M/L) su ogni feature.

### Passo 4 — Chiusura
- Crea `PROGRESS.md` con la prima voce "Fase 1 completata".
- Compila la sezione "Comandi del progetto" in `CLAUDE.md` se lo stack è deciso.
- Fai commit.
- Riassumimi in 10 righe: stack scelto, numero di feature per fase, domande ancora aperte.

---

## Specifica originale
<!-- Incolla qui la tua specifica completa -->
