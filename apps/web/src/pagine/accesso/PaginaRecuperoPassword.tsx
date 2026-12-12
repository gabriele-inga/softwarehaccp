import {
  schemaRecuperoPassword,
  VALIDITA_LINK_ORE,
  type DatiRecuperoPassword,
} from '@haccp/shared';
import { useMutation } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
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

export function PaginaRecuperoPassword() {
  const { t } = useTranslation(['recupero', 'comune']);
  const [campi, setCampi] = useState<ErroriCampi>({});
  const richiedi = useMutation({
    mutationFn: (dati: DatiRecuperoPassword) => api.post('/auth/password/recupero', dati),
  });

  function invia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const esito = erroriLocali(schemaRecuperoPassword, valoriModulo(e.currentTarget));
    if (schemaRecuperoPassword.safeParse(esito).success) {
      setCampi({});
      richiedi.mutate(esito as DatiRecuperoPassword);
    } else {
      setCampi(esito as ErroriCampi);
    }
  }

  return (
    <RiquadroAccesso titolo={t('titolo')} introduzione={t('introduzione')}>
      {richiedi.isSuccess ? (
        <AvvisoOk>
          {t('inviato', {
            durata: t('comune:durataOre', { count: VALIDITA_LINK_ORE.resetPassword }),
          })}
        </AvvisoOk>
      ) : (
        <>
          {richiedi.error ? <AvvisoErrore errore={richiedi.error} /> : null}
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
            <InviaModulo
              inCorso={richiedi.isPending}
              testo={t('invia')}
              testoInCorso={t('inCorso')}
            />
          </form>
        </>
      )}
      <Link
        to="/accedi"
        search={{ ritorno: undefined }}
        className="min-h-tocco content-center font-medium text-accento underline"
      >
        {t('tornaAccesso')}
      </Link>
    </RiquadroAccesso>
  );
}
