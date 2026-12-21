import { classi, classiControllo, Comparsa, Pulsante, Selezione } from '@haccp/ui';
import { Search, SlidersHorizontal } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { queryEtichette } from '../../api/query.js';
import { useDesktop } from '../../componenti/useSchermo.js';
import { it } from '../../i18n/it.js';
import {
  CERCA_MASSIMO,
  INDICATORI,
  PIANI,
  quantiFiltri,
  STATI,
  STATI_COMMERCIALI,
  type Filtri,
} from './ricerca.js';

const t = it.clienti;

const FILTRI = [
  { campo: 'stato', valori: STATI, nomi: it.azienda.stati },
  { campo: 'piano', valori: PIANI, nomi: it.azienda.piani },
  { campo: 'indicatore', valori: INDICATORI, nomi: it.azienda.indicatori },
  { campo: 'statoCommerciale', valori: STATI_COMMERCIALI, nomi: it.azienda.statiCommerciali },
] as const;

type CambiaFiltro = (scelta: { [K in keyof Filtri]?: Filtri[K] | undefined }) => void;

function SceltaFiltri({
  filtri,
  onCambia,
  inRiga,
}: {
  filtri: Filtri;
  onCambia: CambiaFiltro;
  /** In riga il nome del filtro sta nella prima voce («Stato: tutti»), nel pannello sopra. */
  inRiga: boolean;
}) {
  const etichette = useQuery(queryEtichette).data?.etichette ?? [];
  const nomeEtichette = Object.fromEntries(etichette.map((e) => [e.id, e.nome]));
  // Un filtro già attivo si vede sempre, anche se i nomi non sono arrivati: va potuto togliere.
  if (filtri.etichetta && !(filtri.etichetta in nomeEtichette)) {
    nomeEtichette[filtri.etichetta] = t.etichettaSenzaNome;
  }
  const idEtichette = Object.keys(nomeEtichette);
  const tutti = [
    ...FILTRI,
    ...(idEtichette.length > 0
      ? [{ campo: 'etichetta' as const, valori: idEtichette, nomi: nomeEtichette }]
      : []),
  ];
  return tutti.map(({ campo, valori, nomi }) => (
    <label key={campo} className="flex min-w-0 flex-col gap-1 text-sm">
      {inRiga ? null : <span className="font-medium">{t.filtro[campo]}</span>}
      <Selezione
        aria-label={t.filtro[campo]}
        value={filtri[campo] ?? ''}
        className={classi(
          inRiga ? 'w-auto max-w-full' : '',
          filtri[campo] ? 'border-accento font-semibold' : '',
        )}
        onChange={(e) => {
          // I valori vengono dalle voci qui sotto, tutte ammesse.
          onCambia({ [campo]: e.target.value || undefined } as Filtri);
        }}
      >
        <option value="">{t.tutti(t.filtro[campo])}</option>
        {valori.map((v) => (
          <option key={v} value={v}>
            {(nomi as Record<string, string>)[v]}
          </option>
        ))}
      </Selezione>
    </label>
  ));
}

/** Sul telefono i filtri stanno in un pannello che sale dal basso, con il numero di quelli attivi. */
function FiltriTelefono({
  filtri,
  attivi,
  onCambia,
  onTogli,
  ordine,
}: {
  ordine: ReactNode;
  filtri: Filtri;
  attivi: number;
  onCambia: CambiaFiltro;
  onTogli: () => void;
}) {
  const id = useId();
  const pulsante = useRef<HTMLButtonElement>(null);
  const [aperto, setAperto] = useState(false);
  const chiudi = () => {
    setAperto(false);
    pulsante.current?.focus();
  };
  return (
    <>
      <button
        ref={pulsante}
        type="button"
        aria-label={attivi > 0 ? t.filtriAttivi(attivi) : t.filtri}
        aria-expanded={aperto}
        aria-controls={aperto ? id : undefined}
        onClick={() => {
          setAperto((a) => !a);
        }}
        className="relative inline-flex min-h-tocco min-w-tocco shrink-0 items-center justify-center rounded-md text-neutro-700 hover:bg-primario/10"
      >
        <SlidersHorizontal aria-hidden="true" className="size-5" />
        {attivi > 0 ? (
          <span className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-primario text-xs font-bold text-primario-testo tabular-nums">
            {attivi}
          </span>
        ) : null}
      </button>
      {aperto ? (
        <Comparsa
          id={id}
          ancora={pulsante}
          etichetta={t.filtri}
          onChiudi={() => {
            setAperto(false);
          }}
          className="gap-3 p-4"
        >
          <SceltaFiltri filtri={filtri} onCambia={onCambia} inRiga={false} />
          {ordine}
          <div className="flex gap-2 pt-1">
            {attivi > 0 ? (
              <Pulsante
                variante="secondario"
                className="flex-1"
                onClick={() => {
                  onTogli();
                  chiudi();
                }}
              >
                {t.togliFiltri}
              </Pulsante>
            ) : null}
            <Pulsante className="flex-1" onClick={chiudi}>
              {it.comune.chiudi}
            </Pulsante>
          </div>
        </Comparsa>
      ) : null}
    </>
  );
}

