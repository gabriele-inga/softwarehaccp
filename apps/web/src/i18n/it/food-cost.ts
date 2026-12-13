// Testi UI in italiano: food cost dei prodotti (F-207). Ricomposti in ../it.ts.
export const testiFoodCost = {
  foodCost: {
    titolo: 'Food cost',
    spiegazione:
      'Costo delle materie prime dalla ricetta (ultimo prezzo d’acquisto dei lotti, oppure il costo della scheda della materia prima), più manodopera, energia, spese generali, imballo ed etichetta. Tutti i valori li inserisci tu: quelli vuoti valgono zero.',
    filtro: 'Mostra',
    filtri: {
      tutti: 'Tutti i prodotti',
      incompleti: 'Con dati incompleti',
      sottoObiettivo: 'Sotto il margine obiettivo',
    },
    nessuno: 'Nessun prodotto.',
    nessunoFiltro: 'Nessun prodotto in questo elenco.',
    unitaVendita: { pz: 'pezzo', kg: 'kg' },
    costoUnita: 'Costo per {{unita}}: {{costo}}',
    costoNonCalcolabile: 'Costo non calcolabile',
    materieKg: 'Materie prime {{costo}}/kg',
    margine: 'Margine {{perc}} %',
    foodCostPerc: 'Food cost {{perc}} %',
    consigliato: 'Prezzo consigliato {{prezzo}}',
    sottoObiettivo: 'Sotto obiettivo',
    incompleto: 'Dati incompleti',
    mancano: 'Mancano costo o peso di: {{nomi}}',
    modifica: 'Parametri',
    chiudi: 'Chiudi',
    campi: {
      manodoperaKg: 'Manodopera (€/kg)',
      energiaKg: 'Energia (€/kg)',
      speseGeneraliPerc: 'Spese generali (%)',
      imballoPezzo: 'Imballo (€ per unità di vendita)',
      etichettaPezzo: 'Etichetta (€ per unità di vendita)',
      margineObiettivoPerc: 'Margine obiettivo (%)',
      ivaPerc: 'IVA (%)',
      prezzoAttuale: 'Prezzo attuale IVA inclusa (€ per unità di vendita)',
    },
    aiutoUnita:
      'L’unità di vendita è il pezzo se la ricetta ha il peso della porzione, altrimenti il kg.',
    salva: 'Salva i parametri',
    salvataggio: 'Salvataggio…',
    salvato: 'Parametri salvati.',
  },
};
