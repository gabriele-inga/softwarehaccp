import { classi, Comparsa } from '@haccp/ui';
import { Check, ChevronsUpDown, Search } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { normalizza } from './ricerca-pagine.js';

/**
 * F-432: fino a questo numero di aziende il selettore resta la tendina nativa; oltre, diventa un
 * elenco con ricerca per nome. Con 5 voci la tendina si legge tutta a colpo d'occhio.
 */
export const SOGLIA_RICERCA_AZIENDE = 5;

export interface VoceAzienda {
  id: string;
  nome: string;
  /** Riga sotto il nome (il ruolo). */
  dettaglio?: string;
  sigla?: string;
}

/** Aziende il cui nome contiene tutte le parole cercate, senza maiuscole né accenti. */
export function filtraAziende(aziende: readonly VoceAzienda[], cercato: string): VoceAzienda[] {
  const parole = normalizza(cercato).split(/\s+/).filter(Boolean);
  if (parole.length === 0) return [...aziende];
  return aziende.filter((a) => {
    const nome = normalizza(a.nome);
    return parole.every((p) => nome.includes(p));
  });
}

// F-432: il menu compresso, riaperto toccando la sigla, chiede di aprire subito l'elenco.
let apriAlMontaggio = false;
export function apriSceltaAziendaAlRientro() {
  apriAlMontaggio = true;
}

/**
 * F-432: selettore dell'azienda con ricerca (combobox con elenco filtrato, schema ARIA «editable
 * combobox with list autocomplete»). Il pulsante mostra l'azienda attiva; si apre un pannellino
 * (`Comparsa`: accanto su computer, dal basso sul telefono) con il campo di ricerca e l'elenco.
 * Frecce per scorrere, Invio per scegliere, Esc per chiudere e tornare al pulsante.
 */
