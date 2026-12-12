/**
 * Dati demo delle ricette (F-300, corsia B): due semilavorati e un prodotto che li usa.
 * Quantità, resa e porzioni sono valori di fantasia per mostrare la funzione, non indicazioni.
 */
import type { ContestoDemo } from './base.js';

export async function seminaRicette(ctx: ContestoDemo): Promise<void> {
  const { api, t, materie } = ctx;
  const marco = ctx.cookie.get('marco@esempio.it') ?? '';
  const materia = async (nome: string, categoria: string, unita: string) => {
    const r = await api.chiama<{ id: string }>(
      'POST',
      `${t}/materie-prime`,
      { nome, categoria, unita },
      marco,
    );
    materie.set(nome, r.corpo.id);
    return r.corpo.id;
  };
  const farina = await materia('Farina 00 (demo)', 'Farine', 'kg');
  const olio = await materia('Olio extravergine (demo)', 'Oli', 'l');
  const basilico = await materia('Basilico (demo)', 'Verdura', 'kg');
  // Senza ricette e senza scheda: la modifica l'E2E delle schede senza toccare la pizza demo.
  await materia('Zucchine (demo)', 'Verdura', 'kg');
  const ricetta = async (corpo: object) =>
    (await api.chiama<{ id: string }>('POST', `${t}/ricette`, corpo, marco)).corpo.id;
  const componi = (id: string, righe: object[]) =>
    api.chiama('PUT', `${t}/ricette/${id}/composizione`, { righe }, marco);

  const impasto = await ricetta({ nome: 'Impasto per pizza (demo)', tipo: 'semilavorato' });
  await componi(impasto, [
    { materiaPrimaId: farina, quantita: 1, unita: 'kg' },
    { materiaPrimaId: olio, quantita: 30, unita: 'ml' },
  ]);
  const sugo = await ricetta({
    nome: 'Sugo di pomodoro (demo)',
    tipo: 'semilavorato',
    resaPercentuale: 70,
  });
  await componi(sugo, [
    { materiaPrimaId: materie.get('Pomodori (demo)'), quantita: 1, unita: 'kg' },
    { materiaPrimaId: olio, quantita: 50, unita: 'ml' },
    { materiaPrimaId: basilico, quantita: 10, unita: 'g' },
  ]);
  const pizza = await ricetta({
    nome: 'Pizza margherita (demo)',
    tipo: 'prodotto',
    pesoPorzioneG: 430,
    porzioniPerRicetta: 1,
  });
  await componi(pizza, [
    { sottoRicettaId: impasto, quantita: 250, unita: 'g' },
    { sottoRicettaId: sugo, quantita: 80, unita: 'g' },
    { materiaPrimaId: materie.get('Mozzarella (demo)'), quantita: 100, unita: 'g' },
  ]);
}
