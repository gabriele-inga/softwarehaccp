## 2026-12-15 — Collaudo: correzioni dei dati (M-02, M-04, M-08, M-09)
- Fatto:
  - **M-02** pulizia «non eseguita» registrata «nei limiti»: nei dati demo
    (`demo/dati/haccp.ts`) ogni voce del piano pulizie, dopo la creazione, riceve sul suo punto
    il limite «atteso: Sì» sul campo `eseguita` (`PATCH punti-controllo`, marcato
    `// ESEMPIO – valore dimostrativo`, `valoriEsempio: true`): «No» ora è fuori limite. Nella
    compilazione (`pagine/compila/PaginaCompila.tsx`) un punto **senza limiti configurati**
    mostra l'esito neutro «Registrazione salvata. Questo controllo non ha limiti impostati:
    l'esito non è valutato.» (tono informativo, niente spunta verde). Test in `compila.test.tsx`.
  - **M-04** lotti scaduti: regola unica `lottoScaduto(scadenza, oggi)` in
    `packages/shared/src/lotti.ts` (data prima di oggi nel fuso Europe/Rome, stessa regola di
    `proponiFefo`; nessun preavviso nuovo). Avviso prima della conferma sul campo «Scadenza del
    prodotto» del ricevimento (`ModuloCompilazione.tsx`) e sulla scadenza delle righe dei lotti
    ricevuti (`lotti/LottiRicevimento.tsx`). In «Lotti in giacenza» etichetta rossa con icona
    «Scaduto» (o «TMC superato») e lotti scaduti in fondo, con una riga che lo spiega
    (`PaginaLotti.tsx`). Api: la giacenza della scorta minima non conta i lotti scaduti
    (`apps/api/src/lotti/scorte.ts`, `residuiLottiMateria` restituisce anche la scadenza) e
    `GET …/lotti-produzione/utilizzabili` non propone lotti scaduti, ricevuti o prodotti
    (`apps/api/src/lotti/produzione.ts`); filtro anche nella scelta dei lotti della pagina.
    Test: `scorte.test.ts` (shared e api), `lotti.test.tsx`, `lotti-produzione.test.tsx`,
    `compila.test.tsx`.
  - **M-08** lotto di produzione senza lotti consumati (`PaginaLottiProduzione.tsx`): una
    quantità scritta senza lotto (o un lotto senza quantità) è un errore sul campo e blocca
    l'invio; senza nessun lotto consumato compare un avviso («la tracciabilità a monte resterà
    vuota») con la casella «Registra comunque senza lotti consumati», che va spuntata per
    registrare. Nessun blocco lato api (la scheda chiede di valutarlo con Gabriele). Test in
    `lotti-produzione.test.tsx`.
  - **M-09** ricerca globale: tre fonti nuove nel blocco corsia A di
    `apps/api/src/ricerca/fonti.ts`, query in `packages/db/src/ricerca.ts`:
    non conformità (codice e titolo, sedi con `nc` in lettura; seconda riga «codice · sede»),
    punti di controllo attivi (nome, sedi con `registri` in lettura; seconda riga «locale ·
    sede»), persone (nome, cognome o «nome cognome» delle membership non revocate, solo con
    `utenti` in lettura; seconda riga il ruolo). Tipi aggiunti in fondo a
    `TIPI_RISULTATO_RICERCA`. In `RicercaGlobale.tsx` gruppi «Non conformità», «Punti di
    controllo», «Persone» con icona; la NC apre il dettaglio nella sua sede, il punto la
    compilazione (chi scrive i registri) o lo storico del punto `/registri?punto=` (chi legge
    soltanto), la persona «Persone». Test api in `ricerca.test.ts` (tutte le fonti, codice NC
    senza maiuscole, dipendente di S1, permessi tolti con override, auditor senza persone,
    nessun risultato dell'altra azienda) e web in `RicercaGlobale.test.tsx`.
- Decisioni:
  - M-02: l'esito salvato dal server per un punto senza limiti resta `conforme` (enum del DB,
    nessuna migrazione): cambia solo la presentazione subito dopo il salvataggio. Lo storico dei
    registri continua a mostrare «nei limiti» per quelle righe, perché la riga non sa se il
    punto aveva limiti in quel momento (servirebbe un dato in più sulla registrazione).
  - M-04: anche un lotto con TMC passato non si conta e non si propone, come fa già la proposta
    FEFO; l'etichetta però dice «TMC superato» e non «Scaduto» (Reg. UE 1169/2011, art. 24: solo
    dopo la data di scadenza l'alimento è considerato a rischio).
  - M-08: avviso e casella invece di `window.confirm`, comparsi al primo tentativo di invio.
  - M-09: il punto si cerca con lo stesso permesso dei lotti (`registri` in lettura sulla sede),
    così lo trova anche chi compila i controlli.
- Problemi / debito tecnico:
  - I dati demo già caricati non cambiano: il limite delle pulizie compare solo dopo
    `pnpm demo:reset`. La demo in esecuzione non ha le modifiche all'api (giacenza, lotti
    utilizzabili, ricerca): verificate con i test.
  - Lo storico dei registri mostra ancora «nei limiti» per i punti senza limiti (vedi sopra).
- Prossima feature suggerita: proseguire con le altre schede del collaudo
  (`docs/collaudo/2026-12-collaudo-intensivo.md`, sezione 7).
