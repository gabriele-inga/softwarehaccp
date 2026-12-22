import {
  Avviso,
  classi,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Scheda,
  Scheletro,
} from '@haccp/ui';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ChevronLeft, RefreshCw, ScrollText } from 'lucide-react';
import { useRef, useState } from 'react';
import { eErroreApi } from '../../api/errori.js';
import { chiaviQuery, queryScheda, querySessione, queryUltimoElenco } from '../../api/query.js';
import type { SchedaAzienda } from '../../api/schemi.js';
import { ciSonoNumeriNuovi } from '../../componenti/calcolo.js';
import { ErroreConRiprova } from '../../componenti/Errore.js';
import { useTitoloDocumento } from '../../componenti/PaginaLibera.js';
import { StatoAzienda } from '../../componenti/StatoAzienda.js';
import { useSchermoTabella } from '../../componenti/useSchermo.js';
import { it } from '../../i18n/it.js';
import { leggiId } from '../../identificativo.js';
import { StatoEPiano } from '../cambi/StatoEPiano.js';
import { fineProva } from '../clienti/testi-riga.js';
import { Note } from '../lavoro/Note.js';
import { PromemoriaAzienda } from '../lavoro/Promemoria.js';
import { RapportoEContatti } from '../lavoro/RapportoEContatti.js';
import { Attivita } from './Attivita.js';
import { DatiAzienda, PassiAvvio } from './DatiAzienda.js';
import { PrimaDiChiamare } from './PrimaDiChiamare.js';
import { Utilizzo } from './Utilizzo.js';

const rotta = getRouteApi('/dentro/aziende/$id');
const t = it.scheda;

/** Torna all'elenco com'era: vista, filtri, ordine, pagina e testo cercato sono in memoria. */
function TornaAiClienti() {
  const elenco = useQuery(queryUltimoElenco).data ?? {};
  return (
    <Link
      to="/"
      search={elenco}
      className="inline-flex min-h-tocco items-center gap-1 self-start rounded-md pr-2 text-sm font-semibold text-accento-scuro hover:underline md:min-h-8"
    >
      <ChevronLeft aria-hidden="true" className="size-4" />
      {t.tornaAiClienti}
    </Link>
  );
}

function NonTrovata() {
  return (
    <ContenitorePagina larghezza="piena">
      <TornaAiClienti />
      <IntestazionePagina titolo={t.nonTrovata.titolo} />
      <Scheda>
        <p className="text-sm text-neutro-600">{t.nonTrovata.testo}</p>
      </Scheda>
    </ContenitorePagina>
  );
}

function Testata({ scheda }: { scheda: SchedaAzienda }) {
  const { azienda: a, commerciale, oggi } = scheda;
  const prova = fineProva({ stato: a.stato, fineProva: commerciale.fineProva }, oggi);
  const comuni = [
    ...new Set(a.sedi.filter((s) => !s.archiviata && s.comune !== null).map((s) => s.comune)),
  ];
  return (
    <IntestazionePagina
      titolo={<span className="[overflow-wrap:anywhere]">{a.ragioneSociale}</span>}
      sottotitolo={comuni.join(', ') || undefined}
      accessori={
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <StatoAzienda stato={a.stato} />
          <span className="font-semibold">{it.clienti.conPiano(it.azienda.piani[a.piano])}</span>
          {prova ? (
            <span
              className={classi(
                'tabular-nums',
                prova.urgente ? 'font-semibold' : 'text-neutro-600',
              )}
            >
              {prova.testo}
            </span>
          ) : null}
        </span>
      }
    />
  );
}

/** Che cosa c'è da sapere sui numeri: ce ne sono di nuovi, oppure sono vecchi. */
function AvvisoNumeri({
  scheda,
  ricalcoloDa,
}: {
  scheda: SchedaAzienda;
  /** L'ultimo calcolo che c'era quando si è premuto «Ricalcola»; `undefined` se non si è premuto. */
  ricalcoloDa: string | null | undefined;
}) {
  const queryClient = useQueryClient();
  const ultimo = useQuery(querySessione).data?.riepilogoCalcolatoIl ?? null;
  // Dopo «Ricalcola» basta che il calcolo sia un altro, anche se è di pochi minuti dopo.
  const nuovi =
    ciSonoNumeriNuovi(ultimo, scheda.calcolatoIl) ||
    (ricalcoloDa !== undefined && ultimo !== null && ultimo !== ricalcoloDa);
  if (nuovi) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Avviso tono="info" role="status" className="flex-1">
          <p>{t.piuNuovi}</p>
        </Avviso>
        <Pulsante
          variante="secondario"
          onClick={() => {
            // Anche l'elenco ha i numeri di prima: si rilegge quando ci si torna.
            for (const queryKey of [
              chiaviQuery.scheda(scheda.azienda.id),
              chiaviQuery.utilizzo(scheda.azienda.id),
              chiaviQuery.aziende,
            ]) {
              void queryClient.invalidateQueries({ queryKey });
            }
          }}
        >
          <RefreshCw aria-hidden="true" className="size-5 md:size-4" />
          {t.aggiorna}
        </Pulsante>
      </div>
    );
  }
  return scheda.riepilogoVecchio ? (
    <Avviso tono="attenzione" role="status">
      <p>{t.vecchio}</p>
    </Avviso>
  ) : null;
}

