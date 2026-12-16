/**
 * F-237: visualizzatore unico dei file, a schermo intero anche da smartphone. Legge il contenuto
 * con fetch (nessuno scaricamento automatico) e lo mostra secondo il tipo riconosciuto dai primi
 * byte: PDF con pdf.js, immagini con zoom, Word convertito e sanificato, testo/CSV come testo,
 * ZIP come elenco; il resto solo con i metadati. "Scarica" chiede l'URL di scaricamento solo al
 * clic. Finestra modale accessibile: titolo collegato, focus intrappolato, Esc chiude, il resto
 * della pagina è `inert` e il focus torna dove era.
 */
import { Avviso } from '@haccp/ui';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileQuestion,
  Folder,
  FileText,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ErroreApi } from '../../api/errori.js';
import { dimensione } from '../../pagine/PaginaAltro.js';
import { AvvisoErrore } from '../AvvisoErrore.js';
import type { DocumentoPdf } from './motore-pdf.js';
import { sanificaHtml } from './sanifica.js';
import { avviaScaricamento, leggiContenuto, type SorgenteFile } from './sorgenti.js';
import { riconosciTipo } from './tipo.js';
import { elencoZip, type VoceZip } from './zip.js';

/** Livelli di zoom di PDF e immagini (1 = adattato alla larghezza). */
export const LIVELLI_ZOOM = [1, 1.5, 2, 3] as const;
/** Testo mostrato al massimo (oltre si scarica il file): parametro tecnico. */
export const MAX_CARATTERI_TESTO = 200_000;
/** Voci di uno ZIP elencate al massimo. */
const MAX_VOCI_ZIP = 500;

type Contenuto =
  | { tipo: 'pdf'; dati: Uint8Array }
  | { tipo: 'immagine'; url: string }
  | { tipo: 'word'; dati: ArrayBuffer }
  | { tipo: 'testo'; testo: string; troncato: boolean }
  | { tipo: 'zip'; voci: VoceZip[] | null }
  | { tipo: 'nessuna' };

type Stato =
  | { fase: 'caricamento' }
  | { fase: 'errore'; errore: unknown }
  | { fase: 'pronto'; contenuto: Contenuto; byte: number };

function prepara(dati: ArrayBuffer, contentType: string | null): Contenuto {
  const byte = new Uint8Array(dati);
  const r = riconosciTipo(byte, contentType);
  switch (r.tipo) {
    case 'pdf':
      return { tipo: 'pdf', dati: byte };
    case 'immagine':
      // Il tipo del blob è quello riconosciuto, mai quello dichiarato dalla risposta.
      return {
        tipo: 'immagine',
        url: URL.createObjectURL(new Blob([dati], { type: r.mimeImmagine })),
      };
    case 'word':
      return { tipo: 'word', dati };
    case 'zip':
      return { tipo: 'zip', voci: elencoZip(dati) };
    case 'testo': {
      const testo = new TextDecoder('utf-8').decode(byte);
      return {
        tipo: 'testo',
        testo: testo.slice(0, MAX_CARATTERI_TESTO),
        troncato: testo.length > MAX_CARATTERI_TESTO,
      };
    }
    default:
      return { tipo: 'nessuna' };
  }
}

const SELETTORE_FOCUS =
  'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Mette l'anteprima sopra tutto e restituisce chi la contiene. Se il file si apre da un pannello o
 * da una finestra (`<dialog>` modale, F-270) va dentro quella, perché il resto della pagina lì è
 * fermo, e sale in primo piano come `popover`.
 */
function mettiSopra(host: HTMLElement): HTMLElement {
  const sotto = [...document.querySelectorAll<HTMLElement>('dialog[open]:not([inert])')].at(-1);
  (sotto ?? document.body).append(host);
  if (sotto && typeof host.showPopover === 'function') {
    host.className = 'fixed inset-0 size-full max-h-none max-w-none overflow-hidden';
    host.popover = 'manual';
    host.showPopover();
  }
  return sotto ?? document.body;
}

