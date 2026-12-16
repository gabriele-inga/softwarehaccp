/**
 * F-237: visualizzatore unico dei file, a schermo intero anche da smartphone. Legge il contenuto
 * con fetch (nessuno scaricamento automatico) e lo mostra secondo il tipo riconosciuto dai primi
 * byte: PDF con pdf.js, immagini, Word convertito e sanificato, testo/CSV come testo, ZIP come
 * elenco; il resto solo con i metadati. F-270: si apre alla dimensione reale, o più piccolo se non
 * ci sta, e lo zoom va in tutte e due le direzioni (pulsanti, elenco, Ctrl e rotella). "Scarica" chiede l'URL di scaricamento solo al
 * clic. Finestra modale accessibile: titolo collegato, focus intrappolato, Esc chiude, il resto
 * della pagina è `inert` e il focus torna dove era.
 */
import { Avviso, classi } from '@haccp/ui';
import { Download, FileQuestion, Folder, FileText, X, ZoomIn, ZoomOut } from 'lucide-react';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ErroreApi } from '../../api/errori.js';
import { dimensione } from '../../pagine/PaginaAltro.js';
import { AvvisoErrore } from '../AvvisoErrore.js';
import { sanificaHtml } from './sanifica.js';
import { avviaScaricamento, leggiContenuto, type SorgenteFile } from './sorgenti.js';
import { riconosciTipo } from './tipo.js';
import { VistaPdf } from './VistaPdf.js';
import { elencoZip, type VoceZip } from './zip.js';
import {
  passoZoom,
  PERCENTO_MAX,
  PERCENTO_MIN,
  percentoZoom,
  VOCI_ZOOM,
  zoomRotella,
  type Misura,
  type Zoom,
} from './zoom.js';

/** Larghezza di un foglio A4 in px CSS: il documento Word convertito si legge su un foglio. */
const LARGHEZZA_FOGLIO = 794;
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

/** Spazio visibile dentro il riquadro che scorre, senza i suoi margini interni. */
function useSpazio(riquadro: RefObject<HTMLElement | null>): Misura {
  const [spazio, setSpazio] = useState<Misura>({ larghezza: 0, altezza: 0 });
  useLayoutEffect(() => {
    const el = riquadro.current;
    if (!el) return;
    const misura = () => {
      const stile = getComputedStyle(el);
      const lati = (a: string, b: string) => (parseFloat(a) || 0) + (parseFloat(b) || 0);
      setSpazio({
        larghezza: Math.max(0, el.clientWidth - lati(stile.paddingLeft, stile.paddingRight)),
        altezza: Math.max(0, el.clientHeight - lati(stile.paddingTop, stile.paddingBottom)),
      });
    };
    misura();
    if (typeof ResizeObserver === 'undefined') return;
    const osservatore = new ResizeObserver(misura);
    osservatore.observe(el);
    return () => {
      osservatore.disconnect();
    };
  }, [riquadro]);
  return spazio;
}

/**
 * Cambiando zoom resta fermo il punto sotto il puntatore o, con i pulsanti, l'inizio di ciò che si
 * sta leggendo. Ctrl e rotella (e le due dita sul touchpad) ingrandiscono il documento, non la
 * pagina del browser.
 */
