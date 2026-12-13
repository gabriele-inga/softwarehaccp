/**
 * F-207: costi d'acquisto dei lotti di ricotta e mozzarella e parametri del food cost dei ravioli
 * (la composizione la dà demo/dati/etichette-interne.ts, corsia B: si vede completa dopo il seme).
 * La pizza resta con pomodori e basilico senza costo: si vede come "dati incompleti".
 */
import type { ContestoDemo } from './base.js';

export async function seminaFoodCost(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId } = ctx;
  const marco = ctx.cookie.get('marco@esempio.it') ?? '';
  const lotti = (
    await api.chiama<{ lotti: { id: string; codice: string }[] }>(
      'GET',
      `${t}/sedi/${sedeId}/lotti`,
      undefined,
      marco,
    )
  ).corpo.lotti;
  // ESEMPIO – valore dimostrativo (prezzi d'acquisto per kg).
  const costi: Record<string, number> = { 'MZ-0915': 11.8, 'MZ-0916': 12.2, 'RC-0912': 7.5 };
  for (const l of lotti) {
    const costoUnitario = costi[l.codice];
    if (costoUnitario === undefined) continue;
    await api.chiama(
      'PUT',
      `${t}/sedi/${sedeId}/lotti/${l.id}/costo`,
      { costoUnitario, unita: 'kg' },
      marco,
    );
  }
  const ricette = (
    await api.chiama<{ ricette: { id: string; nome: string }[] }>(
      'GET',
      `${t}/ricette`,
      undefined,
      marco,
    )
  ).corpo.ricette;
  const ravioli = ricette.find((r) => r.nome === 'Ravioli ricotta e mozzarella (demo)');
  if (!ravioli) return;
  // ESEMPIO – valore dimostrativo: costi, margine obiettivo e prezzo sono di fantasia; IVA e
  // margine li sceglie l'azienda.
  await api.chiama(
    'PUT',
    `${t}/food-cost/${ravioli.id}`,
    {
      manodoperaKg: 3,
      energiaKg: 0.4,
      speseGeneraliPerc: 10,
      imballoPezzo: null,
      etichettaPezzo: null,
      margineObiettivoPerc: 65,
      ivaPerc: 10,
      prezzoAttuale: 22,
    },
    marco,
  );
}
