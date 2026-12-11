// Schede delle materie prime: nutrienti, allergeni, tracce, costo (F-301, corsia B).
export const testiMateriePrime = {
  schedeMaterie: {
    // F-313: banca dati Ciqual 2025 (docs/ricerche/F-313-banca-dati-ingredienti.md).
    bancaDati: {
      cerca: 'Cerca i valori nella banca dati Ciqual (nome in francese o inglese)',
      vai: 'Cerca',
      aiuto:
        'Fonte: {{citazione}}, {{versione}}, {{licenza}}. Valori medi per 100 g dell’alimento generico, non del prodotto del fornitore: controllali con la scheda tecnica prima di salvare.',
      nessuno: 'Nessun alimento trovato: prova con altre parole (es. «farine», «butter»).',
      altri: 'Ci sono altri risultati: aggiungi parole per restringere la ricerca.',
      usati:
        'Valori di «{{nome}}» (codice Ciqual {{codice}}) inseriti nei campi: controllali e salva la scheda.',
      convertiti:
        'Valori pubblicati come «tracce» (0) o «inferiore a» (inserito il limite): {{nutrienti}}.',
    },
    titolo: 'Allergeni, nutrienti e costi',
    spiegazione:
      'Per ogni materia prima indica gli allergeni, i valori nutrizionali e il costo d’acquisto, come da scheda tecnica del fornitore o da analisi. I valori nutrizionali si possono riprendere dalla banca dati pubblica Ciqual (ANSES); il programma non propone allergeni né costi. Servono a calcolare ricette ed etichette, da verificare sempre.',
    soloMancanti: 'Solo quelle con dati mancanti',
    nessuna: 'Nessuna materia prima. Aggiungile da “Materie prime”.',
    nessunaMancante: 'Nessuna materia prima con dati mancanti.',
    apri: 'Modifica',
    apriDi: 'Modifica la scheda di {{nome}}',
    chiudi: 'Chiudi',
    allergeniDi: 'Allergeni: {{elenco}}',
    nessunAllergene: 'Allergeni: nessuno',
    tracceDi: 'Può contenere tracce di: {{elenco}}',
    mancano: 'Mancano: {{elenco}}',
    mancanze: {
      allergeni: 'allergeni non indicati',
      nutrienti: 'valori nutrizionali obbligatori',
      costo: 'costo d’acquisto',
    },
    sezioneAllergeni: 'Allergeni (Reg. UE 1169/2011, Allegato II)',
    allergeniVerificati: 'Ho indicato gli allergeni di questa materia prima (anche se nessuno)',
    aiutoAllergeni:
      'Se non lo spunti, gli allergeni restano “non indicati” e la materia prima è segnalata come incompleta.',
    presenza: { assente: 'Assente', contiene: 'Contiene', tracce: 'Può contenere tracce' },
    testoPunto: 'Testo dell’allegato',
    fonteAllergeni: 'Fonte degli allergeni (es. scheda tecnica del fornitore)',
    sezioneNutrienti: 'Valori nutrizionali',
    riferimento: 'Valori riferiti a',
    riferimenti: { '100g': '100 g', '100ml': '100 ml' },
    nutriente: '{{nome}} ({{unita}})',
    diCui: 'di cui {{nome}} ({{unita}})',
    obbligatori:
      'Obbligatori nella dichiarazione nutrizionale: energia, grassi, acidi grassi saturi, carboidrati, zuccheri, proteine, sale.',
    nutrientiMancanti: 'Non ancora indicati: {{elenco}}',
    baseNutrienti: 'Valori ricavati da',
    basi: {
      nessuna: 'Non indicato',
      analisi: 'Analisi dell’alimento',
      calcolo_ingredienti: 'Calcolo dai valori degli ingredienti',
      dati_generali: 'Dati generalmente stabiliti e accettati (banche dati)',
    },
    fonteNutrienti: 'Fonte dei valori (es. scheda tecnica, banca dati)',
    sezioneCosto: 'Costo d’acquisto',
    costo: 'Costo (€)',
    costoUnita: 'Per',
    scegliUnita: 'Scegli…',
    unitaCosto: { kg: 'kg', l: 'litro', pz: 'pezzo' },
    costoData: 'Aggiornato al',
    sezioneConversioni: 'Per i calcoli delle ricette',
    pesoUnitario: 'Peso di un pezzo (g)',
    densita: 'Densità (g/ml)',
    aiutoConversioni:
      'Servono solo se nelle ricette usi la materia prima a pezzi o a volume. Lascia vuoto se non serve.',
    salva: 'Salva la scheda',
    salvataggio: 'Salvataggio…',
    salvata: 'Scheda salvata.',
    numeroNonValido: 'Controlla i numeri: devono essere maggiori o uguali a zero.',
    nota: 'Dati dichiarati dall’azienda o dal fornitore: il programma non li verifica.',
    errori: {
      tracciaGiaAllergene: 'Un allergene presente non va indicato anche come traccia.',
      costoIncompleto: 'Indica il costo insieme all’unità (kg, litro o pezzo).',
    },
  },
} as const;
