import { classi, classiTabella, ElencoRighe, Scheda, Scheletro } from '@haccp/ui';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { it } from '../i18n/it.js';
import { useSchermoTabella } from './useSchermo.js';

export interface Colonna<V> {
  id: string;
  titolo: string;
  className?: string;
  cella: (voce: V) => ReactNode;
  /** Se c'è, l'intestazione è un pulsante che ordina; `verso` è quello di adesso, se è attivo. */
  ordine?: { verso: 'asc' | 'desc' | undefined; onOrdina: () => void };
}

const classeCella = 'px-3 py-3 first:pl-4 last:pr-4';

function Intestazione<V>({ colonna }: { colonna: Colonna<V> }) {
  const { ordine } = colonna;
  const Freccia =
    ordine?.verso === 'asc' ? ArrowUp : ordine?.verso === 'desc' ? ArrowDown : ChevronsUpDown;
  return (
    <th
      scope="col"
      aria-sort={ordine?.verso ? (ordine.verso === 'asc' ? 'ascending' : 'descending') : undefined}
      className={classi(
        classiTabella.cellaIntestazione,
        'px-3 py-2 whitespace-nowrap first:pl-4 last:pr-4',
        colonna.className,
      )}
    >
      {ordine ? (
        <button
          type="button"
          onClick={ordine.onOrdina}
          className={classi(
            '-mx-1.5 inline-flex min-h-8 items-center gap-1 rounded-sm px-1.5 font-semibold hover:bg-primario/10 hover:text-neutro-900',
            ordine.verso ? 'text-neutro-900' : '',
          )}
        >
          {colonna.titolo}
          <Freccia aria-hidden="true" className="size-3.5 shrink-0" />
        </button>
      ) : (
        colonna.titolo
      )}
    </th>
  );
}

/**
 * Un elenco di sola lettura, con la forma di quelli del programma: da 1280 px una tabella, sotto
 * righe a scheda. Nel documento c'è una forma sola, così ogni nome accessibile resta unico.
 */
export function TabellaElenco<V>({
  etichetta,
  voci,
  chiave,
  colonne,
  riga,
  inAttesa = false,
}: {
  /** Nome della tabella o dell'elenco per i lettori di schermo. */
  etichetta: string;
  voci: readonly V[];
  chiave: (voce: V) => string;
  /** La prima colonna è l'intestazione della riga. */
  colonne: readonly Colonna<V>[];
  /** Sotto 1280 px: il contenuto della riga. */
  riga: (voce: V) => ReactNode;
  /** Sono le righe di prima, in attesa di quelle nuove. */
  inAttesa?: boolean;
}) {
  const tabella = useSchermoTabella();
  return (
    <Scheda
      spaziatura="nessuno"
      aria-busy={inAttesa}
      className={classi(
        'overflow-hidden transition-opacity duration-150 ease-uscita motion-reduce:transition-none',
        inAttesa ? 'opacity-60' : '',
      )}
    >
      {tabella ? (
        <div className="overflow-x-auto">
          <table className={classiTabella.tabella} aria-label={etichetta}>
            <thead className={classiTabella.intestazione}>
              <tr>
                {colonne.map((c) => (
                  <Intestazione key={c.id} colonna={c} />
                ))}
              </tr>
            </thead>
            <tbody>
              {voci.map((v) => (
                <tr key={chiave(v)} className={classiTabella.riga}>
                  {colonne.map((c, n) =>
                    n === 0 ? (
                      <th
                        key={c.id}
                        scope="row"
                        className={classi(classeCella, 'text-left font-normal', c.className)}
                      >
                        {c.cella(v)}
                      </th>
                    ) : (
                      <td key={c.id} className={classi(classeCella, c.className)}>
                        {c.cella(v)}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ElencoRighe aria-label={etichetta}>
          {voci.map((v) => (
            <li
              key={chiave(v)}
              className="relative px-4 py-3 transition-colors duration-150 hover:bg-superficie-tenue/70 motion-reduce:transition-none"
            >
              {riga(v)}
            </li>
          ))}
        </ElencoRighe>
      )}
    </Scheda>
  );
}

/** Attesa del primo elenco: sagome di riga e un testo per i lettori di schermo. */
export function AttesaElenco() {
  return (
    <Scheda aria-busy="true" className="gap-5">
      <span className="sr-only">{it.comune.caricamento}</span>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="flex items-center gap-4">
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Scheletro className="h-4 w-1/2" />
            <Scheletro className="h-3.5 w-1/3" />
          </span>
          <Scheletro className="h-6 w-24 shrink-0 rounded-lg" />
        </span>
      ))}
    </Scheda>
  );
}

/** Elenco senza voci: che cosa vuol dire e che cosa si può fare. */
export function ElencoVuoto({
  titolo,
  testo,
  azione,
}: {
  titolo: string;
  testo: string;
  azione?: ReactNode;
}) {
  return (
    <Scheda className="items-start gap-1">
      <h3 className="text-titolo-scheda">{titolo}</h3>
      <p className="max-w-prose text-sm text-neutro-600">{testo}</p>
      {azione ? <div className="mt-2 flex flex-wrap gap-2">{azione}</div> : null}
    </Scheda>
  );
}
