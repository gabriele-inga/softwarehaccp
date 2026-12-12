/**
 * F-220: disponibilità alla manipolazione nella demo. Un addetto senza account è segnato non
 * disponibile da ieri (periodo in corso) e uno ha un periodo già chiuso, per mostrare lo storico.
 * Nessun dato sanitario: solo motivo generico e date (docs/ricerche/F-220-igiene-personale.md).
 */
import type { ContestoDemo } from './base.js';

function giorno(delta: number): string {
  const d = new Date();
  d.setDate(d.getDate() + delta);
  return d.toISOString().slice(0, 10);
}

export async function seminaIgiene(ctx: ContestoDemo): Promise<void> {
  const { api, t, cookie, addetti } = ctx;
  const giulia = cookie.get('giulia@esempio.it') ?? '';
  const url = `${t}/personale/disponibilita`;
  // ESEMPIO – valore dimostrativo: periodo chiuso di Sara (indumenti non adeguati, un giorno).
  const chiuso = await api.chiama<{ id: string }>(
    'POST',
    url,
    { addettoId: addetti.get('Sara'), motivo: 'abbigliamento', dal: giorno(-20) },
    giulia,
  );
  await api.chiama('POST', `${url}/${chiuso.corpo.id}/chiudi`, { al: giorno(-19) }, giulia);
  // ESEMPIO – valore dimostrativo: Luca non disponibile da ieri (ferita non protetta).
  await api.chiama(
    'POST',
    url,
    { addettoId: addetti.get('Luca'), motivo: 'ferita_non_protetta', dal: giorno(-1) },
    giulia,
  );
}
