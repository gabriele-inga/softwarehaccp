/**
 * Dati demo delle etichette interne (F-103, corsia B): durata e conservazione di fantasia per i
 * ravioli della demo e una stampa di Ahmed. Durate e temperature reali le stabilisce l'azienda.
 */
import type { ContestoDemo } from './base.js';

export async function seminaEtichetteInterne(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId } = ctx;
  const marco = ctx.cookie.get('marco@esempio.it') ?? '';
  const ahmed = ctx.cookie.get('ahmed@esempio.it') ?? '';
  const ricette = await api.chiama<{ ricette: { id: string; nome: string }[] }>(
    'GET',
    `${t}/ricette`,
    undefined,
    marco,
  );
  const ravioli = ricette.corpo.ricette.find(
    (r) => r.nome === 'Ravioli ricotta e mozzarella (demo)',
  );
  if (!ravioli) return;
  // ESEMPIO – valore dimostrativo: composizione dei ravioli, così gli allergeni arrivano
  // sull'etichetta (la ricetta della demo F-142 ha solo l'elenco degli ingredienti).
  const righe = ['Ricotta (demo)', 'Mozzarella (demo)']
    .map((n) => ctx.materie.get(n))
    .filter((id) => id !== undefined)
    .map((materiaPrimaId) => ({ materiaPrimaId, quantita: 500, unita: 'g' }));
  await api.chiama('PUT', `${t}/ricette/${ravioli.id}/composizione`, { righe }, marco);
  // ESEMPIO – valore dimostrativo (durata e conservazione).
  await api.chiama(
    'PUT',
    `${t}/ricette/${ravioli.id}/durata-interna`,
    { giorni: 2, conservazione: 'In frigorifero (demo)' },
    marco,
  );
  const preparazioni = await api.chiama<{
    preparazioni: { id: string; nome: string }[];
  }>('GET', `${t}/sedi/${sedeId}/preparazioni`, undefined, ahmed);
  const p = preparazioni.corpo.preparazioni.find(
    (x) => x.nome === 'Ravioli ricotta e mozzarella (demo)',
  );
  if (!p) return;
  await api.chiama(
    'POST',
    `${t}/sedi/${sedeId}/preparazioni/${p.id}/etichette-interne`,
    { copie: 2 },
    ahmed,
  );
}
