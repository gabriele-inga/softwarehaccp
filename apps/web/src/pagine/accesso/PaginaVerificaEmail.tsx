import { schemaEsitoVerificaEmail } from '@haccp/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { chiaviQuery } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AvvisoOk, RiquadroAccesso } from './comune.js';

const rotta = getRouteApi('/verifica-email');

export function PaginaVerificaEmail() {
  const { t } = useTranslation('verificaEmail');
  const { token } = rotta.useSearch();
  const queryClient = useQueryClient();
  const verifica = useMutation({
    mutationFn: (valore: string) =>
      api.post('/auth/email/verifica', { token: valore }, schemaEsitoVerificaEmail),
    // L'avviso "email non confermata" della shell sparisce.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiaviQuery.me }),
  });
  const { mutate } = verifica;

  // Una sola chiamata per token (la conferma avviene all'apertura del link).
  useEffect(() => {
    if (token) mutate(token);
  }, [token, mutate]);

  return (
    <RiquadroAccesso titolo={t('titolo')}>
      {!token ? <p>{t('mancaCollegamento')}</p> : null}
      {verifica.isPending ? <p role="status">{t('inCorso')}</p> : null}
      {verifica.data ? (
        <AvvisoOk>{t(verifica.data.giaConfermata ? 'giaConfermata' : 'completata')}</AvvisoOk>
      ) : null}
      {verifica.error ? <AvvisoErrore errore={verifica.error} /> : null}
      <Link to="/" className="min-h-tocco content-center font-medium text-accento underline">
        {t('vaiInizio')}
      </Link>
    </RiquadroAccesso>
  );
}
