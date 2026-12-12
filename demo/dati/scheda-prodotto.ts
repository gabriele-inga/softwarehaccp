/**
 * Dati demo della scheda prodotto (F-322, corsia B): la pizza margherita della demo, con testi
 * di fantasia per mostrare la funzione. Le schede reali le scrive l'azienda.
 */
import type { ContestoDemo } from './base.js';

export async function seminaSchedaProdotto(ctx: ContestoDemo): Promise<void> {
  const { api, t } = ctx;
  const marco = ctx.cookie.get('marco@esempio.it') ?? '';
  const elenco = await api.chiama<{ ricette: { id: string; nome: string }[] }>(
    'GET',
    `${t}/ricette`,
    undefined,
    marco,
  );
  const pizza = elenco.corpo.ricette.find((r) => r.nome === 'Pizza margherita (demo)');
  if (!pizza) return;
  // ESEMPIO – valore dimostrativo (tutti i testi).
  await api.chiama(
    'PUT',
    `${t}/ricette/${pizza.id}/scheda-prodotto`,
    {
      origineMaterie: 'Farina e pomodoro da fornitori qualificati (demo)',
      trasformazione: 'Cottura in forno a legna (demo)',
      confezionamento: 'Cartone per asporto (demo)',
      usoPrevisto: 'Consumo immediato o da riscaldare (demo)',
      consumatori: 'Pubblico generale; non adatta a chi è allergico al glutine o al latte (demo)',
    },
    marco,
  );
}
