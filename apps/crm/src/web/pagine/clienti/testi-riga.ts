/**
 * Le frasi di una riga dell'elenco, da date e numeri del servizio. `oggi` è il giorno di Roma che
 * manda il servizio: la pagina non usa mai l'orologio del PC. Le date sono `AAAA-MM-GG`.
 */
import type { RigaAzienda } from '../../api/schemi.js';
import { it } from '../../i18n/it.js';

const t = it.clienti;
const GIORNO_MS = 86_400_000;

/** Giorni di calendario da `da` ad `a` (positivi se `a` viene dopo). */
export function giorniTra(da: string, a: string): number {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${da}T00:00:00Z`)) / GIORNO_MS);
}

/** Il giorno di calendario che viene `quanti` giorni prima. */
export function giorniPrima(data: string, quanti: number): string {
  return new Date(Date.parse(`${data}T00:00:00Z`) - quanti * GIORNO_MS).toISOString().slice(0, 10);
}

/** `2026-12-09` → `09/12/2026`. */
export function giorno(data: string): string {
  return data.split('-').reverse().join('/');
}

/** Ultimo accesso: il giorno, mai l'ora (docs/12-crm.md §2.1), e quanto tempo è passato. */
export function ultimoAccesso(data: string | null, oggi: string): string {
  if (data === null) return t.mai;
  const fa = giorniTra(data, oggi);
  if (fa <= 0) return t.oggi;
  if (fa === 1) return t.ieri;
  return t.giornoFa(giorno(data), fa);
}

/** Fine della prova, solo per le aziende in prova. */
export function fineProva(
  azienda: Pick<RigaAzienda, 'stato' | 'fineProva'>,
  oggi: string,
): { testo: string; urgente: boolean } | null {
  if (azienda.stato !== 'prova') return null;
  if (azienda.fineProva === null) return { testo: t.fineProva.assente, urgente: false };
  const tra = giorniTra(oggi, azienda.fineProva);
  const data = giorno(azienda.fineProva);
  if (tra < 0) return { testo: t.fineProva.scaduta(-tra, data), urgente: true };
  if (tra === 0) return { testo: t.fineProva.oggi, urgente: true };
  if (tra === 1) return { testo: t.fineProva.domani, urgente: true };
  return { testo: t.fineProva.tra(tra, data), urgente: false };
}

/** Il promemoria aperto più vicino. `null` se non ce ne sono: la riga non dice niente. */
export function prossimoPromemoria(
  scadenza: string | null,
  oggi: string,
): { testo: string; scaduto: boolean } | null {
  if (scadenza === null) return null;
  const tra = giorniTra(oggi, scadenza);
  const p = t.promemoria;
  if (tra < 0) return { testo: p.scaduto(-tra, giorno(scadenza)), scaduto: true };
  if (tra === 0) return { testo: p.oggi, scaduto: false };
  return { testo: tra === 1 ? p.domani : p.per(giorno(scadenza)), scaduto: false };
}

/**
 * Il motivo del livello di utilizzo, dal codice della regola e dai suoi numeri. I numeri sono
 * fermi all'ultimo calcolo. Se manca qualcosa non si inventa: nessuna frase.
 */
export function motivoIndicatore(
  a: Pick<RigaAzienda, 'stato' | 'indicatoreRegola' | 'indicatoreNumeri'>,
): string | null {
  const { giorniIscrizione, giorniAccesso, passi, operazioni7 } = a.indicatoreNumeri;
  const m = t.motivo;
  switch (a.indicatoreRegola) {
    case 0:
      return a.stato === 'sospeso' ? m.sospesa : a.stato === 'disdetto' ? m.disdetta : null;
    case 1:
      return giorniIscrizione === undefined ? null : m.maiEntrata(giorniIscrizione);
    case 2:
    case 4:
      return giorniAccesso === undefined ? null : m.nessunAccesso(giorniAccesso);
    case 3:
      return m.nessunaOperazione30;
    case 5:
      return m.nessunaOperazione7;
    case 6:
      return passi === undefined ? null : m.avvioIncompleto(passi);
    case 7:
      return giorniAccesso === undefined || operazioni7 === undefined
        ? null
        : m.regolare(giorniAccesso, operazioni7);
    default:
      return null;
  }
}

/** Dove sta l'azienda: la città, o quante sedi se sono più d'una, e la partita IVA. */
export function doveEPartitaIva(a: Pick<RigaAzienda, 'comuni' | 'sediAttive' | 'piva'>): string {
  const [primo, ...altri] = a.comuni;
  return [
    primo === undefined ? null : altri.length > 0 ? t.comuneEAltri(primo, altri.length) : primo,
    a.sediAttive === 1 ? null : t.sedi(a.sediAttive),
    a.piva === null ? null : t.partitaIva(a.piva),
  ]
    .filter((x) => x !== null)
    .join(' · ');
}
