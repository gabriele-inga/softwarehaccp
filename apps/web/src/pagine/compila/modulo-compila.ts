/**
 * F-033: logica pura del form di compilazione (docs/07 W-02): tastierino numerico con la virgola
 * italiana, valori da inviare generati dai campi del modello, campi obbligatori mancanti.
 */
import {
  leggiNumero,
  ORIGINI_LOTTO,
  type CampoModello,
  type Limite,
  type LetturaNumero,
  type OrigineLotto,
} from '@haccp/shared';

export type Tasto = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | ',' | '±' | '⌫';
export const TASTI_CIFRE: readonly Tasto[] = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0'];

/** Applica un tasto al testo del numero; rispetta i decimali ammessi dal campo. */
export function digita(testo: string, tasto: Tasto, decimali = 3): string {
  if (tasto === '⌫') return testo.slice(0, -1);
  if (tasto === '±') return testo.startsWith('-') ? testo.slice(1) : `-${testo}`;
  const [intera = '', decimale] = testo.replace('-', '').split(',');
  if (tasto === ',') {
    if (decimali === 0 || decimale !== undefined) return testo;
    return `${testo}${intera === '' ? '0' : ''},`;
  }
  if (decimale !== undefined) return decimale.length >= decimali ? testo : testo + tasto;
  if (intera.length >= 6) return testo;
  // Niente zeri iniziali inutili ("07" ⇒ "7").
  if (intera === '0') return testo.slice(0, -1) + tasto;
  return testo + tasto;
}

/** Lunghezza massima del testo di un campo numerico (si scrive anche da tastiera fisica). */
export const MAX_TESTO_NUMERO = 20;

/**
 * Numero dal testo scritto all'italiana (F-400: lettore unico `leggiNumero`); `null` se vuoto o
 * non valido. «4,» vale 4; «1e3» o «-» non sono numeri.
 */
export function numeroDaTesto(testo: string, decimali?: number): number | null {
  const l = leggiNumero(testo, decimali === undefined ? {} : { decimali });
  return l.ok ? l.valore : null;
}

/**
 * F-400 (collaudo «Cuoca di fretta»): campi numerici con un testo scritto ma non valido, con il
 * motivo. Al posto di scartare in silenzio i caratteri, si mostra perché il numero non va.
 */
export function erroriNumeri(
  campi: readonly CampoModello[],
  stato: StatoCompilazione,
): Record<string, Extract<LetturaNumero, { ok: false }>> {
  const errori: Record<string, Extract<LetturaNumero, { ok: false }>> = {};
  for (const c of campi) {
    const v = stato[c.chiave];
    if (c.tipo !== 'numero' || typeof v !== 'string') continue;
    const l = leggiNumero(v, { decimali: c.decimali ?? 3 });
    if (!l.ok) errori[c.chiave] = l;
  }
  return errori;
}

/** Formattazione italiana di un numero (virgola decimale). */
export const formattaNumero = (n: number) => String(n).replace('.', ',');

/** F-045: durata in minuti leggibile ("45 min", "2 h", "2 h 30 min"). */
export function formattaDurata(minuti: number): string {
  const ore = Math.floor(minuti / 60);
  const resto = minuti % 60;
  if (ore === 0) return `${String(resto)} min`;
  return resto === 0 ? `${String(ore)} h` : `${String(ore)} h ${String(resto)} min`;
}

/** Stato del form: testo per numeri, testi e date; booleano per sì/no; elenco per le scelte. */
export type ValoreStato = string | boolean | string[] | undefined;
export type StatoCompilazione = Record<string, ValoreStato>;

/** I tipi che il form sa compilare (la firma arriva con F-035). */
export const campoSupportato = (c: CampoModello) => c.tipo !== 'firma';

/** Lato massimo e riduzione delle foto: in `api/foto.ts`, comuni a tutti i caricamenti (F-278). */
export { dimensioniRidotte, LATO_MAX_FOTO } from '../../api/foto.js';
/** Numero massimo di foto per campo (come lo schema dei valori). */
export const MAX_FOTO = 10;

/** F-223: nello stato del form un campo `lotto` è "origine:id" (es. "lotto:…uuid"). */
export const statoLotto = (origine: OrigineLotto, id: string) => `${origine}:${id}`;
export function lottoDaStato(v: unknown): { origine: OrigineLotto; id: string } | null {
  if (typeof v !== 'string') return null;
  const i = v.indexOf(':');
  const origine = v.slice(0, i);
  const id = v.slice(i + 1);
  return i > 0 && id !== '' && (ORIGINI_LOTTO as readonly string[]).includes(origine)
    ? { origine: origine as OrigineLotto, id }
    : null;
}

