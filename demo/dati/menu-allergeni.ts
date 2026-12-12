/**
 * Dati demo del menu allergeni (F-320, corsia B): una carta con la pizza e il sugo, per mostrare
 * il cartello e la scheda allergeni. La sostituzione è un testo di fantasia.
 */
import type { ContestoDemo } from './base.js';

export async function seminaMenuAllergeni(ctx: ContestoDemo): Promise<void> {
  const { api, t } = ctx;
  const marco = ctx.cookie.get('marco@esempio.it') ?? '';
  const elenco = await api.chiama<{ ricette: { id: string; nome: string }[] }>(
    'GET',
    `${t}/ricette`,
    undefined,
    marco,
  );
  const id = (nome: string) => elenco.corpo.ricette.find((r) => r.nome === nome)?.id;
  const pizza = id('Pizza margherita (demo)');
  const sugo = id('Sugo di pomodoro (demo)');
  if (!pizza || !sugo) return;
  // ESEMPIO – valore dimostrativo.
  await api.chiama(
    'POST',
    `${t}/allergeni/menu`,
    {
      nome: 'Carta della pizzeria (demo)',
      note: 'Per informazioni sugli allergeni chiedere al personale.',
      voci: [
        { ricettaId: pizza, sostituzioni: 'Mozzarella senza lattosio su richiesta (demo)' },
        { ricettaId: sugo, sostituzioni: null },
      ],
    },
    marco,
  );
}
