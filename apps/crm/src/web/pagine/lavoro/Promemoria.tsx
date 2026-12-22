import { classi, ElencoRighe, IntestazioneScheda, Pulsante, Scheda, Scheletro } from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { CalendarClock, Check, CircleAlert, Plus, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import {
  chiamateLavoro,
  queryPromemoria,
  type Promemoria as VocePromemoria,
} from '../../api/lavoro.js';
import { rileggiPromemoria } from '../../api/memoria-lavoro.js';
import { ErroreConRiprova } from '../../componenti/Errore.js';
import { ErroreLavoro } from '../../componenti/ErroreLavoro.js';
import { dataOra } from '../../componenti/ora.js';
import { it } from '../../i18n/it.js';
import { lavoro } from '../../i18n/lavoro.js';
import { gruppoDi, quandoScade } from './filtri-promemoria.js';
import { ModificaPromemoria, NuovoPromemoria } from './ModuloPromemoria.js';
import { SegnaFatto } from './SegnaFatto.js';

const t = lavoro.promemoria;

function Azienda({ azienda }: { azienda: VocePromemoria['azienda'] }) {
  return azienda.nome === null ? (
    <span className="text-neutro-600">{lavoro.comune.aziendaTolta}</span>
  ) : (
    <Link
      to="/aziende/$id"
      params={{ id: azienda.id }}
      className="inline-flex min-h-tocco items-center self-start rounded-sm font-medium text-accento-scuro underline [overflow-wrap:anywhere] md:min-h-0"
    >
      {azienda.nome}
    </Link>
  );
}

/** Com'era il promemoria quando si è premuto il pulsante, e che cosa si vuole farne. */
export interface PromemoriaAperto {
  azione: 'fatto' | 'modifica';
  promemoria: VocePromemoria;
  oggi: string;
}

/** Sta fuori dalle righe: se la riga sparisce dall'elenco, il modulo e il testo scritto restano. */
export function ModuloDelPromemoria({
  aperto: { azione, promemoria, oggi },
  elenco,
  onChiudi,
}: {
  aperto: PromemoriaAperto;
  /** Le righe com'è adesso: si aggiornano anche con il modulo aperto. */
  elenco: readonly VocePromemoria[] | undefined;
  onChiudi: () => void;
}) {
  return azione === 'fatto' ? (
    <SegnaFatto promemoria={promemoria} oggi={oggi} onChiudi={onChiudi} />
  ) : (
    <ModificaPromemoria
      promemoria={promemoria}
      adesso={elenco?.find((p) => p.id === promemoria.id)}
      onChiudi={onChiudi}
    />
  );
}

/** Una riga: che cosa, quando, di chi. `conAzienda` solo fuori dalla scheda dell'azienda. */
export function RigaPromemoria({
  promemoria: p,
  oggi,
  conAzienda = false,
  onApri,
}: {
  promemoria: VocePromemoria;
  oggi: string;
  conAzienda?: boolean;
  onApri: (aperto: PromemoriaAperto) => void;
}) {
  const client = useQueryClient();
  const riapri = useMutation({
    mutationFn: () => chiamateLavoro.riapri(p.id),
    onSuccess: () => {
      rileggiPromemoria(client);
    },
  });
  const fatto = p.completatoIl !== null;
  const scaduto = !fatto && gruppoDi(p.scadenza, oggi) === 'scaduti';
  const Icona = fatto ? Check : scaduto ? CircleAlert : CalendarClock;
  return (
    <li
      className={classi(
        'flex flex-col gap-2 py-3',
        // Nella scheda la colonna è stretta: di fianco, i pulsanti schiaccerebbero il titolo.
        conAzienda ? 'md:flex-row md:items-start md:justify-between md:gap-4' : '',
      )}
    >
      <div className="flex min-w-0 flex-col gap-1 text-sm">
        <p className="text-base font-semibold [overflow-wrap:anywhere] md:text-sm">
          <bdi>{p.titolo}</bdi>
        </p>
        {conAzienda ? <Azienda azienda={p.azienda} /> : null}
        <p
          className={
            scaduto
              ? 'flex items-center gap-1.5 font-semibold text-tono-critico tabular-nums'
              : 'flex items-center gap-1.5 text-neutro-600 tabular-nums'
          }
        >
          <Icona aria-hidden="true" className="size-4 shrink-0" />
          {p.completatoIl === null
            ? quandoScade(p.scadenza, oggi)
            : t.fattoDa(p.completatoDa?.nome ?? null, dataOra(p.completatoIl))}
        </p>
        {fatto ? null : (
          <p className="text-neutro-600">
            {p.assegnatario.attivo
              ? p.assegnatario.nome
              : lavoro.comune.nonAttivo(p.assegnatario.nome)}
          </p>
        )}
        {riapri.error ? <ErroreLavoro errore={riapri.error} /> : null}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {fatto ? (
          <Pulsante
            variante="secondario"
            aria-label={t.di(t.riapri, p.titolo)}
            disabled={riapri.isPending}
            onClick={() => {
              riapri.mutate();
            }}
          >
            <RotateCcw aria-hidden="true" className="size-5 md:size-4" />
            {t.riapri}
          </Pulsante>
        ) : (
          <>
            <Pulsante
              variante="secondario"
              className="max-md:flex-1"
              aria-label={t.di(t.segnaFatto, p.titolo)}
              onClick={() => {
                onApri({ azione: 'fatto', promemoria: p, oggi });
              }}
            >
              <Check aria-hidden="true" className="size-5 md:size-4" />
              {t.segnaFatto}
            </Pulsante>
            <Pulsante
              variante="fantasma"
              aria-label={t.di(lavoro.comune.modifica, p.titolo)}
              onClick={() => {
                onApri({ azione: 'modifica', promemoria: p, oggi });
              }}
            >
              {lavoro.comune.modifica}
            </Pulsante>
          </>
        )}
      </div>
    </li>
  );
}

export function AttesaPromemoria() {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <span className="sr-only">{it.comune.caricamento}</span>
      <Scheletro className="h-4 w-2/3" />
      <Scheletro className="h-4 w-1/2" />
    </div>
  );
}

