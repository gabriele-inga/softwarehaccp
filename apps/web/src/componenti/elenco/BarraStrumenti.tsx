import { classi, classiControllo, Comparsa, Pulsante, Suggerimento } from '@haccp/ui';
import { Search, SlidersHorizontal } from 'lucide-react';
import { useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useDesktop } from '../useDesktop.js';
import { classePulsanteIcona, MenuAzioni, PulsanteAzione, type Azione } from './azioni.js';

export interface ProprietaBarraStrumenti {
  /**
   * Ciò che deve restare in vista anche sul telefono e non è un filtro: di che cosa parla il
   * risultato, la scelta che decide tutta la pagina. Sta a sinistra, prima della ricerca.
   */
  inizio?: ReactNode;
  /** Ricerca compatta a sinistra; l'etichetta è anche il testo segnaposto. */
  ricerca?: { etichetta: string; valore: string; onCambia: (valore: string) => void };
  /** Filtri principali (`FiltroBarra`, caselle): in linea su desktop, nel pannellino sul telefono. */
  filtri?: ReactNode;
  /** Filtri secondari: sempre nel pannellino «Filtri». */
  altriFiltri?: ReactNode;
  /** Quanti filtri sono attivi (la ricerca non conta). */
  filtriAttivi?: number;
  onTogliFiltri?: () => void;
  /** Gruppi di azioni, divisi da una riga sottile; sul telefono vanno tutte nel menu «⋯». */
  azioni?: readonly (readonly Azione[])[];
  /** Un `Aiuto`, sempre in vista. */
  aiuto?: ReactNode;
}

function Divisore() {
  return <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-primario/15" />;
}

/**
 * F-270: striscia sopra l'elenco (44 px su desktop, 52 sul telefono) con ricerca, filtri e azioni,
 * nello spazio che prima prendevano schede intere. Su desktop resta in vista mentre l'elenco
 * scorre, sotto la barra in alto.
 */
