/**
 * F-173: storico di pulizie e sanificazioni per addetto. Due settimane di esecuzioni delle voci
 * del piano pulizie (create in `haccp.ts`) registrate a turno da Ahmed, Giulia e Marco, con due
 * inserimenti tardivi. Orari e turni di pura fantasia per la demo, non indicazioni.
 */
import { randomUUID } from 'node:crypto';
import type { ContestoDemo } from './base.js';

interface VoceDemo {
  superficie: string;
  attivita: 'pulizia' | 'sanificazione';
  puntoId: string;
  prodotto: string | null;
}

export async function seminaPulizie(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId, cookie } = ctx;
  const marco = cookie.get('marco@esempio.it') ?? '';
  const addetti = ['ahmed@esempio.it', 'giulia@esempio.it', 'marco@esempio.it'].map(
    (e) => cookie.get(e) ?? '',
  );
  const piano = await api.chiama<{ voci: VoceDemo[] }>(
    'GET',
    `${t}/sedi/${sedeId}/piano-pulizie`,
    undefined,
    marco,
  );
  const voci = piano.corpo.voci;
  const registra = (v: VoceDemo, oreFa: number, chi: string, motivoRitardo?: string) =>
    api.chiama(
      'POST',
      `${t}/sedi/${sedeId}/registrazioni`,
      {
        id: randomUUID(),
        puntoId: v.puntoId,
        eseguitaIl: new Date(Date.now() - oreFa * 3_600_000).toISOString(),
        valori: { eseguita: true, ...(v.prodotto ? { prodotto: v.prodotto } : {}) },
        ...(motivoRitardo ? { motivoRitardo } : {}),
      },
      chi,
    );

  // Dal 14° al 2° giorno fa: pulizie ogni sera, sanificazioni a giorni alterni; l'addetto
  // cambia a turno.
  for (let giorno = 14; giorno >= 2; giorno--) {
    for (const [k, v] of voci.entries()) {
      if (v.attivita === 'sanificazione' && giorno % 2 === 1) continue;
      const chi = addetti[(giorno + k) % addetti.length] ?? marco;
      await registra(v, giorno * 24 + 1 + (k % 3), chi);
    }
  }

  // Due inserimenti tardivi (pulizie fatte ma segnate il giorno dopo, con il motivo).
  // ESEMPIO – valore dimostrativo: soglia della sede impostata solo per questi due inserimenti
  // e poi tolta (dati.ts la imposta di nuovo alla fine del caricamento).
  await api.chiama('PATCH', `${t}/sedi/${sedeId}`, { sogliaTardivaMinuti: 120 }, marco);
  const ahmed = addetti[0] ?? marco;
  const [prima, seconda] = voci.filter((v) => v.attivita === 'pulizia');
  if (prima) await registra(prima, 30, ahmed, 'Dimenticata a fine turno, segnata il giorno dopo');
  if (seconda) await registra(seconda, 28, ahmed, 'Tablet scarico durante la chiusura');
  await api.chiama('PATCH', `${t}/sedi/${sedeId}`, { sogliaTardivaMinuti: null }, marco);
}
