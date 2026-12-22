import {
  classiRigaElenco,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Pulsante,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, Navigate } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { queryPacchettoOffline } from '../../api/registrazioni.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { puoScrivere } from '../../menu.js';

const rotta = getRouteApi('/t/$tenantId/ricevi-merce');

/**
 * F-404 (collaudo B-04): «Ricevi merce» delle azioni rapide. Apre direttamente il modulo del
 * ricevimento merci della sede corrente (il punto di controllo nato dal registro «Ricevimento
 * merci»); se ce n'è più d'uno si sceglie quale, se non ce n'è nessuno si dice come crearlo.
 * Legge il pacchetto di compilazione già salvato sul dispositivo, quindi va anche senza rete.
 */
export function PaginaRiceviMerce() {
  const { t } = useTranslation('lotti');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const configura = puoScrivere('config_registri', contesto.data);
  const pacchetto = useQuery({
    ...queryPacchettoOffline(tenantId, sede?.id ?? ''),
    enabled: sede !== undefined,
  });
  const moduli = (pacchetto.data?.compilazioni ?? []).filter(
    (c) => c.attivo && c.template === 'ricevimento',
  );
  const [unico] = moduli;

  if (moduli.length === 1 && unico) {
    return (
      <Navigate
        to="/t/$tenantId/compila/$puntoId"
        params={{ tenantId, puntoId: unico.puntoId }}
        search={{}}
        replace
      />
    );
  }

  return (
    <ContenitorePagina>
      <IntestazionePagina titolo={t('riceviMerce.titolo')} sottotitolo={sede?.nome} />
      {pacchetto.error ? <AvvisoErrore errore={pacchetto.error} /> : null}
      {moduli.length > 1 ? (
        <Scheda spaziatura="nessuno" className="overflow-hidden">
          <p className="border-b border-bordo px-4 py-3 text-neutro-700">
            {t('riceviMerce.scegli')}
          </p>
          <ElencoRighe>
            {moduli.map((m) => (
              <li key={m.puntoId}>
                <Link
                  to="/t/$tenantId/compila/$puntoId"
                  params={{ tenantId, puntoId: m.puntoId }}
                  search={{}}
                  className={classiRigaElenco}
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-medium">{m.nome}</span>
                    {m.locale ? <span className="text-sm text-neutro-600">{m.locale}</span> : null}
                  </span>
                  <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-600" />
                </Link>
              </li>
            ))}
          </ElencoRighe>
        </Scheda>
      ) : null}
      {pacchetto.isSuccess && moduli.length === 0 ? (
        <Scheda>
          <div className="flex flex-col items-start gap-3" data-testid="ricevi-merce-assente">
            <p className="font-medium text-neutro-900">{t('riceviMerce.nessuno')}</p>
            <p className="max-w-prose text-neutro-600">
              {configura ? t('riceviMerce.crea') : t('riceviMerce.chiedi')}
            </p>
            <div className="flex flex-wrap gap-2">
              {configura ? (
                <Pulsante asChild>
                  <Link
                    to="/t/$tenantId/impostazioni/punti-controllo"
                    params={{ tenantId }}
                    search={{}}
                  >
                    {t('riceviMerce.apriPunti')}
                  </Link>
                </Pulsante>
              ) : null}
              <Pulsante asChild variante="secondario">
                <Link to="/t/$tenantId/lotti" params={{ tenantId }} search={{}}>
                  {t('riceviMerce.apriLotti')}
                </Link>
              </Pulsante>
            </div>
          </div>
        </Scheda>
      ) : null}
    </ContenitorePagina>
  );
}
