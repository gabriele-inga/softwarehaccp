import {
  BLOCCO_ACCESSI_ACCOUNT,
  CODICE_EMAIL,
  schemaCodiceEmail,
  schemaLogin,
  schemaRispostaLogin,
  type DatiCodiceEmail,
  type DatiLogin,
  type RispostaLogin,
  VALIDITA_LINK_ORE,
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

/** Dall'avviso sui tentativi rimasti in poi (prima del blocco dell'account). */
const AVVISO_DA_TENTATIVI_RIMASTI = 5;

/** Attesa in secondi di un 429 (`dettagli.riprovaTraSecondi` dell'api); null se non è un 429. */
function attesaSecondi(e: unknown): number | null {
  if (!(e instanceof ErroreApi) || e.stato !== 429) return null;
  const d = e.dettagli as { riprovaTraSecondi?: unknown } | undefined;
  return typeof d?.riprovaTraSecondi === 'number' ? d.riprovaTraSecondi : 0;
}

/**
 * F-402 (B-17): blocco dei tentativi con il tempo vero (in minuti, per eccesso) e la proposta di
 * reimpostare la password.
 */
function AvvisoBlocco({ secondi }: { secondi: number }) {
  const { t } = useTranslation('accesso');
  const minuti = Math.max(1, Math.ceil(secondi / 60));
  return (
    <Avviso tono="critico" role="alert">
      <p>{t('bloccato', { count: minuti })}</p>
      <p>
        {t('bloccatoRecupero')}
        <Link to="/recupero-password" className="font-medium text-accento underline">
          {t('recuperaPassword')}
        </Link>
      </p>
    </Avviso>
  );
}

/**
 * F-406: password giusta ma indirizzo non ancora confermato. Il pulsante chiede un nuovo link
 * per l'email scritta (la risposta dell'api è sempre la stessa).
 */
function AvvisoNonConfermata({ email }: { email: string }) {
  const { t } = useTranslation(['accesso', 'comune']);
  const rimanda = useMutation({
    mutationFn: () => api.post('/auth/email/reinvia', { email }),
  });
  return (
    <Avviso tono="attenzione" role="alert">
      <div className="flex flex-col gap-2">
        <p>{t('nonConfermata')}</p>
        {rimanda.isSuccess ? (
          <p role="status">
            {t('linkRimandato', {
              durata: t('comune:durataOre', { count: VALIDITA_LINK_ORE.verificaEmail }),
            })}
          </p>
        ) : (
          <Pulsante
            type="button"
            variante="secondario"
            disabled={rimanda.isPending}
            aria-busy={rimanda.isPending}
            onClick={() => {
              rimanda.mutate();
            }}
          >
            {rimanda.isPending ? t('reinvioInCorso') : t('rimandaEmail')}
          </Pulsante>
        )}
        {rimanda.error ? <AvvisoErrore errore={rimanda.error} /> : null}
      </div>
    </Avviso>
  );
}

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
  // F-402: login sbagliati di fila da questa pagina, per email (il server conta anche gli altri
  // dispositivi: è un avviso, non il conteggio esatto).
  const [sbagliati, setSbagliati] = useState<{ email: string; n: number }>({ email: '', n: 0 });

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
    onSuccess: async (esito) => {
      setSbagliati({ email: '', n: 0 });
      await entrato(esito);
    },
    onError: (e, dati) => {
      if (e instanceof ErroreApi && e.codice === 'CREDENZIALI_NON_VALIDE') {
        setSbagliati((p) => ({ email: dati.email, n: p.email === dati.email ? p.n + 1 : 1 }));
      }
    },
  });
  const rimasti = BLOCCO_ACCESSI_ACCOUNT.tentativi - sbagliati.n;
  const attesaAccesso = attesaSecondi(accedi.error);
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
      {attesaAccesso !== null ? (
        <AvvisoBlocco secondi={attesaAccesso} />
      ) : accedi.error instanceof ErroreApi &&
        accedi.error.codice === 'EMAIL_NON_CONFERMATA' &&
        accedi.variables ? (
        <AvvisoNonConfermata key={accedi.variables.email} email={accedi.variables.email} />
      ) : accedi.error ? (
        <AvvisoErrore errore={accedi.error} />
      ) : null}
      {attesaAccesso === null && rimasti > 0 && rimasti <= AVVISO_DA_TENTATIVI_RIMASTI ? (
        <Avviso tono="attenzione" role="status">
          <p>{t('tentativiRimasti', { count: rimasti, minuti: BLOCCO_ACCESSI_ACCOUNT.minuti })}</p>
        </Avviso>
      ) : null}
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
          search={{ ritorno, email: undefined, invito: undefined }}
          className="font-medium text-accento underline"
        >
          {t('vaiRegistrazione')}
        </Link>
      </p>
    </RiquadroAccesso>
  );
}
