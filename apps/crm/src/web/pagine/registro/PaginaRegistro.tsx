import {
  Avviso,
  Badge,
  CampoTesto,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Scheda,
  Selezione,
  type Tono,
} from '@haccp/ui';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import {
  Ban,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  RefreshCw,
  X,
  type LucideIcon,
} from 'lucide-react';
import { createContext, useContext, useId, useState, type ReactNode } from 'react';
import { queryOperatori, queryRegistro } from '../../api/query.js';
import type { RigaRegistro } from '../../api/schemi.js';
import { ErroreConRiprova } from '../../componenti/Errore.js';
import { MostraAltre } from '../../componenti/MostraAltre.js';
import { dataOra } from '../../componenti/ora.js';
import { useTitoloDocumento } from '../../componenti/PaginaLibera.js';
import {
  AttesaElenco,
  ElencoVuoto,
  TabellaElenco,
  type Colonna,
} from '../../componenti/TabellaElenco.js';
import { it } from '../../i18n/it.js';
import { descriviBrowser } from '../impostazioni/browser.js';
import {
  errorePeriodo,
  GRUPPI,
  leggiFiltri,
  leggiGiorno,
  type ErrorePeriodo,
  type FiltriRegistro,
} from './filtri-registro.js';
import { chi, dettagli, motivoScritto, nomeAzione, type NomeOperatore } from './testi-registro.js';
import { Verifica } from './Verifica.js';

const rotta = getRouteApi('/dentro/registro');
const t = it.registro;

const ESITI: Record<string, { testo: string; tono: Tono; Icona: LucideIcon }> = {
  ok: { testo: t.esiti.ok, tono: 'successo', Icona: CircleCheck },
  negato: { testo: t.esiti.negato, tono: 'attenzione', Icona: Ban },
  errore: { testo: t.esiti.errore, tono: 'critico', Icona: CircleAlert },
};
const ESITO_NUOVO = { testo: t.esiti.altro, tono: 'neutro', Icona: CircleHelp } as const;

function Esito({ esito }: { esito: string }) {
  const { testo, tono, Icona } =
    (Object.hasOwn(ESITI, esito) ? ESITI[esito] : undefined) ?? ESITO_NUOVO;
  return (
    <Badge tono={tono} icona={<Icona className="size-3.5" />}>
      {testo}
    </Badge>
  );
}

const Sotto = ({ children }: { children: ReactNode }) => (
  <span className="mt-0.5 block text-xs [overflow-wrap:anywhere] text-neutro-600 tabular-nums">
    {children}
  </span>
);

/** I nomi degli operatori per i dettagli: li legge la pagina, una volta sola per tutte le righe. */
const NomiOperatori = createContext<NomeOperatore>(() => undefined);

function Dettagli({ riga }: { riga: RigaRegistro }) {
  const frasi = dettagli(riga.dettagli, useContext(NomiOperatori), riga.azione);
  const motivo = motivoScritto(riga);
  return (
    <>
      {frasi.length > 0 ? <Sotto>{frasi.join(', ')}</Sotto> : null}
      {motivo === undefined ? null : (
        // Testo libero: isolato, così non si confonde con le parole del CRM né ne gira il verso.
        <Sotto>
          {t.dettagli.motivoScritto} <bdi>{motivo}</bdi>
        </Sotto>
      )}
    </>
  );
}

const Cosa = ({ riga }: { riga: RigaRegistro }) => (
  <>
    {nomeAzione(riga.azione, riga.dettagli)}
    <Dettagli riga={riga} />
  </>
);

const Azienda = ({ riga }: { riga: RigaRegistro }) =>
  riga.azienda === null ? null : riga.azienda.nome === null ? (
    t.aziendaTolta
  ) : (
    <Link
      to="/aziende/$id"
      params={{ id: riga.azienda.id }}
      className="inline-flex min-h-tocco items-center rounded-sm [overflow-wrap:anywhere] text-accento-scuro underline underline-offset-2 md:min-h-6"
    >
      {riga.azienda.nome}
    </Link>
  );

/** Browser e indirizzo: solo testo. I comandi e il servizio non ne hanno. */
function dove(riga: RigaRegistro): string {
  return [riga.browser === null ? null : descriviBrowser(riga.browser), riga.indirizzo]
    .filter((x) => x !== null)
    .join(' · ');
}

const COLONNE: Colonna<RigaRegistro>[] = [
  {
    id: 'quando',
    titolo: t.colonne.quando,
    className: 'whitespace-nowrap tabular-nums',
    cella: (r) => dataOra(r.il),
  },
  { id: 'chi', titolo: t.colonne.chi, className: 'w-[15%]', cella: chi },
  { id: 'cosa', titolo: t.colonne.cosa, className: 'w-[30%]', cella: (r) => <Cosa riga={r} /> },
  { id: 'esito', titolo: t.colonne.esito, cella: (r) => <Esito esito={r.esito} /> },
  {
    id: 'azienda',
    titolo: t.colonne.azienda,
    className: 'w-[17%]',
    cella: (r) => <Azienda riga={r} />,
  },
  {
    id: 'dove',
    titolo: t.colonne.dove,
    className: 'w-[17%] text-neutro-600 [overflow-wrap:anywhere]',
    cella: dove,
  },
];

