import type { PuntoControllo } from '@haccp/shared';
import {
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Scheda,
  variantiPulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { caricaFile } from '../../api/file.js';
import { queryPlanimetria, useImpostaPlanimetria } from '../../api/infestanti.js';
import { queryContesto, queryLocali, queryModelli, queryPunti } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { ApriFile } from '../../componenti/anteprima/ApriFile.js';
import { sorgenteUrl, urlPresente } from '../../componenti/anteprima/sorgenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { BarraStrumenti } from '../../componenti/elenco/BarraStrumenti.js';
import { ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { riassuntoFrequenza } from '../punti/riassunto.js';
import { StatoPunto } from '../punti/StatoPunto.js';
import { NuovePostazioni } from './NuovePostazioni.js';
import { useRicercaElenco } from '../ricerca-elenco.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/infestanti');
const bottone = variantiPulsante({
  variante: 'secondario',
  className: 'cursor-pointer self-start',
});

function Planimetria({
  tenantId,
  sedeId,
  gestione,
}: {
  tenantId: string;
  sedeId: string;
  gestione: boolean;
}) {
  const { t } = useTranslation('infestanti');
  const id = useId();
  const planimetria = useQuery(queryPlanimetria(tenantId, sedeId));
  const imposta = useImpostaPlanimetria(tenantId, sedeId);
  const [caricamento, setCaricamento] = useState(false);
  const [errore, setErrore] = useState<unknown>(null);

  async function carica(file: File | undefined) {
    if (!file) return;
    setErrore(null);
    setCaricamento(true);
    try {
      // File di configurazione: chi compila la vede tramite l'URL firmato della planimetria.
      const f = await caricaFile(tenantId, file, { funzionalita: 'config_registri', sedeId });
      await imposta.mutateAsync(f.id);
    } catch (e) {
      setErrore(e);
    } finally {
      setCaricamento(false);
    }
  }

  const fileId = planimetria.data?.fileId ?? null;
  return (
    <Scheda role="region" aria-labelledby={id}>
      <h2 id={id} className="text-titolo-sezione">
        {t('planimetria')}
      </h2>
      {planimetria.error ? <AvvisoErrore errore={planimetria.error} /> : null}
      {planimetria.data?.url ? (
        <ApriFile
          sorgente={sorgenteUrl(t('planimetria'), async () =>
            urlPresente((await planimetria.refetch()).data?.url),
          )}
          className="block w-full"
        >
          <img
            src={planimetria.data.url}
            alt={t('planimetriaAlt')}
            className="max-h-96 w-full rounded-md border border-bordo object-contain"
          />
        </ApriFile>
      ) : null}
      {planimetria.isSuccess && !fileId ? (
        <p className="text-neutro-600">{t('nessunaPlanimetria')}</p>
      ) : null}
      {errore ? <AvvisoErrore errore={errore} /> : null}
      {caricamento ? <p role="status">{t('caricamento')}</p> : null}
      {gestione ? (
        <div className="flex flex-wrap gap-2">
          <label htmlFor={`${id}-file`} className={bottone}>
            {fileId ? t('sostituisci') : t('carica')}
          </label>
          <input
            id={`${id}-file`}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            disabled={caricamento}
            onChange={(e) => {
              void carica(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {fileId ? (
            <Pulsante
              variante="fantasma"
              onClick={() => {
                imposta.mutate(null);
              }}
            >
              {t('togli')}
            </Pulsante>
          ) : null}
        </div>
      ) : null}
    </Scheda>
  );
}

/**
 * F-042: postazioni del controllo infestanti della sede e planimetria. F-270: postazioni in elenco
 * con barra strumenti, planimetria accanto, «Nuove postazioni» nel pannello.
 */
export function PaginaInfestanti() {
  const { t } = useTranslation('infestanti');
  const { t: tPunti } = useTranslation('punti');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const { sede, caricate } = useSedeCorrente(tenantId);
  const sedeId = sede?.id ?? '';
  const contesto = useQuery(queryContesto(tenantId));
  const modelli = useQuery(queryModelli(tenantId));
  const punti = useQuery({ ...queryPunti(tenantId, sedeId), enabled: Boolean(sede) });
  const locali = useQuery({ ...queryLocali(tenantId, sedeId), enabled: Boolean(sede) });
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const { cerca } = filtri;
  const [nuove, setNuove] = useState(false);
  const [create, setCreate] = useState(0);
  const gestione = contesto.data?.permessi.config_registri.livello === 'gestione';
  const modelliInfestanti = new Set(
    (modelli.data?.modelli ?? []).filter((m) => m.template === 'infestanti').map((m) => m.id),
  );
  const pronte = punti.isSuccess && modelli.isSuccess;
  const postazioni = (punti.data?.punti ?? []).filter((p) => modelliInfestanti.has(p.modelloId));
  const localeDi = (p: PuntoControllo) =>
    locali.data?.locali.find((l) => l.id === p.localeId)?.nome ?? null;
  const voci = postazioni.filter((p) => contiene(cerca, [p.nome, localeDi(p)]));
  const scheda = (p: PuntoControllo) => ({
    to: '/t/$tenantId/impostazioni/punti-controllo/$sedeId/$puntoId' as const,
    params: { tenantId, sedeId: p.sedeId, puntoId: p.id },
  });

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          sede ? (
            <>
              {sede.nome}
              {pronte ? <span aria-hidden="true"> · </span> : null}
              <span role="status" className="tabular-nums">
                {pronte ? t('conteggio', { count: voci.length }) : null}
              </span>
            </>
          ) : undefined
        }
        azioni={
          gestione && sede ? (
            <Pulsante
              onClick={() => {
                setCreate(0);
                setNuove(true);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuove')}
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
            <p>{t('spiegazione')}</p>
          </Aiuto>
        }
      />
      {create > 0 ? <AvvisoOk>{t('create', { count: create })}</AvvisoOk> : null}
      {caricate && !sede ? <p className="text-neutro-600">{t('nessunaSede')}</p> : null}
      {punti.error ? <AvvisoErrore errore={punti.error} /> : null}
      {sede ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="flex min-w-0 flex-col gap-4">
            {punti.isPending || modelli.isPending ? <AttesaElenco /> : null}
            {pronte && voci.length === 0 ? (
              postazioni.length === 0 ? (
                <ElencoVuoto titolo={t('nessunaPostazione')} testo={t('vuoto')} />
              ) : (
                <ElencoVuoto titolo={t('nessunaConRicerca')} testo={t('cambiaRicerca')} />
              )
            ) : null}
            {voci.length > 0 ? (
              <TabellaElenco
                etichetta={t('postazioni')}
                voci={voci}
                chiave={(p) => p.id}
                colonne={[
                  {
                    id: 'nome',
                    titolo: t('colonne.postazione'),
                    cella: (p) => (
                      <>
                        <Link {...scheda(p)} className={classeApriInTabella}>
                          {p.nome}
                        </Link>
                        {localeDi(p) ? (
                          <span className="block text-neutro-600">{localeDi(p)}</span>
                        ) : null}
                      </>
                    ),
                  },
                  {
                    id: 'frequenza',
                    titolo: tPunti('frequenza'),
                    cella: (p) => riassuntoFrequenza(tPunti, p.frequenza) ?? <CellaVuota />,
                  },
                  {
                    id: 'stato',
                    titolo: tPunti('colonne.stato'),
                    className: 'w-56',
                    cella: (p) => <StatoPunto punto={p} breve />,
                  },
                ]}
                riga={(p) => (
                  <ContenutoRiga
                    nome={p.nome}
                    stato={<StatoPunto punto={p} />}
                    dati={[localeDi(p), riassuntoFrequenza(tPunti, p.frequenza)]}
                  />
                )}
                apri={(p, proprieta) => <Link {...scheda(p)} {...proprieta} />}
                onApri={(p) => {
                  void navigate(scheda(p));
                }}
              />
            ) : null}
          </div>
          <Planimetria tenantId={tenantId} sedeId={sede.id} gestione={gestione} />
        </div>
      ) : null}
      {nuove && sede ? (
        <NuovePostazioni
          tenantId={tenantId}
          sedeId={sede.id}
          onChiudi={() => {
            setNuove(false);
          }}
          onCreate={(quante) => {
            setNuove(false);
            setCreate(quante);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