function useZoomFermo(
  riquadro: RefObject<HTMLElement | null>,
  percento: number,
  /** Larghezza reale del contenuto: più stretto del riquadro sta al centro. */
  larghezza: number,
  attivo: boolean,
  onZoom: (percento: number) => void,
) {
  const precedente = useRef(percento);
  const punto = useRef<{ x: number; y: number } | null>(null);
  useLayoutEffect(() => {
    const el = riquadro.current;
    const prima = precedente.current;
    const rapporto = percento / prima;
    precedente.current = percento;
    if (!el || rapporto === 1) return;
    const { x, y } = punto.current ?? { x: el.clientWidth / 2, y: 0 };
    punto.current = null;
    if (typeof el.scrollTo !== 'function') return;
    const margine = (p: number) => Math.max(0, (el.clientWidth - (larghezza * p) / 100) / 2);
    el.scrollTo({
      top: (el.scrollTop + y) * rapporto - y,
      left: (el.scrollLeft + x - margine(prima)) * rapporto + margine(percento) - x,
      behavior: 'instant',
    });
  }, [riquadro, percento, larghezza]);
  useEffect(() => {
    const el = riquadro.current;
    if (!el || !attivo) return;
    const rotella = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      punto.current = { x: e.clientX - r.left, y: e.clientY - r.top };
      onZoom(zoomRotella(precedente.current, e.deltaY));
    };
    el.addEventListener('wheel', rotella, { passive: false });
    return () => {
      el.removeEventListener('wheel', rotella);
    };
  }, [riquadro, attivo, onZoom]);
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
  const [zoom, setZoom] = useState<Zoom>('iniziale');
  // Dimensione reale del contenuto, nota solo dopo averlo aperto.
  const [misura, setMisura] = useState<Misura | null>(null);
  const riquadro = useRef<HTMLDivElement>(null);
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
  const tipo = stato.fase === 'pronto' ? stato.contenuto.tipo : null;
  const zoomabile = tipo === 'pdf' || tipo === 'immagine' || tipo === 'word' || tipo === 'testo';
  const spazio = useSpazio(riquadro);
  const percento = percentoZoom(zoom, misura, spazio, tipo === 'immagine');
  useZoomFermo(riquadro, percento, misura?.larghezza ?? LARGHEZZA_FOGLIO, zoomabile, setZoom);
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
        <h2
          id={idTitolo}
          className="w-full min-w-0 truncate px-2 pt-1 font-semibold md:w-auto md:flex-1 md:pt-0"
        >
          {origine.nome}
        </h2>
        {zoomabile ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              className={bottoneBarra}
              aria-label={t('riduci')}
              disabled={percento <= PERCENTO_MIN}
              onClick={() => {
                setZoom(passoZoom(percento, -1));
              }}
            >
              <ZoomOut aria-hidden="true" className="size-5" />
            </button>
            <select
              aria-label={t('livelloZoom')}
              value={percento}
              onChange={(e) => {
                const scelta = e.target.value;
                setZoom(scelta === 'larghezza' || scelta === 'pagina' ? scelta : Number(scelta));
              }}
              className="min-h-tocco w-22 rounded-lg border border-barra-testo/30 bg-transparent px-2 text-sm text-barra-testo tabular-nums hover:bg-barra-tenue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-barra-testo md:min-h-controllo"
            >
              {misura ? (
                <>
                  <option value="larghezza">{t('adattaLarghezza')}</option>
                  <option value="pagina">{t('paginaIntera')}</option>
                </>
              ) : null}
              {[...new Set([percento, ...VOCI_ZOOM])]
                .sort((a, b) => a - b)
                .map((p) => (
                  <option key={p} value={p}>
                    {t('zoom', { percento: p })}
                  </option>
                ))}
            </select>
            <button
              type="button"
              className={bottoneBarra}
              aria-label={t('ingrandisci')}
              disabled={percento >= PERCENTO_MAX}
              onClick={() => {
                setZoom(passoZoom(percento, 1));
              }}
            >
              <ZoomIn aria-hidden="true" className="size-5" />
            </button>
          </div>
        ) : null}
        <button
          type="button"
          className={classi(bottoneBarra, 'ml-auto md:ml-0')}
          disabled={infetto || scarico.fase === 'attesa'}
          onClick={scarica}
        >
          <Download aria-hidden="true" className="size-5" />
          <span className="sr-only md:not-sr-only">{t('scarica')}</span>
        </button>
        <button ref={chiudi} type="button" className={bottoneBarra} onClick={onChiudi}>
          <X aria-hidden="true" className="size-5" />
          <span className="sr-only md:not-sr-only">{t('chiudi')}</span>
        </button>
      </div>
      {scarico.fase === 'attesa' ? (
        <p role="status" className="bg-superficie px-4 py-2 text-sm">
          {t('scaricamento')}
        </p>
      ) : null}
      {scarico.fase === 'errore' ? <AvvisoErrore errore={scarico.errore} className="m-2" /> : null}
      <div
        ref={riquadro}
        className="min-h-0 flex-1 overflow-auto p-2 [scrollbar-gutter:stable] md:p-4"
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
            scala={percento / 100}
            riquadro={riquadro}
            larghezza={spazio.larghezza}
            onMisura={setMisura}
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
  scala,
  riquadro,
  larghezza,
  onMisura,
}: {
  contenuto: Contenuto;
  byte: number;
  nome: string;
  /** 1 = dimensione reale. */
  scala: number;
  riquadro: RefObject<HTMLElement | null>;
  /** Larghezza dello spazio visibile (0 se non ancora misurata). */
  larghezza: number;
  onMisura: (m: Misura) => void;
}) {
  const { t } = useTranslation('anteprima');
  const [illeggibile, setIlleggibile] = useState(false);
  const [immagine, setImmagine] = useState<Misura | null>(null);
  switch (contenuto.tipo) {
    case 'pdf':
      if (illeggibile) return <NonDisponibile byte={byte} messaggio={t('pdfNonLeggibile')} />;
      return (
        <VistaPdf
          dati={contenuto.dati}
          nome={nome}
          scala={scala}
          area={riquadro}
          onMisura={onMisura}
          onErrore={() => {
            setIlleggibile(true);
          }}
        />
      );
    case 'immagine':
      return (
        <div className="flex min-h-full w-max min-w-full items-center justify-center">
          <img
            src={contenuto.url}
            alt={t('immagineAlt', { nome })}
            // Finché non si conosce la misura vera l'immagine sta nel riquadro.
            className={immagine ? 'max-w-none shrink-0' : 'max-h-full max-w-full object-contain'}
            style={immagine ? { width: immagine.larghezza * scala } : undefined}
            onLoad={(e) => {
              const { naturalWidth, naturalHeight } = e.currentTarget;
              if (naturalWidth === 0 || naturalHeight === 0) return;
              const m = { larghezza: naturalWidth, altezza: naturalHeight };
              setImmagine(m);
              onMisura(m);
            }}
          />
        </div>
      );
    case 'word':
      return (
        <VistaWord
          dati={contenuto.dati}
          byte={byte}
          scala={scala}
          larghezza={larghezza > 0 ? Math.min(LARGHEZZA_FOGLIO, larghezza) : LARGHEZZA_FOGLIO}
        />
      );
    case 'testo':
      return (
        <div className="mx-auto flex max-w-5xl flex-col gap-2">
          {contenuto.troncato ? (
            <Avviso tono="info">
              <p>{t('troncato', { caratteri: MAX_CARATTERI_TESTO.toLocaleString('it-IT') })}</p>
            </Avviso>
          ) : null}
          <pre
            className="overflow-auto rounded-lg bg-superficie p-4 whitespace-pre-wrap break-words shadow-scheda"
            style={{ fontSize: `${String(0.875 * scala)}rem` }}
          >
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

function VistaWord({
  dati,
  byte,
  scala,
  larghezza,
}: {
  dati: ArrayBuffer;
  byte: number;
  scala: number;
  /** Larghezza del foglio al 100%. */
  larghezza: number;
}) {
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
    <div className="mx-auto flex w-max min-w-full flex-col items-center gap-3">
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
        className="anteprima-word bg-superficie p-5 shadow-scheda md:min-h-[70rem] md:p-18"
        style={{ width: larghezza, zoom: scala }}
      />
    </div>
  );
}
