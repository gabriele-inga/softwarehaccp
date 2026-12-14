/**
 * F-226: planimetrie dei locali della sede demo. La cucina riusa l'immagine della planimetria
 * della sede (infestanti, F-042) con attrezzature, un punto di controllo, una nota e le frecce
 * di materie prime, sporco/pulito e rifiuti; il magazzino è disegnato su un foglio bianco.
 * Disegno di pura dimostrazione: posizioni e percorsi non descrivono un locale reale.
 */
import type { ContestoDemo } from './base.js';

export async function seminaPlanimetrie(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId, cookie, locali } = ctx;
  const rossi = cookie.get('rossi@esempio.it') ?? '';
  const base = `${t}/sedi/${sedeId}`;
  const { planimetriaSedeFileId } = (
    await api.chiama<{ planimetriaSedeFileId: string | null }>(
      'GET',
      `${base}/planimetrie`,
      undefined,
      rossi,
    )
  ).corpo;
  const attrezzature = (
    await api.chiama<{ attrezzature: { id: string; nome: string }[] }>(
      'GET',
      `${base}/attrezzature`,
      undefined,
      rossi,
    )
  ).corpo.attrezzature;
  const punti = (
    await api.chiama<{ punti: { id: string; nome: string }[] }>(
      'GET',
      `${base}/punti-controllo`,
      undefined,
      rossi,
    )
  ).corpo.punti;
  const attrezzatura = (nome: string) => attrezzature.find((a) => a.nome === nome)?.id;
  const punto = (nome: string) => punti.find((p) => p.nome === nome)?.id;
  const marcatore = (
    id: string,
    tipo: 'attrezzatura' | 'punto',
    riferimentoId: string | undefined,
    x: number,
    y: number,
  ) => (riferimentoId ? [{ id, tipo, riferimentoId, etichetta: null, x, y }] : []);

  const cucina = locali.get('Cucina');
  if (cucina)
    // ESEMPIO – valore dimostrativo: posizioni e percorsi servono solo alla demo.
    await api.chiama(
      'PUT',
      `${base}/locali/${cucina}/planimetria`,
      {
        fileId: planimetriaSedeFileId,
        // L'immagine demo è 320 × 200 pixel.
        proporzione: planimetriaSedeFileId ? 0.625 : 0.7,
        marcatori: [
          ...marcatore('frigo-carni', 'attrezzatura', attrezzatura('Frigo carni'), 0.08, 0.6),
          ...marcatore(
            'frigo-latticini',
            'attrezzatura',
            attrezzatura('Frigo latticini'),
            0.08,
            0.75,
          ),
          ...marcatore('friggitrice', 'attrezzatura', attrezzatura('Friggitrice'), 0.35, 0.2),
          ...marcatore('abbattitore', 'punto', punto('Abbattitore'), 0.35, 0.75),
          {
            id: 'lavaggio',
            tipo: 'nota',
            riferimentoId: null,
            etichetta: 'Zona lavaggio stoviglie',
            x: 0.75,
            y: 0.25,
          },
        ],
        flussi: [
          {
            id: 'materie-prime',
            tipo: 'materie_prime',
            etichetta: 'Dal ricevimento ai frigoriferi',
            punti: [
              { x: 0.02, y: 0.3 },
              { x: 0.2, y: 0.3 },
              { x: 0.2, y: 0.6 },
            ],
          },
          {
            id: 'sporco',
            tipo: 'sporco',
            etichetta: 'Stoviglie dalla sala al lavaggio',
            punti: [
              { x: 0.95, y: 0.9 },
              { x: 0.75, y: 0.9 },
              { x: 0.75, y: 0.35 },
            ],
          },
          {
            id: 'pulito',
            tipo: 'pulito',
            etichetta: 'Stoviglie pulite verso la cucina',
            punti: [
              { x: 0.65, y: 0.2 },
              { x: 0.45, y: 0.2 },
            ],
          },
          {
            id: 'rifiuti',
            tipo: 'rifiuti',
            etichetta: 'Verso il deposito rifiuti',
            punti: [
              { x: 0.4, y: 0.4 },
              { x: 0.6, y: 0.6 },
              { x: 0.97, y: 0.6 },
            ],
          },
        ],
        note: 'Planimetria dimostrativa: da sostituire con la pianta reale del locale.',
      },
      rossi,
    );

  const magazzino = locali.get('Magazzino');
  if (magazzino)
    await api.chiama(
      'PUT',
      `${base}/locali/${magazzino}/planimetria`,
      {
        fileId: null,
        proporzione: 0.7,
        marcatori: [
          ...marcatore('congelatore', 'attrezzatura', attrezzatura('Congelatore 1'), 0.8, 0.3),
          {
            id: 'scaffali',
            tipo: 'nota',
            riferimentoId: null,
            etichetta: 'Scaffalature secco',
            x: 0.3,
            y: 0.5,
          },
        ],
        flussi: [
          {
            id: 'ingresso',
            tipo: 'materie_prime',
            etichetta: 'Ingresso merci',
            punti: [
              { x: 0.05, y: 0.9 },
              { x: 0.3, y: 0.65 },
            ],
          },
        ],
        note: null,
      },
      rossi,
    );
}