function Contenuto({ id }: { id: string }) {
  const scheda = useQuery(queryScheda(id));
  const sessione = useQuery(querySessione);
  /** Il ricalcolo chiesto da qui: vale finché non si rileggono i numeri. */
  const [ricalcolo, setRicalcolo] = useState<{ da: string | null; per: string | null }>();
  const rapporto = useRef<HTMLElement>(null);
  const dueColonne = useSchermoTabella();
  const dati = scheda.data;
  const avvio = dati?.riepilogo ? <PassiAvvio passi={dati.riepilogo.passi} /> : null;
  // Un id che la pagina accetta e il servizio no (400) è comunque un indirizzo sbagliato.
  if (eErroreApi(scheda.error) && [400, 404].includes(scheda.error.stato)) return <NonTrovata />;
  return (
    <ContenitorePagina larghezza="piena">
      <TornaAiClienti />
      {scheda.error ? (
        <ErroreConRiprova
          errore={scheda.error}
          inCorso={scheda.isFetching}
          onRiprova={() => {
            void scheda.refetch();
          }}
        />
      ) : null}
      {dati === undefined ? (
        scheda.error ? null : (
          <Scheda aria-busy="true" className="gap-4">
            <span role="status" className="sr-only">
              {it.comune.caricamento}
            </span>
            <Scheletro className="h-7 w-2/3" />
            <Scheletro className="h-4 w-1/3" />
            <Scheletro className="h-40 w-full" />
          </Scheda>
        )
      ) : (
        <>
          <Testata scheda={dati} />
          {dati.azienda.stato === 'disdetto' ? (
            <Avviso tono="info">
              <p>{t.disdetta}</p>
            </Avviso>
          ) : null}
          <AvvisoNumeri
            scheda={dati}
            ricalcoloDa={ricalcolo?.per === dati.calcolatoIl ? ricalcolo.da : undefined}
          />
          <PrimaDiChiamare
            // Numeri nuovi: si può chiedere un altro calcolo.
            key={dati.calcolatoIl}
            scheda={dati}
            onModifica={() => {
              rapporto.current?.focus();
            }}
            onRicalcoloChiesto={() => {
              setRicalcolo({
                da: sessione.data?.riepilogoCalcolatoIl ?? null,
                per: dati.calcolatoIl,
              });
            }}
          />
          {/* Qui dentro si scrive: mai sotto una `key` che cambia o in un pezzo che dipende dallo
              schermo, o il testo a metà andrebbe perso. */}
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="min-w-0 xl:order-last">
              <PromemoriaAzienda aziendaId={id} oggi={dati.oggi} />
            </div>
            <div className="min-w-0">
              <Note aziendaId={id} />
            </div>
          </div>
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="flex min-w-0 flex-col gap-4">
              <Utilizzo id={id} />
              {dueColonne ? null : avvio}
              <Attivita id={id} />
            </div>
            <div className="flex min-w-0 flex-col gap-4">
              {dueColonne ? avvio : null}
              <RapportoEContatti ref={rapporto} scheda={dati} />
              <StatoEPiano scheda={dati} lettaIl={scheda.dataUpdatedAt} />
              <DatiAzienda scheda={dati} />
            </div>
          </div>
          <Link
            to="/registro"
            search={{ azienda: id }}
            className="inline-flex min-h-tocco items-center gap-2 self-start rounded-md pr-2 text-sm font-semibold text-accento-scuro hover:underline md:min-h-8"
          >
            <ScrollText aria-hidden="true" className="size-4" />
            {t.chiHaGuardato}
          </Link>
        </>
      )}
    </ContenitorePagina>
  );
}

/**
 * La scheda di un'azienda (F-349), pensata per i secondi prima di una telefonata: in alto come sta
 * e chi chiamare, poi promemoria e note (F-351), sotto il resto.
 */
export function PaginaScheda() {
  // Senza il nome dell'azienda: resterebbe nella cronologia del browser.
  useTitoloDocumento(t.titoloDocumento);
  const id = leggiId(rotta.useParams().id);
  // Un indirizzo scritto male non diventa mai una richiesta. `key`: niente resta dell'azienda prima.
  return id === undefined ? <NonTrovata /> : <Contenuto key={id} id={id} />;
}
