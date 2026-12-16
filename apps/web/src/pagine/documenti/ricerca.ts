/**
 * F-263: stato della pagina Documenti nell'URL (parametri di ricerca della rotta), così «indietro»
 * del browser, i collegamenti e il ricaricamento riportano allo stesso punto.
 */
import { STATI_SCADENZA, type StatoScadenza } from '@haccp/shared';

/** Valore di `tipo` per l'elenco di tutti i documenti, senza una categoria. */
export const TIPO_TUTTI = 'tutti';

/** Stati della scadenza che si possono filtrare: chi non ha una scadenza non ne ha uno. */
export type FiltroScadenza = Exclude<StatoScadenza, 'nessuna'>;
export const FILTRI_SCADENZA = STATI_SCADENZA.filter((s): s is FiltroScadenza => s !== 'nessuna');

export interface RicercaDocumenti {
  /**
   * Tipo aperto: l'id di una categoria oppure `tutti`. Senza, la pagina mostra le card dei tipi.
   */
  tipo?: string;
  /** Testo cercato nel titolo. */
  q?: string;
  scadenza?: FiltroScadenza;
  /** Solo i documenti dell'azienda (non quelli della sede). */
  aziendali?: true;
  /** F-270: il pannello «Nuovo documento» aperto sopra la pagina. Non è un filtro. */
  nuovo?: true;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `validateSearch` della rotta: tiene solo i valori riconosciuti. Un filtro senza tipo apre
 * l'elenco di tutti i documenti, perché nella vista a card i filtri non hanno senso.
 */
export function ricercaDocumenti(search: Record<string, unknown>): RicercaDocumenti {
  const tipo = search['tipo'];
  // Il router legge `?q=2026` come numero: per la ricerca resta un testo.
  const grezzo = search['q'];
  const q =
    typeof grezzo === 'string' || typeof grezzo === 'number'
      ? String(grezzo).trim().slice(0, 100)
      : '';
  const scadenza = FILTRI_SCADENZA.find((s) => s === search['scadenza']);
  const aziendali = search['aziendali'] === true || search['aziendali'] === 'true';
  const filtri: RicercaDocumenti = {
    ...(q ? { q } : {}),
    ...(scadenza ? { scadenza } : {}),
    ...(aziendali ? { aziendali: true as const } : {}),
  };
  const nuovo = search['nuovo'] === true ? { nuovo: true as const } : {};
  if (typeof tipo === 'string' && (tipo === TIPO_TUTTI || UUID.test(tipo)))
    return { tipo, ...filtri, ...nuovo };
  return Object.keys(filtri).length > 0 ? { tipo: TIPO_TUTTI, ...filtri, ...nuovo } : nuovo;
}

/**
 * La ricerca dopo un cambio dei filtri dell'elenco aperto: i valori vuoti escono dall'URL e il
 * tipo resta sempre (è lui che tiene aperto l'elenco).
 */
export function conFiltri(
  prima: RicercaDocumenti,
  nuovi: { tipo?: string; q?: string; scadenza?: FiltroScadenza | ''; aziendali?: boolean },
): RicercaDocumenti {
  const q = (nuovi.q ?? prima.q ?? '').trim().slice(0, 100);
  const scadenza = nuovi.scadenza ?? prima.scadenza ?? '';
  const aziendali = nuovi.aziendali ?? prima.aziendali === true;
  return {
    tipo: nuovi.tipo ?? prima.tipo ?? TIPO_TUTTI,
    ...(q ? { q } : {}),
    ...(scadenza ? { scadenza } : {}),
    ...(aziendali ? { aziendali: true as const } : {}),
  };
}

/** La stessa pagina senza il pannello «Nuovo documento». */
export const senzaNuovo = (prima: RicercaDocumenti): RicercaDocumenti =>
  ricercaDocumenti({ ...prima, nuovo: undefined });
