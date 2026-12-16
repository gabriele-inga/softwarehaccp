import { ESITI } from '@haccp/shared';
import { CampoTesto, Selezione } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { FileDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { queryContesto, queryPunti } from '../../api/query.js';
import {
  BarraStrumenti,
  FiltroBarra,
  FiltroCasella,
} from '../../componenti/elenco/BarraStrumenti.js';
import { filtriPuliti, type RicercaRegistri } from './ricerca.js';

/**
 * F-270: barra strumenti dello storico. Punto ed esito in vista, periodo e caselle nel pannellino
 * «Filtri»; a destra l'esportazione in PDF, per chi può.
 */
export function FiltriRegistri({
  tenantId,
  sedeId,
  filtri,
  onFiltri,
  onEsporta,
}: {
  tenantId: string;
  sedeId: string;
  filtri: RicercaRegistri;
  onFiltri: (f: RicercaRegistri) => void;
  /** Assente per chi non può esportare. */
  onEsporta?: (() => void) | undefined;
}) {
  const { t } = useTranslation('registri');
  const contesto = useQuery(queryContesto(tenantId));
  // L'elenco dei punti richiede la lettura della configurazione (il Dipendente non ce l'ha).
  const vedePunti = (contesto.data?.permessi.config_registri.livello ?? 'nessuno') !== 'nessuno';
  const punti = useQuery({ ...queryPunti(tenantId, sedeId), enabled: vedePunti });
  const imposta = (nuovi: Parameters<typeof filtriPuliti>[0]) => {
    onFiltri(filtriPuliti({ ...filtri, ...nuovi }));
  };

  return (
    <BarraStrumenti
      filtri={
        <>
          {vedePunti ? (
            <FiltroBarra etichetta={t('punto')}>
              <Selezione
                className="md:w-40 xl:w-56"
                value={filtri.punto ?? ''}
                onChange={(e) => {
                  imposta({ punto: e.target.value });
                }}
              >
                <option value="">{t('tutti')}</option>
                {(punti.data?.punti ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </Selezione>
            </FiltroBarra>
          ) : null}
          <FiltroBarra etichetta={t('esito')}>
            <Selezione
              className="md:w-36"
              value={filtri.esito ?? ''}
              onChange={(e) => {
                imposta({ esito: ESITI.find((x) => x === e.target.value) });
              }}
            >
              <option value="">{t('tutti')}</option>
              {ESITI.map((e) => (
                <option key={e} value={e}>
                  {t(`esiti.${e}`)}
                </option>
              ))}
            </Selezione>
          </FiltroBarra>
        </>
      }
      altriFiltri={
        <>
          <FiltroBarra etichetta={t('dal')}>
            <CampoTesto
              type="date"
              value={filtri.dal ?? ''}
              max={filtri.al}
              onChange={(e) => {
                imposta({ dal: e.target.value });
              }}
            />
          </FiltroBarra>
          <FiltroBarra etichetta={t('al')}>
            <CampoTesto
              type="date"
              value={filtri.al ?? ''}
              min={filtri.dal}
              onChange={(e) => {
                imposta({ al: e.target.value });
              }}
            />
          </FiltroBarra>
          <FiltroCasella
            etichetta={t('soloTardive')}
            attivo={filtri.tardive === true}
            onCambia={(tardive) => {
              imposta({ tardive });
            }}
          />
          <FiltroCasella
            etichetta={t('soloOffline')}
            attivo={filtri.offline === true}
            onCambia={(offline) => {
              imposta({ offline });
            }}
          />
        </>
      }
      filtriAttivi={Object.keys(filtri).length}
      onTogliFiltri={() => {
        onFiltri({});
      }}
      azioni={
        onEsporta
          ? [
              [
                {
                  id: 'esporta',
                  Icona: FileDown,
                  etichetta: t('esporta.titolo'),
                  spiegazione: t('esporta.descrizione'),
                  onScegli: onEsporta,
                },
              ],
            ]
          : []
      }
    />
  );
}
