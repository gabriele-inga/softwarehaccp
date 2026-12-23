// Testi UI in italiano: intervalli «valore poco plausibile» dell'azienda (F-407). Ricomposti in
// ../it.ts. Non sono limiti HACCP. Mai «a norma», «conforme», «certificato».
export const testiPlausibilita = {
  plausibilitaAzienda: {
    titolo: 'Valori poco plausibili',
    spiegazione:
      'Quando un valore scritto è fuori da questi intervalli, il programma chiede di ricontrollarlo prima di salvare: serve solo a notare un errore di battitura (per esempio −40 °C in un frigorifero). Non sono limiti critici: quelli si impostano nei punti di controllo.',
    esempi:
      'Gli intervalli di partenza sono solo un esempio, larghi apposta. Li puoi stringere o allargare per la tua azienda, oppure tornare all’esempio.',
    fissi:
      'Restano sempre bloccati i valori impossibili: sotto lo zero assoluto (−273,15 °C) o percentuali fuori da 0–100.',
    caricamento: 'Caricamento…',
    minimo: 'Minimo (°C)',
    massimo: 'Massimo (°C)',
    minimoDi: 'Minimo in °C: {{nome}}',
    massimoDi: 'Massimo in °C: {{nome}}',
    giorniPrima: 'Giorni prima di oggi',
    giorniDopo: 'Giorni dopo oggi',
    giorniPrimaDi: 'Giorni prima di oggi: {{nome}}',
    giorniDopoDi: 'Giorni dopo oggi: {{nome}}',
    esempio: 'Esempio: da {{min}} a {{max}} °C.',
    esempioDate: 'Esempio: da {{prima}} giorni prima a {{dopo}} giorni dopo oggi.',
    inUsoEsempio: 'In uso: il valore di esempio.',
    inUsoAzienda: 'In uso: il valore della tua azienda.',
    tornaEsempio: 'Torna all’esempio',
    tornaEsempioDi: 'Torna all’esempio: {{nome}}',
    entrambi: 'Scrivi sia il minimo sia il massimo, oppure lascia vuoti tutti e due.',
    ordine: 'Il minimo deve essere sotto il massimo.',
    zeroAssoluto: 'Il minimo non può essere sotto lo zero assoluto (−273,15 °C).',
    giorni: 'Scrivi un numero intero di giorni da 0 a 36500.',
    salva: 'Salva gli intervalli',
    salvataggio: 'Salvataggio in corso…',
    salvato: 'Intervalli salvati.',
    voci: {
      temperatura: {
        nome: 'Frigoriferi e congelatori',
        descrizione: 'Temperature dei registri di frigoriferi, celle e congelatori.',
      },
      ricevimento: {
        nome: 'Ricevimento merci',
        descrizione: 'Temperatura della merce all’arrivo, anche calda.',
      },
      cottura_raffreddamento: {
        nome: 'Cottura e raffreddamento',
        descrizione: 'Temperatura al cuore del prodotto.',
      },
      abbattimento: { nome: 'Abbattimento', descrizione: 'Temperature dell’abbattitore.' },
      scongelamento: {
        nome: 'Scongelamento',
        descrizione: 'Temperature durante lo scongelamento.',
      },
      mantenimento: {
        nome: 'Mantenimento',
        descrizione: 'Banchi caldi e freddi, mantenimento dei cibi pronti.',
      },
      trasporto: { nome: 'Trasporto', descrizione: 'Temperature durante il trasporto.' },
      altri: {
        nome: 'Registri personalizzati',
        descrizione: 'Temperature dei registri creati dall’azienda (anche forni e fritture).',
      },
      date: {
        nome: 'Date',
        descrizione: 'Scadenze, DDT e date dei registri molto lontane da oggi.',
      },
    },
  },
} as const;
