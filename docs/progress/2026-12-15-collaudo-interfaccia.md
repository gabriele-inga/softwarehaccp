## 2026-12-15 — Collaudo: correzioni dell'interfaccia (A-03, M-03, M-11, pulsante del profilo)
- Fatto:
  - **A-03** avvio guidato: al passo 1 la Regione scelta si salva premendo «Avanti» (solo se
    cambiata rispetto a quella salvata); se il salvataggio fallisce si resta sul passo con
    l'errore. Il pulsante «Salva la Regione» non compare più nell'avvio (resta nella pagina
    della Regione). Passo 1 in `PassoAzienda` di `apps/web/src/pagine/avvio/PaginaAvvio.tsx`;
    test in `avvio.test.tsx` (scelta + Avanti ⇒ un salvataggio; senza cambi ⇒ nessuno;
    errore ⇒ resta sul passo).
  - **M-03** compilazione a 360 px: l'etichetta «Valori di ESEMPIO – da definire dal consulente
    HACCP» va a capo (`whitespace-normal` in `compila/ModuloCompilazione.tsx` e
    `punti/StatoPunto.tsx`), testo invariato. Verificato nel browser: «Frigo carni» e
    «Ricevimento merci» larghi 360 px, nessun altro elemento oltre il bordo.
  - **M-11** messaggi d'errore: invito (email vuota o scritta male, fine accesso dell'Auditor
    mancante o troppo vicina) controllato prima dell'invio con le regole dell'api
    (`pagine/persone/controlli-invito.ts`: `schemaNuovoInvito`, `VALIDITA_LINK_ORE`), messaggio
    sul campo e `min` sulla data; errori per campo dell'api (400 `VALIDAZIONE`) accanto al campo,
    anche nel passo 3 dell'avvio. Tablet condiviso: codice incompleto fermato con
    `schemaAbbinamento`, codice rifiutato (422 `CODICE_NON_VALIDO`) segnalato sul campo e con un
    avviso specifico. Nuovo documento e nuova versione: campo comune `CampoFileDocumento`
    (`pagine/documenti/comune.tsx`) che controlla il tipo appena scelto con `tipiFileAmmessi`
    (`api/file.ts`, da `TIPI_FILE_AMMESSI`/`TIPI_FILE_SOLO_DOCUMENTI` come la rotta
    `/file/upload-url`), `accept` allineato. `mappaErrore`: messaggi per
    `SCADENZA_NON_VALIDA`, `CODICE_NON_VALIDO` (422), `TIPO_NON_AMMESSO`, `FILE_TROPPO_GRANDE`.
  - **Pulsante del profilo a 1024 px**: la ricerca estesa è larga fino a 24rem e si restringe
    quando manca spazio; la scorciatoia e il nome/ruolo accanto all'avatar compaiono da 1280 px.
    Verificato nel browser a 768, 1024, 1280 e 1440 px: profilo dentro la barra, nessuno
    scorrimento orizzontale.
- Decisioni:
  - A-03: la scelta della Regione dell'avvio è passata dal componente di corsia B
    (`pagine/regionale/avvio.tsx`, non modificato) a `PaginaAvvio` (comune), usando l'api e i
    testi del profilo regionale così come sono. `RegioneAvvio` resta esportato ma non è più usato:
    lo può togliere la corsia B.
  - M-11: nessuna modifica all'api: stato e codice già distinguono i casi (422
    `CODICE_NON_VALIDO` del tablet contro 400 del codice via email; 422 `SCADENZA_NON_VALIDA`).
  - Nel nuovo documento il campo accetta anche Word, come l'api per l'archivio documenti
    (F-174); l'etichetta «File (PDF o immagine)» resta invariata perché usata dagli E2E.
- Problemi / debito tecnico:
  - Il test dell'invito Auditor usava la data fissa 2026-12-31: ora usa una data a 30 giorni da
    oggi (con il controllo nuovo sarebbe fallito dopo il 24/12/2026).
  - Il tablet condiviso non è stato provato a schermo (per non toccare la sessione della demo):
    coperto dal test.
- Prossima feature suggerita: le altre schede del collaudo ancora aperte (A-01, A-02, M-01, M-02).
