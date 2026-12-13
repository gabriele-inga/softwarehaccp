/**
 * F-206: chiude la filiera demo fino ai clienti. Il lotto di ravioli di oggi (che consuma la
 * mozzarella MZ-0915 e la ricotta RC-0912) viene spedito alla Gastronomia Rossi: cercando «MZ-0915»
 * in «Tracciabilità fino ai clienti» si vede l'albero lotto ricevuto → lotto prodotto → cliente.
 * Nessun lotto viene bloccato: il blocco si prova dalla pagina.
 */
import type { ContestoDemo } from './base.js';

export async function seminaTracciabilita(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId } = ctx;
  const marco = ctx.cookie.get('marco@esempio.it') ?? '';
  const ahmed = ctx.cookie.get('ahmed@esempio.it') ?? '';
  const lotti = (
    await api.chiama<{ lotti: { id: string; codice: string; prodottoIl: string }[] }>(
      'GET',
      `${t}/sedi/${sedeId}/lotti-produzione`,
      undefined,
      marco,
    )
  ).corpo.lotti;
  const diOggi = lotti.find((l) => l.codice !== 'RAV-PROVA-1');
  const clienti = (
    await api.chiama<{ clienti: { id: string; ragioneSociale: string }[] }>(
      'GET',
      `${t}/clienti-spedizioni`,
      undefined,
      marco,
    )
  ).corpo.clienti;
  const gastronomia = clienti.find((c) => c.ragioneSociale === 'Gastronomia Rossi (demo)');
  if (!diOggi || !gastronomia) return;
  await api.chiama(
    'POST',
    `${t}/sedi/${sedeId}/spedizioni`,
    {
      clienteId: gastronomia.id,
      speditaIl: new Date().toISOString().slice(0, 10),
      documento: 'DDT 2/2026 (demo)',
      righe: [{ lottoProduzioneId: diOggi.id, quantita: 1 }],
    },
    ahmed,
  );
}
