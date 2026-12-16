import {
  classi,
  classiRigaElenco,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Scheda,
  Segmenti,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, useRouter } from '@tanstack/react-router';
import { CheckCheck, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { percorsoSicuro } from '../../accesso.js';
import { queryNotifiche, useSegnaLetta } from '../../api/notifiche.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { BarraStrumenti } from '../../componenti/elenco/BarraStrumenti.js';
import { AttesaElenco } from '../../componenti/elenco/TabellaElenco.js';
import { dataOra } from '../registri/PaginaRegistri.js';

const rotta = getRouteApi('/t/$tenantId/notifiche');

/**
 * F-066: centro notifiche (docs/09): non lette o tutte, link profondo alla risorsa (aprendola
 * la notifica diventa letta), "segna tutte come lette". I problemi restano visibili sul
 * cruscotto finché non sono risolti, anche se la notifica è letta. F-270: barra strumenti sopra
 * l'elenco, a tutta larghezza.
 */
export function PaginaNotifiche() {
  const { t } = useTranslation('notifiche');
  const { tenantId } = rotta.useParams();
  const router = useRouter();
  const [soloNonLette, setSoloNonLette] = useState(true);
  const notifiche = useQuery(queryNotifiche(tenantId, soloNonLette));
  const segna = useSegnaLetta(tenantId);
  const d = notifiche.data;

  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina titolo={t('titolo')} />
      <BarraStrumenti
        inizio={
          <Segmenti
            etichetta={t('filtro')}
            className="w-full md:w-auto [&>button]:flex-auto"
            opzioni={[
              { valore: 'nonLette', etichetta: t('nonLette', { count: d?.nonLette ?? 0 }) },
              { valore: 'tutte', etichetta: t('tutte') },
            ]}
            valore={soloNonLette ? 'nonLette' : 'tutte'}
            onCambia={(v) => {
              setSoloNonLette(v === 'nonLette');
            }}
          />
        }
        azioni={[
          d && d.nonLette > 0
            ? [
                {
                  id: 'segna',
                  Icona: CheckCheck,
                  etichetta: t('segnaTutte'),
                  spiegazione: t('spiegazioneSegnaTutte'),
                  disattivata: segna.isPending,
                  onScegli: () => {
                    segna.mutate(null);
                  },
                },
              ]
            : [],
        ]}
      />
      {notifiche.error ? <AvvisoErrore errore={notifiche.error} /> : null}
      {segna.error ? <AvvisoErrore errore={segna.error} /> : null}
      {notifiche.isPending ? <AttesaElenco /> : null}
      {d && d.notifiche.length === 0 ? (
        <Scheda>
          <p className="text-neutro-600">{soloNonLette ? t('nessunaNonLetta') : t('nessuna')}</p>
        </Scheda>
      ) : null}
      {d && d.notifiche.length > 0 ? (
        <Scheda spaziatura="nessuno" className="overflow-hidden">
          <ElencoRighe aria-label={t('titolo')} className="divide-primario/10">
            {d.notifiche.map((n) => {
              const link = percorsoSicuro(n.link);
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => {
                      const vai = () => {
                        if (link) router.history.push(link);
                      };
                      if (n.letta) vai();
                      else segna.mutate(n.id, { onSettled: vai });
                    }}
                    className={classi(classiRigaElenco, 'justify-start gap-3 py-3 text-left')}
                  >
                    <span
                      aria-hidden="true"
                      className={classi(
                        'mt-1.5 size-2 shrink-0 self-start rounded-full',
                        n.letta ? '' : 'bg-accento',
                      )}
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-x-6 gap-y-1 md:flex-row md:items-center">
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span
                          className={classi(
                            '[overflow-wrap:anywhere]',
                            n.letta ? 'font-normal' : 'font-semibold',
                          )}
                        >
                          {n.letta ? '' : <span className="sr-only">{t('nuova')} </span>}
                          {n.titolo}
                        </span>
                        {n.corpo ? (
                          <span className="text-sm [overflow-wrap:anywhere] text-neutro-600">
                            {n.corpo}
                          </span>
                        ) : null}
                      </span>
                      <span className="shrink-0 text-xs text-neutro-600 tabular-nums md:text-sm">
                        {dataOra(n.creataIl)}
                      </span>
                    </span>
                    {link ? (
                      <ChevronRight
                        aria-hidden="true"
                        className="size-5 shrink-0 text-neutro-600"
                      />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ElencoRighe>
        </Scheda>
      ) : null}
    </ContenitorePagina>
  );
}
