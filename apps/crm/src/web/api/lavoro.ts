/** Lavoro commerciale (F-350): forme delle risposte, chiamate e letture condivise. */
import { infiniteQueryOptions, queryOptions, type InfiniteData } from '@tanstack/react-query';
import * as z from 'zod/mini';
import { richiesta, type Lettura } from './client.js';
import { schemaScheda, type Referente, type SchedaAzienda } from './schemi.js';

export const TIPI_NOTA = ['telefonata', 'email', 'demo', 'accordo', 'altro'] as const;
export type TipoNota = (typeof TIPI_NOTA)[number];
export const COLORI_ETICHETTA = ['neutro', 'info', 'successo', 'attenzione', 'critico'] as const;
export type ColoreEtichetta = (typeof COLORI_ETICHETTA)[number];

const istante = z.iso.datetime({ offset: true });
const persona = z.object({ id: z.string(), nome: z.string() });

const schemaNota = z.object({
  id: z.string(),
  /** Testo: un tipo nuovo si mostra come «Altro». */
  tipo: z.string(),
  testo: z.string(),
  autore: persona,
  creataIl: istante,
  modificataIl: z.nullable(istante),
  /** Chi l'ha cambiata per ultimo: può non essere l'autore. */
  modificataDa: z.nullable(persona),
  versione: z.int(),
});
export type Nota = z.infer<typeof schemaNota>;
const schemaNote = z.object({ note: z.array(schemaNota), altre: z.boolean() });
export type PezzoNote = z.infer<typeof schemaNote>;

const schemaPromemoria = z.object({
  id: z.string(),
  /** Senza nome: l'azienda non c'è più nel programma. */
  azienda: z.object({ id: z.string(), nome: z.nullable(z.string()) }),
  titolo: z.string(),
  scadenza: z.iso.date(),
  stato: z.string(),
  assegnatario: z.object({ id: z.string(), nome: z.string(), attivo: z.boolean() }),
  completatoIl: z.nullable(istante),
  completatoDa: z.nullable(z.object({ id: z.string(), nome: z.nullable(z.string()) })),
  versione: z.int(),
});
export type Promemoria = z.infer<typeof schemaPromemoria>;
const schemaElencoPromemoria = z.object({
  promemoria: z.array(schemaPromemoria),
  /** Ce ne sono più dei 200 mandati. */
  altri: z.boolean(),
  oggi: z.iso.date(),
});
export type ElencoPromemoria = z.infer<typeof schemaElencoPromemoria>;

const schemaReferente = schemaScheda.shape.referenti.def.element;
const schemaEtichetteAzienda = z.object({ etichette: schemaScheda.shape.etichette });
const schemaEtichettaUsata = z.object({
  id: z.string(),
  nome: z.string(),
  colore: z.string(),
  aziende: z.int().check(z.gte(0)),
});
export type EtichettaUsata = z.infer<typeof schemaEtichettaUsata>;

/** La versione che si aveva davanti. */
interface Vista {
  versione: number;
}
export interface TestoNota {
  tipo: TipoNota;
  testo: string;
}
export interface DatiPromemoria {
  titolo: string;
  scadenza: string;
  assegnatarioId: string;
}
export interface DatiCommerciali {
  statoCommerciale: SchedaAzienda['commerciale']['statoCommerciale'];
  fineProva: string | null;
  assegnatarioId: string | null;
}
export interface DatiReferente {
  nome: string;
  ruolo: string | null;
  telefono: string | null;
  email: string | null;
  principale: boolean;
}
export interface DatiEtichetta {
  nome: string;
  colore: ColoreEtichetta;
}
/** Senza `vista`: quelli aperti. */
export interface FiltriPromemoria {
  vista?: 'fatti' | undefined;
  assegnatarioId?: string | undefined;
  aziendaId?: string | undefined;
}

const azienda = (id: string) => `/aziende/${encodeURIComponent(id)}`;
const uno = (tipo: 'note' | 'promemoria' | 'referenti' | 'etichette', id: string) =>
  `/${tipo}/${encodeURIComponent(id)}`;
