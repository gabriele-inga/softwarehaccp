/**
 * F-244: una simulazione di richiamo già chiusa nel registro (lotto di mozzarella MZ-0915, con
 * l'esito e il tempo impiegato). Nessun lotto bloccato: ritiri e richiami si provano dalla pagina.
 */
import type { ContestoDemo } from './base.js';

export async function seminaRichiami(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId } = ctx;
  const marco = ctx.cookie.get('marco@esempio.it') ?? '';
  const trovati = (
    await api.chiama<{ lottiMateria: { id: string; codice: string }[] }>(
      'GET',
      `${t}/sedi/${sedeId}/tracciabilita/cerca?q=MZ-0915`,
      undefined,
      marco,
    )
  ).corpo.lottiMateria;
  const mozzarella = trovati.find((l) => l.codice === 'MZ-0915');
  if (!mozzarella) return;
  const aperto = await api.chiama<{ id: string }>(
    'POST',
    `${t}/sedi/${sedeId}/richiami`,
    {
      tipo: 'simulazione',
      lottoId: mozzarella.id,
      motivo: 'Prova periodica della procedura di richiamo (demo)',
    },
    marco,
  );
  await api.chiama(
    'POST',
    `${t}/sedi/${sedeId}/richiami/${aperto.corpo.id}/chiusura`,
    {
      esito:
        'Lotto di ravioli e cliente (Gastronomia Rossi) individuati; recapiti verificati (demo).',
    },
    marco,
  );
}
