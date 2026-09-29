import { schemaLogin, schemaRispostaUtente, type DatiLogin } from '@haccp/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link, useRouter } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { PERCORSO_ACCESSO } from '../../accesso.js';
import { api } from '../../api/client.js';
import { chiaviQuery } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import {
  erroriLocali,
  InviaModulo,
  RiquadroAccesso,
  valoriModulo,
  type ErroriCampi,
} from './comune.js';

const rotta = getRouteApi(PERCORSO_ACCESSO);

export function PaginaAccedi() {
  const { t } = useTranslation('accesso');
  const { ritorno } = rotta.useSearch();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [campi, setCampi] = useState<ErroriCampi>({});

  const accedi = useMutation({
    mutationFn: (dati: DatiLogin) => api.post('/auth/login', dati, schemaRispostaUtente),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: chiaviQuery.me });
      router.history.push(ritorno ?? '/');
    },
  });

  function invia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const esito = erroriLocali(schemaLogin, valoriModulo(e.currentTarget));
    if ('email' in esito && typeof esito.email === 'string' && 'password' in esito) {
      setCampi({});
      accedi.mutate(esito as DatiLogin);
    } else {
      setCampi(esito as ErroriCampi);
    }
  }

  return (
    <RiquadroAccesso titolo={t('titolo')} introduzione={t('introduzione')}>
      {accedi.error ? <AvvisoErrore errore={accedi.error} /> : null}
      <form noValidate onSubmit={invia} className="flex flex-col gap-4">
        <Campo
          etichetta={t('email')}
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          errori={campi['email']}
        />
        <Campo
          etichetta={t('password')}
          name="password"
          type="password"
          autoComplete="current-password"
          required
          errori={campi['password']}
        />
        <InviaModulo inCorso={accedi.isPending} testo={t('entra')} testoInCorso={t('inCorso')} />
      </form>
      <Link to="/recupero-password" className="min-h-tocco content-center underline">
        {t('passwordDimenticata')}
      </Link>
      <p>
        {t('nessunAccount')}{' '}
        <Link to="/registrati" className="underline">
          {t('vaiRegistrazione')}
        </Link>
      </p>
    </RiquadroAccesso>
  );
}
