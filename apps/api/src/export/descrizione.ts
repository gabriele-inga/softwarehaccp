/**
 * F-298: a che cosa si riferisce un'esportazione (prodotto, menu, modello, sede…), ricavato dai
 * parametri già salvati nella richiesta. I nomi si leggono al momento, nella transazione
 * dell'azienda: la RLS nasconde ciò che è di altre aziende (o di sedi fuori ambito), e in quel caso
 * il riferimento resta vuoto. Nessun testo dell'interfaccia: solo nomi dei dati.
 */
import {
  leggiCompilazione,
  leggiMenuAllergeni,
  leggiModello,
  leggiPunto,
  leggiRicetta,
  leggiSede,
  leggiVerbaleVisita,
  leggiVerificaInterna,
  type RigaExport,
  type Tx,
} from '@haccp/db';
import {
  schemaParametriAllergeniMenu,
  schemaParametriCompilazione,
  schemaParametriEtichetta,
  schemaParametriModuloVuoto,
  schemaParametriRegistroVuoto,
  schemaParametriSchedaProdotto,
  schemaParametriVerbale,
  schemaParametriVerifica,
  type TipoExport,
} from '@haccp/shared';
import { trovaModelloDocumento } from '../documenti/modelli.js';

/** Nomi letti dal database (o finti, nelle prove); `null` se non visibili o inesistenti. */
export interface LettoreNomi {
  sede(id: string): Promise<string | null>;
  ricetta(id: string): Promise<string | null>;
  menu(id: string): Promise<string | null>;
  modelloDocumento(id: string): Promise<string | null>;
  compilazione(id: string): Promise<string | null>;
  modelloRegistro(id: string): Promise<string | null>;
  punto(id: string): Promise<string | null>;
  verifica(id: string): Promise<string | null>;
  verbale(id: string): Promise<string | null>;
}

export interface Riferimento {
  /** Nome di ciò a cui si riferisce il file (o `null`: tutta l'azienda o non visibile). */
  riferimento: string | null;
  /** Lotto stampato sull'etichetta di prodotto. */
  lotto: string | null;
}

const VUOTO: Riferimento = { riferimento: null, lotto: null };

/** Tipi che riguardano una sede intera: il riferimento è il nome della sede. */
const TIPI_DI_SEDE: readonly TipoExport[] = [
  'registri',
  'nc',
  'pacchetto_ispezione',
  'piano',
  'contaminazione_crociata',
  'manuale_autocontrollo',
  'prova',
];

export async function riferimentoExport(
  e: Pick<RigaExport, 'tipo' | 'sedeId' | 'parametri'>,
  l: LettoreNomi,
): Promise<Riferimento> {
  const tipo = e.tipo as TipoExport;
  const solo = (riferimento: string | null): Riferimento => ({ riferimento, lotto: null });
  if (TIPI_DI_SEDE.includes(tipo)) return solo(e.sedeId ? await l.sede(e.sedeId) : null);
  switch (tipo) {
    case 'etichetta_prodotto': {
      const p = schemaParametriEtichetta.safeParse(e.parametri);
      if (!p.success) return VUOTO;
      return { riferimento: await l.ricetta(p.data.ricettaId), lotto: p.data.lotto };
    }
    case 'scheda_prodotto': {
      const p = schemaParametriSchedaProdotto.safeParse(e.parametri);
      return solo(p.success && p.data.ricettaId ? await l.ricetta(p.data.ricettaId) : null);
    }
    case 'allergeni_menu': {
      const p = schemaParametriAllergeniMenu.safeParse(e.parametri);
      return solo(p.success ? await l.menu(p.data.menuId) : null);
    }
    case 'modulo_vuoto': {
      const p = schemaParametriModuloVuoto.safeParse(e.parametri);
      return solo(p.success ? await l.modelloDocumento(p.data.modelloId) : null);
    }
    case 'documento_compilato': {
      const p = schemaParametriCompilazione.safeParse(e.parametri);
      return solo(p.success ? await l.compilazione(p.data.compilazioneId) : null);
    }
    case 'registro_vuoto': {
      const p = schemaParametriRegistroVuoto.safeParse(e.parametri);
      if (!p.success) return VUOTO;
      const modello = await l.modelloRegistro(p.data.modelloRegistroId);
      const punto = p.data.puntoId ? await l.punto(p.data.puntoId) : null;
      return solo([modello, punto].filter(Boolean).join(' · ') || null);
    }
    case 'verifica_interna': {
      const p = schemaParametriVerifica.safeParse(e.parametri);
      return solo(p.success ? await l.verifica(p.data.verificaId) : null);
    }
    case 'verbale_visita': {
      const p = schemaParametriVerbale.safeParse(e.parametri);
      return solo(p.success ? await l.verbale(p.data.verbaleId) : null);
    }
    default:
      // completo, matrice_allergeni, organigramma, report_confronto: tutta l'azienda.
      return VUOTO;
  }
}

/** Lettore sulla transazione dell'azienda, con i nomi già letti tenuti da parte. */
export function lettoreNomi(tx: Tx): LettoreNomi {
  const cache = new Map<string, Promise<string | null>>();
  const una =
    (genere: string, leggi: (id: string) => Promise<string | null>) =>
    (id: string): Promise<string | null> => {
      const chiave = `${genere}:${id}`;
      let v = cache.get(chiave);
      if (!v) {
        v = leggi(id);
        cache.set(chiave, v);
      }
      return v;
    };
  return {
    sede: una('sede', async (id) => (await leggiSede(tx, id))?.nome ?? null),
    ricetta: una('ricetta', async (id) => (await leggiRicetta(tx, id))?.nome ?? null),
    menu: una('menu', async (id) => (await leggiMenuAllergeni(tx, id))?.nome ?? null),
    modelloDocumento: una(
      'modelloDocumento',
      async (id) => (await trovaModelloDocumento(tx, id))?.titolo ?? null,
    ),
    compilazione: una(
      'compilazione',
      async (id) => (await leggiCompilazione(tx, id))?.titolo ?? null,
    ),
    modelloRegistro: una(
      'modelloRegistro',
      async (id) => (await leggiModello(tx, id))?.nome ?? null,
    ),
    punto: una('punto', async (id) => (await leggiPunto(tx, id))?.nome ?? null),
    verifica: una('verifica', async (id) => (await leggiVerificaInterna(tx, id))?.titolo ?? null),
    verbale: una('verbale', async (id) => {
      const v = await leggiVerbaleVisita(tx, id);
      return v ? `Visita del ${v.dataVisita.split('-').reverse().join('/')}` : null;
    }),
  };
}