function RigaStretta({ riga }: { riga: RigaRegistro }) {
  const luogo = dove(riga);
  return (
    <div className="flex flex-col gap-1 text-sm">
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0 font-semibold">{nomeAzione(riga.azione, riga.dettagli)}</span>
        <span className="flex shrink-0">
          <Esito esito={riga.esito} />
        </span>
      </div>
      <span className="[overflow-wrap:anywhere] tabular-nums">
        {chi(riga)}, {dataOra(riga.il)}
      </span>
      <Azienda riga={riga} />
      <Dettagli riga={riga} />
      {luogo ? <Sotto>{luogo}</Sotto> : null}
    </div>
  );
}

const Campo = ({ nome, children }: { nome: string; children: ReactNode }) => (
  <label className="flex min-w-0 flex-col gap-1 text-sm">
    <span className="font-medium">{nome}</span>
    {children}
  </label>
);

/** Le date si applicano insieme, con il pulsante: ogni consultazione resta nel registro. */
function SceltaDate({
  filtri,
  onCambia,
}: {
  filtri: FiltriRegistro;
  onCambia: (dal: string | undefined, al: string | undefined) => void;
}) {
  const [dal, setDal] = useState(filtri.dal ?? '');
  const [al, setAl] = useState(filtri.al ?? '');
  const [errore, setErrore] = useState<ErrorePeriodo | null>(null);
  const idErrore = useId();
  const campo = (nome: string, valore: string, cambia: (v: string) => void) => (
    <Campo nome={nome}>
      <CampoTesto
        type="date"
        value={valore}
        errore={errore !== null}
        aria-describedby={errore === null ? undefined : idErrore}
        onChange={(e) => {
          cambia(e.target.value);
        }}
      />
    </Campo>
  );
  return (
    <form
      noValidate
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const scelti = [leggiGiorno(dal), leggiGiorno(al)] as const;
        const sbagliato = errorePeriodo(...scelti);
        setErrore(sbagliato);
        if (sbagliato === null) onCambia(...scelti);
      }}
    >
      <div className="grid grid-cols-2 items-end gap-3 md:flex">
        {campo(t.dal, dal, setDal)}
        {campo(t.al, al, setAl)}
        <Pulsante type="submit" variante="secondario" className="max-md:col-span-2">
          {t.applica}
        </Pulsante>
      </div>
      {errore === null ? null : (
        <p id={idErrore} role="alert" className="text-sm font-medium text-tono-critico">
          {t.erroriPeriodo[errore]}
        </p>
      )}
    </form>
  );
}

function Filtri({
  filtri,
  nomeAzienda,
  onCambia,
}: {
  filtri: FiltriRegistro;
  nomeAzienda: string | undefined;
  onCambia: (filtri: FiltriRegistro) => void;
}) {
  const operatori = useQuery(queryOperatori).data?.operatori ?? [];
  const { gruppo, chi: scelto, dal, al, azienda, automatiche } = filtri;
  // `leggiFiltri` toglie ciò che è vuoto o non ammesso.
  const con = (scelta: Record<string, string | undefined>) => {
    onCambia(leggiFiltri({ ...filtri, ...scelta }));
  };
  const attivi = Object.keys(filtri).length > 0;
  return (
    <Scheda role="search" aria-label={t.filtri} className="gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
        <Campo nome={t.tipo}>
          <Selezione
            value={gruppo ?? ''}
            onChange={(e) => {
              con({ gruppo: e.target.value });
            }}
          >
            <option value="">{t.tuttiITipi}</option>
            {GRUPPI.map((g) => (
              <option key={g} value={g}>
                {t.gruppi[g]}
              </option>
            ))}
          </Selezione>
        </Campo>
        <Campo nome={t.chi}>
          <Selezione
            value={scelto ?? ''}
            onChange={(e) => {
              con({ chi: e.target.value });
            }}
          >
            <option value="">{t.tutti}</option>
            {scelto !== undefined && !operatori.some((o) => o.id === scelto) ? (
              <option value={scelto}>{t.operatoreScelto}</option>
            ) : null}
            {operatori.map((o) => (
              <option key={o.id} value={o.id}>
                {o.attivo ? o.nome : t.nonAttivo(o.nome)}
              </option>
            ))}
          </Selezione>
        </Campo>
        <Campo nome={t.automatiche.nome}>
          <Selezione
            value={automatiche ?? 'mostra'}
            onChange={(e) => {
              con({ automatiche: e.target.value });
            }}
          >
            <option value="mostra">{t.automatiche.mostra}</option>
            <option value="nascondi">{t.automatiche.nascondi}</option>
          </Selezione>
        </Campo>
        <SceltaDate
          // Tolti i filtri o cambiato indirizzo, i campi ripartono da lì.
          key={`${dal ?? ''} ${al ?? ''}`}
          filtri={filtri}
          onCambia={(d, a) => {
            con({ dal: d, al: a });
          }}
        />
      </div>
      {attivi ? (
        <div className="flex flex-wrap items-center gap-2">
          {azienda ? (
            <Pulsante
              variante="secondario"
              dimensione="compatto"
              onClick={() => {
                con({ azienda: undefined });
              }}
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {t.soloAzienda(nomeAzienda ?? t.aziendaScelta)}
              </span>
              <X aria-hidden="true" className="size-4 shrink-0" />
              <span className="sr-only">{t.togliAzienda}</span>
            </Pulsante>
          ) : null}
          <Pulsante
            variante="fantasma"
            dimensione="compatto"
            onClick={() => {
              onCambia({});
            }}
          >
            {t.togliFiltri}
          </Pulsante>
        </div>
      ) : null}
    </Scheda>
  );
}

