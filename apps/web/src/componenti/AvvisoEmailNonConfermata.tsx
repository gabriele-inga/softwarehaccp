import { VALIDITA_LINK_ORE } from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '../api/client.js';
import { ErroreApi } from '../api/errori.js';
import { chiaviQuery, querySessione } from '../api/query.js';
import { AvvisoErrore } from './AvvisoErrore.js';

/**
 * F-129: avviso non bloccante per l'utente con l'email non ancora confermata, con il reinvio
 * del link. Senza sessione, o con l'email confermata, non mostra nulla.
 */
export function AvvisoEmailNonConfermata() {
  const { t } = useTranslation(['emailNonConfermata', 'comune']);
  const queryClient = useQueryClient();
  const { data } = useQuery(querySessione);
  const reinvio = useMutation({
    mutationFn: () => api.post('/auth/email/reinvia'),
    onError: (e) => {
      // Confermata nel frattempo (es. da un altro dispositivo): l'avviso sparisce.
      if (e instanceof ErroreApi && e.codice === 'EMAIL_GIA_VERIFICATA') {
        void queryClient.invalidateQueries({ queryKey: chiaviQuery.me });
      }
    },
  });

  if (!data || data.utente.emailVerificata) return null;

  return (
    <div
      data-testid="avviso-email-non-confermata"
      className="mb-4 flex flex-col gap-3 rounded-md bg-stato-attenzione-sfondo px-3 py-3 text-stato-attenzione sm:flex-row sm:items-center"
    >
      <p className="flex flex-1 items-start gap-2">
        <span aria-hidden="true">!</span>
        <span>{t('testo')}</span>
      </p>
      {reinvio.isSuccess ? (
        <p role="status">
          {t('inviata', {
            durata: t('comune:durataOre', { count: VALIDITA_LINK_ORE.verificaEmail }),
          })}
        </p>
      ) : (
        <Pulsante
          variante="secondario"
          disabled={reinvio.isPending}
          aria-busy={reinvio.isPending}
          onClick={() => {
            reinvio.mutate();
          }}
        >
          {reinvio.isPending ? t('inCorso') : t('invia')}
        </Pulsante>
      )}
      {reinvio.error ? <AvvisoErrore errore={reinvio.error} className="sm:basis-full" /> : null}
    </div>
  );
}
