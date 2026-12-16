import { classi, Scheda, Scheletro } from '@haccp/ui';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import { cloneElement, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * F-270: pezzi comuni delle pagine di dettaglio (docs/design, «Pagina di dettaglio»): due colonne
 * da 1024 px, a sinistra ciò che si legge e a destra il riepilogo con stato e azioni.
 */
const classeDueColonne =
  'grid gap-4 lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_22rem]';

/**
 * Le due colonne. Il lato viene prima nel documento: sul telefono è in testa e i lettori di
 * schermo sentono subito lo stato e le azioni. Da 1024 px resta fermo mentre il contenuto scorre;
 * se è più alto della finestra scorre al suo interno, e con un modulo lungo aperto dentro (la
 * firma, segnata con `data-modulo-lungo`) torna a scorrere con la pagina.
 */
export function DueColonne({
  lato,
  latoInFondo = false,
  stampaLato = false,
  children,
}: {
  lato: ReactNode;
  /**
   * Il lato dopo il contenuto, quando le sue azioni salvano ciò che si compila in pagina (la
   * checklist di un audit): sul telefono si trovano dove si finisce di compilare.
   */
  latoInFondo?: boolean;
  /** Il lato si stampa con la pagina: serve a chi legge il foglio (il report di un'emergenza). */
  stampaLato?: boolean;
  children: ReactNode;
}) {
  const colonnaLato = (
    <div
      className={classi(
        'flex min-w-0 flex-col gap-4 lg:sticky lg:top-22 lg:col-start-2 lg:row-start-1 lg:max-h-[calc(100dvh-6.5rem)] lg:overflow-y-auto lg:pb-3 lg:has-[[data-modulo-lungo]]:static lg:has-[[data-modulo-lungo]]:max-h-none lg:has-[[data-modulo-lungo]]:overflow-visible [&>*]:shrink-0',
        stampaLato ? 'print:static print:max-h-none print:overflow-visible' : 'print:hidden',
      )}
    >
      {lato}
    </div>
  );
  return (
    <div className={classeDueColonne}>
      {latoInFondo ? null : colonnaLato}
      <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1">{children}</div>
      {latoInFondo ? colonnaLato : null}
    </div>
  );
}

/** Riepilogo in testa al lato: etichette di stato, dati essenziali e azioni a tutta larghezza. */
export function Riepilogo({
  stato,
  children,
  azioni,
}: {
  stato?: ReactNode;
  /** Le voci (`Dato`) del riepilogo. */
  children: ReactNode;
  /** Pulsanti in colonna, con `w-full`. */
  azioni?: ReactNode;
}) {
  const { t } = useTranslation('dettaglio');
  return (
    <section aria-label={t('riepilogo')}>
      <Scheda className="gap-4 md:p-5">
        {stato ? <div className="flex flex-wrap items-center gap-2">{stato}</div> : null}
        <dl
          className={classi(
            'grid grid-cols-2 gap-x-4 gap-y-3 text-sm',
            stato ? 'border-t border-primario/10 pt-4' : '',
          )}
        >
          {children}
        </dl>
        {azioni ? <div className="flex flex-col gap-2 empty:hidden">{azioni}</div> : null}
      </Scheda>
    </section>
  );
}

/** Una voce del riepilogo: etichetta piccola sopra, valore sotto. */
export function Dato({
  etichetta,
  largo = false,
  children,
}: {
  etichetta: string;
  /** Su tutta la larghezza: testi lunghi ed elenchi. */
  largo?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={classi('flex min-w-0 flex-col', largo && 'col-span-2')}>
      <dt className="text-xs font-medium text-neutro-600">{etichetta}</dt>
      <dd className="font-medium [overflow-wrap:anywhere] text-neutro-900 tabular-nums">
        {children}
      </dd>
    </div>
  );
}

/** Collegamento a una cosa collegata, nel riepilogo o in una scheda del lato. */
export function CollegamentoDettaglio({
  Icona,
  collegamento,
  children,
}: {
  Icona: LucideIcon;
  /** Un `<Link>` senza contenuto. */
  collegamento: ReactElement<{ className?: string; children?: ReactNode }>;
  children: ReactNode;
}) {
  return cloneElement(collegamento, {
    className:
      '-mx-2 flex min-h-tocco items-center gap-2 rounded-md px-2 text-sm font-semibold text-accento hover:bg-primario/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento md:min-h-controllo',
    children: (
      <>
        <Icona aria-hidden="true" className="size-4 shrink-0" />
        <span className="min-w-0 flex-1">{children}</span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
      </>
    ),
  });
}

/**
 * Riga di uno storico o di un elenco di un dettaglio (una taratura, un intervento, un esito): che
 * cosa e quando, lo stato accanto, i dati sotto e le azioni a destra.
 */
export function RigaDettaglio({
  titolo,
  stato,
  azioni,
  children,
}: {
  titolo: ReactNode;
  stato?: ReactNode;
  azioni?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
      <div className="flex min-w-0 flex-1 basis-56 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-semibold [overflow-wrap:anywhere] text-neutro-900 tabular-nums">
            {titolo}
          </span>
          {stato}
        </div>
        {children}
      </div>
      {azioni ? <div className="flex shrink-0 items-center gap-1">{azioni}</div> : null}
    </li>
  );
}

/** Scheda senza voci: una frase che dice che cosa manca. */
export function VuotoDettaglio({ children }: { children: ReactNode }) {
  return <p className="p-4 text-sm text-neutro-600">{children}</p>;
}

/** Attesa del dettaglio: le due colonne in sagoma e un testo per i lettori di schermo. */
export function AttesaDettaglio() {
  const { t } = useTranslation('comune');
  return (
    <div aria-busy="true" className={classeDueColonne}>
      <span className="sr-only">{t('caricamento')}</span>
      <Scheda className="gap-4 lg:col-start-2 lg:row-start-1">
        <Scheletro className="h-6 w-32 rounded-lg" />
        <Scheletro className="h-4 w-full" />
        <Scheletro className="h-4 w-4/5" />
        <Scheletro className="h-9 w-full" />
      </Scheda>
      <Scheda className="gap-4 lg:col-start-1 lg:row-start-1">
        <Scheletro className="h-6 w-40" />
        <Scheletro className="h-12 w-full" />
        <Scheletro className="h-12 w-full" />
        <Scheletro className="h-12 w-full" />
      </Scheda>
    </div>
  );
}

/**
 * Indice delle sezioni di una pagina lunga, nel lato: solo da 1024 px, dove resta fermo. Sul
 * telefono le sezioni si scorrono e l'indice sarebbe un altro riquadro da superare.
 */
export function IndiceSezioni({
  voci,
}: {
  voci: readonly {
    id: string;
    etichetta: string;
    conteggio?: number;
    /** Voce di secondo livello, dentro quella che la precede. */
    sotto?: boolean;
  }[];
}) {
  const { t } = useTranslation('dettaglio');
  return (
    <nav
      aria-label={t('inQuestaPagina')}
      className="hidden flex-col rounded-lg bg-superficie p-2 shadow-scheda lg:flex"
    >
      {voci.map((v) => (
        <a
          key={v.id}
          href={`#${v.id}`}
          className={classi(
            'flex items-center justify-between gap-2 rounded-md px-3 py-1 text-sm hover:bg-superficie-tenue/70 hover:text-neutro-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento',
            v.sotto
              ? 'min-h-7 pl-6 leading-snug text-neutro-600'
              : 'min-h-8 font-medium text-neutro-700',
          )}
        >
          <span className="min-w-0">{v.etichetta}</span>{' '}
          {v.conteggio !== undefined ? (
            <span className="shrink-0 text-xs text-neutro-600 tabular-nums">{v.conteggio}</span>
          ) : null}
        </a>
      ))}
    </nav>
  );
}
