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

/**
 * F-320: cartello (piatti × 14 allergeni) o scheda (ingredienti con l'allergene in grassetto,
 * art. 21) degli allergeni di un menu, con data e versione decise alla richiesta. Il numero di
 * versione sale solo quando cambia il contenuto. Fonte: docs/ricerche/F-320-allergeni-comunicazione.md
 */
export interface DatiAllergeniMenuPdf {
  formato: 'cartello' | 'scheda';
  menu: string;
  note: string | null;
  versione: number;
  /** Data della versione (ISO). */
  stampatoIl: string;
  allergeni: { codice: string; nome: string }[];
  piatti: {
    nome: string;
    sostituzioni: string | null;
    contiene: string[];
    tracce: string[];
    completo: boolean;
    ingredienti: { nome: string; allergeni: string[] | null; tracce: string[] | null }[];
  }[];
}

const dataIt = (iso: string) =>
  new Intl.DateTimeFormat('it-IT', { dateStyle: 'long', timeZone: 'Europe/Rome' }).format(
    new Date(iso),
  );

export function pdfAllergeniMenu(
  intestazione: Omit<Intestazione, 'titolo'>,
  d: DatiAllergeniMenuPdf,
  generatoIl: Date,
) {
  const titolo = `${d.formato === 'cartello' ? 'Cartello' : 'Scheda'} allergeni — ${d.menu}`;
  const nomi = new Map(d.allergeni.map((a) => [a.codice, a.nome]));
  const elenco = (c: readonly string[]) => c.map((x) => escapa(nomi.get(x) ?? x)).join(', ');
  const versione = `<p><strong>Versione ${String(d.versione)} del ${escapa(dataIt(d.stampatoIl))}</strong></p>`;
  const incompleti = d.piatti.some((p) => !p.completo);
  const asterisco = incompleti
    ? '<p><strong>*</strong> = dati incompleti: almeno un ingrediente ha gli allergeni non indicati; chiedere al personale.</p>'
    : '';
  const nomePiatto = (p: DatiAllergeniMenuPdf['piatti'][number]) =>
    p.completo ? escapa(p.nome) : `${escapa(p.nome)} *`;
  let contenuto: string;
  if (d.formato === 'cartello') {
    const intest = `<tr><th>Piatto</th>${d.allergeni.map((a) => `<th class="verticale">${escapa(a.nome)}</th>`).join('')}<th>Sostituzioni</th></tr>`;
    const righe = d.piatti
      .map((p) => {
        const celle = d.allergeni
          .map((a) =>
            p.contiene.includes(a.codice)
              ? '<td class="c">X</td>'
              : p.tracce.includes(a.codice)
                ? '<td class="c">T</td>'
                : '<td></td>',
          )
          .join('');
        return `<tr><td>${nomePiatto(p)}</td>${celle}<td>${escapa(p.sostituzioni ?? '')}</td></tr>`;
      })
      .join('\n');
    contenuto = `<p>Legenda: <strong>X</strong> = contiene · <strong>T</strong> = può contenere tracce (informazione volontaria).</p>${asterisco}
<table><thead>${intest}</thead><tbody>\n${righe}\n</tbody></table>`;
  } else {
    contenuto =
      asterisco +
      d.piatti
        .map((p) => {
          const ingr = p.ingredienti
            .map((i) =>
              i.allergeni === null
                ? `${escapa(i.nome)} (allergeni non indicati)`
                : i.allergeni.length > 0
                  ? `<strong>${escapa(i.nome)}</strong> (${elenco(i.allergeni)})`
                  : escapa(i.nome),
            )
            .join(', ');
          return `<section class="piatto"><h2>${nomePiatto(p)}</h2>
<p><strong>Contiene:</strong> ${p.contiene.length > 0 ? elenco(p.contiene) : p.completo ? 'nessuno dei 14 allergeni dichiarati' : 'dati incompleti'}</p>
${p.tracce.length > 0 ? `<p><strong>Può contenere tracce di:</strong> ${elenco(p.tracce)}</p>` : ''}
<p><strong>Ingredienti:</strong> ${ingr || '—'}</p>
${p.sostituzioni ? `<p><strong>Sostituzioni:</strong> ${escapa(p.sostituzioni)}</p>` : ''}</section>`;
        })
        .join('\n');
  }
  const corpo = `<style>
  th.verticale { writing-mode: vertical-rl; transform: rotate(180deg); white-space: nowrap; font-size: 8pt; }
  td.c { text-align: center; font-weight: bold; }
  section.piatto { break-inside: avoid; margin-bottom: 8pt; }
</style>
<h1>${escapa(titolo)}</h1>
${versione}
<p>Sostanze o prodotti che provocano allergie o intolleranze (Reg. UE 1169/2011, Allegato II) presenti nei piatti, anche attraverso i semilavorati.</p>
${d.note ? `<p>${escapa(d.note)}</p>` : ''}
${d.piatti.length === 0 ? '<p>Nessun piatto nel menu.</p>' : contenuto}
<p class="nota">Per informazioni sugli allergeni rivolgersi al personale. Dati dichiarati dall’azienda e dai fornitori: da verificare prima dell’uso. Le sostituzioni sono indicate dall’azienda. Documentazione scritta da tenere facilmente reperibile per l’autorità competente e per il consumatore (D.Lgs. 231/2017, art. 19).</p>`;
  return documentoPdf({
    intestazione: { ...intestazione, titolo },
    corpo,
    dati: d,
    generatoIl,
    orizzontale: d.formato === 'cartello',
  });
}
