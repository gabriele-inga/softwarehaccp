import {
  CODICE_EMAIL,
  schemaCodiceEmail,
  schemaLogin,
  schemaRispostaLogin,
  type DatiCodiceEmail,
  type DatiLogin,
  type RispostaLogin,
} from '@haccp/shared';
import { Avviso, Pulsante } from '@haccp/ui';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link, useRouter } from '@tanstack/react-router';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { dimenticaSessioneScaduta, leggiSessioneScaduta, PERCORSO_ACCESSO } from '../../accesso.js';
import { ciSonoBozze } from '../../api/bozza-locale.js';
import { api } from '../../api/client.js';
import { ErroreApi } from '../../api/errori.js';
import { chiaviQuery } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import {
  AvvisoOk,
  erroriLocali,
  InviaModulo,
  RiquadroAccesso,
  valoriModulo,
  type ErroriCampi,
} from './comune.js';
import { riferimenti } from '../../offline/riferimenti.js';
import { mostraSchermataAvvio } from '../../schermata-avvio.js';

const rotta = getRouteApi(PERCORSO_ACCESSO);

export function PaginaAccedi() {
  const { t } = useTranslation('accesso');
  const { ritorno } = rotta.useSearch();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [campi, setCampi] = useState<ErroriCampi>({});
  // F-236: password corretta, serve il codice inviato per email.
  const [serveCodice, setServeCodice] = useState(false);
  // F-401: arrivati qui perché la sessione è scaduta (e con che cosa tenuto da parte).
  const [scaduta] = useState(() => {
    const s = leggiSessioneScaduta();
    return s ? { datiTenuti: s.datiTenuti || ciSonoBozze() } : null;
  });
  useEffect(dimenticaSessioneScaduta, []);

  async function entrato(esito: RispostaLogin) {
    if (esito.esito === 'codice_richiesto') {
      setCampi({});
      setServeCodice(true);
      return;
    }
    // F-270: si apre dal pulsante premuto e copre l'attesa della prima pagina.
    const coperto = mostraSchermataAvvio(document.querySelector('main button[type="submit"]'));
    // F-095: i dati di riferimento salvati sul dispositivo erano della sessione precedente.
    await riferimenti.svuota();
    // `all`: aprendo il software da `/` la risposta «nessuna sessione» è già in memoria ma non in
    // uso, e senza richiederla la pagina iniziale rimanderebbe qui.
    await queryClient.invalidateQueries({ queryKey: chiaviQuery.me, refetchType: 'all' });
    await coperto;
    router.history.push(ritorno ?? '/');
  }

  const accedi = useMutation({
    mutationFn: (dati: DatiLogin) => api.post('/auth/login', dati, schemaRispostaLogin),
    onSuccess: entrato,
  });
  // Sfida scaduta, troppi tentativi o invii, verifica bloccata: si riparte da email e password.
  const ricomincia = (e: unknown) => {
    if (
      e instanceof ErroreApi &&
      (e.codice === 'SFIDA_NON_VALIDA' || e.codice === 'ACCOUNT_BLOCCATO')
    ) {
      setServeCodice(false);
    }
  };
  const verifica = useMutation({
    mutationFn: (dati: DatiCodiceEmail) =>
      api.post('/auth/codice/verifica', dati, schemaRispostaLogin),
    onSuccess: entrato,
    onError: ricomincia,
  });
  const reinvia = useMutation({
    mutationFn: () => api.post('/auth/codice/reinvia', {}),
    onMutate: () => {
      verifica.reset();
    },
    onError: ricomincia,
  });

  function inviaCodice(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const esito = erroriLocali(schemaCodiceEmail, valoriModulo(e.currentTarget));
    if ('codice' in esito && typeof esito.codice === 'string') {
      setCampi({});
      reinvia.reset();
      verifica.mutate(esito as DatiCodiceEmail);
    } else {
      setCampi(esito as ErroriCampi);
    }
  }

  if (serveCodice) {
    return (
      // key: senza, React riuserebbe il campo email come campo del codice.
      <RiquadroAccesso
        key="codice"
        titolo={t('titoloCodice')}
        introduzione={t('introduzioneCodice', { minuti: CODICE_EMAIL.validitaMinuti })}
      >
        {verifica.error ? <AvvisoErrore errore={verifica.error} /> : null}
        {reinvia.error ? <AvvisoErrore errore={reinvia.error} /> : null}
        {reinvia.isSuccess ? <AvvisoOk>{t('reinviato')}</AvvisoOk> : null}
        <form noValidate onSubmit={inviaCodice} className="flex flex-col gap-4">
          <Campo
            etichetta={t('codice', { cifre: CODICE_EMAIL.cifre })}
            name="codice"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={CODICE_EMAIL.cifre + 2}
            autoCapitalize="off"
            spellCheck={false}
            autoFocus
            required
            errori={campi['codice']}
          />
          <InviaModulo
            inCorso={verifica.isPending}
            testo={t('verifica')}
            testoInCorso={t('inCorso')}
          />
        </form>
        <div className="flex flex-col gap-1">
          <p className="text-sm text-neutro-600">{t('nonArrivato')}</p>
          <Pulsante
            type="button"
            variante="secondario"
            disabled={reinvia.isPending}
            aria-busy={reinvia.isPending}
            onClick={() => {
              reinvia.mutate();
            }}
          >
            {reinvia.isPending ? t('reinvioInCorso') : t('reinvia')}
          </Pulsante>
        </div>
        <Pulsante
          type="button"
          variante="fantasma"
          onClick={() => {
            verifica.reset();
            reinvia.reset();
            setServeCodice(false);
          }}
        >
          {t('altroAccount')}
        </Pulsante>
      </RiquadroAccesso>
    );
  }

  function invia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const esito = erroriLocali(schemaLogin, valoriModulo(e.currentTarget));
    if ('email' in esito && typeof esito.email === 'string' && 'password' in esito) {
      setCampi({});
      verifica.reset();
      reinvia.reset();
      accedi.mutate(esito as DatiLogin);
    } else {
      setCampi(esito as ErroriCampi);
    }
  }

  return (
    <RiquadroAccesso key="password" titolo={t('titolo')} introduzione={t('introduzione')}>
      {scaduta ? (
        <Avviso tono="attenzione" role="status">
          <div className="flex flex-col gap-1">
            <p>{t('sessioneScaduta')}</p>
            {scaduta.datiTenuti ? <p>{t('datiTenuti')}</p> : null}
          </div>
        </Avviso>
      ) : null}
      {accedi.error ? <AvvisoErrore errore={accedi.error} /> : null}
      {verifica.error ? <AvvisoErrore errore={verifica.error} /> : null}
      {reinvia.error ? <AvvisoErrore errore={reinvia.error} /> : null}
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
          segreto="password"
          autoComplete="current-password"
          required
          errori={campi['password']}
        />
        <InviaModulo inCorso={accedi.isPending} testo={t('entra')} testoInCorso={t('inCorso')} />
      </form>
      <Link
        to="/recupero-password"
        className="min-h-tocco content-center font-medium text-accento underline"
      >
        {t('passwordDimenticata')}
      </Link>
      <p>
        {t('nessunAccount')}{' '}
        <Link
          to="/registrati"
          search={{ ritorno, email: undefined }}
          className="font-medium text-accento underline"
        >
          {t('vaiRegistrazione')}
        </Link>
      </p>
    </RiquadroAccesso>
  );
}
