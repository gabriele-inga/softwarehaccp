/**
 * CSV dei fornitori (F-280): le stesse colonne in export e in import. «Attivo» e lo stato di
 * qualifica non si importano: il primo si cambia dalla pagina, il secondo solo con una
 * valutazione motivata (F-232). Nessun valore normativo.
 */
import { dataCsv, elencoCsv, siNoCsv, type ColonnaCsv } from './csv-tabella.js';

export const COLONNE_CSV_FORNITORI = [
  { intestazione: 'Ragione sociale', campo: 'ragioneSociale' },
  { intestazione: 'Partita IVA', campo: 'partitaIva' },
  { intestazione: 'Categorie', campo: 'categorie' },
  { intestazione: 'Referente', campo: 'referente' },
  { intestazione: 'Telefono', campo: 'telefono' },
  { intestazione: 'Email', campo: 'email' },
  { intestazione: 'Tipo', campo: 'tipo' },
  { intestazione: 'Indirizzo', campo: 'indirizzo' },
  { intestazione: 'Stabilimento', campo: 'stabilimento' },
  { intestazione: 'Numero di registrazione', campo: 'numeroRegistrazione' },
  { intestazione: 'Numero di riconoscimento', campo: 'numeroRiconoscimento' },
  { intestazione: 'Numero verificato il', campo: 'numeroVerificatoIl' },
  { intestazione: 'Numero verificato dove', campo: 'numeroVerificatoDove' },
  { intestazione: 'Origine animale', campo: 'origineAnimale' },
  { intestazione: 'Trasporto', campo: 'trasporto' },
  { intestazione: 'Temperatura controllata', campo: 'temperaturaControllata' },
  { intestazione: 'Acquisto occasionale', campo: 'acquistoOccasionale' },
  { intestazione: 'Note', campo: 'note' },
  { intestazione: 'Attivo', campo: null },
] as const satisfies readonly ColonnaCsv[];

/** Colonne che finiscono dentro `contatti`. */
export const CAMPI_CONTATTI_CSV = ['referente', 'telefono', 'email'] as const;
const SI_NO = ['origineAnimale', 'temperaturaControllata', 'acquistoOccasionale'] as const;
const titolo = (campo: string) =>
  COLONNE_CSV_FORNITORI.find((c) => c.campo === campo)?.intestazione ?? campo;

/** Celle del file → corpo per `schemaDatiFornitore` (solo le colonne presenti). */
export function preparaFornitoreCsv(
  celle: Record<string, string>,
  errori: string[],
): Record<string, unknown> {
  // Contatti e colonne sì/no si aggiungono sotto, già convertiti.
  const aParte: readonly string[] = [...CAMPI_CONTATTI_CSV, ...SI_NO];
  const v: Record<string, unknown> = Object.fromEntries(
    Object.entries(celle).filter(([k]) => !aParte.includes(k)),
  );
  if (celle['categorie'] !== undefined) v['categorie'] = elencoCsv(celle['categorie']);
  const contatti: Record<string, string> = {};
  for (const c of CAMPI_CONTATTI_CSV) {
    if (celle[c] !== undefined) contatti[c] = celle[c];
  }
  if (Object.keys(contatti).length > 0) v['contatti'] = contatti;
  for (const c of SI_NO) {
    if (celle[c] === undefined) continue;
    const b = siNoCsv(celle[c]);
    if (b === undefined) errori.push(`${titolo(c)}: scrivi sì oppure no`);
    // Solo «temperatura controllata» può restare «non indicato».
    if (b !== undefined && (b !== null || c === 'temperaturaControllata')) v[c] = b;
  }
  if (celle['numeroVerificatoIl'] !== undefined) {
    const d = dataCsv(celle['numeroVerificatoIl']);
    if (d === undefined)
      errori.push(`${titolo('numeroVerificatoIl')}: data non valida (gg/mm/aaaa)`);
    v['numeroVerificatoIl'] = d ?? null;
  }
  if (celle['trasporto'] !== undefined)
    v['trasporto'] = celle['trasporto'].trim().toLowerCase() || null;
  return v;
}
