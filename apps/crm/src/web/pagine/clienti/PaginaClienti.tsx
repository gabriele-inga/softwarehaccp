import {
  Avviso,
  classi,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Scheda,
  Segmenti,
  Selezione,
} from '@haccp/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { queryAziende, querySessione, queryTestoCercato } from '../../api/query.js';
import type { ElencoAziende } from '../../api/schemi.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { dataOra, ora } from '../../componenti/ora.js';
import { Pagine } from '../../componenti/Pagine.js';
import { useTitoloDocumento } from '../../componenti/PaginaLibera.js';
import { IndicatoreUtilizzo } from '../../componenti/StatoAzienda.js';
import { AttesaElenco, ElencoVuoto, TabellaElenco } from '../../componenti/TabellaElenco.js';
import { useDesktop } from '../../componenti/useSchermo.js';
import { it } from '../../i18n/it.js';
import { EsportaCsv } from './EsportaCsv.js';
import {
  conOrdine,
  conScelta,
  leggiRicerca,
  ORDINAMENTI,
  ordineAttivo,
  ordineDellaVista,
  PER_PAGINA,
  quantiFiltri,
  VISTE,
  type Ordinamento,
  type Ordine,
  type Ricerca,
  type Verso,
  type Vista,
} from './ricerca.js';
import { colonneClienti, RigaCliente } from './RigaCliente.js';
import { Strumenti } from './Strumenti.js';
import { giorno } from './testi-riga.js';

const rotta = getRouteApi('/dentro/');
const t = it.clienti;

/**
 * La sessione dice quando è **finito** l'ultimo calcolo, l'elenco a che istante si riferisce: tra i
 * due passa la durata del calcolo. Sotto questa distanza è lo stesso calcolo.
 */
const STESSO_CALCOLO_MS = 5 * 60_000;

function ciSonoNumeriNuovi(sessione: string | null | undefined, elenco: string | null): boolean {
  if (!sessione || !elenco) return false;
  return Date.parse(sessione) - Date.parse(elenco) > STESSO_CALCOLO_MS;
}

/** «oggi alle 10:00» se è di oggi, altrimenti data e ora. */
function quandoCalcolato(iso: string, oggi: string): string {
  const quando = dataOra(iso);
  return quando.startsWith(giorno(oggi)) ? t.calcolatoOggi(ora(iso)) : t.calcolatoIl(quando);
}

function SceltaVista({
  vista,
  conteggi,
  onCambia,
}: {
  vista: Vista | undefined;
  conteggi: ElencoAziende['conteggi'] | undefined;
  onCambia: (vista: Vista | undefined) => void;
}) {
  const conNumero = (nome: string, quante: number | undefined) => (
    <>
      {nome}
      {quante === undefined ? null : (
        // Lo spazio è testo, non solo margine: entra nel nome letto dai lettori di schermo.
        <>
          {' '}
          <span className="ml-0.5 font-normal tabular-nums">{quante}</span>
        </>
      )}
    </>
  );
  return (
    // Sul telefono non stanno tutte in una riga: scorrono dentro il loro riquadro.
    <div className="flex min-w-0 flex-col md:self-start">
      <Segmenti<Vista | 'tutte'>
        etichetta={t.viste}
        className="overflow-x-auto"
        opzioni={[
          { valore: 'tutte', etichetta: conNumero(t.vistaTutte, conteggi?.tutte) },
          {
            valore: 'in_scadenza',
            etichetta: conNumero(t.vista.in_scadenza, conteggi?.inScadenza),
          },
          {
            valore: 'da_richiamare',
            etichetta: conNumero(t.vista.da_richiamare, conteggi?.daRichiamare),
          },
        ]}
        valore={vista ?? 'tutte'}
        onCambia={(v) => {
          onCambia(VISTE.find((x) => x === v));
        }}
      />
    </div>
  );
}

function SceltaOrdine({
  ricerca,
  onCambia,
  inRiga,
}: {
  inRiga: boolean;
  ricerca: Ricerca;
  onCambia: (ordine: Ordine | undefined) => void;
}) {
  const attivo = ordineAttivo(ricerca);
  return (
    <label className={classi('flex min-w-0 gap-1 text-sm', inRiga ? 'items-center' : 'flex-col')}>
      <span className={inRiga ? 'mr-1 shrink-0 text-neutro-600' : 'font-medium'}>{t.ordina}</span>
      <Selezione
        aria-label={t.ordina}
        className={inRiga ? 'w-auto min-w-0' : ''}
        value={attivo ? `${attivo.campo}:${attivo.verso}` : ''}
        onChange={(e) => {
          const [campo, verso] = e.target.value.split(':') as [Ordinamento | '', Verso];
          onCambia(campo === '' ? undefined : { campo, verso });
        }}
      >
        {ordineDellaVista(ricerca.vista) ? null : <option value="">{t.ordineDaRichiamare}</option>}
        {ORDINAMENTI.flatMap((campo) =>
          (Object.keys(t.ordine[campo]) as Verso[]).map((verso) => (
            <option key={`${campo}:${verso}`} value={`${campo}:${verso}`}>
              {t.ordine[campo][verso]}
            </option>
          )),
        )}
      </Selezione>
    </label>
  );
}

