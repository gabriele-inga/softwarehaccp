# Backlog Percorso 6 — Corsia B (Robert)

Ricette e prodotti · materie prime estese (nutrienti, allergeni, costi) · motore nutrizionale · allergeni · etichette (UE, formati, barcode, QR, stampa) · feature sbloccate con ricerca (§8 ter).

Regole: `CLAUDE.md` → "Lavoro in parallelo di due persone". Questo file lo modifica **solo la corsia B**. Specifiche e contesto: `docs/PIANO-2-SETTIMANE.md` (§8, §8 bis, §8 ter).
Legenda: `[ ]` da fare · `[~]` in corso · `[x]` completata (data, PR) · `[!]` attende una feature dell'altra corsia non ancora su `main`.
Taglie: S ≤ 2 h · M ≈ mezza giornata · L ≈ una giornata. Priorità: M = MUST, S = SHOULD, C = COULD.
Claude espande i criteri in plan mode nel formato di `FEATURES.md` (dipende da, criteri, test, file) prima di implementare.

**Contratti entro fine giorno 2 (§6.5):** schema e RLS di `ricetta`, `ricetta_ingrediente`, estensione `materia_prima`, `cliente`, `spedizione`, `spedizione_riga`, tipi in `packages/shared`, stub delle rotte.

## 1. TraceLab (§8)

