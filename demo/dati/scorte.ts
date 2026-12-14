/**
 * F-241: durata e scorta minima delle materie prime nella sede demo. Durata e minimi li decide
 * l'azienda: qui solo valori di pura dimostrazione, nessun valore HACCP.
 */
import type { ContestoDemo } from './base.js';

export async function seminaScorte(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId, cookie } = ctx;
  const marco = cookie.get('marco@esempio.it') ?? '';
  const elenco = await api.chiama<{ materie: { id: string; nome: string }[] }>(
    'GET',
    `${t}/materie-prime`,
    undefined,
    marco,
  );
  const id = (nome: string) => elenco.corpo.materie.find((m) => m.nome === nome)?.id;
  const mozzarella = id('Mozzarella (demo)');
  const ricotta = id('Ricotta (demo)');
  if (mozzarella) {
    // ESEMPIO – valore dimostrativo: la durata la decide l'azienda.
    await api.chiama('PATCH', `${t}/materie-prime/${mozzarella}`, { durataGiorni: 7 }, marco);
    // ESEMPIO – valore dimostrativo: con 6,5 kg residui (MZ-0915 e MZ-0916 ricevuti, meno 1,5 kg
    // usati nei lotti di produzione, issue #186) risulta sotto scorta (riquadro del cruscotto di
    // produzione, F-250).
    await api.chiama(
      'PUT',
      `${t}/sedi/${sedeId}/scorte-minime/${mozzarella}`,
      { minimo: 10, unita: 'kg' },
      marco,
    );
  }
  if (ricotta) {
    // ESEMPIO – valore dimostrativo.
    await api.chiama(
      'PUT',
      `${t}/sedi/${sedeId}/scorte-minime/${ricotta}`,
      { minimo: 1, unita: 'kg' },
      marco,
    );
  }
}
