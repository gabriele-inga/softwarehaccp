## 2026-12-15 — Issue #193 (M-06) Esito nel PDF dei registri e test dell'anteprima Word

- Fatto: nel PDF dei registri l'esito entro i limiti è scritto «Nei limiti», come nell'app, non più «Conforme» (`packages/pdf-templates/src/registri.ts`, test incluso). Reso stabile il test dell'anteprima Word (`AnteprimaFile.test.tsx`), fallito una volta su master dopo la #201: il testo del documento entra nella pagina prima che React mostri l'avviso, e il test non lo aspettava.
- Decisioni: file della corsia B modificati su richiesta di Gabriele. Il punto B-07 della stessa issue (conferma su «Consumato» ed «Eliminato») va nella PR «Prodotti ed etichette» di F-270, che sta già riscrivendo quella pagina.
- Problemi / debito tecnico: nessuno.
- Prossima feature suggerita: F-270, gruppi di pagine rimasti.
