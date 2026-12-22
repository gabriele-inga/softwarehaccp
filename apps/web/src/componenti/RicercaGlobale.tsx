import {
  RICERCA_MIN_CARATTERI,
  TIPI_RISULTATO_RICERCA,
  type RisultatoRicerca,
  type TipoRisultatoRicerca,
} from '@haccp/shared';
import { classi } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
  Boxes,
  ChefHat,
  ClipboardCheck,
  FileText,
  LayoutGrid,
  PackageOpen,
  Search,
  TriangleAlert,
  Truck,
  UserRound,
  Wheat,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as KeyboardEventReact,
} from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../api/query.js';
import { queryRicerca } from '../api/ricerca.js';
import { scegliSede } from '../api/sede-corrente.js';
import {
  corrispondePagina,
  normalizza,
  pagineConsentite,
  SINONIMI_PAGINA,
  type PaginaRicerca,
} from './ricerca-pagine.js';
import { useDesktop } from './useDesktop.js';

/** Pausa di digitazione prima di interrogare il server (ms). */
const ATTESA_DIGITAZIONE = 250;
/** Pagine mostrate al massimo quando c'è un testo cercato. */
const MAX_PAGINE = 8;

type Gruppo = 'pagina' | TipoRisultatoRicerca;

type Opzione =
  | { gruppo: 'pagina'; chiave: string; titolo: string; dettaglio: null; pagina: PaginaRicerca }
  | {
      gruppo: TipoRisultatoRicerca;
      chiave: string;
      titolo: string;
      dettaglio: string | null;
      risultato: RisultatoRicerca;
    };

const ICONE: Record<Gruppo, LucideIcon> = {
  pagina: LayoutGrid,
  lotto: PackageOpen,
  preparazione: Boxes,
  ricetta: ChefHat,
  materia_prima: Wheat,
  fornitore: Truck,
  documento: FileText,
  // Collaudo M-09
  non_conformita: TriangleAlert,
  punto_controllo: ClipboardCheck,
  persona: UserRound,
};

const RUOLI_PERSONA = [
  'admin',
  'responsabile_haccp',
  'dipendente',
  'consulente',
  'auditor',
] as const;
type RuoloPersona = (typeof RUOLI_PERSONA)[number];
const eRuolo = (v: string | null): v is RuoloPersona =>
  v !== null && (RUOLI_PERSONA as readonly string[]).includes(v);

function useRitardato<T>(valore: T, ms: number): T {
  const [ritardato, setRitardato] = useState(valore);
  useEffect(() => {
    const timer = setTimeout(() => setRitardato(valore), ms);
    return () => clearTimeout(timer);
  }, [valore, ms]);
  return ritardato;
}