export function SceltaAziendaConRicerca({
  aziende,
  corrente,
  onScegli,
  icona,
  className,
}: {
  aziende: readonly VoceAzienda[];
  corrente: string;
  onScegli: (id: string) => void;
  /** Dentro il pulsante, prima del nome (la sigla). */
  icona?: ReactNode;
  className?: string;
}) {
  const { t } = useTranslation('menu');
  const idBase = useId();
  const idPannello = `${idBase}-pannello`;
  const idElenco = `${idBase}-elenco`;
  const idAiuto = `${idBase}-aiuto`;
  const idOpzione = (i: number) => `${idBase}-opzione-${String(i)}`;
  const pulsante = useRef<HTMLButtonElement>(null);
  const [aperto, setAperto] = useState(() => {
    const apri = apriAlMontaggio;
    apriAlMontaggio = false;
    return apri;
  });
  const [q, setQ] = useState('');
  const [attiva, setAttiva] = useState(0);

  const nomeCorrente = aziende.find((a) => a.id === corrente)?.nome ?? '';
  const trovate = filtraAziende(aziende, q);
  const indice = trovate.length === 0 ? -1 : Math.min(attiva, trovate.length - 1);

  const apri = () => {
    setQ('');
    setAttiva(
      Math.max(
        0,
        aziende.findIndex((a) => a.id === corrente),
      ),
    );
    setAperto(true);
  };
  const chiudi = () => {
    setAperto(false);
  };
  const scegli = (id: string) => {
    setAperto(false);
    pulsante.current?.focus();
    if (id !== corrente) onScegli(id);
  };

  useEffect(() => {
    if (!aperto || indice < 0) return;
    // jsdom non ha scrollIntoView.
    document
      .getElementById(`${idBase}-opzione-${String(indice)}`)
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [aperto, indice, idBase]);

  const suTasto = (e: KeyboardEvent<HTMLInputElement>) => {
    const n = trovate.length;
    if (e.key === 'ArrowDown' && n > 0) {
      e.preventDefault();
      setAttiva((indice + 1) % n);
    } else if (e.key === 'ArrowUp' && n > 0) {
      e.preventDefault();
      setAttiva((indice - 1 + n) % n);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const scelta = trovate[indice];
      if (scelta) scegli(scelta.id);
    }
  };

  const stato =
    q.trim() === ''
      ? ''
      : trovate.length === 0
        ? t('sceltaAzienda.nessuna', { q: q.trim() })
        : t('sceltaAzienda.trovate', { count: trovate.length });

  return (
    <>
      <button
        ref={pulsante}
        type="button"
        aria-label={t('sceltaAzienda.pulsante', { nome: nomeCorrente })}
        aria-haspopup="dialog"
        aria-expanded={aperto}
        aria-controls={aperto ? idPannello : undefined}
        data-testid="scelta-azienda"
        onClick={() => {
          if (aperto) chiudi();
          else apri();
        }}
        onKeyDown={(e) => {
          if (!aperto && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault();
            apri();
          }
        }}
        className={classi('flex items-center gap-2 text-left', className)}
      >
        {icona}
        <span className="min-w-0 flex-1 truncate">{nomeCorrente}</span>
        <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 opacity-70" />
      </button>
      {aperto ? (
        <Comparsa
          id={idPannello}
          ancora={pulsante}
          onChiudi={chiudi}
          etichetta={t('sceltaAzienda.elenco')}
          allinea="inizio"
          className="md:w-80"
        >
          <div className="flex items-center gap-2 rounded-md border border-bordo bg-superficie px-2">
            <Search aria-hidden="true" className="size-4 shrink-0 text-neutro-600" />
            <input
              data-autofocus
              type="text"
              role="combobox"
              aria-label={t('sceltaAzienda.campo')}
              aria-expanded
              aria-controls={idElenco}
              aria-autocomplete="list"
              aria-activedescendant={indice >= 0 ? idOpzione(indice) : undefined}
              aria-describedby={idAiuto}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              maxLength={100}
              placeholder={t('sceltaAzienda.segnaposto')}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setAttiva(0);
              }}
              onKeyDown={suTasto}
              className="min-h-tocco min-w-0 flex-1 bg-transparent text-base outline-none md:min-h-controllo md:text-sm"
            />
          </div>
          <p id={idAiuto} className="sr-only">
            {t('sceltaAzienda.aiuto')}
          </p>
          <p role="status" className="px-2 pt-2 text-sm text-neutro-600 empty:hidden">
            {stato}
          </p>
          <div
            id={idElenco}
            role="listbox"
            aria-label={t('sceltaAzienda.elenco')}
            // Il clic su una voce non deve togliere il focus al campo (chiuderebbe il pannello).
            onMouseDown={(e) => {
              e.preventDefault();
            }}
            className="mt-1 max-h-[50dvh] overflow-y-auto overscroll-contain md:max-h-72"
          >
            {trovate.map((a, i) => (
              <div
                key={a.id}
                id={idOpzione(i)}
                role="option"
                aria-selected={i === indice}
                onMouseMove={() => {
                  if (i !== indice) setAttiva(i);
                }}
                onClick={() => {
                  scegli(a.id);
                }}
                className={classi(
                  'flex min-h-tocco cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 md:min-h-controllo',
                  i === indice && 'bg-accento-tenue',
                )}
              >
                {a.sigla ? (
                  <span
                    aria-hidden="true"
                    className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-barra text-xs font-bold tracking-wide text-barra-testo"
                  >
                    {a.sigla}
                  </span>
                ) : null}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{a.nome}</span>
                  {a.dettaglio ? (
                    <span className="truncate text-sm text-neutro-600">{a.dettaglio}</span>
                  ) : null}
                </span>
                {a.id === corrente ? (
                  <>
                    <Check aria-hidden="true" className="size-4 shrink-0 text-accento" />
                    <span className="sr-only">{t('sceltaAzienda.attiva')}</span>
                  </>
                ) : null}
              </div>
            ))}
          </div>
        </Comparsa>
      ) : null}
    </>
  );
}