const parametri = (valori: Record<string, string | undefined>): string => {
  const scelti = Object.entries(valori).flatMap(([k, v]) => (v === undefined ? [] : [[k, v]]));
  return scelti.length > 0 ? `?${new URLSearchParams(scelti).toString()}` : '';
};

/**
 * `chiave` è scelta quando si apre il modulo: lo stesso invio arrivato due volte crea una cosa
 * sola. Le modifiche mandano solo i campi cambiati, così una pagina aperta da tempo non rimette
 * valori vecchi sopra quelli dell'altro titolare. Note, promemoria e referenti mandano anche la
 * versione vista: se non è l'ultima, 409 `CAMBIATO_NEL_FRATTEMPO`. Una modifica senza risposta (204)
 * era già stata fatta: si rilegge.
 */
export const chiamateLavoro = {
  note: (aziendaId: string, primaDi: string | undefined, come?: Lettura) =>
    richiesta(`${azienda(aziendaId)}/note${parametri({ primaDi })}`, {
      schema: schemaNote,
      ...come,
    }),
  creaNota: (aziendaId: string, dati: TestoNota & { chiave: string }) =>
    richiesta(`${azienda(aziendaId)}/note`, { metodo: 'POST', corpo: dati, schema: schemaNota }),
  modificaNota: (id: string, dati: TestoNota & Vista): Promise<Nota | undefined> =>
    richiesta(uno('note', id), { metodo: 'PUT', corpo: dati, schema: schemaNota }),
  eliminaNota: (id: string, dati: Vista) =>
    richiesta(uno('note', id), { metodo: 'DELETE', corpo: dati }),

  promemoria: ({ vista, assegnatarioId, aziendaId }: FiltriPromemoria, come?: Lettura) =>
    richiesta(`/promemoria${parametri({ vista, assegnatarioId, aziendaId })}`, {
      schema: schemaElencoPromemoria,
      ...come,
    }),
  creaPromemoria: (aziendaId: string, dati: DatiPromemoria & { chiave: string }) =>
    richiesta(`${azienda(aziendaId)}/promemoria`, {
      metodo: 'POST',
      corpo: dati,
      schema: schemaPromemoria,
    }),
  modificaPromemoria: (
    id: string,
    dati: Partial<DatiPromemoria> & Vista & { stato?: 'aperto' | 'annullato' },
  ): Promise<Promemoria | undefined> =>
    richiesta(uno('promemoria', id), { metodo: 'PUT', corpo: dati, schema: schemaPromemoria }),
  completa: (id: string, esito: TestoNota | undefined) =>
    richiesta(`${uno('promemoria', id)}/completa`, {
      metodo: 'POST',
      corpo: esito ? { esito } : {},
      schema: z.object({ promemoria: schemaPromemoria, nota: z.nullable(schemaNota) }),
    }),
  riapri: (id: string) =>
    richiesta(`${uno('promemoria', id)}/riapri`, {
      metodo: 'POST',
      schema: z.object({ promemoria: schemaPromemoria }),
    }),

  commerciale: (aziendaId: string, dati: Partial<DatiCommerciali>) =>
    richiesta(`${azienda(aziendaId)}/commerciale`, {
      metodo: 'PUT',
      corpo: dati,
      schema: schemaScheda.shape.commerciale,
    }),
  etichetteAzienda: (aziendaId: string, dati: { aggiungi: string[]; togli: string[] }) =>
    richiesta(`${azienda(aziendaId)}/etichette`, {
      metodo: 'PUT',
      corpo: dati,
      schema: schemaEtichetteAzienda,
    }),

  creaReferente: (aziendaId: string, dati: DatiReferente) =>
    richiesta(`${azienda(aziendaId)}/referenti`, {
      metodo: 'POST',
      corpo: dati,
      schema: schemaReferente,
    }),
  modificaReferente: (
    id: string,
    dati: Partial<DatiReferente> & Vista,
  ): Promise<Referente | undefined> =>
    richiesta(uno('referenti', id), { metodo: 'PUT', corpo: dati, schema: schemaReferente }),
  eliminaReferente: (id: string, dati: Vista) =>
    richiesta(uno('referenti', id), { metodo: 'DELETE', corpo: dati }),

  etichette: (come?: Lettura) =>
    richiesta('/etichette', {
      schema: z.object({ etichette: z.array(schemaEtichettaUsata) }),
      ...come,
    }),
  creaEtichetta: (dati: DatiEtichetta) =>
    richiesta('/etichette', { metodo: 'POST', corpo: dati, schema: schemaEtichettaUsata }),
  modificaEtichetta: (id: string, dati: DatiEtichetta) =>
    richiesta(uno('etichette', id), { metodo: 'PUT', corpo: dati, schema: schemaEtichettaUsata }),
  eliminaEtichetta: (id: string) => richiesta(uno('etichette', id), { metodo: 'DELETE' }),
};

