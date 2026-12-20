/**
 * F-286: i pezzi comuni delle due pagine di tracciabilità. In testa la scheda del lotto aperto
 * (nome, stato, azioni e i numeri di riepilogo), sotto due colonne «a monte» e «a valle», ognuna
 * un albero che parte dal lotto: i rami si leggono dalle linee, lo stato è sempre scritto.
 */
import { classi, RiquadroIcona, Scheletro, Segmenti, type ColoreRiquadro } from '@haccp/ui';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import { cloneElement, useId, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { MenuAzioni, PulsanteAzione, type Azione } from '../../componenti/elenco/azioni.js';
import { useDesktop } from '../../componenti/useDesktop.js';
import { VISTE_ALBERO, type VistaAlbero } from './albero.js';

/** Una voce dell'albero: un lotto, una preparazione o un cliente. */
export interface Nodo {
  chiave: string;
  Icona: LucideIcon;
  colore?: ColoreRiquadro;
  nome: string;
  /** Una riga di dati sotto il nome: fornitore, date, quantità. */
  dettaglio?: string | undefined;
  /** Un `Badge` con lo stato scritto. */
  stato?: ReactNode;
  /** Un `<Link>` senza contenuto verso la scheda della voce; senza, la voce è solo da leggere. */
  collegamento?: ReactElement<{ className?: string; children?: ReactNode }> | undefined;
  figli?: readonly Nodo[];
}

/** Scelta di che cosa mostrare: tutte e due le colonne, solo a monte o solo a valle. */
export function SceltaVista({
  vista,
  onCambia,
}: {
  vista: VistaAlbero;
  onCambia: (vista: VistaAlbero) => void;
}) {
  const { t } = useTranslation('richiamo');
  return (
    <Segmenti
      etichetta={t('albero.vista.nome')}
      opzioni={VISTE_ALBERO.map((v) => ({ valore: v, etichetta: t(`albero.vista.${v}`) }))}
      valore={vista}
      onCambia={onCambia}
    />
  );
}

/** Le azioni della scheda: pulsanti a icona su desktop, menu «⋯» sul telefono. */
function AzioniTestata({ azioni }: { azioni: readonly Azione[] }) {
  const { t } = useTranslation('barraStrumenti');
  const desktop = useDesktop();
  if (azioni.length === 0) return null;
  return desktop ? (
    <>
      {azioni.map((a) => (
        <PulsanteAzione key={a.id} azione={a} />
      ))}
    </>
  ) : (
    <MenuAzioni nome={t('altreAzioni')} azioni={azioni} />
  );
}

export interface NumeroRiepilogo {
  id: string;
  valore: string;
  etichetta: string;
}

/**
 * La scheda del lotto aperto: di che cosa si parla, in che stato è, che cosa si può fare e quanto
 * è grande la faccenda (lotti, clienti, fornitori). `piede` è la riga delle operazioni delicate.
 */
export function TestataLotto({
  Icona,
  titolo,
  stato,
  dettaglio,
  azioni = [],
  aiuto,
  numeri,
  etichettaNumeri,
  piede,
}: {
  Icona: LucideIcon;
  titolo: string;
  stato?: ReactNode;
  dettaglio?: ReactNode;
  azioni?: readonly Azione[];
  /** Un `Aiuto`, sempre in vista accanto alle azioni. */
  aiuto?: ReactNode;
  numeri: readonly NumeroRiepilogo[];
  /** Titolo dei numeri, solo per i lettori di schermo. */
  etichettaNumeri: string;
  piede?: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      data-testid="testata-lotto"
      className="flex flex-col rounded-lg bg-superficie shadow-scheda print:hidden"
    >
      <div className="flex items-start gap-3 py-3 pr-2 pl-4 md:pr-3">
        <RiquadroIcona dimensione="grande" className="mt-0.5 hidden sm:flex">
          <Icona />
        </RiquadroIcona>
        <div className="flex min-w-0 flex-1 flex-col gap-1 py-0.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 id={id} className="text-titolo-sezione [overflow-wrap:anywhere]">
              {titolo}
            </h2>
            {stato}
          </div>
          {dettaglio ? (
            <p className="text-sm [overflow-wrap:anywhere] text-neutro-600">{dettaglio}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center">
          <AzioniTestata azioni={azioni} />
          {aiuto}
        </div>
      </div>
      {numeri.length > 0 ? (
        <div className="border-t border-primario/10 px-4 py-3">
          <h3 className="sr-only">{etichettaNumeri}</h3>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:flex sm:flex-wrap sm:gap-x-10">
            {numeri.map((n) => (
              <div key={n.id} className="flex min-w-0 flex-col-reverse">
                <dt className="text-sm text-neutro-600">{n.etichetta}</dt>
                <dd className="text-xl leading-7 font-semibold [overflow-wrap:anywhere] text-neutro-900 tabular-nums">
                  {n.valore}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
      {piede ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-primario/10 px-4 py-2">
          {piede}
        </div>
      ) : null}
    </section>
  );
}

/** Riga di una voce: alta almeno 48 px, tutta toccabile quando porta da qualche parte. */
const classeRiga = 'flex min-h-tocco w-full items-start gap-3 rounded-md px-2.5 py-2 text-left';
const classeRigaCollegata = classi(
  classeRiga,
  'transition-colors duration-150 ease-uscita hover:bg-superficie-tenue focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento motion-reduce:transition-none',
);

function Voce({ nodo, radice = false }: { nodo: Nodo; radice?: boolean }) {
  const { Icona, collegamento } = nodo;
  const contenuto = (
    <>
      <RiquadroIcona dimensione="piccolo" colore={nodo.colore ?? 'acciaio'}>
        <Icona />
      </RiquadroIcona>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 pt-0.5">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span
            className={classi(
              'font-semibold [overflow-wrap:anywhere] md:text-sm',
              collegamento ? 'text-accento' : 'text-neutro-900',
            )}
          >
            {nodo.nome}
          </span>
          {nodo.stato}
        </span>
        {nodo.dettaglio ? (
          <span className="text-sm [overflow-wrap:anywhere] text-neutro-600">{nodo.dettaglio}</span>
        ) : null}
      </span>
      {collegamento ? (
        <ChevronRight aria-hidden="true" className="mt-1.5 size-5 shrink-0 text-neutro-600" />
      ) : null}
    </>
  );
  return collegamento ? (
    cloneElement(collegamento, { className: classeRigaCollegata, children: contenuto })
  ) : (
    <div
      className={classi(
        classeRiga,
        radice && 'bg-accento-tenue/45 shadow-[inset_0_0_0_1px_var(--color-accento-tenue)]',
      )}
    >
      {contenuto}
    </div>
  );
}

/**
 * I figli di una voce. La linea verticale scende dal centro dell'icona del padre e si ferma al
 * gomito dell'ultimo figlio. Sul telefono il rientro è più stretto: anche tre livelli lasciano
 * posto al testo a 360 px.
 */
function Rami({ nodi }: { nodi: readonly Nodo[] }) {
  return (
    <ul className="ml-1.5 flex flex-col md:ml-[0.9375rem]">
      {nodi.map((n) => (
        <li
          key={n.chiave}
          className={classi(
            'relative pt-1.5 pl-4 md:pl-6',
            'before:absolute before:top-0 before:left-[0.6875rem] before:h-full before:w-px before:bg-primario/25 last:before:h-[1.875rem]',
            'after:absolute after:top-[1.875rem] after:left-[0.6875rem] after:h-px after:w-2.5 after:bg-primario/25 md:after:w-4',
          )}
        >
          <Voce nodo={n} />
          {n.figli && n.figli.length > 0 ? <Rami nodi={n.figli} /> : null}
        </li>
      ))}
    </ul>
  );
}

/**
 * Una colonna dell'albero («a monte» o «a valle»): il lotto di partenza in evidenza e sotto i suoi
 * rami. Senza rami, `vuoto` dice perché.
 */
export function ColonnaAlbero({
  titolo,
  descrizione,
  Icona,
  radice,
  vuoto,
}: {
  titolo: string;
  /** Che cosa c'è in questa colonna, a destra del titolo. */
  descrizione: string;
  Icona: LucideIcon;
  radice: Nodo;
  vuoto: string;
}) {
  const id = useId();
  const figli = radice.figli ?? [];
  return (
    <section
      aria-labelledby={id}
      className="flex min-w-0 flex-col overflow-hidden rounded-lg bg-superficie shadow-scheda"
    >
      <header className="flex min-h-13 flex-wrap items-center gap-x-2.5 border-b border-primario/10 px-4 py-2">
        <Icona aria-hidden="true" className="size-[1.125rem] shrink-0 text-accento" />
        <h2 id={id} className="min-w-0 text-titolo-scheda">
          {titolo}
        </h2>
        <span className="ml-auto text-sm text-neutro-600">{descrizione}</span>
      </header>
      <div className="flex flex-col p-2 md:p-3">
        <Voce nodo={radice} radice />
        {figli.length > 0 ? (
          <Rami nodi={figli} />
        ) : (
          <p className="px-2.5 pt-3 pb-1 text-sm text-neutro-600">{vuoto}</p>
        )}
      </div>
    </section>
  );
}

/** Le colonne visibili: affiancate da 1024 px se sono due, una sotto l'altra sul telefono. */
export function ColonneAlbero({
  vista,
  monte,
  valle,
}: {
  vista: VistaAlbero;
  monte: ReactNode;
  valle: ReactNode;
}) {
  return (
    <div
      className={classi(
        'grid gap-4 lg:items-start print:hidden',
        vista === 'tutto' && 'lg:grid-cols-2',
      )}
    >
      {vista !== 'valle' ? monte : null}
      {vista !== 'monte' ? valle : null}
    </div>
  );
}

/** Sagoma della scheda del lotto e delle due colonne mentre l'albero arriva. */
export function AttesaAlbero() {
  const { t } = useTranslation('comune');
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <span className="sr-only" role="status">
        {t('caricamento')}
      </span>
      <div className="flex flex-col rounded-lg bg-superficie shadow-scheda">
        <div className="flex items-center gap-3 p-4">
          <Scheletro className="hidden size-11 shrink-0 sm:block" />
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            <Scheletro className="h-5 w-2/3 max-w-80" />
            <Scheletro className="h-3.5 w-4/5 max-w-md" />
          </span>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-primario/10 px-4 py-3 sm:flex sm:gap-x-10">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="flex flex-col gap-1.5">
              <Scheletro className="h-6 w-10" />
              <Scheletro className="h-3.5 w-24" />
            </span>
          ))}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {[0, 1].map((c) => (
          <div key={c} className="flex flex-col gap-4 rounded-lg bg-superficie p-4 shadow-scheda">
            <Scheletro className="h-5 w-40" />
            {[0, 1, 2].map((i) => (
              <span key={i} className={classi('flex items-center gap-3', i > 0 && 'pl-6')}>
                <Scheletro className="size-8 shrink-0" />
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <Scheletro className="h-3.5 w-2/3" />
                  <Scheletro className="h-3 w-1/2" />
                </span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