/** Rende `inert` tutto il resto della pagina finché la finestra è aperta. */
function useFinestraModale(host: HTMLElement, primoFocus: () => HTMLElement | null) {
  useEffect(() => {
    const prima = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const contenitore = mettiSopra(host);
    const resi: HTMLElement[] = [];
    for (const el of Array.from(contenitore.children)) {
      if (el !== host && el instanceof HTMLElement && !el.inert) {
        el.inert = true;
        resi.push(el);
      }
    }
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    primoFocus()?.focus();
    return () => {
      for (const el of resi) el.inert = false;
      document.body.style.overflow = overflow;
      host.remove();
      prima?.focus();
    };
    // Una sola volta per apertura: `primoFocus` legge un ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [host]);
}

export function AnteprimaFile({
  sorgente,
  onChiudi,
}: {
  sorgente: SorgenteFile;
  onChiudi: () => void;
}) {
  const { t } = useTranslation('anteprima');
  const idTitolo = useId();
  const [host] = useState(() => document.createElement('div'));
  // La sorgente è quella dell'apertura: un nuovo render del chiamante non ricarica il file.
  const [origine] = useState(sorgente);
  const [stato, setStato] = useState<Stato>({ fase: 'caricamento' });
  const [zoom, setZoom] = useState(0);
  const [scarico, setScarico] = useState<
    { fase: 'pronto' | 'attesa' } | { fase: 'errore'; errore: unknown }
  >({ fase: 'pronto' });
  const finestra = useRef<HTMLDivElement>(null);
  const chiudi = useRef<HTMLButtonElement>(null);

  useFinestraModale(host, () => chiudi.current);

  useEffect(() => {
    const annulla = new AbortController();
    let urlImmagine: string | null = null;
    origine
      .urlAnteprima()
      .then((url) => leggiContenuto(url, annulla.signal))
      .then(({ dati, contentType }) => {
        if (annulla.signal.aborted) return;
        const contenuto = prepara(dati, contentType);
        if (contenuto.tipo === 'immagine') urlImmagine = contenuto.url;
        setStato({ fase: 'pronto', contenuto, byte: dati.byteLength });
      })
      .catch((errore: unknown) => {
        if (!annulla.signal.aborted) setStato({ fase: 'errore', errore });
      });
    return () => {
      annulla.abort();
      if (urlImmagine) URL.revokeObjectURL(urlImmagine);
    };
  }, [origine]);

  function tastiera(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.preventDefault();
      // Chiude solo l'anteprima, non la finestra da cui si è aperta.
      e.stopPropagation();
      onChiudi();
      return;
    }
    if (e.key !== 'Tab' || !finestra.current) return;
    const elementi = Array.from(
      finestra.current.querySelectorAll<HTMLElement>(SELETTORE_FOCUS),
    ).filter((el) => !el.hidden);
    const primo = elementi[0];
    const ultimo = elementi.at(-1);
    if (!primo || !ultimo) return;
    if (e.shiftKey && document.activeElement === primo) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primo.focus();
    }
  }

  function scarica() {
    setScarico({ fase: 'attesa' });
    origine.urlScaricamento().then(
      (url) => {
        avviaScaricamento(url);
        setScarico({ fase: 'pronto' });
      },
      (errore: unknown) => {
        setScarico({ fase: 'errore', errore });
      },
    );
  }

  const infetto =
    stato.fase === 'errore' &&
    stato.errore instanceof ErroreApi &&
    stato.errore.codice === 'FILE_INFETTO';
  const zoomabile =
    stato.fase === 'pronto' &&
    (stato.contenuto.tipo === 'pdf' || stato.contenuto.tipo === 'immagine');
  const fattore = LIVELLI_ZOOM[zoom] ?? 1;
  const bottoneBarra =
    'inline-flex min-h-tocco min-w-tocco items-center justify-center gap-2 rounded-lg px-3 font-semibold hover:bg-barra-tenue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-barra-testo disabled:opacity-50 md:min-h-controllo md:min-w-controllo';

  return createPortal(
    <div
      ref={finestra}
      role="dialog"
      aria-modal="true"
      aria-labelledby={idTitolo}
      onKeyDown={tastiera}
      className="fixed inset-0 z-50 flex flex-col bg-sfondo"
    >
      <div className="flex flex-wrap items-center gap-1 bg-barra px-2 py-1 text-barra-testo">
        <h2 id={idTitolo} className="min-w-0 flex-1 truncate px-2 font-semibold">
          {origine.nome}
        </h2>
        {zoomabile ? (
          <>
            <button
              type="button"
              className={bottoneBarra}
              aria-label={t('riduci')}
              disabled={zoom === 0}
              onClick={() => {
                setZoom((z) => Math.max(0, z - 1));
              }}
            >
              <ZoomOut aria-hidden="true" className="size-5" />
            </button>
            <span className="min-w-12 text-center text-sm tabular-nums" aria-live="polite">
              {t('zoom', { percento: Math.round(fattore * 100) })}
            </span>
            <button
              type="button"
              className={bottoneBarra}
              aria-label={t('ingrandisci')}
              disabled={zoom === LIVELLI_ZOOM.length - 1}
              onClick={() => {
                setZoom((z) => Math.min(LIVELLI_ZOOM.length - 1, z + 1));
              }}
            >
              <ZoomIn aria-hidden="true" className="size-5" />
            </button>
          </>
        ) : null}
        <button
          type="button"
          className={bottoneBarra}
          disabled={infetto || scarico.fase === 'attesa'}
          onClick={scarica}
        >
          <Download aria-hidden="true" className="size-5" />
          {t('scarica')}
        </button>
        <button ref={chiudi} type="button" className={bottoneBarra} onClick={onChiudi}>
          <X aria-hidden="true" className="size-5" />
          {t('chiudi')}
        </button>
      </div>
      {scarico.fase === 'attesa' ? (
        <p role="status" className="bg-superficie px-4 py-2 text-sm">
          {t('scaricamento')}
        </p>
      ) : null}
      {scarico.fase === 'errore' ? <AvvisoErrore errore={scarico.errore} className="m-2" /> : null}
      <div
        className="min-h-0 flex-1 overflow-auto p-2 md:p-4"
        aria-busy={stato.fase === 'caricamento'}
      >
        {stato.fase === 'caricamento' ? (
          <p role="status" className="p-4 text-neutro-700">
            {t('caricamento')}
          </p>
        ) : stato.fase === 'errore' ? (
          <ErroreAnteprima errore={stato.errore} />
        ) : (
          <Vista
            contenuto={stato.contenuto}
            byte={stato.byte}
            nome={origine.nome}
            fattore={fattore}
          />
        )}
      </div>
    </div>,
    host,
  );
}

