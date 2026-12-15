import { STATI_STRUMENTO, type Strumento } from '@haccp/shared';
import { Badge, ContenitorePagina, IntestazionePagina, Pulsante, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { queryStrumenti, useNuovoStrumento } from '../../api/strumenti.js';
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
import { IllustrazioneTermometro } from '../../componenti/illustrazioni/index.js';
import { AvvisoOk } from '../accesso/comune.js';
import { dataIt } from '../documenti/comune.js';
import { contiene } from '../lotti/ricerca.js';
import { useRicercaElenco } from '../ricerca-elenco.js';
import { BadgeStatoStrumento } from './comune.js';
import { ModuloStrumento } from './ModuloStrumento.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/strumenti');

function NuovoStrumento({
  tenantId,
  sedeId,
  onChiudi,
  onSalvato,
}: {
  tenantId: string;
  sedeId: string;
  onChiudi: () => void;
  onSalvato: () => void;
}) {
  const { t } = useTranslation('strumenti');
  const crea = useNuovoStrumento(tenantId, sedeId);
  return (
    <ModuloStrumento
      tenantId={tenantId}
      sedeId={sedeId}
      inCorso={crea.isPending}
      errore={crea.error}
      testo={t('aggiungi')}
      etichetta={t('nuovo')}
      onChiudi={onChiudi}
      onSalva={(dati) => {
        crea.mutate(dati, { onSuccess: onSalvato });
      }}
    />
  );
}

/**
 * F-221: strumenti di misura della sede corrente, con stato della verifica. F-270: tabella con la
 * prossima verifica, ricerca e stato nella barra, strumento nuovo nel pannello laterale.
 */
export function PaginaStrumenti() {
  const { t } = useTranslation('strumenti');
  const { tenantId } = rotta.useParams();
  const navigate = rotta.useNavigate();
  const filtri = useRicercaElenco(rotta.useSearch(), (search) => {
    void navigate({ search, replace: true });
  });
  const stato = STATI_STRUMENTO.find((s) => s === filtri.stato) ?? '';
  const { sede, caricate } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const elenco = useQuery({
    ...queryStrumenti(tenantId, sede?.id ?? ''),
    enabled: sede !== undefined,
  });
  const permessi = contesto.data?.permessi;
  const gestione =
    permessi?.config_registri.livello === 'gestione' ||
    permessi?.manutenzioni.livello === 'gestione';
  const [nuovo, setNuovo] = useState(false);
  const [salvato, setSalvato] = useState(false);

  const tutti = elenco.data?.strumenti;
  const voci = tutti?.filter(
    (s) =>
      (!stato || (s.attivo && s.stato === stato)) &&
      contiene(filtri.cerca, [s.nome, s.codice, s.marcaModello, s.attrezzatura]),
  );
  const scheda = (s: Strumento) => ({
    to: '/t/$tenantId/strumenti/$sedeId/$strumentoId' as const,
    params: { tenantId, sedeId: s.sedeId, strumentoId: s.id },
  });
  const etichettaStato = (s: Strumento) =>
    s.attivo ? <BadgeStatoStrumento stato={s.stato} /> : <Badge>{t('disattivato')}</Badge>;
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
          gestione && sede ? (
            <Pulsante
              onClick={() => {
                setSalvato(false);
                setNuovo(true);
              }}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t('nuovo')}
            </Pulsante>
          ) : null
        }
      />
      {caricate && !sede ? <p className="text-neutro-600">{t('nessunaSede')}</p> : null}
      {tutti && tutti.length > 0 ? (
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
                {STATI_STRUMENTO.map((s) => (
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
      {salvato ? <AvvisoOk>{t('strumentoAggiunto')}</AvvisoOk> : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {sede && elenco.isPending ? <AttesaElenco /> : null}
      {tutti?.length === 0 ? (
        <ElencoVuoto
          illustrazione={<IllustrazioneTermometro className="w-20 shrink-0 md:w-24" />}
          titolo={t('nessuno')}
          testo={t('vuoto')}
        />
      ) : voci?.length === 0 ? (
        <ElencoVuoto titolo={t('nessunoConFiltri')} testo={t('cambiaFiltri')} />
      ) : null}
      {voci && voci.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          voci={voci}
          chiave={(s) => s.id}
          colonne={[
            {
              id: 'nome',
              titolo: t('colonne.strumento'),
              cella: (s) => (
                <>
                  <Link {...scheda(s)} className={classeApriInTabella}>
                    {s.nome}
                  </Link>
                  {s.codice || s.marcaModello ? (
                    <span className="block text-neutro-600">
                      {[s.marcaModello, s.codice].filter(Boolean).join(' · ')}
                    </span>
                  ) : null}
                </>
              ),
            },
            {
              id: 'tipo',
              titolo: t('tipo'),
              className: 'w-52',
              cella: (s) => t(`tipi.${s.tipo}`),
            },
            {
              id: 'attrezzatura',
              titolo: t('colonne.attrezzatura'),
              className: 'w-48',
              cella: (s) => s.attrezzatura ?? <CellaVuota />,
            },
            {
              id: 'prossima',
              titolo: t('colonne.prossima'),
              className: 'w-40 whitespace-nowrap tabular-nums',
              cella: (s) => (s.prossimaVerificaIl ? dataIt(s.prossimaVerificaIl) : <CellaVuota />),
            },
            { id: 'stato', titolo: t('filtroStato'), className: 'w-60', cella: etichettaStato },
          ]}
          riga={(s) => (
            <ContenutoRiga
              nome={s.nome}
              stato={etichettaStato(s)}
              dati={[
                t(`tipi.${s.tipo}`),
                s.attrezzatura,
                s.prossimaVerificaIl && t('prossimaIl', { data: dataIt(s.prossimaVerificaIl) }),
              ]}
            />
          )}
          apri={(s, proprieta) => <Link {...scheda(s)} {...proprieta} />}
          onApri={(s) => {
            void navigate(scheda(s));
          }}
        />
      ) : null}
      {nuovo && sede ? (
        <NuovoStrumento
          tenantId={tenantId}
          sedeId={sede.id}
          onChiudi={() => {
            setNuovo(false);
          }}
          onSalvato={() => {
            setNuovo(false);
            setSalvato(true);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
