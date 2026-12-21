/** Che cosa cambia per il cliente, prima di confermare (F-353). Funzioni pure. */
import type { Eccezioni, Opzioni, Piano, StatoAzienda } from '../../api/cambi.js';
import type { SchedaAzienda } from '../../api/schemi.js';
import { cambi } from '../../i18n/cambi.js';
import { it } from '../../i18n/it.js';

export type Passaggio = keyof typeof cambi.passaggi;

const PASSAGGI: Partial<Record<`${StatoAzienda}>${StatoAzienda}`, Passaggio>> = {
  'prova>attivo': 'attiva',
  'prova>sospeso': 'sospendi',
  'attivo>sospeso': 'sospendi',
  'sospeso>attivo': 'riattiva',
  'prova>disdetto': 'disdici',
  'attivo>disdetto': 'disdici',
  'sospeso>disdetto': 'disdici',
  'disdetto>sospeso': 'ripristina',
};

/** Il nome del passaggio; `undefined` se la pagina non sa spiegarlo, e allora non lo offre. */
export const passaggio = (da: StatoAzienda, a: StatoAzienda): Passaggio | undefined =>
  PASSAGGI[`${da}>${a}`];

const STATI = Object.keys(it.azienda.stati) as StatoAzienda[];

/** Gli stati a cui si può passare, secondo il servizio. */
export const statiPossibili = (opzioni: Opzioni, da: StatoAzienda): StatoAzienda[] =>
  STATI.filter(
    (a) =>
      passaggio(da, a) !== undefined &&
      opzioni.passaggi.some((p) => p.azione === 'cambia_stato' && p.da === da && p.a === a),
  );

export interface Causale {
  causale: string;
  testo: string;
}

/** Le frasi per il cliente di un cambio; quella normale per prima, «correzione» in fondo. */
export const causali = (
  opzioni: Opzioni,
  azione: 'cambia_stato' | 'cambia_piano' | 'cambia_eccezioni',
  da: string | null = null,
  a: string | null = null,
): Causale[] =>
  opzioni.passaggi
    .filter((p) => p.azione === azione && p.da === da && p.a === a)
    .toSorted((x, y) => Number(x.causale === 'correzione') - Number(y.causale === 'correzione'));

/**
 * Funzioni che il programma non controlla ancora in nessun punto: darle o toglierle non cambia
 * niente per il cliente. `effetti.test.ts` legge i sorgenti del programma e avvisa se cambia.
 */
export const SENZA_EFFETTO: readonly string[] = [
  'offline_completo',
  'editor_diagrammi',
  'white_label',
  'sso',
  'api_pubblica',
  'accesso_supporto',
  'vista_aggregata_studio',
];

const incluse = (opzioni: Opzioni, piano: Piano, eccezioni: Eccezioni): string[] =>
  Object.keys(it.azienda.funzioni).filter(
    (f) => eccezioni[f] ?? opzioni.configPiani[piano].funzioni.includes(f),
  );

export interface Differenze {
  perde: string[];
  guadagna: string[];
  /** Cambiano solo nell'elenco. */
  senzaEffetto: string[];
}

/** Le funzioni in più e in meno, contando sia il piano sia le eccezioni dell'azienda. */
export function differenze(
  opzioni: Opzioni,
  prima: { piano: Piano; eccezioni: Eccezioni },
  dopo: { piano: Piano; eccezioni: Eccezioni },
): Differenze {
  const [p, d] = [prima, dopo].map((x) => incluse(opzioni, x.piano, x.eccezioni)) as [
    string[],
    string[],
  ];
  const [tolte, date] = [p.filter((f) => !d.includes(f)), d.filter((f) => !p.includes(f))];
  const vera = (f: string) => !SENZA_EFFETTO.includes(f);
  return {
    perde: tolte.filter(vera),
    guadagna: date.filter(vera),
    senzaEffetto: [...tolte, ...date].filter((f) => !vera(f)),
  };
}

const BYTE_PER_GB = 1024 ** 3;

/** Sedi e spazio rispetto al piano nuovo, con le stesse soglie del programma. */
export function limiti(opzioni: Opzioni, scheda: SchedaAzienda, piano: Piano) {
  const { sedi, storageGb } = opzioni.configPiani[piano];
  const attive = scheda.azienda.sedi.filter((s) => !s.archiviata).length;
  const occupa = scheda.riepilogo?.spazioByte ?? null;
  return {
    attive,
    sedi,
    troppeSedi: sedi !== null && attive >= sedi,
    occupa,
    storageGb,
    troppiFile: storageGb !== null && occupa !== null && occupa >= storageGb * BYTE_PER_GB,
  };
}
