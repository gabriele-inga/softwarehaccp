import { azioniAperte, dataLocale, type Verbale } from '@haccp/shared';
import { Badge, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { queryVerbali, useVerbali } from '../../api/verbali.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { dataIt } from '../documenti/comune.js';

const rotta = getRouteApi('/t/$tenantId/verbali');

/**
 * F-436: verbali di visita della sede corrente, dal più recente. «Nuovo verbale» crea una bozza
 * con la data di oggi e apre la scheda da compilare.
 */
export function PaginaVerbali() {
  const { t } = useTranslation('verbali');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const { sede, caricate } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const elenco = useQuery({ ...queryVerbali(tenantId, sede?.id ?? ''), enabled: !!sede });
  const op = useVerbali(tenantId, sede?.id ?? '');
  const scrive = ['scrittura', 'gestione'].includes(contesto.data?.permessi.piano.livello ?? '');
  const verbali = elenco.data?.verbali;
  const statoDi = (v: Verbale) => (
    <Badge tono={v.stato === 'chiuso' ? 'neutro' : 'attenzione'}>{t(`stati.${v.stato}`)}</Badge>
  );
  const scheda = (v: Verbale) => ({
    to: '/t/$tenantId/verbali/$sedeId/$verbaleId' as const,
    params: { tenantId, sedeId: v.sedeId, verbaleId: v.id },
  });
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          sede ? (
            <>
              {sede.nome}
              {verbali ? <span aria-hidden="true"> · </span> : null}
              <span role="status" className="tabular-nums">
                {verbali ? t('conteggio', { count: verbali.length }) : null}
              </span>
            </>
          ) : (
            t('sottotitolo')
          )
        }
        azioni={
          scrive && sede ? (
            <Pulsante
              disabled={op.crea.isPending}
              onClick={() => {
                op.crea.mutate(
                  { dataVisita: dataLocale(new Date()), rilievi: [], azioni: [] },
                  { onSuccess: (v) => void navigate(scheda(v)) },
                );
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovo')}
            </Pulsante>
          ) : null
        }
      />
      <p className="text-sm text-neutro-600">{t('nota')}</p>
      {caricate && !sede ? <p className="text-neutro-600">{t('nessunaSede')}</p> : null}
      {op.crea.error ? <AvvisoErrore errore={op.crea.error} /> : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {sede && elenco.isPending ? <AttesaElenco /> : null}
      {verbali?.length === 0 ? <ElencoVuoto titolo={t('nessuno')} testo={t('vuoto')} /> : null}
      {verbali && verbali.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          voci={verbali}
          chiave={(v) => v.id}
          colonne={[
            {
              id: 'data',
              titolo: t('colonne.data'),
              cella: (v) => (
                <Link {...scheda(v)} className={classeApriInTabella}>
                  {dataIt(v.dataVisita)}
                </Link>
              ),
            },
            {
              id: 'stato',
              titolo: t('colonne.stato'),
              className: 'w-28',
              cella: statoDi,
            },
            {
              id: 'rilievi',
              titolo: t('colonne.rilievi'),
              className: 'w-24 tabular-nums',
              cella: (v) => v.rilievi.length,
            },
            {
              id: 'azioni',
              titolo: t('colonne.azioni'),
              className: 'w-32 tabular-nums',
              cella: (v) => azioniAperte(v.azioni).length,
            },
            {
              id: 'redattoDa',
              titolo: t('colonne.redattoDa'),
              className: 'w-48',
              cella: (v) => v.redattoDa,
            },
          ]}
          riga={(v) => (
            <ContenutoRiga
              nome={dataIt(v.dataVisita)}
              stato={statoDi(v)}
              dati={[
                t('rigaRilievi', { count: v.rilievi.length }),
                t('rigaAzioni', { count: azioniAperte(v.azioni).length }),
                v.redattoDa,
              ]}
            />
          )}
          apri={(v, proprieta) => <Link {...scheda(v)} {...proprieta} />}
          onApri={(v) => {
            void navigate(scheda(v));
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