/** Il registro del CRM (F-349): chi ha fatto che cosa e quando. Sola lettura. */
export function PaginaRegistro() {
  useTitoloDocumento(t.titoloDocumento);
  // Riletti qui: il router unisce i parametri validati a quelli grezzi dell'indirizzo.
  const filtri = leggiFiltri(rotta.useSearch());
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const vai = (nuovi: FiltriRegistro) => {
    void navigate({ to: '/registro', search: nuovi, resetScroll: false });
  };
  const query = queryRegistro(filtri);
  const operatori = useQuery(queryOperatori).data?.operatori;
  const registro = useInfiniteQuery(query);
  const pezzi = registro.data?.pages;
  const righe = pezzi?.flatMap((p) => p.righe) ?? [];
  const inAttesa = registro.isPlaceholderData;
  const nomeAzienda = inAttesa ? undefined : (pezzi?.[0]?.azienda?.nome ?? undefined);

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t.titolo}
        sottotitolo={t.sottotitolo}
        azioni={
          <Pulsante
            variante="secondario"
            disabled={registro.isFetching}
            onClick={() => {
              // Da capo, dalle righe più recenti: una richiesta sola, non una per ogni pezzo.
              void queryClient.resetQueries({ queryKey: query.queryKey, exact: true });
            }}
          >
            <RefreshCw aria-hidden="true" className="size-5 md:size-4" />
            {t.aggiorna}
          </Pulsante>
        }
      />
      <Filtri filtri={filtri} nomeAzienda={nomeAzienda} onCambia={vai} />
      {filtri.automatiche === 'nascondi' ? (
        <div className="flex flex-wrap items-center gap-2">
          <Avviso tono="info" className="flex-1">
            <p>{t.automatiche.nascosti}</p>
          </Avviso>
          <Pulsante
            variante="secondario"
            onClick={() => {
              vai(leggiFiltri({ ...filtri, automatiche: undefined }));
            }}
          >
            {t.automatiche.mostrali}
          </Pulsante>
        </div>
      ) : null}
      <section aria-label={t.elenco} className="flex flex-col gap-3">
        <div role="status">
          <h2 className="text-titolo-scheda tabular-nums">
            {pezzi === undefined && registro.error
              ? t.elenco
              : pezzi === undefined || inAttesa
                ? it.comune.caricamento
                : t.quante(righe.length, registro.hasNextPage)}
          </h2>
        </div>
        {pezzi === undefined ? (
          registro.error ? null : (
            <AttesaElenco />
          )
        ) : righe.length === 0 ? (
          <ElencoVuoto
            titolo={t.vuoto.titolo}
            testo={Object.keys(filtri).length > 0 ? t.vuoto.conFiltri : t.vuoto.senzaFiltri}
          />
        ) : (
          <>
            <NomiOperatori value={(id) => operatori?.find((o) => o.id === id)?.nome}>
              <TabellaElenco
                etichetta={t.elenco}
                voci={righe}
                chiave={(r) => String(r.progressivo)}
                colonne={COLONNE}
                riga={(r) => <RigaStretta riga={r} />}
                inAttesa={inAttesa}
              />
            </NomiOperatori>
            <MostraAltre
              testo={t.piuVecchie}
              altre={registro.hasNextPage}
              inCorso={registro.isFetching}
              onMostra={() => registro.fetchNextPage()}
            />
          </>
        )}
        {registro.error ? (
          <ErroreConRiprova
            errore={registro.error}
            inCorso={registro.isFetching}
            onRiprova={() => {
              void (registro.isFetchNextPageError ? registro.fetchNextPage() : registro.refetch());
            }}
          />
        ) : null}
      </section>
      <Verifica />
    </ContenitorePagina>
  );
}
