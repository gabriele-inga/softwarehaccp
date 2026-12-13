/**
 * F-240: codice lotto interno dei lotti ricevuti. Marco imposta il formato e i codici di
 * mozzarella e ricotta; Ahmed registra un nuovo ricevimento di mozzarella e il lotto prende
 * da solo il codice interno (es. «MP261212-MOZ-01»), cercabile anche nella tracciabilità.
 */
import { randomUUID } from 'node:crypto';
import type { ContestoDemo } from './base.js';

export async function seminaCodiciLottoMaterie(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId } = ctx;
  const marco = ctx.cookie.get('marco@esempio.it') ?? '';
  const ahmed = ctx.cookie.get('ahmed@esempio.it') ?? '';
  // ESEMPIO – valore dimostrativo: il formato lo sceglie l'azienda.
  await api.chiama(
    'PUT',
    `${t}/codici-lotto/materie/formato`,
    { formato: 'MP{AA}{MM}{GG}-{PROD}-{NN}', azzeramento: 'giorno', perProdotto: true },
    marco,
  );
  const materie = (
    await api.chiama<{ materie: { id: string; nome: string }[] }>(
      'GET',
      `${t}/materie-prime`,
      undefined,
      marco,
    )
  ).corpo.materie;
  const id = (nome: string) => materie.find((m) => m.nome === nome)?.id;
  const mozzarella = id('Mozzarella (demo)');
  const ricotta = id('Ricotta (demo)');
  if (!mozzarella || !ricotta) return;
  await api.chiama('PUT', `${t}/codici-lotto/materie/${mozzarella}`, { codice: 'MOZ' }, marco);
  await api.chiama('PUT', `${t}/codici-lotto/materie/${ricotta}`, { codice: 'RIC' }, marco);

  const punti = (
    await api.chiama<{ punti: { id: string; nome: string }[] }>(
      'GET',
      `${t}/sedi/${sedeId}/punti-controllo`,
      undefined,
      marco,
    )
  ).corpo.punti;
  const fornitori = (
    await api.chiama<{ fornitori: { id: string; ragioneSociale: string }[] }>(
      'GET',
      `${t}/fornitori`,
      undefined,
      marco,
    )
  ).corpo.fornitori;
  const punto = punti.find((p) => p.nome === 'Ricevimento merci');
  const latteria = fornitori.find((f) => f.ragioneSociale === 'Latteria Val di Sole (demo)');
  if (!punto || !latteria) return;
  const ricevimentoId = randomUUID();
  await api.chiama(
    'POST',
    `${t}/sedi/${sedeId}/registrazioni`,
    {
      id: ricevimentoId,
      puntoId: punto.id,
      eseguitaIl: new Date(Date.now() - 2 * 3_600_000).toISOString(),
      valori: {
        fornitore: { id: latteria.id, nome: '' },
        prodotto: 'Latticini',
        lotto: 'LV-2026-11',
        imballo_integro: true,
        etichetta_presente: true,
        ddt_presente: true,
      },
    },
    ahmed,
  );
  const scadenza = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  await api.chiama(
    'POST',
    `${t}/sedi/${sedeId}/registrazioni/${ricevimentoId}/lotti`,
    { righe: [{ materiaPrimaId: mozzarella, codice: 'MZ-0916', scadenza, quantita: 3 }] },
    ahmed,
  );
}
