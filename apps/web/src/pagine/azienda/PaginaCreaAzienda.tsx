import { schemaAzienda, schemaNuovaAzienda, type DatiNuovaAzienda } from '@haccp/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { chiaviQuery } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import {
  erroriLocali,
  erroriServer,
  InviaModulo,
  RiquadroAccesso,
  valoriModulo,
  type ErroriCampi,
} from '../accesso/comune.js';
import { CampiAzienda } from './campi.js';
import { LinkLegali } from '../legale/comune.js';

/** F-017: "Crea la tua azienda" (chi la crea ne diventa Amministratore). */
export function PaginaCreaAzienda() {
  const { t } = useTranslation('azienda');
  const router = useRouter();
  const queryClient = useQueryClient();
  const [campi, setCampi] = useState<ErroriCampi>({});

  const crea = useMutation({
    mutationFn: (dati: DatiNuovaAzienda) => api.post('/tenant', dati, schemaAzienda),
    onSuccess: async (azienda) => {
      await queryClient.invalidateQueries({ queryKey: chiaviQuery.me });
      // F-025: dopo la creazione si prosegue con l'avvio guidato.
      router.history.push(`/t/${azienda.id}/avvio`);
    },
  });

  function invia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const valori = valoriModulo(e.currentTarget);
    const esito = erroriLocali(schemaNuovaAzienda, valori);
    if (schemaNuovaAzienda.safeParse(valori).success) {
      setCampi({});
      crea.mutate(valori as DatiNuovaAzienda);
    } else {
      setCampi(esito as ErroriCampi);
    }
  }

  const errori = { ...erroriServer(crea.error), ...campi };
  return (
    <RiquadroAccesso titolo={t('titoloCrea')} introduzione={t('introduzioneCrea')}>
      {crea.error ? <AvvisoErrore errore={crea.error} /> : null}
      <form noValidate onSubmit={invia} className="flex flex-col gap-4">
        <CampiAzienda errori={errori} />
        <LinkLegali introduzione />
        <InviaModulo
          inCorso={crea.isPending}
          testo={t('crea')}
          testoInCorso={t('creazioneInCorso')}
        />
      </form>
    </RiquadroAccesso>
  );
}
