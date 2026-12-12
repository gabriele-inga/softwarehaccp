/**
 * F-174: manuale HACCP della sede demo. Marco carica il PDF (nasce in bozza nella categoria
 * "Manuale HACCP", che richiede l'approvazione) e Giulia lo approva con la firma.
 * Contenuto di pura dimostrazione: nessun valore, limite o frequenza.
 */
import { PASSWORD_DEMO, pdfDemo, type ContestoDemo } from './base.js';

export async function seminaManuali(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId, cookie } = ctx;
  const marco = cookie.get('marco@esempio.it') ?? '';
  const giulia = cookie.get('giulia@esempio.it') ?? '';
  const fileId = await api.carica(t, marco, {
    nome: 'Manuale HACCP - Trattoria da Esempio.pdf',
    mime: 'application/pdf',
    contenuto: pdfDemo('Manuale HACCP della sede - documento dimostrativo'),
    funzionalita: 'documenti',
    sedeId,
  });
  const manuale = await api.chiama<{
    documentoId: string;
    versione: { numero: number; stato: string } | null;
  }>(
    'POST',
    `${t}/sedi/${sedeId}/manuale-haccp`,
    { titolo: 'Manuale HACCP', fileId, note: 'Prima versione (dimostrativa)' },
    marco,
  );
  const dettaglio = await api.chiama<{ versioni: { id: string; stato: string }[] }>(
    'GET',
    `${t}/documenti/${manuale.corpo.documentoId}`,
    undefined,
    giulia,
  );
  const bozza = dettaglio.corpo.versioni.find((v) => v.stato === 'bozza');
  if (!bozza) return;
  const firma = await api.chiama<{ id: string }>(
    'POST',
    `${t}/firme`,
    {
      entitaTipo: 'documento_versione',
      entitaId: bozza.id,
      azione: 'approva',
      password: PASSWORD_DEMO,
    },
    giulia,
  );
  await api.chiama(
    'POST',
    `${t}/documenti/${manuale.corpo.documentoId}/versioni/${bozza.id}/esito`,
    { esito: 'approvata', firmaId: firma.corpo.id },
    giulia,
  );
}
