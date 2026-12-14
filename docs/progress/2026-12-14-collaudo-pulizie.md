## 2026-12-14 — Collaudo demo: pagina «Pulizie da fare» senza permesso
- Fatto: nel collaudo completo della demo su master (tutti gli utenti di prova, desktop e 360×740) la pagina `/pulizie` restava vuota per Consulente e Auditor: `GET /sedi/:s/oggi` risponde 403 a chi ha solo la lettura dei registri e la pagina non lo mostrava. Ora compare l'avviso di errore («Non hai il permesso…»), come per l'errore del piano. Test in `apps/web/src/pagine/pulizie/pulizie.test.tsx`.
- Decisioni: nessun cambio di permessi lato server (il 403 è corretto per docs/08); si corregge solo la pagina, che non deve restare muta.
- Problemi / debito tecnico: il collegamento a `/pulizie` dalla preparazione al controllo (F-229, corsia A) compare anche a chi ha solo la lettura dei registri: segnalato nella issue del collaudo per la corsia A.
- Prossima feature suggerita: —
