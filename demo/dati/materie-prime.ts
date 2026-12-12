/**
 * Dati demo delle schede delle materie prime (F-301, corsia B): allergeni, tracce, valori
 * nutrizionali e costi. Tutti i numeri sono valori di fantasia per mostrare la funzione, non
 * dati di composizione reali da usare in etichetta.
 */
import type { ContestoDemo } from './base.js';

export async function seminaSchedeMaterie(ctx: ContestoDemo): Promise<void> {
  const { api, t, materie } = ctx;
  const marco = ctx.cookie.get('marco@esempio.it') ?? '';
  const scheda = async (nome: string, corpo: object) => {
    const id = materie.get(nome);
    if (id) await api.chiama('PUT', `${t}/materie-prime/${id}/scheda`, corpo, marco);
  };
  // ESEMPIO – valore dimostrativo (tutti i numeri qui sotto).
  await scheda('Farina 00 (demo)', {
    allergeni: ['glutine'],
    tracce: ['soia'],
    fonteAllergeni: 'Scheda tecnica del fornitore (demo)',
    nutrienti: {
      energia_kj: 1450,
      energia_kcal: 342,
      grassi: 1,
      grassi_saturi: 0.2,
      carboidrati: 72,
      zuccheri: 1.5,
      proteine: 11,
      sale: 0.01,
    },
    baseNutrienti: 'dati_generali',
    fonteNutrienti: 'Scheda tecnica del fornitore (demo)',
    costoAcquisto: 0.9,
    costoUnita: 'kg',
    costoAggiornatoIl: '2026-12-01',
  });
  await scheda('Olio extravergine (demo)', {
    allergeni: [],
    tracce: [],
    nutrienti: { energia_kj: 3700, energia_kcal: 900, grassi: 100, grassi_saturi: 15 },
    riferimentoNutrienti: '100ml',
    densitaGMl: 0.91,
    costoAcquisto: 9.5,
    costoUnita: 'l',
  });
  await scheda('Mozzarella (demo)', { allergeni: ['latte'], tracce: [] });
  // Basilico e pomodori restano senza scheda: si vedono come "dati mancanti".
}
