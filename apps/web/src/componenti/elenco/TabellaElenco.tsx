import { classi, classiTabella, ElencoRighe, Scheda, Scheletro } from '@haccp/ui';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight } from 'lucide-react';
import { Fragment, type MouseEvent, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSchermoTabella } from '../useDesktop.js';

export interface Colonna<V> {
  id: string;
  titolo: string;
  /** Classi di intestazione e celle: larghezza (`w-32`) e allineamento. */
  className?: string;
  cella: (voce: V) => ReactNode;
  /**
   * F-430: colonna ordinabile. L'intestazione diventa un pulsante e dichiara `aria-sort`;
   * `direzione` è quella attuale se l'elenco è ordinato per questa colonna, altrimenti `null`.
   */
  ordinamento?: { direzione: 'asc' | 'desc' | null; onOrdina: () => void };
}

export interface ProprietaTabellaElenco<V> {
  /** Nome della tabella o dell'elenco per i lettori di schermo. */
  etichetta: string;
  voci: readonly V[];
  chiave: (voce: V) => string;
  /** Da 1280 px. La prima colonna è l'intestazione della riga. */
  colonne: readonly Colonna<V>[];
  /** Sotto 1280 px: il contenuto della riga, che `apri` trasforma in collegamento o pulsante. */
  riga: (voce: V) => ReactNode;
  /**
   * Il collegamento o il pulsante che apre la voce; riceve contenuto e classi. Senza, l'elenco è
   * di sola lettura (registri, statistiche): niente cursore, freccia o clic sulla riga.
   */
  apri?: (voce: V, proprieta: { className: string; children: ReactNode }) => ReactElement;
  /** Clic su un punto qualsiasi della riga della tabella: la stessa cosa che fa `apri`. */
  onApri?: (voce: V) => void;
  /** Con `apri`: falso per le singole voci che non si aprono. Di base si aprono tutte. */
  apribile?: (voce: V) => boolean;
  /**
   * Azioni della riga (`AzioniRiga`), in una delle due forme. Nelle righe del telefono si può
   * rispondere `null` quando ripeterebbero ciò che fa già il tocco sulla riga.
   */
  azioni?: (voce: V, forma: 'tabella' | 'righe') => ReactNode;
  /** Riga di separazione prima di una voce (es. prima del primo lotto scaduto). */
  divisore?: (voce: V, precedente: V | undefined) => ReactNode;
  /** `data-testid` di ogni riga. */
  idProva?: string;
}

/** Collegamento o pulsante nella prima cella della tabella. */
export const classeApriInTabella =
  'rounded-sm text-left font-semibold [overflow-wrap:anywhere] text-accento underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento';

const classeTestoRiga =
  'flex min-h-tocco min-w-0 flex-1 flex-col justify-center gap-1 px-4 py-2.5 text-left';
const classeApriInRiga = classi(
  classeTestoRiga,
  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento',
);

/** Le azioni stanno nell'angolo: solo le prime due righe del testo lasciano loro il posto. */
const classeSottoAzioni = '[&>:nth-child(-n+2)]:pr-22';

const classeIntestazione = classi(
  classiTabella.cellaIntestazione,
  'px-3 py-2 tracking-wide whitespace-nowrap uppercase first:pl-4 last:pr-3',
);
const classeCella = 'px-3 py-2.5 first:pl-4 last:pr-3';

/**
 * F-270: l'elenco di una pagina. Da 1280 px una tabella fitta in cui tutta la riga apre la voce,
 * sotto righe alte almeno 48 px. Nel documento c'è una forma sola (`useSchermoTabella`): le righe
 * hanno pulsanti e menu, e due copie darebbero due elementi con lo stesso nome.
 */
