/**
 * Dati demo della matrice della contaminazione crociata (F-321, corsia B): due coppie di
 * fantasia nella sede demo, per mostrare la funzione. Le coppie reali le scrive l'azienda.
 */
import type { ContestoDemo } from './base.js';

export async function seminaContaminazione(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId } = ctx;
  const marco = ctx.cookie.get('marco@esempio.it') ?? '';
  const url = `${t}/sedi/${sedeId}/contaminazioni`;
  // ESEMPIO – valore dimostrativo (tutte le righe).
  await api.chiama(
    'POST',
    url,
    {
      sorgente: 'Carne cruda',
      destinazione: 'Verdure e piatti pronti',
      tipo: 'crudo_cotto',
      categoriaPericolo: 'biologico',
      misure: ['utensili_dedicati', 'separazione_spaziale'],
      descrizioneMisure: 'Taglieri e coltelli rossi solo per il crudo (demo)',
      responsabile: 'Capo cuoco (demo)',
    },
    marco,
  );
  await api.chiama(
    'POST',
    url,
    {
      sorgente: 'Farina',
      destinazione: 'Piatti senza glutine',
      tipo: 'allergene',
      allergeni: ['glutine'],
      categoriaPericolo: 'allergene',
      misure: ['separazione_temporale', 'pulizia'],
      descrizioneMisure: 'Prima i piatti senza glutine, poi pulizia del piano (demo)',
      responsabile: 'Capo cuoco (demo)',
    },
    marco,
  );
}
