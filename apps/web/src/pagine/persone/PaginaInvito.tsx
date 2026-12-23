import { Avviso, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useRouter } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { queryInvitoRicevuto, useAccettaInvito } from '../../api/persone.js';
import { querySessione } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { RiquadroAccesso } from '../accesso/comune.js';

const rotta = getRouteApi('/invito');

function Accetta({ token, email }: { token: string; email: string }) {
  const { t } = useTranslation('invito');
  const router = useRouter();
  const sessione = useQuery(querySessione);
  const accetta = useAccettaInvito(token);
  const ritorno = `/invito?token=${encodeURIComponent(token)}`;
  if (sessione.isPending) return null;
  const utente = sessione.data?.utente;
  if (!utente) {
    return (
      <div className="flex flex-col gap-3">
        <p>{t('serveAccount', { email })}</p>
        <Pulsante asChild dimensione="grande">
          <Link to="/registrati" search={{ ritorno, email, invito: token }}>
            {t('creaAccount')}
          </Link>
        </Pulsante>
        <Pulsante asChild variante="secondario" dimensione="grande">
          <Link to="/accedi" search={{ ritorno }}>
            {t('accedi')}
          </Link>
        </Pulsante>
      </div>
    );
  }
  if (utente.email.toLowerCase() !== email.toLowerCase()) {
    return (
      <Avviso tono="attenzione">
        <p>{t('altraEmail', { email })}</p>
      </Avviso>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {accetta.error ? <AvvisoErrore errore={accetta.error} /> : null}
      <Pulsante
        dimensione="grande"
        disabled={accetta.isPending}
        onClick={() => {
          accetta.mutate(undefined, {
            onSuccess: ({ tenantId }) => {
              router.history.push(`/t/${tenantId}`);
            },
          });
        }}
      >
        {t('accetta')}
      </Pulsante>
    </div>
  );
}

/** F-020: link dell'invito ricevuto per email (accesso o nuovo account, poi accettazione). */
export function PaginaInvito() {
  const { t } = useTranslation('invito');
  const { token } = rotta.useSearch();
  const invito = useQuery({ ...queryInvitoRicevuto(token ?? ''), enabled: Boolean(token) });
  const d = invito.data;
  return (
    <RiquadroAccesso
      titolo={t('titolo')}
      introduzione={
        d ? t('introduzione', { azienda: d.azienda, ruolo: t(`ruoli.${d.ruolo}`) }) : ''
      }
    >
      {!token || invito.error ? <p>{t('nonValido')}</p> : null}
      {d?.stato === 'scaduto' ? <p>{t('scaduto')}</p> : null}
      {d?.stato === 'usato' ? <p>{t('usato')}</p> : null}
      {d?.stato === 'valido' && token ? <Accetta token={token} email={d.email} /> : null}
    </RiquadroAccesso>
  );
}