export function TabellaElenco<V>({
  etichetta,
  voci,
  chiave,
  colonne,
  riga,
  apri,
  onApri,
  apribile = () => true,
  azioni,
  divisore,
  idProva,
}: ProprietaTabellaElenco<V>) {
  const { t } = useTranslation('barraStrumenti');
  const tabella = useSchermoTabella();

  // La riga apre la voce, tranne sui comandi e mentre si seleziona del testo.
  const siApre = (voce: V) => apri !== undefined && apribile(voce);
  const suRiga = (e: MouseEvent<HTMLTableRowElement>, voce: V) => {
    // Il visualizzatore dei file e i pannelli sono figli della riga solo per React.
    if (!onApri || !siApre(voce)) return;
    if (!(e.target instanceof Element) || !e.currentTarget.contains(e.target)) return;
    if (e.target.closest('a, button, input, select, label, [popover], dialog')) return;
    if (window.getSelection()?.toString()) return;
    onApri(voce);
  };

  if (!tabella) {
    return (
      <Scheda spaziatura="nessuno" className="overflow-hidden">
        <ElencoRighe aria-label={etichetta} className="divide-primario/10">
          {voci.map((v, i) => {
            const sopra = divisore?.(v, voci[i - 1]);
            const comandi = azioni?.(v, 'righe');
            return (
              <Fragment key={chiave(v)}>
                {sopra ? (
                  <li className="bg-superficie-tenue/60 px-4 py-2 text-sm">{sopra}</li>
                ) : null}
                <li
                  className="relative flex items-center hover:bg-superficie-tenue/70"
                  data-testid={idProva}
                >
                  {apri && siApre(v) ? (
                    apri(v, {
                      className: classi(classeApriInRiga, comandi ? classeSottoAzioni : 'pr-0'),
                      children: riga(v),
                    })
                  ) : (
                    <div className={classi(classeTestoRiga, comandi ? classeSottoAzioni : '')}>
                      {riga(v)}
                    </div>
                  )}
                  {comandi ? (
                    <div className="absolute top-1 right-1">{comandi}</div>
                  ) : siApre(v) ? (
                    <ChevronRight
                      aria-hidden="true"
                      className="mr-4 ml-3 size-5 shrink-0 text-neutro-600"
                    />
                  ) : null}
                </li>
              </Fragment>
            );
          })}
        </ElencoRighe>
      </Scheda>
    );
  }

  return (
    <Scheda spaziatura="nessuno" className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className={classiTabella.tabella} aria-label={etichetta}>
          <thead className={classiTabella.intestazione}>
            <tr>
              {colonne.map((c) => (
                <th
                  key={c.id}
                  scope="col"
                  className={classi(classeIntestazione, c.className)}
                  aria-sort={
                    c.ordinamento?.direzione === 'asc'
                      ? 'ascending'
                      : c.ordinamento?.direzione === 'desc'
                        ? 'descending'
                        : undefined
                  }
                >
                  {c.ordinamento ? (
                    <TitoloOrdinabile {...c.ordinamento} titolo={c.titolo} />
                  ) : (
                    c.titolo
                  )}
                </th>
              ))}
              {azioni ? (
                <th scope="col" className={classi(classeIntestazione, 'w-px')}>
                  <span className="sr-only">{t('azioni')}</span>
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {voci.map((v, i) => {
              const sopra = divisore?.(v, voci[i - 1]);
              return (
                <Fragment key={chiave(v)}>
                  {sopra ? (
                    <tr className="border-b border-primario/10 bg-superficie-tenue/60">
                      <td colSpan={colonne.length + (azioni ? 1 : 0)} className="px-4 py-2">
                        {sopra}
                      </td>
                    </tr>
                  ) : null}
                  <tr
                    data-testid={idProva}
                    className={classi(
                      classiTabella.riga,
                      onApri && siApre(v) ? 'cursor-pointer' : '',
                      'border-primario/10 align-middle transition-colors duration-150 ease-uscita focus-within:bg-superficie-tenue/70 motion-reduce:transition-none',
                    )}
                    onClick={(e) => {
                      suRiga(e, v);
                    }}
                  >
                    {colonne.map((c, n) => {
                      const classe = classi(classeCella, c.className);
                      return n === 0 ? (
                        <th
                          key={c.id}
                          scope="row"
                          className={classi(classe, 'text-left font-normal')}
                        >
                          {c.cella(v)}
                        </th>
                      ) : (
                        <td key={c.id} className={classe}>
                          {c.cella(v)}
                        </td>
                      );
                    })}
                    {azioni ? (
                      <td className={classi(classeCella, 'py-1')}>{azioni(v, 'tabella')}</td>
                    ) : null}
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </Scheda>
  );
}

/** F-430: il pulsante nell'intestazione di una colonna ordinabile. */
function TitoloOrdinabile({
  titolo,
  direzione,
  onOrdina,
}: {
  titolo: string;
  direzione: 'asc' | 'desc' | null;
  onOrdina: () => void;
}) {
  const Icona = direzione === 'asc' ? ArrowUp : direzione === 'desc' ? ArrowDown : ArrowUpDown;
  return (
    <button
      type="button"
      onClick={onOrdina}
      className="inline-flex items-center gap-1 rounded-sm uppercase hover:text-neutro-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento"
    >
      {titolo}
      <Icona
        aria-hidden="true"
        className={classi('size-3.5 shrink-0', direzione ? '' : 'opacity-50')}
      />
    </button>
  );
}

/** Cella senza valore: una lineetta per l'occhio, le parole per i lettori di schermo. */
export function CellaVuota() {
  const { t } = useTranslation('barraStrumenti');
  return (
    <>
      <span aria-hidden="true" className="text-neutro-600">
        —
      </span>
      <span className="sr-only">{t('nonIndicato')}</span>
    </>
  );
}

/** Attesa dell'elenco: sagome di riga e un testo per i lettori di schermo. */
export function AttesaElenco() {
  const { t } = useTranslation('comune');
  return (
    <Scheda aria-busy="true" className="gap-4">
      <span className="sr-only">{t('caricamento')}</span>
      {[0, 1, 2, 3].map((i) => (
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

/**
 * Elenco senza voci. Con l'illustrazione è l'archivio vuoto: che cosa comparirà qui e, a chi può,
 * l'azione per cominciare. Senza, sono i filtri a non trovare nulla.
 */
export function ElencoVuoto({
  illustrazione,
  titolo,
  testo,
  azione,
}: {
  illustrazione?: ReactNode;
  titolo: string;
  testo: string;
  azione?: ReactNode;
}) {
  return (
    <Scheda className={illustrazione ? 'flex-row items-center gap-4' : 'gap-1'}>
      {illustrazione}
      <div className="flex min-w-0 flex-col items-start gap-1">
        <p className="font-medium text-neutro-900">{titolo}</p>
        <p className="text-sm text-neutro-600">{testo}</p>
        {azione ? <div className="pt-2">{azione}</div> : null}
      </div>
    </Scheda>
  );
}