| Stato | ID | Feature | Taglia | Pri. | Dipende da | Criteri essenziali |
|---|---|---|---|---|---|---|
| [x] | F-300 | Ricette/prodotti: ingredienti, quantità, resa dopo cottura, porzione, semilavorati annidati | L | M | F-139, F-142 | **Contratto pubblicato entro il giorno 2**; ciclo di annidamento vietato (test); tenant/sede, audit — **2026-12-10**, branch `feat/F-300-ricette` (PR da aprire). File: `packages/db/src/ricette.ts`, `packages/shared/src/ricette.ts`, `apps/api/src/ricette/`, `apps/web/src/pagine/ricette/`, migrazioni 0112–0113, `demo/dati/ricette.ts` |
| [x] | F-301 | Materie prime estese: nutrienti per 100 g, allergeni, tracce, costo d'acquisto | M | M | F-139 | Campi con unità e fonte; allergeni da elenco di dati; dati mancanti segnalati — **2026-12-10**, branch `feat/f-300-ricette-u7tths` (impilato su F-300). File: `docs/ricerche/F-301-allergeni-nutrienti.md`, `packages/shared/src/dati-normativi/`, `packages/shared/src/materie-prime.ts`, `packages/db/src/materie-prime.ts`, `apps/api/src/materie-prime/`, `apps/web/src/pagine/materie-prime/`, migrazioni 0114–0115, `demo/dati/materie-prime.ts` |
| [x] | F-302 | Motore di calcolo nutrizionale (100 g, porzione, resa) | L | M | F-300, F-301 | Funzione pura in `packages/shared`; `decimal.js`; test a esempi + `fast-check`; **regole di arrotondamento in file di dati con fonte** (ricerca documentata, §8 ter) — **2026-12-10**, branch `feat/f-300-ricette-u7tths` (dipendenze in commit `chore(deps)` separato). File: `docs/ricerche/F-302-calcolo-nutrizionale.md`, `packages/shared/src/nutrizione.ts`, `packages/shared/src/dati-normativi/{coefficienti-energia,arrotondamenti-nutrienti}.ts`, `GET /ricette/:id/nutrizione`, `apps/web/src/pagine/ricette/Nutrizione.tsx` |
| [x] | F-303 | Allergeni: elenco, evidenza nell'elenco ingredienti, tracce, matrice banco/ristorazione | M | M | F-300, F-301 | Elenco dei 14 (All. II Reg. 1169/2011) come dato con fonte; semilavorati propagano gli allergeni; export PDF matrice. Sblocca F-102 (§3) — **2026-12-10**, branch `feat/f-300-ricette-u7tths`. File: `docs/ricerche/F-303-allergeni-matrice.md`, `packages/shared/src/allergeni.ts`, `apps/api/src/allergeni/`, `apps/worker/src/export-allergeni.ts`, `packages/pdf-templates/src/allergeni.ts`, `apps/web/src/pagine/allergeni/`, `apps/web/src/pagine/ricette/Allergeni.tsx` |
| [x] | F-304 | Etichetta UE di prodotto: modello dati e PDF (formato completo) | L | M | F-302, F-303 | Ingredienti in ordine ponderale (regole come dato con fonte); lotto, scadenza, peso; PDF dal worker; "calcolo automatico, da verificare" — **2026-12-10**, branch `feat/f-300-ricette-u7tths`. File: `docs/ricerche/F-304-etichetta-ue.md`, `packages/shared/src/etichetta.ts`, `packages/shared/src/dati-normativi/parole-allergeni.ts`, `packages/db/src/etichette.ts` (tabella `etichetta_prodotto`, 0116–0117), `apps/api/src/etichette/`, `apps/worker/src/export-etichetta.ts`, `packages/pdf-templates/src/etichetta.ts`, `apps/web/src/pagine/etichette/` |
| [x] | F-305 | Formati aggiuntivi: retro, sfuso, confezioni piccole, peso variabile | M | S | F-304 | Almeno 3 formati; ogni formato = modello HTML in `pdf-templates` — **2026-12-10**, branch `feat/f-300-ricette-u7tths`. Sei formati (completo, retro, piccola < 80 cm², minima < 10 cm², cartello sfuso, peso variabile con prezzo). File: `docs/ricerche/F-305-formati-etichetta.md`, `packages/shared/src/etichetta.ts` (`perFormato`), `packages/pdf-templates/src/etichetta.ts` (`FORMATI`), `apps/web/src/pagine/etichette/` |
| [x] | F-306 | Barcode EAN-13 / GS1-128 e GS1 Digital Link | M | S | F-304 | `bwip-js`; validazione cifra di controllo; test sui codici — 2026-12-10: `packages/shared/src/gs1.ts`, `etichetta.ts`, `pdf-templates/src/etichetta.ts`, `PaginaEtichetta.tsx`, migrazione 0118 |
| [!] | F-307 | Stampa: A4 multi-etichetta e rotolo | M | S | F-304, F-145 | Estende F-145; ristampa con traccia in audit — attende F-145 (corsia A) |
| [x] | F-309 | e-label: pagina pubblica del prodotto via QR | M | S | F-304 | URL con token opaco, sola lettura, nessun dato interno; revocabile — 2026-12-11: `apps/api/src/etichette/rotte.ts`, `packages/db/src/etichette.ts`, `PaginaEtichettaPubblica.tsx`, migrazioni 0119–0120 |
| [x] | F-312 | Import/export CSV di materie prime e ricette | S | S | F-300, F-301 | Anteprima e errori per riga; mai sovrascrive senza conferma — 2026-12-11: `packages/shared/src/csv-ricette.ts`, `apps/api/src/ricette/csv.ts`, `apps/web/src/pagine/ricette/ImportaCsv.tsx` |
| [x] | F-314 | **Hardening di sicurezza dei moduli di B** (etichette, PDF, import, e-label pubblica) (§12 bis) | M | M | F-304, F-309, F-312 | Nessuna iniezione nei modelli HTML→PDF; CSV con protezione da formula injection; e-label senza dati interni; test di regressione per ogni finding — 2026-12-11: `docs/security/threat-corsia-b.md`, `apps/api/src/etichette/sicurezza.test.ts`, `packages/pdf-templates/src/sicurezza-b.test.ts` |
| [ ] | F-308 | Editor visuale delle etichette | L | C | F-304 | Solo se avanzano giorni |
| [ ] | F-310 | Etichette USA / Canada / Australia-NZ | L | C | F-304, F-302 | Ricerca documentata sulle norme di ciascun paese (FDA, CFIA, FSANZ) prima di implementare |
| [ ] | F-311 | Etichette multilingua | M | C | F-304 | Traduzioni dei testi di etichetta come dati |
| [ ] | F-313 | Banca dati ingredienti importabile | M | C | F-301 | Solo fonti con licenza verificata; attribuzione |
| [!] | F-315 | Togliere `ricetta.ingredienti` (uuid[]): le preparazioni (A) propongono le materie prime dalla composizione di F-300 | S | S | F-300 | `PaginaPreparazioni` legge `GET /ricette/:id`; colonna rimossa con migrazione; contratto di `GET /ricette` aggiornato insieme ad A. Da concordare con la corsia A (file suoi). **[!] attende accordo con la corsia A** (`PaginaPreparazioni` è sua) |

