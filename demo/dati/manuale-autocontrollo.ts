/**
 * F-210: manuale di autocontrollo della sede demo. La consulente (Anna Rossi) prepara la bozza per
 * la tipologia "ristorante", scrive la descrizione dell'attività e dei prodotti (testo di pura
 * dimostrazione: nessun valore, limite o frequenza; i segnaposto «da definire» restano) e chiede
 * il PDF: con il worker avviato (`pnpm demo`) diventa la versione 2 del manuale HACCP della sede,
 * in attesa dell'approvazione con la firma. Il resto del manuale si compone dai dati demo.
 */
import type { ContestoDemo } from './base.js';

export async function seminaManualeAutocontrollo(ctx: ContestoDemo): Promise<void> {
  const { api, t, cookie, sedeId } = ctx;
  const rossi = cookie.get('rossi@esempio.it') ?? '';
  const url = `${t}/sedi/${sedeId}/manuale-autocontrollo`;
  await api.chiama('PUT', url, { tipologia: 'ristorante' }, rossi);
  await api.chiama(
    'PUT',
    url,
    {
      tipologia: 'ristorante',
      capitoli: {
        descrizione_attivita: [
          'Trattoria con cucina e sala (dati dimostrativi).',
          '- prodotti: primi piatti, secondi, contorni e dolci preparati in sede',
          '- processi: ricevimento, stoccaggio, preparazione, cottura, somministrazione',
          '- clienti: consumatori finali',
          '- modalità: somministrazione al tavolo e asporto',
        ].join('\n'),
        prodotti: [
          'Gruppi di prodotti della trattoria (dati dimostrativi):',
          '- primi piatti con pasta fresca',
          '- secondi di carne e pesce',
          '- dolci della casa',
          '',
          'Per ogni gruppo: ingredienti, processo, conservazione, allergeni e durata [da definire dal consulente HACCP].',
        ].join('\n'),
      },
    },
    rossi,
  );
  await api.chiama('POST', `${url}/genera`, undefined, rossi);
}
