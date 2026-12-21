/** Risposte finte della scheda e del registro, nella forma del contratto di F-348. */
import type { Attivita, Registro, RigaRegistro, SchedaAzienda, Utilizzo } from '../api/schemi.js';
import { OGGI } from './aziende.js';

export const ID = '00000000-0000-4000-8000-000000000001';
export const ID_OPERATORE = '00000000-0000-4000-8000-0000000000a1';
export const NOME = 'Trattoria di Prova (esempio)';

type Riepilogo = NonNullable<SchedaAzienda['riepilogo']>;

export const riepilogo = (campi: Partial<Riepilogo> = {}): Riepilogo => ({
  ultimoAccesso: '2026-12-20',
  ultimaOperazione: '2026-12-18',
  utentiAttivi7: 3,
  utentiAttivi30: 5,
  utentiTotali: 8,
  operazioni7: 42,
  operazioni30: 180,
  spazioByte: 1_572_864,
  indicatore: 'buono',
  indicatoreRegola: 7,
  indicatoreNumeri: { giorniAccesso: 1, operazioni7: 42 },
  passi: { sede: '2026-03-02', invito: '2026-03-05', giro: null, registrazione: '2026-03-04' },
  ...campi,
});

export const referente = (campi: Partial<SchedaAzienda['referenti'][number]> = {}) => ({
  id: 'r1',
  nome: 'Referente Uno',
  ruolo: 'Titolare',
  telefono: '+39 055 000 0000',
  email: 'uno@esempio.invalid',
  principale: true,
  versione: 1,
  ...campi,
});

export const scheda = ({
  azienda,
  commerciale,
  ...campi
}: Partial<Omit<SchedaAzienda, 'azienda' | 'commerciale'>> & {
  azienda?: Partial<SchedaAzienda['azienda']>;
  commerciale?: Partial<SchedaAzienda['commerciale']>;
} = {}) => ({
  corpo: {
    azienda: {
      id: ID,
      ragioneSociale: NOME,
      nomeConferma: NOME,
      piva: '00000000000',
      tipologiaAttivita: 'Ristorante',
      stato: 'attivo',
      piano: 'pro',
      eccezioni: {},
      iscrittaIl: '2026-03-02',
      sedi: [
        { nome: 'Sede di prova', comune: 'Paese Inventato', provincia: 'XX', archiviata: false },
      ],
      ...azienda,
    },
    riepilogo: riepilogo(),
    commerciale: {
      statoCommerciale: 'cliente',
      fineProva: null,
      assegnatario: null,
      ...commerciale,
    },
    referenti: [referente()],
    etichette: [],
    oggi: OGGI,
    calcolatoIl: '2026-12-21T09:00:00.000Z',
    riepilogoVecchio: false,
    ...campi,
  } satisfies SchedaAzienda,
});

/** Dodici lunedì, l'ultimo è quello della settimana in corso. */
export const LUNEDI = Array.from({ length: 12 }, (_, n) =>
  new Date(Date.UTC(2026, 11, 21) - (11 - n) * 7 * 86_400_000).toISOString().slice(0, 10),
);

export const utilizzo = (campi: Partial<Utilizzo> = {}) => ({
  corpo: {
    perModulo: [
      { modulo: 'registri', operazioni: 1200 },
      { modulo: 'pulizie', operazioni: 34 },
    ],
    totale: 1234,
    settimane: LUNEDI.map((dal, n) => ({ dal, operazioni: n * 10, utentiAttivi: 2 })),
    calcolatoIl: '2026-12-21T09:00:00.000Z',
    ...campi,
  } satisfies Utilizzo,
});

export const attivita = (campi: Partial<Attivita> = {}) => ({
  corpo: {
    dal: '2026-12-15',
    al: OGGI,
    giorni: [
      { giorno: '2026-12-18', operazioni: 12, voci: [{ modulo: 'registri', operazioni: 12 }] },
    ],
    precedente: null,
    ...campi,
  } satisfies Attivita,
});

export const voce = (progressivo: number, campi: Partial<RigaRegistro> = {}): RigaRegistro => ({
  progressivo,
  il: '2026-12-21T09:30:00.000Z',
  attore: 'operatore',
  operatore: { id: ID_OPERATORE, nome: 'Operatore Uno' },
  azione: 'azienda.aperta',
  esito: 'ok',
  azienda: { id: ID, nome: NOME },
  dettagli: null,
  indirizzo: '192.0.2.10',
  browser: 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36',
  ...campi,
});

export const registro = (righe: RigaRegistro[], campi: Partial<Registro> = {}) => ({
  corpo: { righe, altre: false, ...campi } satisfies Registro,
});
