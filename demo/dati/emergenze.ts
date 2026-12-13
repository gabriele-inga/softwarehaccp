/**
 * F-209: due tipi di emergenza scritti dall'azienda demo (passi, contatti, chi avvisare) e
 * un'emergenza di prova attivata da Ahmed, con un passo fatto, una nota e la chiusura di Marco.
 * Passi e contatti sono di fantasia: le procedure le decide l'azienda
 * (docs/ricerche/F-209-emergenze.md).
 */
import type { ContestoDemo } from './base.js';

export async function seminaEmergenze(ctx: ContestoDemo): Promise<void> {
  const { api, t, sedeId } = ctx;
  const marco = ctx.cookie.get('marco@esempio.it') ?? '';
  const ahmed = ctx.cookie.get('ahmed@esempio.it') ?? '';
  // ESEMPIO – valore dimostrativo (nomi, passi e contatti).
  const freddo = await api.chiama<{ id: string }>(
    'POST',
    `${t}/emergenze/tipi`,
    {
      nome: 'Guasto del freddo o blackout (demo)',
      descrizione: 'Frigorifero o cella fuori temperatura, oppure mancanza di corrente.',
      passi: [
        {
          testo: 'Tieni chiuse le porte di frigoriferi e celle',
          responsabile: 'Chi se ne accorge',
        },
        { testo: 'Misura e annota la temperatura degli alimenti', responsabile: 'Cuoco' },
        { testo: 'Chiama il tecnico del freddo', responsabile: 'Responsabile di sala' },
      ],
      contatti: 'Tecnico del freddo: 000 0000000 (demo)\nConsulente HACCP: 000 1111111 (demo)',
      gravitaId: null,
      ruoliAvviso: ['responsabile_haccp', 'admin'],
      tracciabilita: false,
      attivo: true,
    },
    marco,
  );
  await api.chiama(
    'POST',
    `${t}/emergenze/tipi`,
    {
      nome: 'Sospetta contaminazione o intossicazione (demo)',
      descrizione: null,
      passi: [
        { testo: 'Metti da parte il prodotto sospetto, senza buttarlo', responsabile: null },
        { testo: 'Cerca i lotti coinvolti e i clienti', responsabile: 'Responsabile HACCP' },
      ],
      contatti: 'Consulente HACCP: 000 1111111 (demo)',
      gravitaId: null,
      ruoliAvviso: ['responsabile_haccp', 'admin', 'consulente'],
      tracciabilita: true,
      attivo: true,
    },
    marco,
  );
  const attivata = await api.chiama<{ id: string }>(
    'POST',
    `${t}/sedi/${sedeId}/emergenze`,
    {
      tipoId: freddo.corpo.id,
      motivo: 'Prova della procedura: cella positiva a 9 °C all’apertura (demo)',
      conferma: true,
    },
    ahmed,
  );
  const base = `${t}/sedi/${sedeId}/emergenze/${attivata.corpo.id}`;
  await api.chiama('POST', `${base}/eventi`, { tipo: 'passo', passo: 0, testo: null }, ahmed);
  await api.chiama(
    'POST',
    `${base}/eventi`,
    { tipo: 'nota', testo: 'Tecnico avvisato, arriva in mattinata (demo)' },
    ahmed,
  );
  await api.chiama(
    'POST',
    `${base}/chiusura`,
    { esito: 'Guarnizione sostituita, temperatura rientrata (demo)' },
    marco,
  );
}
