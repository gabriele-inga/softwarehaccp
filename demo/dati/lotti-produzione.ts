/**
 * F-204: formato dei codici lotto e lotti di produzione della sede demo. Il formato è un valore
 * dimostrativo (nessuna norma ne fissa uno): codice prodotto, anno a 2 cifre, giorno dell'anno e
 * progressivo giornaliero. Un lotto generato dal formato con i lotti ricevuti consumati, uno con
 * codice inserito a mano e rilasciato.
 */
import type { ContestoDemo } from './base.js';

export async function seminaLottiProduzione(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId } = ctx;
  const marco = ctx.cookie.get('marco@esempio.it') ?? '';
  const ahmed = ctx.cookie.get('ahmed@esempio.it') ?? '';
  // ESEMPIO – valore dimostrativo: il formato lo sceglie l'azienda.
  await api.chiama(
    'PUT',
    `${t}/codici-lotto/formato`,
    { formato: '{PROD}{AA}{GGG}-{NN}', azzeramento: 'giorno', perProdotto: false },
    marco,
  );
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
  await api.chiama('PUT', `${t}/codici-lotto/prodotti/${ravioli.id}`, { codice: 'RAV' }, marco);

  const lotti = (
    await api.chiama<{ lotti: { id: string; codice: string }[] }>(
      'GET',
      `${t}/sedi/${sedeId}/lotti?giacenza=true`,
      undefined,
      marco,
    )
  ).corpo.lotti;
  const lotto = (codice: string) => lotti.find((l) => l.codice === codice)?.id;
  const oggi = new Date().toISOString().slice(0, 10);
  const ieri = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const consumi = [
    { lottoId: lotto('MZ-0915'), quantita: 1.5 },
    { lottoId: lotto('RC-0912'), quantita: 1 },
  ].filter((c) => c.lottoId);

  // Lotto con codice inserito a mano, già rilasciato (ieri).
  await api.chiama(
    'POST',
    `${t}/sedi/${sedeId}/lotti-produzione`,
    {
      ricettaId: ravioli.id,
      prodottoIl: ieri,
      quantita: 40,
      unita: 'pz',
      codice: 'RAV-PROVA-1',
      confezioni: 4,
      linea: 'Laboratorio pasta fresca',
      stato: 'rilasciato',
      note: 'Lotto di prova (demo)',
    },
    marco,
  );
  // Lotto di oggi con il codice generato dal formato e i lotti ricevuti consumati.
  await api.chiama(
    'POST',
    `${t}/sedi/${sedeId}/lotti-produzione`,
    {
      ricettaId: ravioli.id,
      prodottoIl: oggi,
      quantita: 2.5,
      unita: 'kg',
      confezioni: 10,
      linea: 'Laboratorio pasta fresca',
      consumi,
    },
    ahmed,
  );
}
