import {
  PASSWORD_MIN,
  schemaRegistrazione,
  schemaRispostaRegistrazione,
  type DatiRegistrazione,
} from '@haccp/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link, useRouter } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { chiaviQuery } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import {
  AvvisoOk,
  erroriLocali,
  erroriServer,
  InviaModulo,
  RiquadroAccesso,
  valoriModulo,
  type ErroriCampi,
} from './comune.js';
import { LinkLegali } from '../legale/comune.js';

const rotta = getRouteApi('/registrati');

export function PaginaRegistrati() {
  const { t } = useTranslation('registrazione');
  const { ritorno, email, invito } = rotta.useSearch();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [campi, setCampi] = useState<ErroriCampi>({});

  const registra = useMutation({
    mutationFn: (dati: DatiRegistrazione) =>
      api.post('/auth/registrazione', dati, schemaRispostaRegistrazione),
    onSuccess: async (risposta) => {
      // F-406: senza invito nessuna sessione (con o senza account): si resta qui con il messaggio
      // e il primo accesso parte dal link di conferma.
      if ('esito' in risposta) return;
      // `all` come dopo l'accesso: la risposta «nessuna sessione» può essere già in memoria.
      await queryClient.invalidateQueries({ queryKey: chiaviQuery.me, refetchType: 'all' });
      router.history.push(ritorno ?? '/');
    },
  });

  function invia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const valori = valoriModulo(e.currentTarget);
    const { cognome, ...resto } = valori;
    const esito = erroriLocali(schemaRegistrazione, cognome ? valori : resto);
    if (schemaRegistrazione.safeParse(esito).success) {
      setCampi({});
      registra.mutate({ ...(esito as DatiRegistrazione), ...(invito ? { invito } : {}) });
    } else {
      setCampi(esito as ErroriCampi);
    }
  }

  const errori = { ...erroriServer(registra.error), ...campi };
  if (registra.data && 'esito' in registra.data) {
    return (
      <RiquadroAccesso titolo={t('titolo')}>
        <AvvisoOk>{t('emailInviata')}</AvvisoOk>
        <Link
          to="/accedi"
          search={{ ritorno }}
          className="min-h-tocco content-center font-medium text-accento underline"
        >
          {t('vaiAccesso')}
        </Link>
      </RiquadroAccesso>
    );
  }
  return (
    <RiquadroAccesso titolo={t('titolo')} introduzione={t('introduzione')}>
      {registra.error ? <AvvisoErrore errore={registra.error} /> : null}
      <form noValidate onSubmit={invia} className="flex flex-col gap-4">
        <Campo
          etichetta={t('nome')}
          name="nome"
          autoComplete="given-name"
          required
          errori={errori['nome']}
        />
        <Campo
          etichetta={t('cognome')}
          name="cognome"
          autoComplete="family-name"
          errori={errori['cognome']}
        />
        <Campo
          etichetta={t('email')}
          name="email"
          type="email"
          defaultValue={email}
          autoComplete="email"
          inputMode="email"
          required
          errori={errori['email']}
        />
        <Campo
          etichetta={t('password')}
          name="password"
          segreto="password"
          autoComplete="new-password"
          aiuto={t('aiutoPassword', { min: PASSWORD_MIN })}
          required
          errori={errori['password']}
        />
        <LinkLegali />
        <InviaModulo inCorso={registra.isPending} testo={t('crea')} testoInCorso={t('inCorso')} />
      </form>
      <p>
        {t('haiGiaAccount')}{' '}
        <Link
          to="/accedi"
          search={{ ritorno: undefined }}
          className="font-medium text-accento underline"
        >
          {t('vaiAccesso')}
        </Link>
      </p>
    </RiquadroAccesso>
  );
}
