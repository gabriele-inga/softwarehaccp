import { schemaClienti, type Cliente } from '@haccp/shared';
import { ContenitorePagina, IndicatoreStato, IntestazionePagina, Scheda } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { BarraStrumenti } from '../../componenti/elenco/BarraStrumenti.js';
import { ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import {
  AttesaElenco,
  CellaVuota,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { contiene } from '../lotti/ricerca.js';
import { ordinaClienti } from './ordina.js';

const queryClienti = {
  queryKey: ['consulente', 'clienti'] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    api.get('/consulente/clienti', schemaClienti, signal),
};

/**
 * F-403 (B-08): tutti i problemi con i conteggi, dal più grave (NC aperte) al meno grave; «da
 * configurare» si aggiunge e non li nasconde.
 */
function Semaforo({ c }: { c: Cliente }) {
  const { t } = useTranslation('clienti');
  const daConfigurare = c.punti === 0 || c.puntiDaConfigurare > 0;
  if (c.stato === 'in_ordine') return <IndicatoreStato stato="ok">{t('inOrdine')}</IndicatoreStato>;
  return (
    <span className="flex flex-wrap gap-2">
      {c.ncAperte > 0 ? (
        <IndicatoreStato stato="critico">{t('ncAperte', { count: c.ncAperte })}</IndicatoreStato>
      ) : null}
      {c.mancati > 0 ? (
        <IndicatoreStato stato="attenzione">{t('mancati', { count: c.mancati })}</IndicatoreStato>
      ) : null}
      {c.scadenze > 0 ? (
        <IndicatoreStato stato="attenzione">{t('scadenze', { count: c.scadenze })}</IndicatoreStato>
      ) : null}
      {daConfigurare ? (
        <IndicatoreStato stato="attenzione">{t('daConfigurare')}</IndicatoreStato>
      ) : null}
    </span>
  );
}

/**
 * F-023 (docs/07 W-04): le aziende in cui si è Consulente, con il semaforo di sintesi; un tocco
 * apre l'azienda (stesso login, contesto dell'azienda scelta). F-270: elenco a tutta larghezza con
 * la barra strumenti, di solito dentro una finestra sopra il programma (`FinestraProgramma`).
 */
export function PaginaClienti() {
  const { t } = useTranslation('clienti');
  const navigate = useNavigate();
  const clienti = useQuery(queryClienti);
  const [q, setQ] = useState('');
  const tutti = clienti.data?.clienti;
  const elenco = ordinaClienti(tutti?.filter((c) => contiene(q, [c.ragioneSociale])) ?? []);
  const azienda = (c: Cliente) => ({
    to: '/t/$tenantId' as const,
    params: { tenantId: c.tenantId },
  });
  const daConfigurare = (c: Cliente) =>
    c.puntiDaConfigurare > 0 ? t('puntiDaConfigurare', { count: c.puntiDaConfigurare }) : undefined;
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina titolo={t('titolo', { count: tutti?.length ?? 0 })} />
      <BarraStrumenti
        ricerca={{
          etichetta: t('cerca'),
          valore: q,
          onCambia: setQ,
        }}
      />
      {clienti.error ? <AvvisoErrore errore={clienti.error} /> : null}
      {clienti.isPending ? <AttesaElenco /> : null}
      {tutti?.length === 0 ? (
        <Scheda>
          <p className="text-neutro-600">{t('nessuno')}</p>
        </Scheda>
      ) : null}
      {tutti && tutti.length > 0 && elenco.length === 0 ? (
        <ElencoVuoto titolo={t('nessunRisultato')} testo={t('cambiaRicerca')} />
      ) : null}
      {elenco.length > 0 ? (
        <TabellaElenco
          etichetta={t('elenco')}
          voci={elenco}
          chiave={(c) => c.tenantId}
          colonne={[
            {
              id: 'azienda',
              titolo: t('colonne.azienda'),
              cella: (c) => (
                <Link
                  {...azienda(c)}
                  aria-label={t('apri', { nome: c.ragioneSociale })}
                  aria-describedby={`sintesi-${c.tenantId}`}
                  className={classeApriInTabella}
                >
                  {c.ragioneSociale}
                </Link>
              ),
            },
            {
              id: 'sedi',
              titolo: t('colonne.sedi'),
              className: 'w-28',
              cella: (c) => t('sedi', { count: c.sedi }),
            },
            {
              id: 'configurazione',
              titolo: t('colonne.configurazione'),
              className: 'w-64',
              cella: (c) => daConfigurare(c) ?? <CellaVuota />,
            },
            {
              id: 'situazione',
              titolo: t('colonne.situazione'),
              className: 'w-96',
              cella: (c) => (
                <span id={`sintesi-${c.tenantId}`}>
                  <Semaforo c={c} />
                </span>
              ),
            },
          ]}
          riga={(c) => (
            <span id={`sintesi-${c.tenantId}`} className="flex min-w-0 flex-col gap-1">
              <ContenutoRiga
                nome={c.ragioneSociale}
                stato={<Semaforo c={c} />}
                dati={[t('sedi', { count: c.sedi }), daConfigurare(c)]}
              />
            </span>
          )}
          apri={(c, proprieta) => (
            <Link
              {...azienda(c)}
              aria-label={t('apri', { nome: c.ragioneSociale })}
              aria-describedby={`sintesi-${c.tenantId}`}
              {...proprieta}
            />
          )}
          onApri={(c) => {
            void navigate(azienda(c));
          }}
        />
      ) : null}
      <p className="text-sm text-neutro-600">{t('nota')}</p>
    </ContenitorePagina>
  );
}