/** Ctrl+K (Windows, Linux) o Cmd+K (Mac). */
const eScorciatoia = (e: KeyboardEvent) =>
  (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k';

/**
 * F-246: ricerca globale. Pulsante nell'intestazione (anche su smartphone) e scorciatoia
 * Ctrl+K / Cmd+K da ogni schermata dell'azienda. Alla chiusura il focus torna dove era.
 */
/** `estesa` (F-261): su desktop il pulsante diventa un campo largo con la scorciatoia. */
export function RicercaGlobale({
  tenantId,
  estesa = false,
}: {
  tenantId: string;
  estesa?: boolean;
}) {
  const { t } = useTranslation('ricerca');
  const [aperta, setAperta] = useState(false);
  const ritorno = useRef<HTMLElement | null>(null);

  const apri = useCallback(() => {
    ritorno.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setAperta(true);
  }, []);

  useEffect(() => {
    const suTasto = (e: KeyboardEvent) => {
      if (!eScorciatoia(e)) return;
      e.preventDefault();
      apri();
    };
    window.addEventListener('keydown', suTasto);
    return () => window.removeEventListener('keydown', suTasto);
  }, [apri]);

  const chiudi = useCallback((navigato: boolean) => {
    setAperta(false);
    const elemento = ritorno.current;
    ritorno.current = null;
    // Dopo una scelta il focus lo gestisce il cambio di pagina (Shell, F-088).
    if (navigato) return;
    requestAnimationFrame(() => {
      if (elemento && document.contains(elemento)) elemento.focus();
    });
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={apri}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        aria-label={t('apri')}
        title={t('apriConScorciatoia')}
        data-testid="apri-ricerca"
        data-giro="ricerca"
        className={classi(
          'flex size-12 shrink-0 items-center justify-center rounded-md text-barra-testo-tenue hover:bg-barra-tenue hover:text-barra-testo',
          estesa
            ? // Larga fino a 24rem ma si restringe (fino alla sola lente) se la barra non ci sta,
              // così il menu del profilo resta nella finestra da 768 a 1440 px (collaudo).
              'md:h-10 md:w-96 md:min-w-10 md:shrink md:justify-start md:gap-2 md:bg-superficie/60 md:px-3 md:shadow-pulsante'
            : 'md:size-10',
        )}
      >
        <Search aria-hidden="true" className="size-6 shrink-0 md:size-5" />
        {estesa ? (
          <>
            <span className="hidden min-w-0 truncate text-sm md:inline">{t('apri')}</span>
            <kbd className="ml-auto hidden shrink-0 rounded-sm bg-superficie px-1.5 py-0.5 font-sans text-xs font-semibold text-neutro-600 shadow-pulsante xl:inline">
              {t('scorciatoia')}
            </kbd>
          </>
        ) : null}
      </button>
      {aperta ? <Palette tenantId={tenantId} onChiudi={chiudi} /> : null}
    </>
  );
}

function Palette({
  tenantId,
  onChiudi,
}: {
  tenantId: string;
  onChiudi: (navigato: boolean) => void;
}) {
  const { t } = useTranslation(['ricerca', 'altro', 'nav', 'menu', 'lotti']);
  const desktop = useDesktop();
  const navigate = useNavigate();
  const finestra = useRef<HTMLDialogElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const idBase = useId();
  const idElenco = `${idBase}-elenco`;
  const idTitolo = `${idBase}-titolo`;
  const idAiuto = `${idBase}-aiuto`;
  const [q, setQ] = useState('');
  const [attiva, setAttiva] = useState(0);
  const cercato = useRitardato(q.trim(), ATTESA_DIGITAZIONE);
  const interroga = cercato.length >= RICERCA_MIN_CARATTERI;

  const contesto = useQuery(queryContesto(tenantId));
  const ricerca = useQuery(queryRicerca(tenantId, cercato));
  const scriveRegistri = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.registri.livello ?? 'nessuno',
  );

  // Finestra modale nativa: lo sfondo diventa inerte e il focus resta dentro.
  useEffect(() => {
    const d = finestra.current;
    if (!d) return;
    if (typeof d.showModal === 'function' && !d.open) d.showModal();
    else d.setAttribute('open', '');
    campo.current?.focus();
    return () => {
      if (typeof d.close === 'function' && d.open) d.close();
    };
  }, []);

  const opzioni = useMemo<Opzione[]>(() => {
    const testo = normalizza(q);
    const pagine = pagineConsentite(contesto.data)
      .map((p) => {
        const chiave = SINONIMI_PAGINA[p.to];
        return {
          pagina: p,
          titolo: t(p.testo),
          sinonimi: chiave ? t(`ricerca:sinonimi.${chiave}`) : '',
        };
      })
      // F-404 (collaudo B-10): anche le parole dei clienti («frigo», «bolla», «ASL»).
      .filter((p) => testo === '' || corrispondePagina(p.titolo, p.sinonimi, testo))
      .slice(0, testo === '' ? undefined : MAX_PAGINE)
      .map(({ pagina, titolo }): Opzione => ({
        gruppo: 'pagina',
        chiave: `pagina:${pagina.to}`,
        titolo,
        dettaglio: null,
        pagina,
      }));
    const risultati = interroga ? (ricerca.data?.risultati ?? []) : [];
    const dalServer = TIPI_RISULTATO_RICERCA.flatMap((tipo) =>
      risultati
        .filter((r) => r.tipo === tipo)
        .map((r): Opzione => ({
          gruppo: tipo,
          chiave: `${tipo}:${r.id}`,
          titolo: r.titolo,
          dettaglio:
            tipo === 'ricetta' && (r.dettaglio === 'prodotto' || r.dettaglio === 'semilavorato')
              ? t(`ricerca:tipoRicetta.${r.dettaglio}`)
              : tipo === 'persona' && eRuolo(r.dettaglio)
                ? t(`ricerca:ruolo.${r.dettaglio}`)
                : r.dettaglio,
          risultato: r,
        })),
    );
    return [...dalServer, ...pagine];
  }, [q, contesto.data, interroga, ricerca.data, t]);

  const indice = opzioni.length === 0 ? -1 : Math.min(attiva, opzioni.length - 1);
  const idOpzione = (i: number) => `${idBase}-opzione-${i}`;

  useEffect(() => {
    if (indice < 0) return;
    document.getElementById(`${idBase}-opzione-${indice}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [indice, idBase]);

  async function scegli(o: Opzione) {
    onChiudi(true);
    if (o.gruppo === 'pagina') {
      await navigate({ to: o.pagina.to, params: { tenantId } });
    } else {
      const r = o.risultato;
      // Lotti, preparazioni, non conformità e punti si aprono nella loro sede.
      if (
        r.sedeId &&
        (r.tipo === 'lotto' ||
          r.tipo === 'preparazione' ||
          r.tipo === 'non_conformita' ||
          r.tipo === 'punto_controllo')
      )
        scegliSede(tenantId, r.sedeId);
      switch (r.tipo) {
        case 'lotto':
          await navigate({
            to: '/t/$tenantId/tracciabilita',
            params: { tenantId },
            search: { lotto: r.id },
          });
          break;
        case 'preparazione':
          await navigate({
            to: '/t/$tenantId/tracciabilita',
            params: { tenantId },
            search: { preparazione: r.id },
          });
          break;
        case 'ricetta':
          await navigate({
            to: '/t/$tenantId/impostazioni/ricette/$ricettaId/scheda',
            params: { tenantId, ricettaId: r.id },
          });
          break;
        case 'materia_prima':
          await navigate({ to: '/t/$tenantId/impostazioni/materie-prime', params: { tenantId } });
          break;
        case 'fornitore':
          await navigate({ to: '/t/$tenantId/impostazioni/fornitori', params: { tenantId } });
          break;
        case 'documento':
          await navigate({
            to: '/t/$tenantId/documenti/$documentoId',
            params: { tenantId, documentoId: r.id },
          });
          break;
        case 'non_conformita':
          await navigate({ to: '/t/$tenantId/nc/$ncId', params: { tenantId, ncId: r.id } });
          break;
        case 'punto_controllo':
          // Chi registra apre la compilazione; chi legge soltanto, lo storico del punto.
          if (scriveRegistri)
            await navigate({
              to: '/t/$tenantId/compila/$puntoId',
              params: { tenantId, puntoId: r.id },
            });
          else
            await navigate({
              to: '/t/$tenantId/registri',
              params: { tenantId },
              search: { punto: r.id },
            });
          break;
        case 'persona':
          await navigate({ to: '/t/$tenantId/impostazioni/persone', params: { tenantId } });
          break;
      }
    }
    // Stessa pagina (o focus perso): si riparte dal contenuto.
    const attivo = document.activeElement;
    if (attivo === null || attivo === document.body) document.getElementById('contenuto')?.focus();
  }

  function suTasto(e: KeyboardEventReact<HTMLInputElement>) {
    const n = opzioni.length;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (n > 0) setAttiva((indice + 1) % n);
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (n > 0) setAttiva((indice - 1 + n) % n);
        break;
      case 'Home':
        if (n > 0 && e.ctrlKey) {
          e.preventDefault();
          setAttiva(0);
        }
        break;
      case 'End':
        if (n > 0 && e.ctrlKey) {
          e.preventDefault();
          setAttiva(n - 1);
        }
        break;
      case 'Enter': {
        e.preventDefault();
        const o = opzioni[indice];
        if (o) void scegli(o);
        break;
      }
      case 'Escape':
        e.preventDefault();
        onChiudi(false);
        break;
    }
  }

  const caricamento = interroga && ricerca.isFetching;
  const stato =
    q.trim().length > 0 && q.trim().length < RICERCA_MIN_CARATTERI
      ? t('ricerca:almenoCaratteri', { n: RICERCA_MIN_CARATTERI })
      : caricamento
        ? t('ricerca:caricamento')
        : interroga && ricerca.isError
          ? t('ricerca:errore')
          : interroga && opzioni.length === 0
            ? t('ricerca:nessuno', { q: cercato })
            : q.trim().length > 0
              ? t('ricerca:risultati', { count: opzioni.length })
              : '';

  // Opzioni raggruppate per tipo, con l'indice complessivo per la navigazione da tastiera.
  const gruppi: { gruppo: Gruppo; voci: { o: Opzione; i: number }[] }[] = [];
  opzioni.forEach((o, i) => {
    const ultimo = gruppi.at(-1);
    if (ultimo && ultimo.gruppo === o.gruppo) ultimo.voci.push({ o, i });
    else gruppi.push({ gruppo: o.gruppo, voci: [{ o, i }] });
  });

  return (
    <dialog
      ref={finestra}
      aria-labelledby={idTitolo}
      data-testid="ricerca-globale"
      onCancel={(e) => {
        e.preventDefault();
        onChiudi(false);
      }}
      onClick={(e) => {
        // Clic sullo sfondo (fuori dal riquadro): chiude.
        if (e.target === e.currentTarget) onChiudi(false);
      }}
      className={classi(
        'm-0 flex h-dvh max-h-none w-full max-w-none flex-col bg-superficie p-0 text-neutro-900 backdrop:bg-neutro-900/50',
        'md:mx-auto md:mt-[10vh] md:h-auto md:max-h-[75vh] md:max-w-2xl md:rounded-xl md:shadow-xl',
      )}
    >
      <h2 id={idTitolo} className="sr-only">
        {t('ricerca:titolo')}
      </h2>
      <div className="flex items-center gap-2 border-b border-bordo px-3 py-2">
        <Search aria-hidden="true" className="size-5 shrink-0 text-neutro-600" />
        <input
          ref={campo}
          type="text"
          role="combobox"
          aria-label={t('ricerca:campo')}
          aria-expanded={opzioni.length > 0}
          aria-controls={idElenco}
          aria-autocomplete="list"
          aria-activedescendant={indice >= 0 ? idOpzione(indice) : undefined}
          aria-describedby={idAiuto}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          maxLength={100}
          placeholder={t('ricerca:segnaposto')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            // Nuovo testo: si riparte dal primo risultato.
            setAttiva(0);
          }}
          onKeyDown={suTasto}
          className="min-h-tocco min-w-0 flex-1 bg-transparent text-base outline-none md:min-h-controllo"
        />
        <button
          type="button"
          onClick={() => onChiudi(false)}
          aria-label={t('ricerca:chiudi')}
          className="flex size-12 shrink-0 items-center justify-center rounded-lg text-neutro-600 hover:bg-neutro-100 focus-visible:outline-2 focus-visible:outline-accento md:size-10"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>
      <p id={idAiuto} className="sr-only">
        {desktop ? t('ricerca:suggerimento') : t('ricerca:suggerimentoTocco')}
      </p>
      <p role="status" className="px-4 pt-2 text-sm text-neutro-600 empty:hidden">
        {stato}
      </p>
      <div
        id={idElenco}
        role="listbox"
        aria-label={t('ricerca:titolo')}
        className="min-h-0 flex-1 overflow-y-auto px-2 pt-1 pb-3"
      >
        {gruppi.map(({ gruppo, voci }) => {
          const idGruppo = `${idBase}-gruppo-${gruppo}`;
          return (
            <div key={gruppo} role="group" aria-labelledby={idGruppo} className="pt-2">
              <div
                id={idGruppo}
                role="presentation"
                className="px-2 pb-1 text-xs font-semibold tracking-wide text-neutro-600 uppercase"
              >
                {t(`ricerca:gruppi.${gruppo}`)}
              </div>
              {voci.map(({ o, i }) => {
                const Icona = ICONE[o.gruppo];
                return (
                  <div
                    key={o.chiave}
                    id={idOpzione(i)}
                    role="option"
                    aria-selected={i === indice}
                    onMouseMove={() => {
                      if (i !== indice) setAttiva(i);
                    }}
                    onClick={() => void scegli(o)}
                    className={classi(
                      'flex min-h-tocco cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 md:min-h-controllo',
                      i === indice ? 'bg-accento-tenue text-neutro-900' : 'text-neutro-900',
                    )}
                  >
                    <Icona aria-hidden="true" className="size-5 shrink-0 text-neutro-600" />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-medium">{o.titolo}</span>
                      {o.dettaglio ? (
                        <span className="truncate text-sm text-neutro-600">{o.dettaglio}</span>
                      ) : null}
                    </span>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </dialog>
  );
}
