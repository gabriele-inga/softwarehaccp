import { schemaDatiSede, schemaSede, type DatiSede, type Sede } from '@haccp/shared';
import { ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { chiaviQuery, queryContesto, queryLocali, querySedi } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { BarraStrumenti } from '../../componenti/elenco/BarraStrumenti.js';
import { ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { PannelloModulo } from '../../componenti/elenco/PannelloModulo.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import {
  AvvisoOk,
  erroriLocali,
  erroriServer,
  valoriModulo,
  type ErroriCampi,
} from '../accesso/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { CampiSede } from './CampiSede.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/sedi');
/** Oltre queste sedi i locali non si chiedono dall'elenco: una richiesta per sede. */
const SEDI_CON_LOCALI = 20;

/**
 * F-018: sedi con i loro locali e nuova sede (entro il limite del piano). F-270: elenco con barra
 * strumenti, «Nuova sede» nel pannello, le archiviate in fondo.
 */
export function PaginaSedi() {
  const { t } = useTranslation('sedi');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const contesto = useQuery(queryContesto(tenantId));
  const sedi = useQuery(querySedi(tenantId, true));
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const { cerca } = filtri;
  const [nuova, setNuova] = useState(false);
  const [esito, setEsito] = useState<string | null>(null);
  const puoCreare =
    contesto.data?.sedi === '*' &&
    ['scrittura', 'gestione'].includes(contesto.data.permessi.anagrafica.livello);

  const tutte = sedi.data?.sedi ?? [];
  const attive = tutte.filter((s) => !s.archiviata);
  const conLocali = attive.length <= SEDI_CON_LOCALI ? attive : [];
  const localiDi = useQueries({
    queries: conLocali.map((s) => queryLocali(tenantId, s.id)),
    combine: (risultati) =>
      new Map(conLocali.map((s, i) => [s.id, risultati[i]?.data?.locali.map((l) => l.nome)])),
  });
  const voci = [...attive, ...tutte.filter((s) => s.archiviata)].filter((s) =>
    contiene(cerca, [s.nome, s.indirizzo, s.comune, ...(localiDi.get(s.id) ?? [])]),
  );
  const indirizzo = (s: Sede) =>
    [
      s.indirizzo,
      [s.cap, s.comune, s.provincia ? `(${s.provincia})` : null].filter(Boolean).join(' '),
    ]
      .filter(Boolean)
      .join(', ');
  const locali = (s: Sede) => localiDi.get(s.id)?.join(', ') ?? '';
  const scheda = (s: Sede) => ({
    to: '/t/$tenantId/impostazioni/sedi/$sedeId' as const,
    params: { tenantId, sedeId: s.id },
  });

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          <span role="status" className="tabular-nums">
            {sedi.data ? t('conteggio', { count: voci.length }) : null}
          </span>
        }
        azioni={
          puoCreare ? (
            <Pulsante
              onClick={() => {
                setEsito(null);
                setNuova(true);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuova')}
            </Pulsante>
          ) : null
        }
      />
      <BarraStrumenti
        ricerca={{
          etichetta: t('cerca'),
          valore: filtri.cerca,
          onCambia: (cerca) => {
            filtri.cambia({ cerca });
          },
        }}
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('introduzione')}</p>
            <p>{t('notaArchivio')}</p>
          </Aiuto>
        }
      />
      {esito ? <AvvisoOk>{esito}</AvvisoOk> : null}
      {sedi.error ? <AvvisoErrore errore={sedi.error} /> : null}
      {sedi.isPending ? <AttesaElenco /> : null}
      {sedi.data && voci.length === 0 ? (
        <ElencoVuoto
          titolo={tutte.length === 0 ? t('nessuna') : t('nessunaConRicerca')}
          testo={tutte.length === 0 ? t('introduzione') : t('cambiaRicerca')}
        />
      ) : null}
      {voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          voci={voci}
          chiave={(s) => s.id}
          colonne={[
            {
              id: 'sede',
              titolo: t('colonne.sede'),
              cella: (s) => (
                <>
                  <Link {...scheda(s)} className={classeApriInTabella}>
                    {s.nome}
                  </Link>
                  {indirizzo(s) ? (
                    <span className="block text-neutro-600">{indirizzo(s)}</span>
                  ) : null}
                </>
              ),
            },
            {
              id: 'locali',
              titolo: t('locali'),
              cella: (s) => locali(s) || <CellaVuota />,
            },
            {
              id: 'registrazione',
              titolo: t('colonne.registrazione'),
              className: 'w-48 [overflow-wrap:anywhere]',
              cella: (s) => s.numeroRegistrazione ?? <CellaVuota />,
            },
            {
              id: 'telefono',
              titolo: t('colonne.telefono'),
              className: 'w-40 whitespace-nowrap tabular-nums',
              cella: (s) => s.telefono ?? <CellaVuota />,
            },
          ]}
          riga={(s) => <ContenutoRiga nome={s.nome} dati={[indirizzo(s), locali(s)]} />}
          apri={(s, proprieta) => <Link {...scheda(s)} {...proprieta} />}
          onApri={(s) => {
            void navigate(scheda(s));
          }}
          divisore={(s, prima) =>
            s.archiviata && !prima?.archiviata ? (
              <span className="font-medium text-neutro-700">{t('archiviate')}</span>
            ) : null
          }
        />
      ) : null}
      {nuova ? (
        <NuovaSede
          tenantId={tenantId}
          onChiudi={() => {
            setNuova(false);
          }}
          onCreata={(nome) => {
            setNuova(false);
            setEsito(t('creata', { nome }));
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}

function NuovaSede({
  tenantId,
  onChiudi,
  onCreata,
}: {
  tenantId: string;
  onChiudi: () => void;
  onCreata: (nome: string) => void;
}) {
  const { t } = useTranslation('sedi');
  const queryClient = useQueryClient();
  const [campi, setCampi] = useState<ErroriCampi>({});
  const crea = useMutation({
    mutationFn: (dati: DatiSede) =>
      api.post(`/t/${encodeURIComponent(tenantId)}/sedi`, dati, schemaSede),
    onSuccess: async (s) => {
      await queryClient.invalidateQueries({ queryKey: chiaviQuery.sedi(tenantId) });
      onCreata(s.nome);
    },
  });

  function invia(modulo: HTMLFormElement) {
    const valori = valoriModulo(modulo);
    if (schemaDatiSede.safeParse(valori).success) {
      setCampi({});
      crea.mutate(valori as DatiSede);
    } else {
      setCampi(erroriLocali(schemaDatiSede, valori) as ErroriCampi);
    }
  }

  return (
    <PannelloModulo
      titolo={t('nuova')}
      onChiudi={onChiudi}
      onInvia={invia}
      azione={t('crea')}
      azioneInCorso={t('inCorso')}
      inCorso={crea.isPending}
      avviso={crea.error ? <AvvisoErrore errore={crea.error} /> : null}
    >
      <CampiSede errori={{ ...erroriServer(crea.error), ...campi }} />
    </PannelloModulo>
  );
}
