/**
 * CSV degli addetti (F-282): le stesse colonne in export e in import. Le sedi si scrivono per
 * nome; «Attivo» e «Utente collegato» escono nell'export ma non si importano (l'utente si collega
 * dalla pagina). Nessun valore normativo.
 */
import { z } from 'zod';
import { schemaDatiAddetto } from './addetti.js';
import { dataCsv, elencoCsv, type ColonnaCsv } from './csv-tabella.js';

export const COLONNE_CSV_ADDETTI = [
  { intestazione: 'Nome', campo: 'nome' },
  { intestazione: 'Cognome', campo: 'cognome' },
  { intestazione: 'Mansione', campo: 'mansione' },
  { intestazione: 'Sedi', campo: 'sedi' },
  { intestazione: 'Data di cessazione', campo: 'dataCessazione' },
  { intestazione: 'Attivo', campo: null },
  { intestazione: 'Utente collegato', campo: null },
] as const satisfies readonly ColonnaCsv[];

/** Riga del file: i dati dell'addetto con le sedi per nome (risolte dall'api). */
export const schemaAddettoCsv = schemaDatiAddetto
  .pick({ nome: true, cognome: true, mansione: true, dataCessazione: true })
  .extend({ sedi: z.array(z.string().trim().min(1).max(120)).max(200).optional() });
export type AddettoCsv = z.output<typeof schemaAddettoCsv>;

/** Celle del file → valori per `schemaAddettoCsv` (solo le colonne presenti). */
export function preparaAddettoCsv(
  celle: Record<string, string>,
  errori: string[],
): Record<string, unknown> {
  const v: Record<string, unknown> = { ...celle };
  if (celle['sedi'] !== undefined) v['sedi'] = elencoCsv(celle['sedi']);
  if (celle['dataCessazione'] !== undefined) {
    const d = dataCsv(celle['dataCessazione']);
    if (d === undefined) errori.push('Data di cessazione: data non valida (gg/mm/aaaa)');
    v['dataCessazione'] = d ?? null;
  }
  return v;
}

/** Un addetto si riconosce da nome e cognome insieme. */
export const chiaveAddettoCsv = (a: { nome: string; cognome: string }) =>
  `${a.nome} ${a.cognome}`.trim().replace(/\s+/g, ' ').toLocaleLowerCase('it');
