import type { ReactNode } from 'react';

/**
 * F-270: contenuto di una riga di `TabellaElenco` sotto 1280 px: il nome, lo stato se serve e i
 * dati secondari su una riga sola, separati da un punto. I valori vuoti non compaiono.
 */
export function ContenutoRiga({
  nome,
  stato,
  dati = [],
  children,
}: {
  nome: ReactNode;
  stato?: ReactNode;
  dati?: readonly (string | null | undefined | false)[];
  /** Testi lunghi che meritano una riga propria. */
  children?: ReactNode;
}) {
  const presenti = dati.filter(Boolean);
  return (
    <>
      <span className="font-semibold [overflow-wrap:anywhere] text-neutro-900">{nome}</span>
      {stato ? <span className="flex flex-wrap items-center gap-1.5">{stato}</span> : null}
      {presenti.length > 0 ? (
        <span className="text-sm [overflow-wrap:anywhere] text-neutro-600">
          {presenti.join(' · ')}
        </span>
      ) : null}
      {children}
    </>
  );
}

/** La prima cella della tabella: il nome e, sotto, il dato che lo distingue. */
export function CellaNome({ nome, sotto }: { nome: ReactNode; sotto?: ReactNode }) {
  return (
    <>
      <span className="block font-semibold [overflow-wrap:anywhere] text-neutro-900">{nome}</span>
      {sotto ? (
        <span className="block [overflow-wrap:anywhere] text-neutro-600">{sotto}</span>
      ) : null}
    </>
  );
}