function ErroreAnteprima({ errore }: { errore: unknown }) {
  const { t } = useTranslation('anteprima');
  if (errore instanceof ErroreApi && errore.codice === 'FILE_INFETTO')
    return (
      <Avviso tono="critico" role="alert">
        <p>{t('infetto')}</p>
      </Avviso>
    );
  if (errore instanceof ErroreApi && errore.codice === 'FILE_NON_VERIFICATO')
    return (
      <Avviso tono="attenzione" role="alert">
        <p>{t('nonVerificato')}</p>
      </Avviso>
    );
  return <AvvisoErrore errore={errore} />;
}

function NonDisponibile({ byte, messaggio }: { byte: number; messaggio: string }) {
  const { t } = useTranslation('anteprima');
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-3 rounded-lg bg-superficie p-6 text-center shadow-scheda">
      <FileQuestion aria-hidden="true" className="size-10 text-neutro-600" />
      <p>{messaggio}</p>
      <p className="text-sm text-neutro-600">{t('dimensione', { dimensione: dimensione(byte) })}</p>
    </div>
  );
}

function Vista({
  contenuto,
  byte,
  nome,
  fattore,
}: {
  contenuto: Contenuto;
  byte: number;
  nome: string;
  fattore: number;
}) {
  const { t } = useTranslation('anteprima');
  switch (contenuto.tipo) {
    case 'pdf':
      return <VistaPdf dati={contenuto.dati} nome={nome} fattore={fattore} byte={byte} />;
    case 'immagine':
      return (
        <div className="flex min-h-full items-start justify-center">
          <img
            src={contenuto.url}
            alt={t('immagineAlt', { nome })}
            className={fattore === 1 ? 'max-h-full max-w-full object-contain' : 'max-w-none'}
            style={fattore === 1 ? undefined : { width: `${String(fattore * 100)}%` }}
          />
        </div>
      );
    case 'word':
      return <VistaWord dati={contenuto.dati} byte={byte} />;
    case 'testo':
      return (
        <div className="mx-auto flex max-w-5xl flex-col gap-2">
          {contenuto.troncato ? (
            <Avviso tono="info">
              <p>{t('troncato', { caratteri: MAX_CARATTERI_TESTO.toLocaleString('it-IT') })}</p>
            </Avviso>
          ) : null}
          <pre className="overflow-auto rounded-lg bg-superficie p-4 text-sm whitespace-pre-wrap break-words shadow-scheda">
            {contenuto.testo}
          </pre>
        </div>
      );
    case 'zip':
      return <VistaZip voci={contenuto.voci} byte={byte} />;
    default:
      return <NonDisponibile byte={byte} messaggio={t('nonDisponibile')} />;
  }
}

