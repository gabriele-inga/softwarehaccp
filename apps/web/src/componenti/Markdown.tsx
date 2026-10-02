import type { ReactNode } from 'react';

/** Grassetto `**…**` e corsivo `_…_` come elementi React (mai HTML). */
function inline(testo: string): ReactNode[] {
  return testo.split(/(\*\*[^*]+\*\*|_[^_]+_)/g).map((parte, i) => {
    if (parte.startsWith('**') && parte.endsWith('**') && parte.length > 4)
      return <strong key={i}>{parte.slice(2, -2)}</strong>;
    if (parte.startsWith('_') && parte.endsWith('_') && parte.length > 2)
      return <em key={i}>{parte.slice(1, -1)}</em>;
    return parte;
  });
}

/**
 * F-060: markdown essenziale (titoli `#`, elenchi `-`/`1.`, paragrafi, grassetto e corsivo)
 * reso con elementi React: il testo non diventa mai HTML.
 */
export function Markdown({ testo }: { testo: string }) {
  const blocchi: ReactNode[] = [];
  let elenco: { ordinato: boolean; voci: string[] } | null = null;
  let paragrafo: string[] = [];
  const chiudi = () => {
    if (paragrafo.length > 0) {
      blocchi.push(<p key={blocchi.length}>{inline(paragrafo.join(' '))}</p>);
      paragrafo = [];
    }
    if (elenco) {
      const voci = elenco.voci.map((v, i) => <li key={i}>{inline(v)}</li>);
      blocchi.push(
        elenco.ordinato ? (
          <ol key={blocchi.length} className="list-decimal pl-6">
            {voci}
          </ol>
        ) : (
          <ul key={blocchi.length} className="list-disc pl-6">
            {voci}
          </ul>
        ),
      );
      elenco = null;
    }
  };
  for (const riga of testo.split('\n')) {
    const titolo = /^(#{1,3})\s+(.*)$/.exec(riga);
    const voce = /^\s*(?:([-*])|(\d+)\.)\s+(.*)$/.exec(riga);
    if (titolo) {
      chiudi();
      blocchi.push(
        <p key={blocchi.length} className="font-semibold">
          {inline(titolo[2] ?? '')}
        </p>,
      );
    } else if (voce) {
      if (paragrafo.length > 0) chiudi();
      const ordinato = voce[2] !== undefined;
      if (elenco && elenco.ordinato !== ordinato) chiudi();
      elenco ??= { ordinato, voci: [] };
      elenco.voci.push(voce[3] ?? '');
    } else if (riga.trim() === '') {
      chiudi();
    } else {
      if (elenco) chiudi();
      paragrafo.push(riga.trim());
    }
  }
  chiudi();
  return <div className="flex flex-col gap-2">{blocchi}</div>;
}
