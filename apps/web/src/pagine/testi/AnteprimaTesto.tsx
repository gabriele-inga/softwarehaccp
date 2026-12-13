import { segmentiInLinea, type BloccoTesto, type ContenutoTesto } from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { Fragment } from 'react';
import { queryUrlFile } from '../../api/file.js';

/** Testo con il **grassetto** (React protegge il contenuto: nessun HTML). */
function InLinea({ testo }: { testo: string }) {
  return (
    <>
      {segmentiInLinea(testo).map((s, i) =>
        s.grassetto ? <strong key={i}>{s.testo}</strong> : <Fragment key={i}>{s.testo}</Fragment>,
      )}
    </>
  );
}

function Immagine({
  tenantId,
  fileId,
  didascalia,
}: {
  tenantId: string;
  fileId: string;
  didascalia: string;
}) {
  const url = useQuery(queryUrlFile(tenantId, fileId));
  return (
    <figure className="flex flex-col gap-1">
      {url.data ? (
        <img
          src={url.data.url}
          alt={didascalia}
          className="max-h-96 max-w-full self-start object-contain"
        />
      ) : null}
      {didascalia ? <figcaption className="text-sm italic">{didascalia}</figcaption> : null}
    </figure>
  );
}

function Blocco({ b, tenantId }: { b: BloccoTesto; tenantId: string }) {
  switch (b.tipo) {
    case 'titolo': {
      const Tag = b.livello === 1 ? 'h3' : b.livello === 2 ? 'h4' : 'h5';
      const classe =
        b.livello === 1
          ? 'text-xl font-bold'
          : b.livello === 2
            ? 'text-lg font-bold'
            : 'font-semibold';
      return (
        <Tag className={classe}>
          <InLinea testo={b.testo} />
        </Tag>
      );
    }
    case 'paragrafo':
      return (
        <p className="whitespace-pre-line">
          <InLinea testo={b.testo} />
        </p>
      );
    case 'elenco': {
      const Tag = b.numerato ? 'ol' : 'ul';
      return (
        <Tag className={b.numerato ? 'list-decimal pl-6' : 'list-disc pl-6'}>
          {b.voci.map((v, i) => (
            <li key={i}>
              <InLinea testo={v} />
            </li>
          ))}
        </Tag>
      );
    }
    case 'tabella': {
      const [testa, ...corpo] = b.righe;
      return (
        <div className="overflow-x-auto">
          <table className="min-w-max border-collapse text-sm">
            <thead>
              <tr>
                {(testa ?? []).map((c, i) => (
                  <th
                    key={i}
                    scope="col"
                    className="border border-bordo px-2 py-1 text-left font-semibold"
                  >
                    <InLinea testo={c} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {corpo.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j} className="border border-bordo px-2 py-1">
                      <InLinea testo={c} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case 'immagine':
      return <Immagine tenantId={tenantId} fileId={b.fileId} didascalia={b.didascalia} />;
  }
}

/** F-238: il documento come verrà stampato (e com'è nel file Word). */
export function AnteprimaTesto({
  titolo,
  contenuto,
  tenantId,
}: {
  titolo: string;
  contenuto: ContenutoTesto;
  tenantId: string;
}) {
  return (
    <article className="flex flex-col gap-3">
      <h2 className="text-2xl font-bold">{titolo}</h2>
      {contenuto.blocchi.map((b, i) => (
        <Blocco key={i} b={b} tenantId={tenantId} />
      ))}
    </article>
  );
}
