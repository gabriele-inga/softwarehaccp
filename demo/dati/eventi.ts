/**
 * F-223: registri a evento della sede demo (scongelamento, mantenimento a caldo/esposizione,
 * trasporto). La consulente crea i punti dai template, senza limiti; Ahmed registra uno
 * scongelamento e un mantenimento collegato alla preparazione dei ravioli, e il trasporto della
 * teglia gratinata. Orari e temperature sono valori dimostrativi, non indicazioni normative.
 */
import { randomUUID } from 'node:crypto';
import type { ContestoDemo } from './base.js';

/** Data e ora locali "AAAA-MM-GGTHH:MM" di `ore` ore fa (fuso del processo, solo demo). */
function oreFa(ore: number): string {
  const d = new Date(Date.now() - ore * 3_600_000);
  const due = (n: number) => String(n).padStart(2, '0');
  return `${String(d.getFullYear())}-${due(d.getMonth() + 1)}-${due(d.getDate())}T${due(d.getHours())}:${due(d.getMinutes())}`;
}

export async function seminaEventi(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId, cookie, locali } = ctx;
  const rossi = cookie.get('rossi@esempio.it') ?? '';
  const ahmed = cookie.get('ahmed@esempio.it') ?? '';

  const punti = new Map<string, string>();
  for (const [template, nome, locale] of [
    ['scongelamento', 'Scongelamento in cella', 'Cucina'],
    ['mantenimento', 'Bagnomaria del pass', 'Cucina'],
    ['trasporto', 'Furgone per il catering', undefined],
  ] as const) {
    const creati = await api.chiama<{ punti: { id: string }[] }>(
      'POST',
      `${t}/sedi/${sedeId}/punti-controllo/guidata`,
      { template, apparecchi: [{ nome, ...(locale ? { localeId: locali.get(locale) } : {}) }] },
      rossi,
    );
    const id = creati.corpo.punti[0]?.id;
    if (!id) continue;
    // A evento e senza limiti: tempi e temperature li definisce il consulente, se servono.
    await api.chiama(
      'PATCH',
      `${t}/sedi/${sedeId}/punti-controllo/${id}`,
      { frequenza: { tipo: 'a_evento' }, valoriEsempio: true },
      rossi,
    );
    punti.set(template, id);
  }

  const scongelamento = punti.get('scongelamento');
  const mantenimento = punti.get('mantenimento');
  const trasporto = punti.get('trasporto');
  if (!scongelamento || !mantenimento || !trasporto) return;
  const { lotti = [] } = (
    await api.chiama<{ lotti?: { id: string; origine: string; nome: string }[] }>(
      'GET',
      `${t}/sedi/${sedeId}/punti-controllo/${mantenimento}/compilazione`,
      undefined,
      ahmed,
    )
  ).corpo;
  const preparazione = (nome: string) => {
    const l = lotti.find((x) => x.origine === 'preparazione' && x.nome === nome);
    return l ? { lotto_origine: { id: l.id, origine: 'preparazione', codice: '', nome: '' } } : {};
  };
  const registra = (puntoId: string, valori: object) =>
    api.chiama(
      'POST',
      `${t}/sedi/${sedeId}/registrazioni`,
      { id: randomUUID(), puntoId, eseguitaIl: new Date().toISOString(), valori },
      ahmed,
    );

  // ESEMPIO – valore dimostrativo: orari e temperature della demo.
  await registra(scongelamento, {
    prodotto: 'Gamberi surgelati (demo)',
    metodo: 'In frigorifero',
    apparecchio: 'Cella frigorifera',
    inizio: oreFa(20),
    fine: oreFa(6),
    temperatura_fine: 3,
  });
  await registra(mantenimento, {
    modalita: 'Mantenimento a caldo',
    prodotto: 'Ravioli ricotta e mozzarella (demo)',
    ...preparazione('Ravioli ricotta e mozzarella (demo)'),
    apparecchio: 'Bagnomaria',
    inizio: oreFa(2),
    temperatura_inizio: 72,
    fine: oreFa(1),
    temperatura_fine: 68,
    residuo: 'Nessun residuo',
  });
  await registra(trasporto, {
    prodotto: 'Teglia di ravioli gratinati (demo)',
    ...preparazione('Teglia di ravioli gratinati (demo)'),
    mezzo: 'Furgone con contenitori isotermici',
    destinazione: 'Rinfresco in sala parrocchiale (demo)',
    partenza: oreFa(1),
    arrivo: oreFa(0.5),
    mezzo_pulito: true,
  });
}
