import {
  classiRigaElenco,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Scheda,
} from '@haccp/ui';
import { schemaDatiSede, schemaSede, type DatiSede } from '@haccp/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { chiaviQuery, queryContesto, querySedi } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import {
  erroriLocali,
  erroriServer,
  InviaModulo,
  valoriModulo,
  type ErroriCampi,
} from '../accesso/comune.js';
import { CampiSede } from './CampiSede.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/sedi');

/** F-018: elenco delle sedi e nuova sede (entro il limite del piano). */
export function PaginaSedi() {
  const { t } = useTranslation('sedi');
  const { tenantId } = rotta.useParams();
  const queryClient = useQueryClient();
  const contesto = useQuery(queryContesto(tenantId));
  const sedi = useQuery(querySedi(tenantId, true));
  const [campi, setCampi] = useState<ErroriCampi>({});
  const [chiaveModulo, setChiaveModulo] = useState(0);
  const puoCreare =
    contesto.data?.sedi === '*' &&
    ['scrittura', 'gestione'].includes(contesto.data.permessi.anagrafica.livello);

  const crea = useMutation({
    mutationFn: (dati: DatiSede) =>
      api.post(`/t/${encodeURIComponent(tenantId)}/sedi`, dati, schemaSede),
    onSuccess: async () => {
      setChiaveModulo((k) => k + 1);
      await queryClient.invalidateQueries({ queryKey: chiaviQuery.sedi(tenantId) });
    },
  });

  function invia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const valori = valoriModulo(e.currentTarget);
    if (schemaDatiSede.safeParse(valori).success) {
      setCampi({});
      crea.mutate(valori as DatiSede);
    } else {
      setCampi(erroriLocali(schemaDatiSede, valori) as ErroriCampi);
    }
  }

  const attive = sedi.data?.sedi.filter((s) => !s.archiviata) ?? [];
  const archiviate = sedi.data?.sedi.filter((s) => s.archiviata) ?? [];
  const voce = (s: { id: string; nome: string; comune: string | null }) => (
    <li key={s.id}>
      <Link
        to="/t/$tenantId/impostazioni/sedi/$sedeId"
        params={{ tenantId, sedeId: s.id }}
        className={classiRigaElenco}
      >
        <span>
          {s.nome}
          {s.comune ? <span className="text-neutro-600"> · {s.comune}</span> : null}
        </span>
        <ChevronRight aria-hidden="true" className="size-5 text-neutro-500" />
      </Link>
    </li>
  );

  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={t('introduzione')} />
      {sedi.error ? <AvvisoErrore errore={sedi.error} /> : null}
      {sedi.data && attive.length === 0 ? <p className="text-neutro-600">{t('nessuna')}</p> : null}
      {attive.length > 0 ? (
        <Scheda spaziatura="nessuno" className="overflow-hidden">
          <ElencoRighe>{attive.map(voce)}</ElencoRighe>
        </Scheda>
      ) : null}
      {archiviate.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-titolo-sezione">{t('archiviate')}</h2>
          <Scheda spaziatura="nessuno" className="overflow-hidden">
            <ElencoRighe>{archiviate.map(voce)}</ElencoRighe>
          </Scheda>
        </section>
      ) : null}
      {puoCreare ? (
        <section className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
          <h2 className="text-titolo-sezione">{t('nuova')}</h2>
          {crea.error ? <AvvisoErrore errore={crea.error} /> : null}
          <form key={chiaveModulo} noValidate onSubmit={invia} className="flex flex-col gap-4">
            <CampiSede errori={{ ...erroriServer(crea.error), ...campi }} />
            <InviaModulo inCorso={crea.isPending} testo={t('crea')} testoInCorso={t('inCorso')} />
          </form>
        </section>
      ) : null}
    </ContenitorePagina>
  );
}
