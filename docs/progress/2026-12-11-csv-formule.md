## 2026-12-11 — CSV comune: difesa dalla formula injection (accordo corsie A e B)
- Fatto: `apps/api/src/csv.ts` (export di audit, tracciabilità F-143 e report) mette un apostrofo davanti ai testi che iniziano con `=`, `+`, `-`, `@`, tabulazione o ritorno a capo, come già il CSV di ricette e schede (F-312); test in `apps/api/src/csv.test.ts` e riga di audit con motivo che inizia con `=` in `audit.test.ts`.
- Decisioni: solo i valori di tipo testo; i numeri (anche negativi) restano numeri. Fatta dalla corsia B su richiesta della corsia A, in una PR piccola sulla base comune.
- Problemi / debito tecnico: nessuno.
- Prossima feature suggerita: F-315 (corsia B).
