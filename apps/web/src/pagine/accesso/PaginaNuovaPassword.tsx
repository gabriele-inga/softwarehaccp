import { PASSWORD_MIN, schemaNuovaPassword, type DatiNuovaPassword } from '@haccp/shared';
import { useMutation } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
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

const rotta = getRouteApi('/nuova-password');

export function PaginaNuovaPassword() {
  const { t } = useTranslation('nuovaPassword');
  const { token } = rotta.useSearch();
  const [campi, setCampi] = useState<ErroriCampi>({});
  const salva = useMutation({
    mutationFn: (dati: DatiNuovaPassword) => api.post('/auth/password/reimposta', dati),
  });

  function invia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { password = '', conferma = '' } = valoriModulo(e.currentTarget);
    const esito = erroriLocali(schemaNuovaPassword, { token, password });
    if (!schemaNuovaPassword.safeParse(esito).success) {
      setCampi(esito as ErroriCampi);
      return;
    }
    if (password !== conferma) {
      setCampi({ conferma: [t('diverse')] });
      return;
    }
    setCampi({});
    salva.mutate(esito as DatiNuovaPassword);
  }

  if (!token) {
    return (
      <RiquadroAccesso titolo={t('titolo')}>
        <p>{t('mancaCollegamento')}</p>
        <Link
          to="/recupero-password"
          className="min-h-tocco content-center font-medium text-accento underline"
        >
          {t('nuovaRichiesta')}
        </Link>
      </RiquadroAccesso>
    );
  }

  const errori = { ...erroriServer(salva.error), ...campi };
  return (
    <RiquadroAccesso titolo={t('titolo')}>
      {salva.isSuccess ? (
        <>
          <AvvisoOk>{t('completato')}</AvvisoOk>
          <Link
            to="/accedi"
            search={{ ritorno: undefined }}
            className="min-h-tocco content-center font-medium text-accento underline"
          >
            {t('vaiAccesso')}
          </Link>
        </>
      ) : (
        <>
          {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
          <form noValidate onSubmit={invia} className="flex flex-col gap-4">
            <Campo
              etichetta={t('password')}
              name="password"
              segreto="password"
              autoComplete="new-password"
              aiuto={t('aiutoPassword', { min: PASSWORD_MIN })}
              required
              errori={errori['password']}
            />
            <Campo
              etichetta={t('conferma')}
              name="conferma"
              segreto="password"
              autoComplete="new-password"
              required
              errori={errori['conferma']}
            />
            <InviaModulo inCorso={salva.isPending} testo={t('salva')} testoInCorso={t('inCorso')} />
          </form>
          {salva.error ? (
            <Link
              to="/recupero-password"
              className="min-h-tocco content-center font-medium text-accento underline"
            >
              {t('nuovaRichiesta')}
            </Link>
          ) : null}
        </>
      )}
    </RiquadroAccesso>
  );
}
