import {
  schemaCodiceDueFattori,
  schemaLogin,
  schemaRispostaLogin,
  type DatiCodiceDueFattori,
  type DatiLogin,
  type RispostaLogin,
} from '@haccp/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link, useRouter } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { PERCORSO_ACCESSO, PERCORSO_DUE_FATTORI } from '../../accesso.js';
import { api } from '../../api/client.js';
import { ErroreApi } from '../../api/errori.js';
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
import { riferimenti } from '../../offline/riferimenti.js';

const rotta = getRouteApi(PERCORSO_ACCESSO);

export function PaginaAccedi() {
  const { t } = useTranslation('accesso');
  const { ritorno } = rotta.useSearch();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [campi, setCampi] = useState<ErroriCampi>({});
  // F-011: password corretta, serve il codice della verifica in due passaggi.
  const [serveCodice, setServeCodice] = useState(false);

  async function entrato(esito: RispostaLogin) {
    if (esito.esito === 'codice_richiesto') {
      setCampi({});
      setServeCodice(true);
      return;
    }
    // F-095: i dati di riferimento salvati sul dispositivo erano della sessione precedente.
    await riferimenti.svuota();
    await queryClient.invalidateQueries({ queryKey: chiaviQuery.me });
    // Attivazione forzata della 2FA per Amministratore e Consulente.
    router.history.push(esito.attivaDueFattori ? PERCORSO_DUE_FATTORI : (ritorno ?? '/'));
  }

  const accedi = useMutation({
    mutationFn: (dati: DatiLogin) => api.post('/auth/login', dati, schemaRispostaLogin),
    onSuccess: entrato,
  });
  const verifica = useMutation({
    mutationFn: (dati: DatiCodiceDueFattori) =>
      api.post('/auth/2fa/verifica', dati, schemaRispostaLogin),
    onSuccess: entrato,
    onError: (e) => {
      // Sfida scaduta o troppi tentativi: si riparte da email e password.
      if (e instanceof ErroreApi && e.codice === 'SFIDA_NON_VALIDA') setServeCodice(false);
    },
  });

  function inviaCodice(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const esito = erroriLocali(schemaCodiceDueFattori, valoriModulo(e.currentTarget));
    if ('codice' in esito && typeof esito.codice === 'string') {
      setCampi({});
      verifica.mutate(esito as DatiCodiceDueFattori);
    } else {
      setCampi(esito as ErroriCampi);
    }
  }

  if (serveCodice) {
    return (
      <RiquadroAccesso titolo={t('titoloCodice')} introduzione={t('introduzioneCodice')}>
        {verifica.error ? <AvvisoErrore errore={verifica.error} /> : null}
        <form noValidate onSubmit={inviaCodice} className="flex flex-col gap-4">
          <Campo
            etichetta={t('codice')}
            aiuto={t('aiutoCodice')}
            name="codice"
            autoComplete="one-time-code"
            autoCapitalize="off"
            spellCheck={false}
            required
            errori={campi['codice']}
          />
          <InviaModulo
            inCorso={verifica.isPending}
            testo={t('verifica')}
            testoInCorso={t('inCorso')}
          />
        </form>
      </RiquadroAccesso>
    );
  }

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
      {verifica.error ? <AvvisoErrore errore={verifica.error} /> : null}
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
        <Link to="/registrati" search={{ ritorno, email: undefined }} className="underline">
          {t('vaiRegistrazione')}
        </Link>
      </p>
    </RiquadroAccesso>
  );
}
