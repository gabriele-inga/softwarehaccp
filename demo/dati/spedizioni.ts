/**
 * F-205: clienti delle spedizioni e una spedizione del lotto di ravioli «RAV-PROVA-1» della sede
 * demo (dopo i lotti di produzione di F-204). Nomi, indirizzi e contatti sono inventati.
 */
import type { ContestoDemo } from './base.js';

export async function seminaSpedizioni(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId } = ctx;
  const marco = ctx.cookie.get('marco@esempio.it') ?? '';
  const ahmed = ctx.cookie.get('ahmed@esempio.it') ?? '';
  const cliente = async (dati: Record<string, string>) =>
    (await api.chiama<{ id: string }>('POST', `${t}/clienti-spedizioni`, dati, marco)).corpo.id;
  const bar = await cliente({
    ragioneSociale: 'Bar Centrale (demo)',
    indirizzo: 'Piazza Castello 1',
    cap: '10100',
    citta: 'Torino',
    provincia: 'TO',
    email: 'ordini@bar-centrale.example',
    telefono: '011 0000000',
    referente: 'Laura Neri',
  });
  await cliente({
    ragioneSociale: 'Gastronomia Rossi (demo)',
    citta: 'Asti',
    provincia: 'AT',
    email: 'info@gastronomia-rossi.example',
  });

  const lotti = (
    await api.chiama<{ lotti: { id: string; codice: string }[] }>(
      'GET',
      `${t}/sedi/${sedeId}/lotti-produzione`,
      undefined,
      marco,
    )
  ).corpo.lotti;
  const ravioli = lotti.find((l) => l.codice === 'RAV-PROVA-1');
  if (!ravioli) return;
  await api.chiama(
    'POST',
    `${t}/sedi/${sedeId}/spedizioni`,
    {
      clienteId: bar,
      speditaIl: new Date().toISOString().slice(0, 10),
      documento: 'DDT 1/2026 (demo)',
      righe: [{ lottoProduzioneId: ravioli.id, quantita: 12 }],
    },
    ahmed,
  );
}
