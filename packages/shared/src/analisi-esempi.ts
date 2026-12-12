/**
 * F-222: esempi di criteri microbiologici dal Reg. (CE) n. 2073/2005, allegato I, da proporre
 * **solo come esempi**: l'utente li sceglie, li verifica (con il consulente o il laboratorio) e
 * li salva sul proprio parametro; nessuno è attivo da solo. Valori dal testo originale (GU L 338
 * del 22.12.2005): prima della pubblicazione vanno confrontati con il testo consolidato vigente
 * su EUR-Lex. Il regolamento valuta piani di campionamento (n unità, c tra m e M): il software
 * valuta ogni valore inserito sul criterio, la lettura sul piano n/c resta del consulente.
 */
import type { CriterioAnalisi, MatriceAnalisi } from './analisi.js';

export interface EsempioCriterioAnalisi {
  /** Chiave stabile dell'esempio. */
  id: string;
  matrice: MatriceAnalisi;
  nome: string;
  metodo: string;
  criterio: CriterioAnalisi;
  /** Riferimento (articolo, riga dell'allegato, categoria e fase) da riportare nel parametro. */
  fonte: string;
}

export const ESEMPI_CRITERI_ANALISI: readonly EsempioCriterioAnalisi[] = [
  {
    // ESEMPIO – fonte: docs/ricerche/F-222-analisi-laboratorio.md
    id: 'listeria-rte-conservabilita',
    matrice: 'alimento',
    nome: 'Listeria monocytogenes',
    metodo: 'EN/ISO 11290-2',
    criterio: { tipo: 'limite', limite: 100, limiteMassimo: null, unita: 'ufc/g' },
    fonte:
      'ESEMPIO – Reg. (CE) 2073/2005, all. I, cap. 1, riga 1.2: alimenti pronti che costituiscono terreno favorevole alla crescita di L. monocytogenes, prodotti immessi sul mercato durante il periodo di conservabilità (n = 5, c = 0)',
  },
  {
    // ESEMPIO – fonte: docs/ricerche/F-222-analisi-laboratorio.md
    id: 'listeria-rte-produttore',
    matrice: 'alimento',
    nome: 'Listeria monocytogenes',
    metodo: 'EN/ISO 11290-1',
    criterio: { tipo: 'assenza', quantita: 'in 25 g' },
    fonte:
      'ESEMPIO – Reg. (CE) 2073/2005, all. I, cap. 1, riga 1.2: alimenti pronti che costituiscono terreno favorevole alla crescita di L. monocytogenes, prima che non siano più sotto il controllo diretto del produttore (n = 5, c = 0)',
  },
  {
    // ESEMPIO – fonte: docs/ricerche/F-222-analisi-laboratorio.md
    id: 'salmonella-carne-cruda',
    matrice: 'alimento',
    nome: 'Salmonella',
    metodo: 'EN/ISO 6579',
    criterio: { tipo: 'assenza', quantita: 'in 25 g' },
    fonte:
      'ESEMPIO – Reg. (CE) 2073/2005, all. I, cap. 1, riga 1.4: carne macinata e preparazioni a base di carne destinate ad essere consumate crude, prodotti immessi sul mercato durante il periodo di conservabilità (n = 5, c = 0)',
  },
  {
    // ESEMPIO – fonte: docs/ricerche/F-222-analisi-laboratorio.md
    id: 'ecoli-carne-macinata',
    matrice: 'alimento',
    nome: 'E. coli',
    metodo: 'ISO 16649-1 o 2',
    criterio: { tipo: 'limite', limite: 50, limiteMassimo: 500, unita: 'ufc/g' },
    fonte:
      'ESEMPIO – Reg. (CE) 2073/2005, all. I, cap. 2, riga 2.1.6: carne macinata, criterio di igiene del processo a fine lavorazione (n = 5, c = 2; m = 50, M = 500 ufc/g)',
  },
];
