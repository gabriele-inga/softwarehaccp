/**
 * F-403 (B-36): registro delle attività leggibile da chi non è un tecnico. Nomi tecnici senza
 * «_» quando non hanno un nome in italiano; prima e dopo come righe «dato: prima → dopo».
 */

/** «valoriEsempio» → «Valori esempio», «non_conformita» → «Non conformita». */
export function umanizza(chiave: string): string {
  const t = chiave
    .replace(/_/g, ' ')
    .replace(/([a-zà-ù])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .trim();
  return t.charAt(0).toLocaleUpperCase('it') + t.slice(1);
}

type Oggetto = Record<string, unknown>;
const eOggetto = (v: unknown): v is Oggetto =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export interface RigaConfronto {
  chiave: string;
  prima: unknown;
  dopo: unknown;
  cambiato: boolean;
}

/**
 * Righe del confronto se prima e dopo sono oggetti (o uno manca); `null` altrimenti (allora si
 * mostra il formato tecnico).
 */
export function righeConfronto(prima: unknown, dopo: unknown): RigaConfronto[] | null {
  if ((prima !== null && !eOggetto(prima)) || (dopo !== null && !eOggetto(dopo))) return null;
  const p = prima ?? {};
  const d = dopo ?? {};
  const chiavi = [...new Set([...Object.keys(d), ...Object.keys(p)])];
  return chiavi.map((chiave) => ({
    chiave,
    prima: p[chiave],
    dopo: d[chiave],
    cambiato: JSON.stringify(p[chiave]) !== JSON.stringify(d[chiave]),
  }));
}

/** Valore in una riga: testi e numeri come sono, elenchi separati da virgola, il resto compatto. */
export function testoValore(v: unknown, siNo: { si: string; no: string }): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? siNo.si : siNo.no;
  if (typeof v === 'number')
    return v.toLocaleString('it-IT', { useGrouping: false, maximumFractionDigits: 6 });
  if (typeof v === 'string') return v;
  if (Array.isArray(v) && v.every((x) => typeof x === 'string' || typeof x === 'number'))
    return v.length === 0 ? '—' : v.join(', ');
  return JSON.stringify(v);
}
