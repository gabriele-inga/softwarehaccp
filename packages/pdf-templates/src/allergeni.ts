/**
 * PDF della matrice allergeni (F-303, corsia B): ricette × 14 allergeni dell'All. II del
 * Reg. UE 1169/2011, con "contiene" e "può contenere tracce", come documentazione scritta per
 * banco e ristorazione (D.Lgs. 231/2017 art. 19). Dati dichiarati dall'azienda: nessun
 * giudizio di conformità.
 */
import { documentoPdf, escapa, type Intestazione } from './documento.js';

export interface DatiMatriceAllergeniPdf {
  /** Colonne in ordine di Allegato II. */
  allergeni: { codice: string; nome: string }[];
  righe: {
    nome: string;
    tipo: 'prodotto' | 'semilavorato';
    contiene: string[];
    tracce: string[];
    completo: boolean;
  }[];
}

export function pdfMatriceAllergeni(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiMatriceAllergeniPdf,
  generatoIl: Date,
) {
  const titolo = 'Matrice degli allergeni';
  const intest = `<tr><th>Prodotto</th>${d.allergeni.map((a) => `<th class="verticale">${escapa(a.nome)}</th>`).join('')}</tr>`;
  const sezione = (tipo: 'prodotto' | 'semilavorato', nome: string) => {
    const righe = d.righe.filter((r) => r.tipo === tipo);
    if (righe.length === 0) return '';
    const corpo = righe
      .map((r) => {
        const celle = d.allergeni
          .map((a) =>
            r.contiene.includes(a.codice)
              ? '<td class="c">X</td>'
              : r.tracce.includes(a.codice)
                ? '<td class="c">T</td>'
                : '<td></td>',
          )
          .join('');
        const nomeRiga = r.completo ? escapa(r.nome) : `${escapa(r.nome)} *`;
        return `<tr><td>${nomeRiga}</td>${celle}</tr>`;
      })
      .join('\n');
    return `<h2>${nome}</h2><table><thead>${intest}</thead><tbody>\n${corpo}\n</tbody></table>`;
  };
  const incompleti = d.righe.some((r) => !r.completo);
  const corpo = `<style>
  th.verticale { writing-mode: vertical-rl; transform: rotate(180deg); white-space: nowrap; font-size: 8pt; }
  td.c { text-align: center; font-weight: bold; }
</style>
<h1>${titolo}</h1>
<p>Sostanze o prodotti che provocano allergie o intolleranze (Reg. UE 1169/2011, Allegato II) presenti negli ingredienti, anche attraverso i semilavorati.</p>
<p>Legenda: <strong>X</strong> = contiene · <strong>T</strong> = può contenere tracce (informazione volontaria).${incompleti ? ' <strong>*</strong> = dati incompleti: almeno un ingrediente ha gli allergeni non indicati.' : ''}</p>
${sezione('prodotto', 'Prodotti')}
${sezione('semilavorato', 'Semilavorati')}
${d.righe.length === 0 ? '<p>Nessuna ricetta.</p>' : ''}
<p class="nota">Dati dichiarati dall’azienda e dai fornitori nelle schede delle materie prime: da verificare prima dell’uso. Per gli alimenti serviti dalle collettività la documentazione scritta deve essere facilmente reperibile per l’autorità competente e per il consumatore (D.Lgs. 231/2017, art. 19).</p>`;
  return documentoPdf({
    intestazione: { ...intestazione, titolo },
    corpo,
    dati: d,
    generatoIl,
    orizzontale: true,
  });
}
