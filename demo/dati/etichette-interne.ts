/**
 * Dati demo delle etichette interne (F-103, corsia B): durata e conservazione di fantasia per i
 * ravioli della demo e una stampa di Ahmed. Durate e temperature reali le stabilisce l'azienda.
 * F-144: una bonifica del salmone (registrazione F-147) da collegare all'etichetta.
 * F-145: due formati di stampa (foglio A4 da 24 e rotolo) presi dai modelli, da adattare.
 */
import { randomUUID } from 'node:crypto';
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
  // ESEMPIO – valore dimostrativo: misure dei modelli di F-145 (packages/shared/src/formati-stampa.ts);
  // l'azienda usa quelle scritte sulla confezione delle sue etichette.
  const formati = [
    {
      nome: 'A4 · 24 etichette 70 × 37 mm (demo)',
      tipo: 'foglio',
      paginaLarghezzaMm: 210,
      paginaAltezzaMm: 297,
      etichettaLarghezzaMm: 70,
      etichettaAltezzaMm: 37,
      colonne: 3,
      righe: 8,
      margineAltoMm: 0.5,
      margineSinistroMm: 0,
      spazioColonneMm: 0,
      spazioRigheMm: 0,
    },
    {
      // F-307: posti dove entra l'etichetta di prodotto completa (105 × 148 mm).
      nome: 'A4 · 4 etichette 105 × 148,5 mm (demo)',
      tipo: 'foglio',
      paginaLarghezzaMm: 210,
      paginaAltezzaMm: 297,
      etichettaLarghezzaMm: 105,
      etichettaAltezzaMm: 148.5,
      colonne: 2,
      righe: 2,
      margineAltoMm: 0,
      margineSinistroMm: 0,
      spazioColonneMm: 0,
      spazioRigheMm: 0,
    },
    {
      nome: 'Rotolo 62 × 29 mm (demo)',
      tipo: 'rotolo',
      paginaLarghezzaMm: 62,
      paginaAltezzaMm: 29,
      etichettaLarghezzaMm: 62,
      etichettaAltezzaMm: 29,
      colonne: 1,
      righe: 1,
      margineAltoMm: 0,
      margineSinistroMm: 0,
      spazioColonneMm: 0,
      spazioRigheMm: 0,
    },
  ];
  for (const f of formati) await api.chiama('POST', `${t}/etichette/formati`, f, marco);
  if (!ravioli) return;
  // ESEMPIO – valore dimostrativo: composizione dei ravioli, così gli allergeni arrivano
  // sull'etichetta e le preparazioni propongono i lotti di ricotta e mozzarella (F-315).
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

  // F-144: bonifica del salmone sul punto «Bonifica prodotti ittici» della demo (F-147).
  const punti = await api.chiama<{ punti: { id: string; nome: string }[] }>(
    'GET',
    `${t}/sedi/${sedeId}/punti-controllo`,
    undefined,
    marco,
  );
  const bonifica = punti.corpo.punti.find((x) => x.nome.includes('Bonifica prodotti ittici'));
  if (!bonifica) return;
  const ora = (oreFa: number) => {
    const d = new Date(Date.now() - oreFa * 3_600_000);
    // Data e ora locali come le scrive il modulo (fuso della demo: Europe/Rome).
    return d.toLocaleString('sv-SE', { timeZone: 'Europe/Rome' }).slice(0, 16).replace(' ', 'T');
  };
  // ESEMPIO – valore dimostrativo (temperature e tempi del trattamento).
  await api.chiama(
    'POST',
    `${t}/sedi/${sedeId}/registrazioni`,
    {
      id: randomUUID(),
      puntoId: bonifica.id,
      eseguitaIl: new Date().toISOString(),
      valori: {
        prodotto: 'Salmone per tartare (demo)',
        lotto: 'SA-1211',
        inizio: ora(26),
        temperatura_iniziale: 3,
        fine: ora(1),
        temperatura_finale: -21,
        esito: 'Completato',
      },
    },
    ahmed,
  );
}
