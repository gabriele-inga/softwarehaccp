import {
  classi,
  classiRigaElenco,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { percorsoSicuro } from '../../accesso.js';
import { queryNotifiche, useSegnaLetta } from '../../api/notifiche.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { dataOra } from '../registri/PaginaRegistri.js';

const rotta = getRouteApi('/t/$tenantId/notifiche');

/**
 * F-066: centro notifiche (docs/09): non lette o tutte, link profondo alla risorsa (aprendola
 * la notifica diventa letta), "segna tutte come lette". I problemi restano visibili sul
 * cruscotto finché non sono risolti, anche se la notifica è letta.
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
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} />
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('filtro')}>
        {([true, false] as const).map((v) => (
          <button
            key={String(v)}
            type="button"
            aria-pressed={soloNonLette === v}
            onClick={() => {
              setSoloNonLette(v);
            }}
            className={classi(
              'min-h-tocco rounded-lg px-4 font-medium md:min-h-controllo md:text-sm',
              soloNonLette === v
                ? 'bg-primario text-primario-testo shadow-pulsante-scuro'
                : 'bg-superficie shadow-pulsante hover:bg-superficie-tenue',
            )}
          >
            {v ? t('nonLette', { count: d?.nonLette ?? 0 }) : t('tutte')}
          </button>
        ))}
        {d && d.nonLette > 0 ? (
          <Pulsante
            variante="secondario"
            disabled={segna.isPending}
            onClick={() => {
              segna.mutate(null);
            }}
          >
            {t('segnaTutte')}
          </Pulsante>
        ) : null}
      </div>
      {notifiche.error ? <AvvisoErrore errore={notifiche.error} /> : null}
      {segna.error ? <AvvisoErrore errore={segna.error} /> : null}
      {d && d.notifiche.length === 0 ? (
        <p className="text-neutro-600">{soloNonLette ? t('nessunaNonLetta') : t('nessuna')}</p>
      ) : null}
      {d && d.notifiche.length > 0 ? (
        <Scheda spaziatura="nessuno" className="overflow-hidden">
          <ElencoRighe>
            {d.notifiche.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => {
                    const vai = () => {
                      const link = percorsoSicuro(n.link);
                      if (link) router.history.push(link);
                    };
                    if (n.letta) vai();
                    else segna.mutate(n.id, { onSettled: vai });
                  }}
                  className={classi(
                    classiRigaElenco,
                    'flex-col items-start justify-start gap-1 py-3',
                    n.letta ? '' : 'border-l-4 border-accento pl-3',
                  )}
                >
                  <span className={classi(n.letta ? 'font-normal' : 'font-semibold')}>
                    {n.letta ? '' : <span className="sr-only">{t('nuova')} </span>}
                    {n.titolo}
                  </span>
                  {n.corpo ? <span className="text-sm text-neutro-600">{n.corpo}</span> : null}
                  <span className="text-xs text-neutro-600">{dataOra(n.creataIl)}</span>
                </button>
              </li>
            ))}
          </ElencoRighe>
        </Scheda>
      ) : null}
    </ContenitorePagina>
  );
}