/** Nella scheda: i promemoria aperti di questa azienda. */
export function PromemoriaAzienda({ aziendaId, oggi }: { aziendaId: string; oggi: string }) {
  const promemoria = useQuery(queryPromemoria({ aziendaId }));
  const [nuovo, setNuovo] = useState(false);
  const [aperto, setAperto] = useState<PromemoriaAperto | null>(null);
  const dati = promemoria.data;
  return (
    <Scheda className="gap-4">
      <IntestazioneScheda
        titolo={t.titolo}
        azioni={
          <Pulsante
            variante="secondario"
            onClick={() => {
              setNuovo(true);
            }}
          >
            <Plus aria-hidden="true" className="size-5 md:size-4" />
            {t.nuovo}
          </Pulsante>
        }
      />
      {promemoria.error ? (
        <ErroreConRiprova
          errore={promemoria.error}
          inCorso={promemoria.isFetching}
          onRiprova={() => {
            void promemoria.refetch();
          }}
        />
      ) : null}
      {dati === undefined ? (
        promemoria.error ? null : (
          <AttesaPromemoria />
        )
      ) : dati.promemoria.length === 0 ? (
        <p className="text-sm text-neutro-600">{t.vuotoAzienda}</p>
      ) : (
        <ElencoRighe aria-label={t.titolo} className="border-t border-bordo">
          {dati.promemoria.map((p) => (
            <RigaPromemoria key={p.id} promemoria={p} oggi={dati.oggi} onApri={setAperto} />
          ))}
        </ElencoRighe>
      )}
      {aperto ? (
        <ModuloDelPromemoria
          aperto={aperto}
          elenco={dati?.promemoria}
          onChiudi={() => {
            setAperto(null);
          }}
        />
      ) : null}
      {nuovo ? (
        <NuovoPromemoria
          aziendaId={aziendaId}
          oggi={dati?.oggi ?? oggi}
          onChiudi={() => {
            setNuovo(false);
          }}
        />
      ) : null}
    </Scheda>
  );
}
