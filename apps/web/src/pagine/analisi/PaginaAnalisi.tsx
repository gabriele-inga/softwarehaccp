import { STATI_VOCE_ANALISI, type VoceAnalisi } from '@haccp/shared';
import { Badge, ContenitorePagina, IntestazionePagina, Pulsante, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryVociAnalisi, useNuovaVoceAnalisi } from '../../api/analisi.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { IllustrazioneControlli } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { dataIt } from '../documenti/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { useRicercaElenco } from '../ricerca-elenco.js';
import { BadgeStatoVoce } from './comune.js';
import { ModuloVoceAnalisi } from './ModuloVoceAnalisi.js';

const rotta = getRouteApi('/t/$tenantId/analisi');

function NuovaVoce({
  tenantId,
  sedeId,
  onChiudi,
  onSalvata,
}: {
  tenantId: string;
  sedeId: string;
  onChiudi: () => void;
  onSalvata: () => void;
}) {
  const { t } = useTranslation('analisi');
  const crea = useNuovaVoceAnalisi(tenantId, sedeId);
  return (
    <ModuloVoceAnalisi
      tenantId={tenantId}
      sedeId={sedeId}
      inCorso={crea.isPending}
      errore={crea.error}
      testo={t('aggiungi')}
      etichetta={t('nuova')}
      onChiudi={onChiudi}
      onSalva={(dati) => {
        crea.mutate(dati, { onSuccess: onSalvata });
      }}
    />
  );
}

/**
 * F-222: piano di campionamento della sede corrente, con lo stato di ogni voce. F-270: tabella
 * con la prossima scadenza, ricerca e stato nella barra, voce nuova nel pannello laterale.
 */
export function PaginaAnalisi() {
  const { t } = useTranslation('analisi');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const stato = STATI_VOCE_ANALISI.find((s) => s === filtri.stato) ?? '';
  const { sede, caricate } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const elenco = useQuery({
    ...queryVociAnalisi(tenantId, sede?.id ?? ''),
    enabled: sede !== undefined,
  });
  const configura = ['scrittura', 'gestione'].includes(contesto.data?.permessi.piano.livello ?? '');
  const [nuova, setNuova] = useState(false);
  const [salvata, setSalvata] = useState(false);

  const tutte = elenco.data?.voci;
  const voci = tutte?.filter(
    (v) =>
      (!stato || (v.attiva && v.stato === stato)) &&
      contiene(filtri.cerca, [v.nome, v.oggetto, v.laboratorio]),
  );
  const scheda = (v: VoceAnalisi) => ({
    to: '/t/$tenantId/analisi/$sedeId/$voceId' as const,
    params: { tenantId, sedeId: v.sedeId, voceId: v.id },
  });
  const etichettaStato = (v: VoceAnalisi) =>
    v.attiva ? <BadgeStatoVoce stato={v.stato} /> : <Badge>{t('disattivata')}</Badge>;
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          sede ? (
            <>
              {sede.nome}
              {voci ? <span aria-hidden="true"> · </span> : null}
              <span role="status" className="tabular-nums">
                {voci ? t('conteggio', { count: voci.length }) : null}
              </span>
            </>
          ) : (
            t('sottotitolo')
          )
        }
        azioni={
          configura && sede ? (
            <Pulsante
              onClick={() => {
                setSalvata(false);
                setNuova(true);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuova')}
            </Pulsante>
          ) : null
        }
      />
      {/* Chi decide se e che cosa campionare: resta sempre in vista. */}
      <p className="text-sm text-neutro-600">{t('nota')}</p>
      {caricate && !sede ? <p className="text-neutro-600">{t('nessunaSede')}</p> : null}
      {tutte && tutte.length > 0 ? (
        <BarraStrumenti
          ricerca={{
            etichetta: t('cerca'),
            valore: filtri.cerca,
            onCambia: (cerca) => {
              filtri.cambia({ cerca });
            },
          }}
          filtri={
            <FiltroBarra etichetta={t('filtroStato')}>
              <Selezione
                value={stato}
                onChange={(e) => {
                  filtri.cambia({ stato: e.target.value });
                }}
              >
                <option value="">{t('tuttiStati')}</option>
                {STATI_VOCE_ANALISI.map((s) => (
                  <option key={s} value={s}>
                    {t(`stati.${s}`)}
                  </option>
                ))}
              </Selezione>
            </FiltroBarra>
          }
          filtriAttivi={stato ? 1 : 0}
          onTogliFiltri={() => {
            filtri.cambia({ stato: '' });
          }}
        />
      ) : null}
      {salvata ? <AvvisoOk>{t('voceAggiunta')}</AvvisoOk> : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {sede && elenco.isPending ? <AttesaElenco /> : null}
      {tutte?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazioneControlli className="w-20 shrink-0 md:w-24" />}
          titolo={t('nessuna')}
          testo={t('vuoto')}
        />
      ) : voci?.length === 0 ? (
        <ElencoVuoto titolo={t('nessunaConFiltri')} testo={t('cambiaFiltri')} />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          voci={voci}
          chiave={(v) => v.id}
          colonne={[
            {
              id: 'nome',
              titolo: t('colonne.voce'),
              cella: (v) => (
                <>
                  <Link {...scheda(v)} className={classeApriInTabella}>
                    {v.nome}
                  </Link>
                  <span className="block text-neutro-600">{v.oggetto}</span>
                </>
              ),
            },
            {
              id: 'matrice',
              titolo: t('matrice'),
              className: 'w-44',
              cella: (v) => t(`matrici.${v.matrice}`),
            },
            {
              id: 'laboratorio',
              titolo: t('colonne.laboratorio'),
              className: 'w-48',
              cella: (v) => v.laboratorio ?? <CellaVuota />,
            },
            {
              id: 'prossimo',
              titolo: t('colonne.prossimo'),
              className: 'w-32 whitespace-nowrap tabular-nums',
              cella: (v) => (v.prossimoIl ? dataIt(v.prossimoIl) : <CellaVuota />),
            },
            { id: 'stato', titolo: t('filtroStato'), className: 'w-64', cella: etichettaStato },
          ]}
          riga={(v) => (
            <ContenutoRiga
              nome={v.nome}
              stato={etichettaStato(v)}
              dati={[
                t(`matrici.${v.matrice}`),
                v.oggetto,
                v.prossimoIl && t('prossimoIl', { data: dataIt(v.prossimoIl) }),
              ]}
            />
          )}
          apri={(v, proprieta) => <Link {...scheda(v)} {...proprieta} />}
          onApri={(v) => {
            void navigate(scheda(v));
          }}
        />
      ) : null}
      {nuova && sede ? (
        <NuovaVoce
          tenantId={tenantId}
          sedeId={sede.id}
          onChiudi={() => {
            setNuova(false);
          }}
          onSalvata={() => {
            setNuova(false);
            setSalvata(true);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
