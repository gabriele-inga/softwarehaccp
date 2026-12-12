import { useMutation } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AvvisoOk, RiquadroAccesso } from '../accesso/comune.js';

const rotta = getRouteApi('/disiscrizione-digest');

/** F-071: link "non ricevere più il riepilogo" dell'email del digest (senza accesso). */
export function PaginaDisiscrizioneDigest() {
  const { t } = useTranslation('preferenzeNotifiche');
  const { token } = rotta.useSearch();
  const disiscrivi = useMutation({
    mutationFn: (valore: string) => api.post('/disiscrizione-digest', { token: valore }),
  });
  const { mutate } = disiscrivi;
  useEffect(() => {
    if (token) mutate(token);
  }, [token, mutate]);
  return (
    <RiquadroAccesso titolo={t('disiscrizioneTitolo')}>
      {!token ? <p>{t('disiscrizioneMancaToken')}</p> : null}
      {disiscrivi.isPending ? <p role="status">{t('disiscrizioneInCorso')}</p> : null}
      {disiscrivi.isSuccess ? <AvvisoOk>{t('disiscrizioneFatta')}</AvvisoOk> : null}
      {disiscrivi.error ? <AvvisoErrore errore={disiscrivi.error} /> : null}
      <Link to="/profilo" className="min-h-tocco content-center font-medium text-accento underline">
        {t('vaiProfilo')}
      </Link>
    </RiquadroAccesso>
  );
}
