import {
  schemaAttivazioneDueFattori,
  schemaCodiceDueFattori,
  schemaCodiciBackup,
  type DatiCodiceDueFattori,
} from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useRouter } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../api/client.js';
import { chiaviQuery, querySessione } from '../api/query.js';
import { AvvisoErrore } from '../componenti/AvvisoErrore.js';
import { Campo } from '../componenti/Campo.js';
import {
  AvvisoOk,
  erroriLocali,
  InviaModulo,
  RiquadroAccesso,
  valoriModulo,
  type ErroriCampi,
} from './accesso/comune.js';

/** Modulo con il solo campo `codice`, validato con lo schema dell'api. */
export function ModuloCodice({
  etichetta,
  testo,
  testoInCorso,
  inCorso,
  onCodice,
}: {
  etichetta: string;
  testo: string;
  testoInCorso: string;
  inCorso: boolean;
  onCodice: (dati: DatiCodiceDueFattori) => void;
}) {
  const [campi, setCampi] = useState<ErroriCampi>({});
  function invia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const esito = erroriLocali(schemaCodiceDueFattori, valoriModulo(e.currentTarget));
    if ('codice' in esito && typeof esito.codice === 'string') {
      setCampi({});
      onCodice(esito as DatiCodiceDueFattori);
    } else {
      setCampi(esito as ErroriCampi);
    }
  }
  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-4">
      <Campo
        etichetta={etichetta}
        name="codice"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        errori={campi['codice']}
      />
      <InviaModulo inCorso={inCorso} testo={testo} testoInCorso={testoInCorso} />
    </form>
  );
}

/**
 * F-011: attivazione della verifica in due passaggi (QR + primo codice + codici di backup).
 * Con la 2FA attiva la gestione è nel profilo (F-130). L'obbligo e i controlli sono nell'api.
 */
export function PaginaDueFattori() {
  const { t } = useTranslation('dueFattori');
  const router = useRouter();
  const queryClient = useQueryClient();
  const sessione = useQuery(querySessione);
  const aggiorna = () => queryClient.invalidateQueries({ queryKey: chiaviQuery.me });

  const avvio = useMutation({
    mutationFn: () => api.post('/auth/2fa/attiva', undefined, schemaAttivazioneDueFattori),
  });
  const conferma = useMutation({
    mutationFn: (dati: DatiCodiceDueFattori) =>
      api.post('/auth/2fa/conferma', dati, schemaCodiciBackup),
  });

  if (sessione.isPending) return null;
  if (!sessione.data) {
    return (
      <RiquadroAccesso titolo={t('titolo')} introduzione={t('serveAccesso')}>
        <Link
          to="/accedi"
          search={{ ritorno: undefined }}
          className="min-h-tocco content-center underline"
        >
          {t('vaiAccesso')}
        </Link>
      </RiquadroAccesso>
    );
  }
  const { richiesta, attiva } = sessione.data.dueFattori;

  // Codici di backup appena generati: si mostrano una sola volta.
  if (conferma.data) {
    return (
      <RiquadroAccesso titolo={t('titolo')}>
        <AvvisoOk>{t('attivata')}</AvvisoOk>
        <p>{t('codiciBackup')}</p>
        <ul className="grid grid-cols-2 gap-2 font-mono text-lg" aria-label={t('codiciBackup')}>
          {conferma.data.codiciBackup.map((c) => (
            <li key={c} className="rounded-md bg-neutro-100 px-3 py-2 text-center">
              {c}
            </li>
          ))}
        </ul>
        <Pulsante
          className="w-full"
          onClick={() => {
            void aggiorna().then(() => router.history.push('/'));
          }}
        >
          {t('continua')}
        </Pulsante>
      </RiquadroAccesso>
    );
  }

  // F-130: la gestione della 2FA attiva (nuovi codici di backup, disattivazione) è nel profilo.
  if (attiva) {
    return (
      <RiquadroAccesso titolo={t('titolo')}>
        <AvvisoOk>{t('attiva')}</AvvisoOk>
        <Link to="/profilo" className="min-h-tocco content-center underline">
          {t('gestisciProfilo')}
        </Link>
      </RiquadroAccesso>
    );
  }

  return (
    <RiquadroAccesso titolo={t('titolo')} introduzione={t('introduzione')}>
      {richiesta ? <p className="font-medium">{t('obbligatoria')}</p> : null}
      {avvio.error ? <AvvisoErrore errore={avvio.error} /> : null}
      {avvio.data ? (
        <>
          <p>{t('passo1')}</p>
          <img
            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(avvio.data.qrSvg)}`}
            alt={t('qr')}
            className="mx-auto size-56 bg-white p-2"
          />
          <p>{t('manuale')}</p>
          <p className="break-all rounded-md bg-neutro-100 px-3 py-2 font-mono">
            {avvio.data.segreto}
          </p>
          <p>{t('passo2')}</p>
          {conferma.error ? <AvvisoErrore errore={conferma.error} /> : null}
          <ModuloCodice
            etichetta={t('codice')}
            testo={t('conferma')}
            testoInCorso={t('confermaInCorso')}
            inCorso={conferma.isPending}
            onCodice={(dati) => {
              conferma.mutate(dati);
            }}
          />
        </>
      ) : (
        <Pulsante
          className="w-full"
          disabled={avvio.isPending}
          aria-busy={avvio.isPending}
          onClick={() => {
            avvio.mutate();
          }}
        >
          {avvio.isPending ? t('avvioInCorso') : t('inizia')}
        </Pulsante>
      )}
    </RiquadroAccesso>
  );
}
