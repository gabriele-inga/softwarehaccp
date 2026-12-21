/**
 * Che cosa si guarda nell'elenco delle aziende (contratto di F-346): vista, filtri, ordine e pagina
 * stanno nell'indirizzo, così restano dopo una ricarica. Il testo cercato no: può essere il nome di
 * una persona, quindi vive solo in memoria (`queryTestoCercato`) e va nel corpo della richiesta.
 */
export const VISTE = ['in_scadenza', 'da_richiamare'] as const;
export const STATI = ['prova', 'attivo', 'sospeso', 'disdetto'] as const;
export const PIANI = ['base', 'pro', 'enterprise'] as const;
export const INDICATORI = ['buono', 'da_seguire', 'a_rischio', 'non_valutato'] as const;
export const STATI_COMMERCIALI = [
  'nuovo',
  'contattato',
  'in_trattativa',
  'cliente',
  'da_richiamare',
  'perso',
] as const;
export const ORDINAMENTI = [
  'nome',
  'iscrizione',
  'ultimo_accesso',
  'indicatore',
  'fine_prova',
] as const;
const VERSI = ['asc', 'desc'] as const;

export type Vista = (typeof VISTE)[number];
export type StatoAzienda = (typeof STATI)[number];
export type Piano = (typeof PIANI)[number];
export type Indicatore = (typeof INDICATORI)[number];
export type StatoCommerciale = (typeof STATI_COMMERCIALI)[number];
export type Ordinamento = (typeof ORDINAMENTI)[number];
export type Verso = (typeof VERSI)[number];

export const CERCA_MASSIMO = 100;
export const PER_PAGINA = 50;
const PAGINA_MASSIMA = 100_000;

export interface Filtri {
  stato?: StatoAzienda;
  piano?: Piano;
  indicatore?: Indicatore;
  statoCommerciale?: StatoCommerciale;
  /** Id dell'etichetta, mai il nome. */
  etichetta?: string;
}

export interface Ricerca extends Filtri {
  vista?: Vista;
  ordina?: Ordinamento;
  direzione?: Verso;
  pagina?: number;
}

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const uno = <const V extends string>(ammessi: readonly V[], valore: unknown): V | undefined =>
  ammessi.find((v) => v === valore);

/** Toglie le chiavi senza valore: un indirizzo pulito e un corpo con i soli campi previsti. */
function senzaVuoti<T extends object>(o: { [K in keyof T]: T[K] | undefined }): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

/** Legge i parametri dell'indirizzo: tutto ciò che non è nell'elenco dei valori ammessi sparisce. */
export function leggiRicerca(grezza: Record<string, unknown>): Ricerca {
  const pagina = Number(grezza.pagina);
  const ordina = uno(ORDINAMENTI, grezza.ordina);
  return senzaVuoti<Ricerca>({
    vista: uno(VISTE, grezza.vista),
    stato: uno(STATI, grezza.stato),
    piano: uno(PIANI, grezza.piano),
    indicatore: uno(INDICATORI, grezza.indicatore),
    statoCommerciale: uno(STATI_COMMERCIALI, grezza.statoCommerciale),
    etichetta:
      typeof grezza.etichetta === 'string' && ID.test(grezza.etichetta)
        ? grezza.etichetta
        : undefined,
    ordina,
    // Il verso da solo non vuol dire niente.
    direzione: ordina ? uno(VERSI, grezza.direzione) : undefined,
    pagina: Number.isInteger(pagina) && pagina > 1 && pagina <= PAGINA_MASSIMA ? pagina : undefined,
  });
}

export function quantiFiltri(r: Filtri): number {
  return [r.stato, r.piano, r.indicatore, r.statoCommerciale, r.etichetta].filter(Boolean).length;
}

export interface Ordine {
  campo: Ordinamento;
  verso: Verso;
}

/** Verso con cui si comincia quando si sceglie un ordine dall'intestazione della colonna. */
const PRIMO_VERSO: Record<Ordinamento, Verso> = {
  nome: 'asc',
  iscrizione: 'desc',
  ultimo_accesso: 'desc',
  indicatore: 'asc',
  fine_prova: 'asc',
};

/**
 * L'ordine di partenza della vista, quello che il servizio usa senza `ordina`. «Da richiamare» ne
 * ha uno suo (chi manca da più tempo, contando l'iscrizione per chi non è mai entrato), che non è
 * nessuno di quelli scelti a mano: `undefined`.
 */
export function ordineDellaVista(vista: Vista | undefined): Ordine | undefined {
  if (vista === 'in_scadenza') return { campo: 'fine_prova', verso: 'asc' };
  if (vista === 'da_richiamare') return undefined;
  return { campo: 'ultimo_accesso', verso: 'desc' };
}

export function ordineAttivo(r: Ricerca): Ordine | undefined {
  if (!r.ordina) return ordineDellaVista(r.vista);
  return { campo: r.ordina, verso: r.direzione ?? 'asc' };
}

/** L'ordine dopo un clic sull'intestazione: la prima volta il verso più utile, poi l'altro. */
export function ordineDopoClic(campo: Ordinamento, attuale: Ordine | undefined): Ordine {
  if (attuale?.campo !== campo) return { campo, verso: PRIMO_VERSO[campo] };
  return { campo, verso: attuale.verso === 'asc' ? 'desc' : 'asc' };
}

/** I parametri dell'indirizzo per un ordine: niente se è già quello di partenza della vista. */
export function conOrdine(r: Ricerca, ordine: Ordine | undefined): Ricerca {
  const partenza = ordineDellaVista(r.vista);
  const uguale = ordine?.campo === partenza?.campo && ordine?.verso === partenza?.verso;
  return senzaVuoti<Ricerca>({
    ...r,
    ordina: uguale ? undefined : ordine?.campo,
    direzione: uguale ? undefined : ordine?.verso,
    pagina: undefined,
  });
}

/** Cambia vista o filtri e riparte dalla prima pagina. */
export function conScelta(r: Ricerca, scelta: { [K in keyof Ricerca]?: Ricerca[K] | undefined }) {
  return senzaVuoti<Ricerca>({ ...r, pagina: undefined, ...scelta });
}
