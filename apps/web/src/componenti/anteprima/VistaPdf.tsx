/**
 * F-270: PDF come in un programma di scrittura: le pagine una sotto l'altra, alla dimensione reale
 * o più piccole se non ci stanno, con il numero di pagina che segue lo scorrimento. Si disegnano
 * solo le pagine vicine a ciò che si vede, così anche un registro di cento pagine resta leggero.
 */
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { DocumentoPdf } from './motore-pdf.js';
import type { Misura } from './zoom.js';

/** A4 in px CSS: posto tenuto finché non si conosce la misura vera. */
const A4: Misura = { larghezza: 794, altezza: 1123 };
/** Attesa prima di ridisegnare dopo uno zoom: intanto la pagina è solo ingrandita. */
const ATTESA_RIDISEGNO_MS = 120;

export function VistaPdf({
  dati,
  nome,
  scala,
  area,
  onMisura,
  onErrore,
}: {
  dati: Uint8Array;
  nome: string;
  /** 1 = dimensione reale. */
  scala: number;
  /** Il riquadro che scorre. */
  area: RefObject<HTMLElement | null>;
  /** Misura reale della prima pagina, per calcolare la vista di apertura. */
  onMisura: (m: Misura) => void;
  onErrore: () => void;
}) {
  const { t } = useTranslation('anteprima');
  const [documento, setDocumento] = useState<DocumentoPdf | null>(null);
  const [prima, setPrima] = useState<Misura | null>(null);
  const [pagina, setPagina] = useState(1);
  const elenco = useRef<HTMLOListElement>(null);

  useEffect(() => {
    let attivo = true;
    let aperto: DocumentoPdf | null = null;
    // pdf.js lavora su una copia: il trasferimento al worker svuota il buffer passato.
    import('./motore-pdf.js')
      .then(({ apriPdf }) => apriPdf(dati.slice()))
      .then(async (doc) => {
        aperto = doc;
        if (!attivo) {
          await doc.chiudi();
          return;
        }
        const misura = await doc.misura(1);
        // «attivo» può essere cambiato durante l'attesa.
        if (!(attivo as boolean)) return;
        onMisura(misura);
        setPrima(misura);
        setDocumento(doc);
      })
      .catch(() => {
        if (attivo) onErrore();
      });
    return () => {
      attivo = false;
      void aperto?.chiudi();
    };
    // Un solo caricamento per file: i richiami arrivano da chi lo apre e non cambiano contenuto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dati]);

  const totale = documento?.pagine ?? 0;

  // La pagina corrente è quella che attraversa la metà del riquadro.
  useEffect(() => {
    const riquadro = area.current;
    if (!riquadro || totale < 2) return;
    let attesa = 0;
    const aggiorna = () => {
      attesa = 0;
      const { top, height } = riquadro.getBoundingClientRect();
      const pagine = [...(elenco.current?.children ?? [])];
      const oltre = pagine.findIndex((p) => p.getBoundingClientRect().bottom > top + height / 2);
      setPagina(oltre === -1 ? pagine.length : oltre + 1);
    };
    const scorre = () => {
      if (attesa === 0) attesa = requestAnimationFrame(aggiorna);
    };
    riquadro.addEventListener('scroll', scorre, { passive: true });
    return () => {
      riquadro.removeEventListener('scroll', scorre);
      cancelAnimationFrame(attesa);
    };
  }, [area, totale]);

  function vai(n: number) {
    setPagina(n);
    const meta = elenco.current?.children[n - 1];
    if (typeof meta?.scrollIntoView === 'function') meta.scrollIntoView({ block: 'start' });
  }

  if (!documento || !prima)
    return (
      <p role="status" className="p-4 text-neutro-700">
        {t('caricamento')}
      </p>
    );
  return (
    <>
      <ol ref={elenco} className="mx-auto flex w-max min-w-full flex-col items-center gap-3">
        {Array.from({ length: totale }, (_, i) => (
          <PaginaPdf
            key={i}
            documento={documento}
            numero={i + 1}
            totale={totale}
            nome={nome}
            scala={scala}
            stima={prima}
            area={area}
            onErrore={onErrore}
          />
        ))}
      </ol>
      {totale > 1 ? <Navigazione pagina={pagina} totale={totale} onPagina={vai} /> : null}
    </>
  );
}

function PaginaPdf({
  documento,
  numero,
  totale,
  nome,
  scala,
  stima,
  area,
  onErrore,
}: {
  documento: DocumentoPdf;
  numero: number;
  totale: number;
  nome: string;
  scala: number;
  stima: Misura;
  area: RefObject<HTMLElement | null>;
  onErrore: () => void;
}) {
  const { t } = useTranslation('anteprima');
  const posto = useRef<HTMLLIElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const disegnata = useRef(false);
  const [misura, setMisura] = useState<Misura>(stima);
  // Senza IntersectionObserver si disegnano tutte.
  const [vicina, setVicina] = useState(
    () => numero === 1 || typeof IntersectionObserver === 'undefined',
  );

  useEffect(() => {
    const el = posto.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const osservatore = new IntersectionObserver(
      (voci) => {
        setVicina(voci.at(-1)?.isIntersecting ?? false);
      },
      { root: area.current, rootMargin: '100% 0px' },
    );
    osservatore.observe(el);
    return () => {
      osservatore.disconnect();
    };
  }, [area]);

  useEffect(() => {
    if (!vicina) {
      disegnata.current = false;
      return;
    }
    let attivo = true;
    const timer = setTimeout(
      () => {
        const tela = canvas.current;
        if (!tela) return;
        documento
          .misura(numero)
          .then((m) => {
            // Zoom cambiato nell'attesa: disegna solo l'ultimo.
            if (!attivo) return;
            setMisura(m);
            return documento.disegna(numero, tela, scala).then(() => {
              disegnata.current = true;
            });
          })
          .catch((e: unknown) => {
            // Un disegno annullato da quello successivo non è un errore.
            const annullato = e instanceof Error && e.name === 'RenderingCancelledException';
            if (attivo && !annullato) onErrore();
          });
      },
      disegnata.current ? ATTESA_RIDISEGNO_MS : 0,
    );
    return () => {
      attivo = false;
      clearTimeout(timer);
    };
    // `onErrore` non cambia il disegno.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documento, numero, scala, vicina]);

  return (
    <li
      ref={posto}
      className="tema-chiaro shrink-0 bg-superficie shadow-scheda"
      style={{
        width: Math.floor((misura.larghezza || A4.larghezza) * scala),
        height: Math.floor((misura.altezza || A4.altezza) * scala),
      }}
    >
      {vicina ? (
        <canvas
          ref={canvas}
          role="img"
          aria-label={t('paginaAlt', { n: numero, totale, nome })}
          className="block size-full"
        />
      ) : null}
    </li>
  );
}

function Navigazione({
  pagina,
  totale,
  onPagina,
}: {
  pagina: number;
  totale: number;
  onPagina: (n: number) => void;
}) {
  const { t } = useTranslation('anteprima');
  const bottone =
    'inline-flex min-h-tocco min-w-tocco items-center justify-center rounded-full hover:bg-primario-tenue focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accento disabled:opacity-50 md:min-h-controllo md:min-w-controllo';
  return (
    <div className="pointer-events-none sticky bottom-0 left-0 mt-3 flex justify-center">
      <div className="vetro-forte pointer-events-auto flex items-center rounded-full shadow-pannello">
        <button
          type="button"
          className={bottone}
          aria-label={t('paginaPrecedente')}
          disabled={pagina <= 1}
          onClick={() => {
            onPagina(pagina - 1);
          }}
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <span aria-live="polite" className="min-w-28 text-center text-sm tabular-nums">
          {t('pagina', { n: pagina, totale })}
        </span>
        <button
          type="button"
          className={bottone}
          aria-label={t('paginaSuccessiva')}
          disabled={pagina >= totale}
          onClick={() => {
            onPagina(pagina + 1);
          }}
        >
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
      </div>
    </div>
  );
}