function Legenda() {
  return (
    <Scheda className="text-sm">
      <details>
        <summary className="min-h-tocco cursor-pointer content-center rounded-sm font-semibold md:min-h-0">
          {t.legenda.titolo}
        </summary>
        <dl className="mt-3 grid gap-x-4 gap-y-3 md:grid-cols-[max-content_1fr]">
          {(['buono', 'da_seguire', 'a_rischio', null] as const).map((livello) => (
            <div key={livello ?? 'nessuno'} className="contents">
              <dt>
                <IndicatoreUtilizzo livello={livello} />
              </dt>
              <dd className="max-w-prose max-md:-mt-2">{t.legenda[livello ?? 'non_valutato']}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 max-w-prose text-neutro-600">{t.legenda.nota}</p>
      </details>
    </Scheda>
  );
}

/**
 * Elenco delle aziende clienti (F-347): viste, ricerca, filtri, ordine, pagine ed esportazione. Le
 * richieste partono solo da un gesto; l'unica cosa che si aggiorna da sola è l'avviso che ci sono
 * numeri più nuovi, che viene dal controllo della sessione.
 */
export function PaginaClienti() {
  useTitoloDocumento(t.titoloDocumento);
  // Riletta qui: il router unisce i parametri validati a quelli grezzi dell'indirizzo.
  const ricerca = leggiRicerca(rotta.useSearch());
  const { pagina = 1, ...senzaPagina } = ricerca;
  const navigate = useNavigate();
  const desktop = useDesktop();
  const queryClient = useQueryClient();
  const cercato = useQuery(queryTestoCercato).data ?? '';
  const sessione = useQuery(querySessione);
  /** Testo e indirizzo cambiano in due momenti: in mezzo non parte una richiesta mezza vecchia. */
  const [cambioInCorso, setCambioInCorso] = useState(false);
  const elenco = useQuery({ ...queryAziende(ricerca, cercato), enabled: !cambioInCorso });
  const dati = elenco.data;
  const inAttesa = elenco.isPlaceholderData || (elenco.isFetching && dati !== undefined);
  const titoloElenco = useRef<HTMLHeadingElement>(null);

  const vai = (nuova: Ricerca) =>
    navigate({ to: '/', search: nuova, resetScroll: false, ignoreBlocker: true });

  const cambia = (testo: string, nuova: Ricerca) => {
    setCambioInCorso(true);
    queryClient.setQueryData(queryTestoCercato.queryKey, testo);
    const finito = () => {
      setCambioInCorso(false);
    };
    vai(nuova).then(finito, finito);
  };
  const cerca = (testo: string) => {
    // Lo stesso testo di nuovo: chi preme «Cerca» vuole i dati di adesso.
    if (testo === cercato && pagina === 1) void elenco.refetch();
    else cambia(testo, conScelta(ricerca, {}));
  };
  const togliFiltri = () => {
    cambia(
      '',
      conScelta(ricerca, {
        stato: undefined,
        piano: undefined,
        indicatore: undefined,
        statoCommerciale: undefined,
        etichetta: undefined,
      }),
    );
  };
  const ordinaPer = (ordine: Ordine | undefined) => {
    void vai(conOrdine(ricerca, ordine));
  };
  const cambiaVista = (vista: Vista | undefined) => {
    // Ogni vista ha il suo ordine di partenza.
    void vai(conScelta(ricerca, { vista, ordina: undefined, direzione: undefined }));
  };

  const pagine = dati ? Math.max(1, Math.ceil(dati.totale / PER_PAGINA)) : 1;
  // Le aziende sono diminuite, o l'indirizzo chiede una pagina che non c'è: si va all'ultima.
  const oltre = dati !== undefined && !elenco.isPlaceholderData && pagina > pagine;
  useEffect(() => {
    if (!oltre) return;
    void navigate({
      to: '/',
      search: conScelta(ricerca, { pagina: pagine > 1 ? pagine : undefined }),
      replace: true,
    });
  });

  const aggiorna = (
    <Pulsante
      variante="secondario"
      disabled={elenco.isFetching}
      onClick={() => {
        void elenco.refetch();
      }}
    >
      <RefreshCw aria-hidden="true" className="size-5 md:size-4" />
      {t.aggiorna}
    </Pulsante>
  );
  const ordine = <SceltaOrdine inRiga={desktop} ricerca={ricerca} onCambia={ordinaPer} />;
  const filtrato = quantiFiltri(ricerca) > 0 || cercato !== '';

  const vuoto = (d: ElencoAziende) => {
    if (d.conteggi.tutte === 0) {
      // Riepilogo vuoto: o il primo calcolo non è finito, o non c'è davvero nessuna azienda.
      const testi = sessione.data?.riepilogoCalcolatoIl ? t.vuoto : t.maiCalcolato;
      return <ElencoVuoto {...testi} azione={aggiorna} />;
    }
    if (!filtrato && ricerca.vista) {
      return (
        <ElencoVuoto
          {...t.vistaVuota[ricerca.vista]}
          azione={
            <Pulsante
              variante="secondario"
              onClick={() => {
                cambiaVista(undefined);
              }}
            >
              {t.vediTutte}
            </Pulsante>
          }
        />
      );
    }
    return (
      <ElencoVuoto
        {...t.nessunRisultato}
        azione={
          <Pulsante variante="secondario" onClick={togliFiltri}>
            {t.togliFiltri}
          </Pulsante>
        }
      />
    );
  };

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t.titolo}
        sottotitolo={dati?.calcolatoIl ? quandoCalcolato(dati.calcolatoIl, dati.oggi) : undefined}
        azioni={
          <EsportaCsv
            ricerca={{ ...senzaPagina, ...(cercato ? { cerca: cercato } : {}) }}
            totale={inAttesa ? 0 : (dati?.totale ?? 0)}
          />
        }
      />

      {dati?.calcolatoIl &&
      ciSonoNumeriNuovi(sessione.data?.riepilogoCalcolatoIl, dati.calcolatoIl) ? (
        <div className="flex flex-wrap items-center gap-2">
          <Avviso tono="info" role="status" className="flex-1">
            <p>{t.piuNuovi}</p>
          </Avviso>
          {aggiorna}
        </div>
      ) : dati?.calcolatoIl && dati.riepilogoVecchio ? (
        <Avviso tono="attenzione" role="status">
          <p>{t.vecchio}</p>
        </Avviso>
      ) : null}

      <SceltaVista vista={ricerca.vista} conteggi={dati?.conteggi} onCambia={cambiaVista} />
      <Strumenti
        cercato={cercato}
        filtri={ricerca}
        onCerca={cerca}
        onFiltri={(scelta) => {
          void vai(conScelta(ricerca, scelta));
        }}
        onTogli={togliFiltri}
        ordine={ordine}
      />

      <section aria-label={t.elenco} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2
            ref={titoloElenco}
            tabIndex={-1}
            className="scroll-mt-24 text-titolo-scheda tabular-nums outline-none"
          >
            <span role="status">
              {dati === undefined && elenco.error
                ? t.elenco
                : dati === undefined || inAttesa
                  ? it.comune.caricamento
                  : pagine > 1
                    ? t.quantePagina(dati.totale, pagina, pagine)
                    : t.quante(dati.totale)}
            </span>
          </h2>
          {desktop ? ordine : null}
        </div>

        {elenco.error ? (
          <div className="flex flex-col items-start gap-3">
            <AvvisoErrore errore={elenco.error} />
            <Pulsante
              variante="secondario"
              disabled={elenco.isFetching}
              onClick={() => {
                void elenco.refetch();
              }}
            >
              {it.comune.riprova}
            </Pulsante>
          </div>
        ) : null}

        {dati === undefined ? (
          elenco.error ? null : (
            <AttesaElenco />
          )
        ) : dati.aziende.length === 0 && !oltre ? (
          vuoto(dati)
        ) : (
          <TabellaElenco
            etichetta={t.elenco}
            voci={dati.aziende}
            chiave={(a) => a.id}
            colonne={colonneClienti(dati.oggi, ordineAttivo(ricerca), ordinaPer)}
            riga={(a) => <RigaCliente azienda={a} oggi={dati.oggi} />}
            inAttesa={inAttesa}
          />
        )}
        <Pagine
          pagina={pagina}
          pagine={pagine}
          inAttesa={inAttesa}
          onVai={(n) => {
            void vai({ ...ricerca, pagina: n });
            titoloElenco.current?.focus();
          }}
        />
      </section>

      <Legenda />
    </ContenitorePagina>
  );
}
