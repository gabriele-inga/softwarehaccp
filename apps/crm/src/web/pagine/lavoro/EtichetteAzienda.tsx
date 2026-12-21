import { Pulsante } from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Tags } from 'lucide-react';
import { useState } from 'react';
import { chiamateLavoro } from '../../api/lavoro.js';
import { cambiaScheda } from '../../api/memoria-lavoro.js';
import { queryEtichette } from '../../api/query.js';
import type { Etichetta } from '../../api/schemi.js';
import { ErroreConRiprova } from '../../componenti/Errore.js';
import { EtichettaAzienda } from '../../componenti/EtichettaAzienda.js';
import { Casella, PannelloModulo } from '../../componenti/Modulo.js';
import { it } from '../../i18n/it.js';
import { lavoro } from '../../i18n/lavoro.js';

const t = lavoro.etichette;
const MASSIMO_PER_AZIENDA = 20;

function Scelta({
  aziendaId,
  messe,
  onChiudi,
}: {
  aziendaId: string;
  messe: readonly Etichetta[];
  onChiudi: () => void;
}) {
  const client = useQueryClient();
  const tutte = useQuery(queryEtichette);
  const [prima] = useState(() => messe.map((e) => e.id));
  const [scelte, setScelte] = useState(prima);
  const [troppe, setTroppe] = useState(false);
  // Solo le differenze: un'etichetta messa intanto dall'altro titolare resta.
  const aggiungi = scelte.filter((id) => !prima.includes(id));
  const togli = prima.filter((id) => !scelte.includes(id));
  const sporco = aggiungi.length + togli.length > 0;
  const salva = useMutation({
    mutationFn: () => chiamateLavoro.etichetteAzienda(aziendaId, { aggiungi, togli }),
    onSuccess: ({ etichette }) => {
      cambiaScheda(client, aziendaId, () => ({ etichette }));
      onChiudi();
    },
  });
  const elenco = tutte.data?.etichette;
  return (
    <PannelloModulo
      titolo={t.scegli}
      nonSalvato={sporco}
      inCorso={salva.isPending}
      errore={salva.error}
      onChiudi={onChiudi}
      onInvia={() => {
        const oltre = aggiungi.length > 0 && scelte.length > MASSIMO_PER_AZIENDA;
        setTroppe(oltre);
        if (oltre) return;
        if (sporco) salva.mutate();
        else onChiudi();
      }}
    >
      {tutte.error ? (
        <ErroreConRiprova
          errore={tutte.error}
          inCorso={tutte.isFetching}
          onRiprova={() => {
            void tutte.refetch();
          }}
        />
      ) : null}
      {tutte.isPending ? <p className="text-sm">{it.comune.caricamento}</p> : null}
      {elenco?.length === 0 ? <p className="text-sm text-neutro-600">{t.nessuna}</p> : null}
      {elenco && elenco.length > 0 ? (
        <fieldset className="flex flex-col">
          <legend className="sr-only">{t.titolo}</legend>
          {elenco.map((e) => (
            <Casella
              key={e.id}
              etichetta={<EtichettaAzienda etichetta={e} />}
              checked={scelte.includes(e.id)}
              onChange={(ev) => {
                const { checked } = ev.target;
                setTroppe(false);
                setScelte((s) => (checked ? [...s, e.id] : s.filter((x) => x !== e.id)));
              }}
            />
          ))}
        </fieldset>
      ) : null}
      {troppe ? (
        <p role="alert" className="text-sm font-medium text-tono-critico">
          {t.troppe}
        </p>
      ) : null}
      <Link
        to="/impostazioni"
        search={{ parte: 'etichette' }}
        className="inline-flex min-h-tocco items-center self-start rounded-sm text-sm font-semibold text-accento-scuro hover:underline md:min-h-8"
      >
        {t.gestisci}
      </Link>
    </PannelloModulo>
  );
}

/** Le etichette di un'azienda e «Scegli le etichette». */
export function EtichetteDellAzienda({
  aziendaId,
  etichette,
}: {
  aziendaId: string;
  etichette: readonly Etichetta[];
}) {
  const [aperto, setAperto] = useState(false);
  return (
    <>
      {etichette.length === 0 ? (
        <p className="text-sm text-neutro-600">{t.nessunaScelta}</p>
      ) : (
        <ul aria-label={t.titolo} className="flex flex-wrap gap-1">
          {etichette.map((e) => (
            <li key={e.id} className="flex max-w-full">
              <EtichettaAzienda etichetta={e} />
            </li>
          ))}
        </ul>
      )}
      <Pulsante
        variante="secondario"
        className="self-start"
        onClick={() => {
          setAperto(true);
        }}
      >
        <Tags aria-hidden="true" className="size-5 md:size-4" />
        {t.scegli}
      </Pulsante>
      {aperto ? (
        <Scelta
          aziendaId={aziendaId}
          messe={etichette}
          onChiudi={() => {
            setAperto(false);
          }}
        />
      ) : null}
    </>
  );
}
