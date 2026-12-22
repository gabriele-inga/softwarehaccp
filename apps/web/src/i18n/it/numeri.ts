// Testi UI in italiano: numeri scritti all'italiana e valori poco plausibili (F-400). Ricomposti
// in ../it.ts.
export const testiNumeri = {
  numeri: {
    errori: {
      formato: 'Numero non valido: usa la virgola per i decimali (es. 1.250,50).',
      esponente: 'Scrivi il numero per intero, senza «e» (es. 1000, non 1e3).',
      incompleto: 'Numero incompleto: scrivi le cifre.',
      decimali_one: 'Al massimo {{count}} decimale.',
      decimali_other: 'Al massimo {{count}} decimali.',
      interi: 'Solo numeri interi, senza decimali.',
      negativo: 'Il valore non può essere negativo.',
      zero: 'Il valore deve essere maggiore di zero.',
      troppoGrande: 'Numero troppo grande: controlla le cifre.',
    },
    plausibilita: {
      zeroAssoluto:
        'Valore impossibile: sotto lo zero assoluto (−273,15 °C). Controlla il segno e le cifre.',
      percentuale: 'Valore impossibile: una percentuale va da 0 a 100.',
      intervallo:
        'Valore poco plausibile per questa misura (di solito tra {{min}} e {{max}} °C): controlla prima di salvare.',
      dataLontana: 'Data poco plausibile, molto lontana da oggi: controlla l’anno.',
      fineGiornoDopo:
        'L’ora di fine è prima dell’ora di inizio: verrà contata come il giorno dopo. Controlla gli orari.',
      dataFutura: 'Data nel futuro: controlla prima di salvare.',
      fineDopoInizio: 'La fine deve essere dopo l’inizio (al massimo 31 giorni).',
      titolo: 'Valori poco plausibili',
      spiegazione:
        'Alcuni valori sembrano errori di battitura. Se li hai ricontrollati e sono giusti, conferma qui sotto.',
      conferma: 'Ho ricontrollato: i valori sono giusti',
      confermaObbligatoria: 'Ricontrolla i valori evidenziati e conferma, oppure correggili.',
    },
  },
};
