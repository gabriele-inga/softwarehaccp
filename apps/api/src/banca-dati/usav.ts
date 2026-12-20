/**
 * Banca dati svizzera dei valori nutritivi V 7.1 (USAV) — F-293: lettura del file generato da
 * `scripts/genera-usav.py` (foglio «Alimenti generici», nomi in italiano) senza modificarne i
 * valori. Dati di riferimento uguali per tutte le aziende: nessuna tabella, nessun dato aziendale.
 * Fonte: docs/ricerche/F-293-banche-dati-nutrizionali.md
 */
import { readFileSync } from 'node:fs';
import {
  CODICI_NUTRIENTI,
  RIFERIMENTI_NUTRIENTI,
  type AlimentoBancaDati,
  type CodiceNutriente,
  type RiferimentoNutrienti,
  type ValoreCiqual,
} from '@haccp/shared';

const FISSE = ['codice', 'nome', 'sinonimi', 'categoria', 'riferimento'];

/** Righe del file TSV → alimenti; `valore` interpreta vuoto, `t` e `<x` come per Ciqual. */
export function leggiTsvUsav(
  testo: string,
  valore: (s: string) => ValoreCiqual | null,
): AlimentoBancaDati[] {
  const [intest, ...righe] = testo.split('\n').filter((r) => r !== '');
  const colonne = (intest ?? '').split('\t');
  const nutrienti = colonne.slice(FISSE.length) as CodiceNutriente[];
  if (
    colonne.slice(0, FISSE.length).join() !== FISSE.join() ||
    nutrienti.some((c) => !CODICI_NUTRIENTI.includes(c))
  )
    throw new Error('Intestazione del file USAV inattesa');
  return righe.map((r) => {
    const c = r.split('\t');
    const riferimento = c[4] as RiferimentoNutrienti;
    if (!RIFERIMENTI_NUTRIENTI.includes(riferimento))
      throw new Error(`Riferimento USAV non valido: ${c[4] ?? ''}`);
    const valori: AlimentoBancaDati['valori'] = {};
    nutrienti.forEach((n, i) => {
      const v = valore(c[i + FISSE.length] ?? '');
      if (v) valori[n] = v;
    });
    return {
      fonte: 'usav',
      codice: c[0] ?? '',
      nome: c[1] ?? '',
      altroNome: c[2] || null,
      categoria: c[3] || null,
      riferimento,
      valori,
    };
  });
}

export const leggiUsav = (valore: (s: string) => ValoreCiqual | null) =>
  leggiTsvUsav(readFileSync(new URL('./usav-7.1.tsv', import.meta.url), 'utf8'), valore);