/**
 * Una nota com'è adesso, dalla rotta normale: un pezzo alla volta finché non si trova. `undefined`
 * se non c'è più.
 */
export async function cercaNota(aziendaId: string, id: string): Promise<Nota | undefined> {
  let primaDi: string | undefined;
  for (;;) {
    const { note, altre } = await chiamateLavoro.note(aziendaId, primaDi);
    const trovata = note.find((n) => n.id === id);
    primaDi = note.at(-1)?.id;
    if (trovata || !altre || primaDi === undefined) return trovata;
  }
}

/** Gli stessi pezzi già mostrati, dal primo: chi legge non perde le note precedenti. */
async function stessiPezzi(
  aziendaId: string,
  come: Lettura,
  prima: InfiniteData<PezzoNote>,
): Promise<InfiniteData<PezzoNote>> {
  const pages: PezzoNote[] = [];
  const pageParams: (string | undefined)[] = [];
  let primaDi: string | undefined;
  while (pages.length < prima.pages.length) {
    const pezzo = await chiamateLavoro.note(aziendaId, primaDi, come);
    pages.push(pezzo);
    pageParams.push(primaDi);
    primaDi = pezzo.note.at(-1)?.id;
    if (!pezzo.altre || primaDi === undefined) break;
  }
  return { pages, pageParams };
}

export const chiaviLavoro = {
  note: (aziendaId: string) => ['note', aziendaId] as const,
  promemoria: ['promemoria'] as const,
  /** Sotto la chiave delle etichette dell'elenco: si rileggono insieme. */
  etichetteUsate: ['etichette', 'usate'] as const,
};

export const queryNote = (aziendaId: string) =>
  infiniteQueryOptions({
    queryKey: chiaviLavoro.note(aziendaId),
    queryFn: ({ pageParam, signal }) =>
      chiamateLavoro.note(aziendaId, pageParam, { segnale: signal }),
    meta: {
      rileggi: (come, prima) => stessiPezzi(aziendaId, come, prima as InfiniteData<PezzoNote>),
    },
    initialPageParam: undefined as string | undefined,
    // Dall'ultima nota ancora in pagina: vale anche dopo averne eliminate o aggiunte.
    getNextPageParam: ({ altre }, pezzi) =>
      altre ? pezzi.flatMap((p) => p.note).at(-1)?.id : undefined,
  });

export const queryPromemoria = (filtri: FiltriPromemoria) =>
  queryOptions({
    queryKey: [...chiaviLavoro.promemoria, filtri] as const,
    queryFn: ({ signal }) => chiamateLavoro.promemoria(filtri, { segnale: signal }),
    meta: { rileggi: (come) => chiamateLavoro.promemoria(filtri, come) },
  });

export const queryEtichetteUsate = queryOptions({
  queryKey: chiaviLavoro.etichetteUsate,
  queryFn: ({ signal }) => chiamateLavoro.etichette({ segnale: signal }),
  meta: { rileggi: chiamateLavoro.etichette },
});