## 2. Moduli HACCP dalle Linee guida (§8 bis.3)

| Stato | ID | Feature | Taglia | Pri. | Criteri essenziali |
|---|---|---|---|---|---|
| [x] | F-320 | Allergeni nel quotidiano e comunicazione al consumatore | M | M | Estende F-303: per piatto/preparazione/menu, ingredienti, allergeni, sostituzioni, tracce; **scheda e cartello allergeni** stampabili (PDF) con data e versione; cambio di ricetta ⇒ revisione segnalata. Fatto 2026-12-11: `menu_allergeni` + voci (0121–0122), `apps/api/src/allergeni/menu.ts`, export `allergeni_menu`, `pdf-templates/src/allergeni.ts`, `pagine/allergeni/MenuAllergeni.tsx`, ricerca `docs/ricerche/F-320-allergeni-comunicazione.md` |
| [x] | F-321 | Matrice della contaminazione crociata | M | S | Coppie sorgente→destinazione (crudo→cotto, allergene→altro, utensile→pronto), misura (separazione spaziale/temporale, utensili o contenitori dedicati, pulizia) e responsabile; collegata ai pericoli di F-062 e alle pulizie di F-225 (A). Fatto 2026-12-11: tabella `contaminazione_crociata` (0123–0124, di sede), `apps/api/src/contaminazione/`, export `contaminazione_crociata`, `pdf-templates/src/contaminazione.ts`, `pagine/contaminazione/`, ricerca `docs/ricerche/F-321-contaminazione-crociata.md`. Pericoli di F-062 collegati per categoria; pulizie collegate alle voci del piano (F-041) finché F-225 (A) non è su `master` (vedi F-323) |
| [!] | F-323 | Collegare la matrice della contaminazione ai prodotti di pulizia di F-225 | S | C | Scelta del prodotto/dosaggio di F-225 nella riga della matrice, oltre alla voce del piano pulizie. Attende F-225 (corsia A) |
| [ ] | F-322 | Scheda prodotto per il manuale | M | S | Dalle ricette di F-300 e dagli allergeni di F-303: ingredienti, processo, confezionamento, conservazione, destinazione d'uso, allergeni, durata (valore configurato in azienda); confluisce nel manuale (F-210, A) e nel piano |

## 3. Feature bloccate in `FEATURES.md`, da sbloccare con ricerca (§8 ter)

Si prendono **solo quando arriva il loro turno** in questo file: prima la ricerca documentata (`docs/ricerche/F-XXX-<tema>.md`), poi l'implementazione. Criteri di partenza: quelli della feature in `FEATURES.md`, dove "definito dal consulente" diventa "ricavato dalla ricerca, con fonte, configurabile". Lo stato si tiene **qui**, non in `FEATURES.md`.

| Stato | ID | Feature (in `FEATURES.md`) | Era bloccata da | Dipende da | Oggetto della ricerca |
|---|---|---|---|---|---|
| [ ] | F-102 | Matrice allergeni | Q-014 | F-303, F-320 | Elenco e obblighi informativi (Reg. 1169/2011 art. 9, 21, 44 e All. II; norme nazionali sugli alimenti non preimballati) |
| [ ] | F-103 | Etichette interne delle preparazioni | Q-014 | F-102 | Contenuti tipici delle etichette interne nella ristorazione (linee guida di settore); la scadenza interna resta configurabile per tipo di preparazione |
| [ ] | F-144 | Etichette di produzione e di abbattimento | Q-014, Q-026 | F-103, F-304 | Dati richiesti per abbattimento e bonifica (Reg. 853/2004 All. III sez. VIII per i prodotti della pesca); durate solo come esempi con fonte, configurabili |