/** Valori da inviare all'api: si omettono i campi vuoti o non supportati. */
export function valoriDaStato(
  campi: readonly CampoModello[],
  stato: StatoCompilazione,
): Record<string, unknown> {
  const valori: Record<string, unknown> = {};
  for (const c of campi.filter(campoSupportato)) {
    const v = stato[c.chiave];
    // La durata la calcola il server dagli orari (F-045).
    if (v === undefined || c.tipo === 'durata') continue;
    if (c.tipo === 'numero') {
      const n = typeof v === 'string' ? numeroDaTesto(v, c.decimali ?? 3) : null;
      if (n !== null) valori[c.chiave] = n;
    } else if (c.tipo === 'si_no') {
      if (typeof v === 'boolean') valori[c.chiave] = v;
    } else if (c.tipo === 'scelta_multipla' || c.tipo === 'foto' || c.tipo === 'allegato') {
      if (Array.isArray(v) && v.length > 0) valori[c.chiave] = v;
    } else if (c.tipo === 'fornitore') {
      // Il nome lo prende il server dall'anagrafica. F-232: motivazione dell'accettazione.
      const motivo = stato[chiaveMotivoFornitore(c.chiave)];
      if (typeof v === 'string' && v !== '')
        valori[c.chiave] = {
          id: v,
          nome: '',
          ...(typeof motivo === 'string' && motivo.trim() !== ''
            ? { motivoQualifica: motivo.trim() }
            : {}),
        };
    } else if (c.tipo === 'lotto') {
      // F-223: codice e nome li prende il server dall'anagrafica della sede.
      const l = lottoDaStato(v);
      if (l) valori[c.chiave] = { ...l, codice: '', nome: '' };
    } else if (typeof v === 'string' && v.trim() !== '') {
      valori[c.chiave] = c.tipo === 'testo' ? v.trim() : v;
    }
  }
  return valori;
}

/** F-232: chiave dello stato con la motivazione per un fornitore sospeso o non qualificato. */
export const chiaveMotivoFornitore = (chiave: string) => `${chiave}:motivoQualifica`;

/**
 * F-232: campi fornitore in cui è scelto un fornitore che l'azienda blocca al ricevimento e
 * manca la motivazione dell'accettazione.
 */
export function motiviFornitoreMancanti(
  campi: readonly CampoModello[],
  stato: StatoCompilazione,
  fornitori: readonly { id: string; azioneQualifica?: string | null | undefined }[],
): string[] {
  return campi
    .filter((c) => c.tipo === 'fornitore')
    .filter((c) => {
      const scelto = stato[c.chiave];
      const f = fornitori.find((x) => x.id === scelto);
      const motivo = stato[chiaveMotivoFornitore(c.chiave)];
      return (
        f?.azioneQualifica === 'blocco' && !(typeof motivo === 'string' && motivo.trim() !== '')
      );
    })
    .map((c) => c.chiave);
}

/** Chiavi dei campi obbligatori ancora senza valore (la durata deriva dagli orari). */
export function mancanti(campi: readonly CampoModello[], valori: Record<string, unknown>) {
  return campi
    .filter((c) => c.obbligatorio && c.tipo !== 'durata' && !(c.chiave in valori))
    .map((c) => c.chiave);
}

/** Parti leggibili di un limite (es. "min 0", "max 4 °C") per il riepilogo W-02. */
export function partiLimite(
  campo: CampoModello,
  limite: Limite | undefined,
): { tipo: 'minimo' | 'massimo' | 'atteso' | 'ammessi'; valore: string }[] {
  if (!limite) return [];
  // Per sì/no il valore è la chiave di traduzione ('si' | 'no').
  if ('atteso' in limite) return [{ tipo: 'atteso', valore: limite.atteso ? 'si' : 'no' }];
  if ('ammessi' in limite) return [{ tipo: 'ammessi', valore: limite.ammessi.join(', ') }];
  const unita =
    campo.tipo === 'numero' && campo.unita
      ? ` ${campo.unita}`
      : campo.tipo === 'durata'
        ? ' min'
        : '';
  const parti: { tipo: 'minimo' | 'massimo'; valore: string }[] = [];
  if (limite.min !== undefined)
    parti.push({ tipo: 'minimo', valore: formattaNumero(limite.min) + unita });
  if (limite.max !== undefined)
    parti.push({ tipo: 'massimo', valore: formattaNumero(limite.max) + unita });
  return parti;
}

