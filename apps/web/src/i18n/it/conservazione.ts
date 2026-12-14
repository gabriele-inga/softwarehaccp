// Testi UI in italiano: conservazione dei dati (F-106). Ricomposti in ../it.ts.
// Fonte: docs/ricerche/F-106-conservazione-dati.md. Mai «a norma», «conforme», «certificato».
export const testiConservazione = {
  conservazione: {
    titolo: 'Conservazione dei dati',
    torna: 'Torna ad Altro',
    spiegazione:
      'Le norme europee chiedono di conservare documenti e registrazioni dell’autocontrollo «per un periodo adeguato» (Reg. CE 852/2004, art. 5), ma non fissano una durata unica. La durata di ciascuna categoria la decide la tua azienda, se serve con il consulente HACCP e con il consulente privacy. Se lasci il campo vuoto, i dati sono conservati senza limite.',
    nessunaCancellazione:
      'Il software non cancella nulla da solo: qui vedi soltanto quanti dati hanno superato la durata che hai scelto.',
    caricamento: 'Caricamento…',
    mesi: 'Durata in mesi',
    mesiDi: 'Durata in mesi: {{categoria}}',
    illimitata: 'Vuoto = senza limite',
    salva: 'Salva le durate',
    salvataggio: 'Salvataggio in corso…',
    salvato: 'Durate salvate.',
    calcolatoIl: 'Situazione al {{data}}',
    senzaLimite: 'Conservazione senza limite.',
    nessunDato: 'Nessun dato in questa categoria.',
    piuVecchio: 'Dato più vecchio: {{data}}.',
    oltre_one: '{{count}} dato oltre il periodo (precedente al {{data}}).',
    oltre_other: '{{count}} dati oltre il periodo (precedenti al {{data}}).',
    nessunoOltre: 'Nessun dato oltre il periodo (limite: {{data}}).',
    mesiNonValidi: 'Inserisci un numero intero di mesi da 1 a 1200, oppure lascia vuoto.',
    auditCorto:
      'Il registro delle attività documenta le modifiche agli altri dati: non può avere una durata più corta delle altre categorie, né una durata se un’altra è senza limite.',
    categorie: {
      registrazioni: {
        nome: 'Registrazioni dei controlli',
        descrizione:
          'Temperature, pulizie, ricevimento merci e gli altri registri. Si conta il giorno della registrazione.',
      },
      non_conformita: {
        nome: 'Non conformità chiuse',
        descrizione:
          'Non conformità chiuse o annullate, per giorno di rilevazione. Quelle aperte non si contano mai.',
      },
      piano: {
        nome: 'Versioni superate del piano HACCP',
        descrizione:
          'Solo le versioni sostituite da una più recente. La versione in vigore non si conta mai.',
      },
      tracciabilita: {
        nome: 'Tracciabilità',
        descrizione:
          'Lotti di materie prime esauriti, DDT, lotti di produzione esauriti e preparazioni.',
        esempi:
          'Esempi di durata, non obbligatori: 6 mesi per i prodotti molto deperibili, la durata del prodotto più 6 mesi per quelli con TMC, 5 anni negli altri casi (indicazioni della Commissione europea, 2010). Alcune linee guida regionali indicano valori diversi.',
      },
      documenti: {
        nome: 'Versioni precedenti dei documenti',
        descrizione:
          'Versioni dell’archivio documenti sostituite da una più recente. Se l’archivio contiene anche documenti contabili (per esempio i DDT), verifica i termini con il commercialista.',
      },
      formazione: {
        nome: 'Attestati di formazione scaduti',
        descrizione: 'Attestati con una scadenza già passata, per data di rilascio.',
      },
      audit: {
        nome: 'Registro delle attività',
        descrizione:
          'Chi ha fatto che cosa e quando. Serve a dimostrare l’integrità dei registri: conservalo almeno quanto i dati che documenta.',
      },
    },
  },
} as const;