function VistaZip({ voci, byte }: { voci: VoceZip[] | null; byte: number }) {
  const { t } = useTranslation('anteprima');
  if (!voci) return <NonDisponibile byte={byte} messaggio={t('zipNonLeggibile')} />;
  const file = voci.filter((v) => !v.cartella);
  return (
    <section className="mx-auto flex max-w-3xl flex-col gap-2 rounded-lg bg-superficie p-4 shadow-scheda">
      <h3 className="text-titolo-sezione">{t('contenutoZip', { count: file.length })}</h3>
      <p className="text-sm text-neutro-600">{t('dimensione', { dimensione: dimensione(byte) })}</p>
      <ul className="flex flex-col divide-y divide-bordo">
        {voci.slice(0, MAX_VOCI_ZIP).map((v, i) => (
          <li key={`${String(i)}-${v.nome}`} className="flex items-center gap-2 py-2 text-sm">
            {v.cartella ? (
              <Folder aria-hidden="true" className="size-4 shrink-0" />
            ) : (
              <FileText aria-hidden="true" className="size-4 shrink-0" />
            )}
            <span className="min-w-0 flex-1 break-all">{v.nome}</span>
            {v.cartella ? null : (
              <span className="shrink-0 text-neutro-600 tabular-nums">
                {dimensione(v.dimensione)}
              </span>
            )}
          </li>
        ))}
      </ul>
      {voci.length > MAX_VOCI_ZIP ? (
        <p className="text-sm text-neutro-600">
          {t('altreVoci', { count: voci.length - MAX_VOCI_ZIP })}
        </p>
      ) : null}
    </section>
  );
}