/** F-038: id del fornitore da un valore `{id, nome}` salvato. */
function idFornitore(v: unknown): string | undefined {
  return typeof v === 'object' && v !== null && 'id' in v && typeof v.id === 'string'
    ? v.id
    : undefined;
}

/** F-223: valore `lotto` salvato (`{id, origine, codice, nome}`), se lo è. */
export function valoreLotto(
  v: unknown,
): { id: string; origine: OrigineLotto; codice: string; nome: string } | null {
  if (typeof v !== 'object' || v === null) return null;
  const r = v as Record<string, unknown>;
  const origine = r['origine'];
  return typeof r['id'] === 'string' &&
    (origine === 'lotto' || origine === 'preparazione') &&
    typeof r['codice'] === 'string' &&
    typeof r['nome'] === 'string'
    ? { id: r['id'], origine, codice: r['codice'], nome: r['nome'] }
    : null;
}

/** F-049: stato del form a partire dai valori di una registrazione (per correggerla). */
export function statoDaValori(
  campi: readonly CampoModello[],
  valori: Record<string, unknown>,
): StatoCompilazione {
  const stato: StatoCompilazione = {};
  for (const c of campi.filter(campoSupportato)) {
    const v = valori[c.chiave];
    if (c.tipo === 'numero' && typeof v === 'number') stato[c.chiave] = formattaNumero(v);
    else if (c.tipo === 'si_no' && typeof v === 'boolean') stato[c.chiave] = v;
    else if (
      (c.tipo === 'scelta_multipla' || c.tipo === 'foto' || c.tipo === 'allegato') &&
      Array.isArray(v)
    )
      stato[c.chiave] = v.filter((x): x is string => typeof x === 'string');
    else if (c.tipo === 'fornitore' && idFornitore(v)) stato[c.chiave] = idFornitore(v);
    else if (c.tipo === 'lotto') {
      const l = valoreLotto(v);
      if (l) stato[c.chiave] = statoLotto(l.origine, l.id);
    } else if (typeof v === 'string') stato[c.chiave] = v;
  }
  return stato;
}

/**
 * F-049: valore di un campo da mostrare. Per sì/no restituisce la chiave di traduzione, per le
 * foto il numero di file; `null` se il campo non è compilato.
 */
export function valoreLeggibile(
  campo: CampoModello,
  v: unknown,
):
  | { testo: string }
  | { chiave: 'si' | 'no' }
  | { foto: number }
  | { allegati: number }
  | { lotto: { origine: OrigineLotto; codice: string; nome: string } }
  | null {
  if (v === undefined || v === null || v === '') return null;
  if (campo.tipo === 'numero' && typeof v === 'number')
    return { testo: formattaNumero(v) + (campo.unita ? ` ${campo.unita}` : '') };
  if (campo.tipo === 'durata' && typeof v === 'number') return { testo: formattaDurata(v) };
  if (campo.tipo === 'si_no' && typeof v === 'boolean') return { chiave: v ? 'si' : 'no' };
  if (campo.tipo === 'foto' && Array.isArray(v)) return v.length > 0 ? { foto: v.length } : null;
  if (campo.tipo === 'allegato' && Array.isArray(v))
    return v.length > 0 ? { allegati: v.length } : null;
  if (campo.tipo === 'fornitore' && typeof v === 'object' && 'nome' in v)
    return { testo: String(v.nome) };
  if (campo.tipo === 'lotto') {
    const l = valoreLotto(v);
    return l ? { lotto: { origine: l.origine, codice: l.codice, nome: l.nome } } : null;
  }
  if (Array.isArray(v)) return v.length > 0 ? { testo: v.map(String).join(', ') } : null;
  if (campo.tipo === 'data_ora' && typeof v === 'string') {
    const [data = '', ora = ''] = v.split('T');
    const [a, m, g] = data.split('-');
    return { testo: `${g ?? ''}/${m ?? ''}/${a ?? ''} ${ora}` };
  }
  if (campo.tipo === 'data' && typeof v === 'string') {
    const [a, m, g] = v.split('-');
    return { testo: `${g ?? ''}/${m ?? ''}/${a ?? ''}` };
  }
  return typeof v === 'string' ? { testo: v } : { testo: JSON.stringify(v) };
}
