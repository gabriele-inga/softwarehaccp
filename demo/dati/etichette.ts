/**
 * Dati demo dell'etichetta di prodotto (F-304, corsia B): la pizza margherita della demo.
 * Durata, conservazione e operatore sono valori di fantasia per mostrare la funzione: la durata
 * di un prodotto la stabilisce l'operatore, il programma non ne propone.
 */
import type { ContestoDemo } from './base.js';

export async function seminaEtichette(ctx: ContestoDemo): Promise<void> {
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
  // ESEMPIO – valore dimostrativo (tutti i valori qui sotto).
  await api.chiama(
    'PUT',
    `${t}/ricette/${pizza.id}/etichetta`,
    {
      denominazione: 'Pizza margherita',
      quantitaNetta: 430,
      unitaQuantita: 'g',
      tipoData: 'scadenza',
      giorniDurata: 2,
      conservazione: 'Conservare in frigorifero.',
      istruzioniUso: 'Scaldare in forno prima del consumo.',
      operatore: 'Ristorante demo, via di Esempio 1',
      // F-335: stabilimento diverso dalla sede dell'operatore.
      stabilimento: 'Laboratorio demo, via dei Forni 2, Città di Esempio',
      origine: null,
      // GTIN degli esempi GS1 (prefisso 952, riservato alle dimostrazioni): F-306.
      gtin: '9520123456788',
      quid: [],
      mostraNutrizione: true,
      mostraTracce: true,
    },
    marco,
  );
  // F-309: pagina pubblica attiva, per mostrare il QR e la pagina senza accesso.
  await api.chiama('POST', `${t}/ricette/${pizza.id}/etichetta/pubblica`, { attiva: true }, marco);
}
