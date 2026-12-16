## 2026-12-16 — F-270 Impostazioni: elenchi con barra strumenti e moduli nel pannello

- Fatto: le pagine delle impostazioni seguono lo schema «Pagina a elenco con barra strumenti».
  - **Persone**: tabella (persona, ruolo, sedi, accesso) con ricerca e filtro per ruolo; «Invita una
    persona» nel pannello con i controlli sui campi del collaudo M-11; modifica al tocco della riga;
    permessi, PIN e «Togli l'accesso» nel menu «⋯»; inviti in attesa in un gruppo a parte.
  - **Dispositivi condivisi, Sedi e locali, Punti di controllo, Piano pulizie, Prodotti di pulizia,
    Infestanti, Rifiuti**: elenco per primo, «Nuovo …» nel pannello, azioni di riga a icona. Le sedi
    mostrano i loro locali; i punti mostrano registro, limiti e frequenza in una riga; il piano
    pulizie è una tabella divisa tra pulizie e sanificazioni con «Prodotti di pulizia» nella barra;
    la planimetria delle postazioni sta accanto all'elenco.
  - **Fornitori, Addetti, Modelli di registro**: stesso schema; la qualifica dei fornitori è
    un'azione della barra (con i criteri in elenco e le impostazioni accanto, la scheda del fornitore a due colonne), il Responsabile HACCP sta accanto agli addetti, l'editor dei modelli usa
    il pannello largo (campi a sinistra, anteprima e riferimenti a destra).
  - **Categorie dei documenti, Checklist degli audit, Gravità, Regole di notifica**: elenchi
    compatti, modifica nel pannello (le gravità restano una lista ordinata da salvare insieme, ora
    su una riga per voce).
  - **Dati dell'azienda, Titolare/SCIA/visura, Regione, Conservazione, scheda della sede e del punto
    di controllo**: sezioni affiancate su desktop, via «Torna ad Altro», spiegazioni nell'aiuto.
  - **Organigramma, Igiene del personale, Planimetrie**: intestazione nuova, larghezza piena, moduli
    nel pannello; la pianta resta ferma a sinistra mentre si usano gli strumenti.
- Decisioni: niente `window.confirm`: le azioni che tolgono qualcosa (accesso, invito, dispositivo,
  dati del titolare, periodo di non disponibilità) chiedono conferma nel pannello
  (`PannelloConferma`). Annullare un invito e cancellare un periodo prima partivano al primo clic.
  Gli avvisi normativi restano in vista: valori di esempio e limiti nei punti, gravità, regola di
  igiene del Reg. CE 852/2004, durata di conservazione. Ricerca e filtri di queste pagine non vanno
  nell'URL: sono elenchi brevi di configurazione. I locali delle sedi si chiedono dall'elenco solo
  fino a 20 sedi (una richiesta per sede).
- Problemi / debito tecnico: i controlli E2E toccati sono stati adeguati, li esegue la CI.
- Prossima feature suggerita: chiusura di F-270 (passata finale su tutte le pagine).
