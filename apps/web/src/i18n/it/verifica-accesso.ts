// Testi UI in italiano: verifica in due passaggi con codice via email, scelta dei ruoli
// dell'azienda (F-236). Ricomposti in ../it.ts.
export const testiVerificaAccesso = {
  verificaAccesso: {
    titolo: 'Verifica in due passaggi',
    spiegazione:
      'Per i ruoli scelti, dopo email e password chiediamo anche un codice monouso inviato all’indirizzo email della persona. Chi lavora anche in altre aziende lo riceve se almeno una di loro lo richiede per il suo ruolo. La scelta vale dal prossimo accesso.',
    legenda: 'Ruoli che ricevono il codice via email',
    nessuno: 'Oggi nessun ruolo riceve il codice: si entra con email e password.',
    soloAmministratore: 'Solo l’Amministratore può cambiare questa scelta.',
    ruoli: {
      admin: 'Amministratore',
      responsabile_haccp: 'Responsabile HACCP',
      dipendente: 'Dipendente',
      consulente: 'Consulente',
      auditor: 'Auditor',
    },
    salva: 'Salva la scelta',
    salvataggio: 'Salvataggio…',
    salvata: 'Scelta salvata: vale dal prossimo accesso.',
    caricamento: 'Caricamento…',
  },
};
