# 11 — Piani (MVP, Pro, Enterprise), roadmap, complessità

> I limiti commerciali e i prezzi sono **esempi** in attesa di Q-202/Q-203. Tecnicamente ogni piano è un insieme di *feature flag* per tenant (F-013).
>
> Implementazione (F-013): unico file `packages/shared/src/piani.ts` (`CONFIG_PIANI`, marcato ESEMPIO – Q-203) con funzioni e limiti per piano; `tenant.piano` + eccezioni in `tenant.feature_flags`; lato server `richiediFunzione(ctx, funzione)` (403 `FUNZIONE_NON_INCLUSA`), lato client `useFunzione(tenantId, funzione)`. Le funzioni del nucleo MVP non sono flag.

## MVP (Base) — indispensabile per usarlo davvero in un ristorante
- Anagrafica azienda, sedi, locali, addetti, fornitori semplici, attrezzature.
- Utenti e ruoli (5 ruoli), permessi per sede × funzionalità, inviti, consulente multi-azienda, auditor a scadenza, tablet condiviso con PIN, verifica in due passaggi con codice via email.
- Motore registri configurabile + template strutturali: temperature, ricevimento merci, pulizie, infestanti, scadenze, oli, cottura/raffreddamento, acqua, personalizzati.
- Pianificazione dei controlli, schermata "Oggi", compilazione rapida, QR, foto, firma elettronica semplice, offline base.
- Non conformità automatiche e manuali con workflow completo.
- Documenti con versioni, scadenze, approvazione; formazione con scadenze; manutenzioni programmate.
- Piano HACCP digitale: sezioni, fasi, analisi pericoli (matrice configurabile), CCP/CP, revisioni con approvazione, riferimenti normativi (catalogo del tenant).
- Notifiche in-app + email + digest.
- Dashboard con indice di completamento e andamento storico; vista multi-sede.
- Export PDF (registri, piano, NC), pacchetto ispezione, export completo dei dati.
- Audit log con catena hash, sicurezza di base, deploy self-hosted con backup testati.
- Limiti ESEMPIO: 1 sede, 5 GB.

## Pro
- Web Push; offline completo; editor grafico dei diagrammi di flusso; calendario attività; audit interni con checklist; report avanzati e confronto tra sedi; antivirus sugli upload.
- Bloccate da domande: qualifica fornitori (Q-012), allergeni ed etichette interne (Q-014), template validati per tipologia (Q-205), catalogo normativo precaricato (Q-001), retention configurabile (Q-005), cultura della sicurezza alimentare (Q-023), billing (Q-202/203), lingue aggiuntive (Q-109).
- Limiti ESEMPIO: fino a 5 sedi, 25 GB.

## Enterprise
- Studio di consulenza come organizzazione (white-label, logo sugli export, vista aggregata), SSO SAML/OIDC, API pubblica, accesso di supporto con consenso, DB dedicato.
- Bloccate da domande: sensori IoT (Q-107), firma avanzata/qualificata (Q-016), SMS/WhatsApp (Q-108), alta disponibilità e SLA (Q-206).

## Traguardo intermedio: demo locale
Prima di proseguire in ordine con MVP-1…MVP-7 si costruisce una **demo usabile su `localhost` senza Docker** (percorso prioritario in testa a `FEATURES.md`): comando unico `pnpm demo`, email stampate nel terminale, file su disco, dati demo con utenti di prova; poi azienda e sedi, punti di controllo configurati dal consulente, schermata "Oggi", compilazione rapida, storico e non conformità. Le feature del percorso sono le stesse del backlog, solo anticipate; le poche nuove (F-133…F-137) servono all'esecuzione locale e alle pagine di configurazione.

## Roadmap (ordine = `FEATURES.md`)
| Fase | Feature | Obiettivo verificabile |
|---|---|---|
| 0 Fondamenta | F-001 … F-016 | Monorepo, DB con RLS, auth, permessi, audit, shell PWA, job, email, storage, CI |
| MVP-1 Accessi e anagrafica | F-017 … F-025 | Un'azienda con sedi e utenti; consulente multi-cliente; tablet con PIN |
| MVP-2 Registri | F-026 … F-049 | Il dipendente compila i controlli da QR in < 10 s, anche offline |
| MVP-3 NC, documenti, formazione | F-050 … F-059 | Fuori limite → NC → chiusura con firma; documenti con scadenze |
| MVP-4 Piano HACCP | F-060 … F-065 | Piano con revisioni approvate |
| MVP-5 Notifiche e dashboard | F-066 … F-075 | Alert e dashboard operative |
| MVP-6 Export, audit, GDPR | F-076 … F-084 | Pacchetto ispezione, export completo, audit consultabile |
| MVP-7 Qualità e rilascio | F-085 … F-093 | Test trasversali, seed demo, E2E, deploy self-hosted con backup |
| Pro | F-094 … F-109 | |
| Enterprise | F-110 … F-118 | |

## Stima complessità per modulo
Legenda: S ≈ ≤ 2 h, M ≈ mezza giornata, L ≈ una giornata (una sessione del loop). Conteggi allineati a `FEATURES.md`.

| Modulo | Feature | Complessità complessiva |
|---|---|---|
| Fondamenta (core, auth, audit, PWA, job, storage) | F-001…F-016 | **Alta** (da cui dipende tutto) |
| Accessi e anagrafica | F-017…F-025 | Media |
| Registri (motore, pianificazione, compilazione, template, offline) | F-026…F-049 | **Alta** (cuore del prodotto) |
| Non conformità | F-050…F-054 | Media |
| Documenti e formazione | F-055…F-059 | Bassa |
| Piano HACCP | F-060…F-065 | Media-alta |
| Notifiche | F-066…F-071 | Media |
| Dashboard | F-072…F-075 | Media |
| Export PDF | F-076…F-080 | Media |
| Audit/GDPR/sicurezza | F-081…F-084 | Media |
| Qualità, seed, deploy | F-085…F-093 | Media |
| Pro | F-094…F-109 | — |
| Enterprise | F-110…F-118 | — |

Il dettaglio S/M/L è su ogni feature in `FEATURES.md`.
