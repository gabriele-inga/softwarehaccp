/**
 * Dati demo delle giacenze etichettate (F-146, corsia B): l'anticipo dell'avviso scelto
 * dall'azienda e tre preparazioni di fantasia con l'etichetta interna stampata, una scaduta, una
 * in scadenza e una con la data scritta a mano; una quarta già consumata. Le giacenze nascono
 * dalla stampa delle etichette (i ravioli le hanno già da demo/dati/etichette-interne.ts).
 */
import type { ContestoDemo } from './base.js';

export async function seminaGiacenze(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId } = ctx;
  const marco = ctx.cookie.get('marco@esempio.it') ?? '';
  const ahmed = ctx.cookie.get('ahmed@esempio.it') ?? '';
  // ESEMPIO – valore dimostrativo: l'anticipo lo decide l'azienda, nessun valore predefinito.
  await api.chiama('PUT', `${t}/giacenze/impostazioni`, { preavvisoGiorni: 1 }, marco);

  const lotti = await api.chiama<{ lotti: { id: string }[] }>(
    'GET',
    `${t}/sedi/${sedeId}/lotti`,
    undefined,
    ahmed,
  );
  const lottoId = lotti.corpo.lotti[0]?.id;
  if (!lottoId) return;
  const giorno = (delta: number) =>
    new Date(Date.now() + delta * 86_400_000).toLocaleDateString('sv-SE', {
      timeZone: 'Europe/Rome',
    });
  // ESEMPIO – valori dimostrativi: preparazioni e date di fantasia.
  const voci = [
    { nome: 'Brodo vegetale (demo)', giorniFa: 4, scadenza: giorno(-1) },
    { nome: 'Ragù di carne (demo)', giorniFa: 2, scadenza: giorno(1) },
    { nome: 'Salsa di pomodoro (demo)', giorniFa: 1, scadenza: null },
    { nome: 'Crema pasticcera (demo)', giorniFa: 1, scadenza: giorno(1), consumata: true },
  ];
  for (const v of voci) {
    const p = await api.chiama<{ id: string }>(
      'POST',
      `${t}/sedi/${sedeId}/preparazioni`,
      {
        nome: v.nome,
        preparataIl: new Date(Date.now() - v.giorniFa * 86_400_000).toISOString(),
        ingredienti: [{ lottoId }],
      },
      ahmed,
    );
    await api.chiama(
      'POST',
      `${t}/sedi/${sedeId}/preparazioni/${p.corpo.id}/etichette-interne`,
      { copie: 1, scadenza: v.scadenza },
      ahmed,
    );
    if (!v.consumata) continue;
    const aperte = await api.chiama<{ giacenze: { id: string; preparazioneId: string }[] }>(
      'GET',
      `${t}/sedi/${sedeId}/giacenze`,
      undefined,
      ahmed,
    );
    const g = aperte.corpo.giacenze.find((x) => x.preparazioneId === p.corpo.id);
    if (g)
      await api.chiama(
        'POST',
        `${t}/sedi/${sedeId}/giacenze/${g.id}/esito`,
        { esito: 'consumata' },
        ahmed,
      );
  }
}