export function BarraStrumenti({
  inizio,
  ricerca,
  filtri,
  altriFiltri,
  filtriAttivi = 0,
  onTogliFiltri,
  azioni = [],
  aiuto,
}: ProprietaBarraStrumenti) {
  const { t } = useTranslation('barraStrumenti');
  const desktop = useDesktop();
  const barra = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const gruppi = azioni.filter((g) => g.length > 0);
  const tutte = gruppi.flat();
  const inPannellino = desktop ? (
    altriFiltri
  ) : (filtri ?? altriFiltri) ? (
    <>
      {filtri}
      {altriFiltri}
    </>
  ) : null;
  const togli = () => {
    onTogliFiltri?.();
    // Il pulsante sparisce con i filtri: il focus resta nella barra, sulla ricerca o sul primo campo.
    (campo.current ?? barra.current?.querySelector<HTMLElement>('input, select, button'))?.focus();
  };

  return (
    <div
      ref={barra}
      role="group"
      aria-label={t('strumenti')}
      data-testid="barra-strumenti"
      data-giro="strumenti"
      className="vetro z-10 flex items-center gap-1 rounded-lg p-0.5 shadow-scheda md:sticky md:top-(--alto-barra,--spacing(19)) md:gap-2 md:p-1 print:hidden"
    >
      {inizio ? (
        <div className="flex min-w-0 flex-1 items-center gap-2 md:flex-initial">{inizio}</div>
      ) : null}
      {ricerca ? (
        <span className="relative min-w-0 flex-1 md:max-w-72">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4.5 text-neutro-600"
          />
          <input
            ref={campo}
            type="search"
            aria-label={ricerca.etichetta}
            placeholder={ricerca.etichetta}
            value={ricerca.valore}
            onChange={(e) => {
              ricerca.onCambia(e.target.value);
            }}
            className={classi(classiControllo(), 'truncate pl-10 md:pl-9.5')}
          />
        </span>
      ) : null}
      {desktop && filtri ? (
        <div
          data-in-linea=""
          className={classi(
            'group/filtri flex min-w-0 items-center gap-3',
            // Senza altro prima, la prima etichetta non tocca il bordo della barra.
            inizio || ricerca ? '' : 'pl-3',
          )}
        >
          {filtri}
        </div>
      ) : null}
      {inPannellino ? (
        <Filtri
          attivi={filtriAttivi}
          conTesto={!inizio && !ricerca}
          onTogli={onTogliFiltri ? togli : undefined}
        >
          {inPannellino}
        </Filtri>
      ) : null}
      {desktop && !altriFiltri && filtriAttivi > 0 && onTogliFiltri ? (
        <Pulsante variante="fantasma" className="px-2.5 whitespace-nowrap" onClick={togli}>
          {t('togliFiltri')}
        </Pulsante>
      ) : null}
      {tutte.length > 0 || aiuto ? (
        <div className="ml-auto flex shrink-0 items-center">
          {desktop
            ? // Un solo elenco con chiave l'azione: se in un gruppo ne compare un'altra (per
              // esempio «Importa» quando arrivano i permessi) i pulsanti non si rimontano e un
              // file aperto dal pulsante resta aperto.
              gruppi.flatMap((gruppo, i) => [
                ...(i > 0 ? [<Divisore key={`divisore-${String(i)}`} />] : []),
                ...gruppo.map((a) => <PulsanteAzione key={a.id} azione={a} />),
              ])
            : null}
          {desktop && tutte.length > 0 && aiuto ? <Divisore /> : null}
          {aiuto}
          {!desktop && tutte.length > 0 ? (
            <MenuAzioni nome={t('altreAzioni')} azioni={tutte} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Pulsante «Filtri» con il numero di quelli attivi e il pannellino che li contiene. */
function Filtri({
  attivi,
  conTesto,
  onTogli,
  children,
}: {
  attivi: number;
  /** Il nome accanto all'icona anche sul telefono: nella barra non c'è altro a sinistra. */
  conTesto: boolean;
  onTogli: (() => void) | undefined;
  children: ReactNode;
}) {
  const { t } = useTranslation('barraStrumenti');
  const id = useId();
  const pulsante = useRef<HTMLButtonElement>(null);
  const [aperto, setAperto] = useState(false);
  return (
    <>
      <Suggerimento titolo={t('filtri')} testo={t('spiegazioneFiltri')}>
        <button
          ref={pulsante}
          type="button"
          className={classi(
            classePulsanteIcona,
            'relative md:w-auto md:gap-1.5 md:px-2.5 md:text-sm md:font-semibold',
            conTesto ? 'w-auto gap-2 px-3 font-semibold' : '',
          )}
          aria-label={attivi > 0 ? t('filtriAttivi', { count: attivi }) : t('filtri')}
          aria-expanded={aperto}
          aria-controls={aperto ? id : undefined}
          onClick={() => {
            setAperto((a) => !a);
          }}
        >
          <SlidersHorizontal aria-hidden="true" className="size-5 md:size-4.5" />
          <span className={conTesto ? '' : 'hidden md:inline'}>{t('filtri')}</span>
          {attivi > 0 ? (
            <span
              className={classi(
                'flex size-5 items-center justify-center rounded-full bg-primario text-xs font-bold text-primario-testo tabular-nums',
                conTesto ? '' : 'absolute top-1 right-1 md:static',
              )}
            >
              {attivi}
            </span>
          ) : null}
        </button>
      </Suggerimento>
      {aperto ? (
        <Comparsa
          id={id}
          ancora={pulsante}
          etichetta={t('filtri')}
          allinea="inizio"
          onChiudi={() => {
            setAperto(false);
          }}
          className="gap-3 p-4 md:w-72"
        >
          {children}
          {onTogli && attivi > 0 ? (
            <Pulsante
              variante="secondario"
              onClick={() => {
                setAperto(false);
                onTogli();
              }}
            >
              {t('togliFiltri')}
            </Pulsante>
          ) : null}
        </Comparsa>
      ) : null}
    </>
  );
}

/** Un filtro con la sua etichetta: di fianco al campo nella barra, sopra nel pannellino. */
export function FiltroBarra({ etichetta, children }: { etichetta: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm group-data-in-linea/filtri:flex-row group-data-in-linea/filtri:items-center group-data-in-linea/filtri:gap-2">
      <span className="font-medium text-neutro-700">{etichetta}</span>
      {children}
    </label>
  );
}

/** Un filtro sì/no: tutta l'etichetta si può toccare. */
export function FiltroCasella({
  etichetta,
  attivo,
  onCambia,
}: {
  etichetta: string;
  attivo: boolean;
  onCambia: (attivo: boolean) => void;
}) {
  return (
    <label className="flex min-h-tocco items-center gap-2.5 text-base md:min-h-controllo md:text-sm">
      <input
        type="checkbox"
        checked={attivo}
        onChange={(e) => {
          onCambia(e.target.checked);
        }}
      />
      <span className="min-w-0">{etichetta}</span>
    </label>
  );
}
