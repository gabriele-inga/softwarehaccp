/** Aziende inventate e risposte finte dell'elenco, nella forma del contratto di F-346. */
import type { ElencoAziende, RigaAzienda } from '../api/schemi.js';
import type { RispostaFinta } from './aiuti.js';

export const OGGI = '2026-12-21';

export const riga = (campi: Partial<RigaAzienda> = {}): RigaAzienda => ({
  id: '00000000-0000-4000-8000-000000000001',
  ragioneSociale: 'Trattoria di Prova (esempio)',
  piva: '00000000000',
  comuni: ['Paese Inventato'],
  sediAttive: 1,
  stato: 'attivo',
  piano: 'pro',
  iscrittaIl: '2026-03-02',
  ultimoAccesso: OGGI,
  utentiAttivi7: 3,
  utentiAttivi30: 5,
  operazioni7: 42,
  indicatore: 'buono',
  indicatoreRegola: 7,
  indicatoreNumeri: { giorniAccesso: 0, operazioni7: 42 },
  fineProva: null,
  statoCommerciale: 'nuovo',
  etichette: [],
  prossimoPromemoria: null,
  ...campi,
});

export const elenco = (
  aziende: RigaAzienda[] = [riga()],
  campi: Partial<ElencoAziende> = {},
): RispostaFinta => ({
  corpo: {
    aziende,
    totale: aziende.length,
    conteggi: { tutte: 120, inScadenza: 4, daRichiamare: 7 },
    oggi: OGGI,
    calcolatoIl: '2026-12-21T09:00:00.000Z',
    riepilogoVecchio: false,
    ...campi,
  } satisfies ElencoAziende,
});