function VistaWord({ dati, byte }: { dati: ArrayBuffer; byte: number }) {
  const { t } = useTranslation('anteprima');
  const contenitore = useRef<HTMLDivElement>(null);
  const [fase, setFase] = useState<'caricamento' | 'pronto' | 'errore'>('caricamento');
  useEffect(() => {
    let attivo = true;
    import('./motore-word.js')
      .then(({ wordInHtml }) => wordInHtml(dati))
      .then((html) => {
        if (!attivo || !contenitore.current) return;
        contenitore.current.replaceChildren(sanificaHtml(html));
        setFase('pronto');
      })
      .catch(() => {
        if (attivo) setFase('errore');
      });
    return () => {
      attivo = false;
    };
  }, [dati]);
  if (fase === 'errore') return <NonDisponibile byte={byte} messaggio={t('wordNonLeggibile')} />;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-2">
      {fase === 'caricamento' ? (
        <p role="status" className="p-4 text-neutro-700">
          {t('caricamento')}
        </p>
      ) : (
        <Avviso tono="info">
          <p>{t('wordSemplificato')}</p>
        </Avviso>
      )}
      <div
        ref={contenitore}
        data-testid="anteprima-word"
        className="anteprima-word rounded-lg bg-superficie p-4 shadow-scheda md:p-8"
      />
    </div>
  );
}

function VistaPdf({
  dati,
  nome,
  fattore,
  byte,
}: {
  dati: Uint8Array;
  nome: string;
  fattore: number;
  byte: number;
}) {
  const { t } = useTranslation('anteprima');
  const [documento, setDocumento] = useState<DocumentoPdf | null>(null);
  const [errore, setErrore] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [larghezza, setLarghezza] = useState(0);
  const area = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let attivo = true;
    let aperto: DocumentoPdf | null = null;
    // pdf.js lavora su una copia: il trasferimento al worker svuota il buffer passato.
    import('./motore-pdf.js')
      .then(({ apriPdf }) => apriPdf(dati.slice()))
      .then((doc) => {
        aperto = doc;
        if (attivo) setDocumento(doc);
        else void doc.chiudi();
      })
      .catch(() => {
        if (attivo) setErrore(true);
      });
    return () => {
      attivo = false;
      void aperto?.chiudi();
    };
  }, [dati]);

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const misura = () => {
      setLarghezza(el.clientWidth);
    };
    if (typeof ResizeObserver === 'undefined') {
      misura();
      return;
    }
    const osservatore = new ResizeObserver(misura);
    osservatore.observe(el);
    return () => {
      osservatore.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!documento || !canvas.current) return;
    // Larghezza di riferimento: l'area visibile (minimo ragionevole se non ancora misurata).
    const base = Math.max(larghezza, 280);
    documento.disegna(pagina, canvas.current, Math.floor(base * fattore)).catch((e: unknown) => {
      // Un disegno annullato da quello successivo non è un errore.
      if (!(e instanceof Error && e.name === 'RenderingCancelledException')) setErrore(true);
    });
  }, [documento, pagina, larghezza, fattore]);

  if (errore) return <NonDisponibile byte={byte} messaggio={t('pdfNonLeggibile')} />;
  const totale = documento?.pagine ?? 0;
  return (
    <div className="flex flex-col items-center gap-2">
      {totale > 1 ? (
        <Navigazione
          pagina={pagina}
          totale={totale}
          onPagina={(n) => {
            setPagina(n);
          }}
        />
      ) : null}
      <div ref={area} className="w-full overflow-auto">
        {documento ? null : (
          <p role="status" className="p-4 text-neutro-700">
            {t('caricamento')}
          </p>
        )}
        <canvas
          ref={canvas}
          role="img"
          aria-label={t('paginaAlt', { n: pagina, totale: Math.max(totale, 1), nome })}
          className="mx-auto block bg-superficie shadow-scheda"
        />
      </div>
    </div>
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
}): ReactNode {
  const { t } = useTranslation('anteprima');
  const bottone =
    'inline-flex min-h-tocco min-w-tocco items-center justify-center rounded-lg bg-superficie shadow-pulsante hover:bg-superficie-tenue disabled:opacity-50 md:min-h-controllo md:min-w-controllo';
  return (
    <div className="flex items-center gap-2">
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
  );
}