/**
 * Ricerca e filtri sopra l'elenco. La ricerca parte con Invio o con «Cerca», non a ogni lettera:
 * ogni consultazione va nel registro e rinnova la sessione, quindi vuole un gesto.
 */
export function Strumenti({
  cercato,
  filtri,
  onCerca,
  onFiltri,
  onTogli,
  ordine,
}: {
  /** La scelta dell'ordine: sul telefono sta nel pannello, su computer sopra l'elenco. */
  ordine: ReactNode;
  /** Il testo della ricerca in corso (non quello che si sta scrivendo). */
  cercato: string;
  filtri: Filtri;
  onCerca: (testo: string) => void;
  onFiltri: CambiaFiltro;
  onTogli: () => void;
}) {
  const desktop = useDesktop();
  const campo = useRef<HTMLInputElement>(null);
  const [testo, setTesto] = useState(cercato);
  // Se la ricerca cambia da fuori («Togli i filtri»), il campo la segue.
  const [visto, setVisto] = useState(cercato);
  if (visto !== cercato) {
    setVisto(cercato);
    setTesto(cercato);
  }
  const attivi = quantiFiltri(filtri);

  const invia = (e: FormEvent) => {
    e.preventDefault();
    // Un testo incollato da un foglio di calcolo può avere tabulazioni: il servizio le rifiuta.
    onCerca(testo.replace(/\p{Cc}+/gu, ' ').trim());
  };

  return (
    <div
      role="group"
      aria-label={t.strumenti}
      className="vetro flex flex-wrap items-center gap-1 rounded-lg p-1 shadow-scheda md:gap-2 md:p-2"
    >
      <form
        role="search"
        onSubmit={invia}
        className="flex min-w-0 flex-1 gap-1 md:basis-80 md:gap-2"
      >
        <span className="relative min-w-0 flex-1">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4.5 text-neutro-600"
          />
          <input
            ref={campo}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            spellCheck={false}
            maxLength={CERCA_MASSIMO}
            aria-label={t.cerca}
            placeholder={desktop ? t.cerca : t.cercaBreve}
            value={testo}
            onChange={(e) => {
              setTesto(e.target.value);
            }}
            className={classi(classiControllo(), 'truncate pl-10 md:pl-9.5')}
          />
        </span>
        <Pulsante type="submit" variante="secondario">
          {t.avviaRicerca}
        </Pulsante>
      </form>
      {desktop ? (
        <div className="flex flex-wrap items-center gap-2">
          <SceltaFiltri filtri={filtri} onCambia={onFiltri} inRiga />
          {attivi > 0 || cercato !== '' ? (
            <Pulsante
              variante="fantasma"
              onClick={() => {
                onTogli();
                // Il pulsante sparisce con i filtri: il focus resta nella barra.
                campo.current?.focus();
              }}
            >
              {t.togliFiltri}
            </Pulsante>
          ) : null}
        </div>
      ) : (
        <FiltriTelefono
          filtri={filtri}
          attivi={attivi}
          onCambia={onFiltri}
          onTogli={onTogli}
          ordine={ordine}
        />
      )}
    </div>
  );
}
