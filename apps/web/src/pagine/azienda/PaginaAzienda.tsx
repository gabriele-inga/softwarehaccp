import {
  schemaAzienda,
  schemaModificaAzienda,
  type Azienda,
  type DatiModificaAzienda,
} from '@haccp/shared';
import {
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
  Scheda,
  variantiPulsante,
} from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useId, useState, type ChangeEvent, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { caricaFile, queryUrlFile } from '../../api/file.js';
import { chiaviQuery, queryAzienda, queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import {
  AvvisoOk,
  erroriLocali,
  erroriServer,
  valoriModulo,
  type ErroriCampi,
} from '../accesso/comune.js';
import { CampiAzienda } from './campi.js';
import { VerificaAccesso } from './VerificaAccesso.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/azienda');

function Logo({ tenantId, fileId }: { tenantId: string; fileId: string }) {
  const { t } = useTranslation('azienda');
  const { data } = useQuery(queryUrlFile(tenantId, fileId));
  return data ? (
    <img src={data.url} alt={t('logoAlt')} className="max-h-24 max-w-48 object-contain" />
  ) : null;
}

/**
 * F-017: anagrafica dell'azienda; modificabile solo con `anagrafica: gestione`. F-270: dati a
 * sinistra, logo e verifica dell'accesso a destra.
 */
export function PaginaAzienda() {
  const { t } = useTranslation('azienda');
  const { tenantId } = rotta.useParams();
  const queryClient = useQueryClient();
  const azienda = useQuery(queryAzienda(tenantId));
  const contesto = useQuery(queryContesto(tenantId));
  const [campi, setCampi] = useState<ErroriCampi>({});
  const idLogo = useId();

  const aggiorna = (dopo: Azienda) => {
    queryClient.setQueryData(chiaviQuery.azienda(tenantId), dopo);
    return queryClient.invalidateQueries({ queryKey: chiaviQuery.me });
  };
  const salva = useMutation({
    mutationFn: (dati: DatiModificaAzienda) =>
      api.patch(`/t/${encodeURIComponent(tenantId)}/azienda`, dati, schemaAzienda),
    onSuccess: aggiorna,
  });
  const logo = useMutation({
    mutationFn: async (file: File | null) => {
      const logoFileId = file
        ? (await caricaFile(tenantId, file, { funzionalita: 'anagrafica', sedeId: null })).id
        : null;
      return api.patch(`/t/${encodeURIComponent(tenantId)}/azienda`, { logoFileId }, schemaAzienda);
    },
    onSuccess: aggiorna,
  });

  if (azienda.error) {
    return (
      <ContenitorePagina larghezza="stretta">
        <IntestazionePagina titolo={t('titolo')} />
        <AvvisoErrore errore={azienda.error} />
      </ContenitorePagina>
    );
  }
  if (!azienda.data || !contesto.data) {
    return (
      <ContenitorePagina larghezza="stretta">
        <IntestazionePagina titolo={t('titolo')} />
        <p role="status">{t('caricamento')}</p>
      </ContenitorePagina>
    );
  }
  const modificabile = contesto.data.permessi.anagrafica.livello === 'gestione';
  const dati = azienda.data;

  function invia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const valori = valoriModulo(e.currentTarget);
    if (schemaModificaAzienda.safeParse(valori).success) {
      setCampi({});
      salva.mutate(valori as DatiModificaAzienda);
    } else {
      setCampi(erroriLocali(schemaModificaAzienda, valori) as ErroriCampi);
    }
  }

  function sceltoLogo(e: ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    if (file) logo.mutate(file);
    e.currentTarget.value = '';
  }

  const errori = { ...erroriServer(salva.error), ...campi };
  return (
    <ContenitorePagina larghezza="larga">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={t('stato', { stato: t(`stati.${dati.stato}`) })}
      />
      {modificabile ? null : <p>{t('soloLettura')}</p>}
      {salva.isSuccess ? <AvvisoOk>{t('salvato')}</AvvisoOk> : null}
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Scheda>
          <form
            noValidate
            aria-label={t('titolo')}
            onSubmit={invia}
            className="flex flex-col gap-4"
          >
            <CampiAzienda errori={errori} valori={dati} disabilitati={!modificabile} />
            {modificabile ? (
              <Pulsante
                type="submit"
                className="md:min-w-40 md:self-end"
                disabled={salva.isPending}
                aria-busy={salva.isPending}
              >
                {salva.isPending ? t('salvataggioInCorso') : t('salva')}
              </Pulsante>
            ) : null}
          </form>
        </Scheda>

        <div className="flex flex-col gap-4">
          <Scheda role="region" aria-labelledby={`${idLogo}-titolo`}>
            <h2 id={`${idLogo}-titolo`} className="text-titolo-sezione">
              {t('logo')}
            </h2>
            {dati.logoFileId ? (
              <Logo tenantId={tenantId} fileId={dati.logoFileId} />
            ) : (
              <p className="text-neutro-600">{t('nessunLogo')}</p>
            )}
            {logo.error ? <AvvisoErrore errore={logo.error} /> : null}
            {logo.isPending ? <p role="status">{t('caricamentoLogo')}</p> : null}
            {modificabile ? (
              <div className="flex flex-col gap-2 sm:flex-row">
                <label
                  htmlFor={idLogo}
                  className={variantiPulsante({
                    variante: 'secondario',
                    className: 'cursor-pointer',
                  })}
                >
                  {t('caricaLogo')}
                </label>
                <input
                  id={idLogo}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  aria-describedby={`${idLogo}-aiuto`}
                  disabled={logo.isPending}
                  onChange={sceltoLogo}
                />
                {dati.logoFileId ? (
                  <Pulsante
                    variante="secondario"
                    disabled={logo.isPending}
                    onClick={() => {
                      logo.mutate(null);
                    }}
                  >
                    {t('rimuoviLogo')}
                  </Pulsante>
                ) : null}
              </div>
            ) : null}
            <p id={`${idLogo}-aiuto`} className="text-sm text-neutro-600">
              {t('aiutoLogo')}
            </p>
          </Scheda>
          {contesto.data.permessi.utenti.livello === 'nessuno' ? null : (
            <VerificaAccesso
              tenantId={tenantId}
              modificabile={contesto.data.permessi.utenti.livello === 'gestione'}
            />
          )}
        </div>
      </div>
    </ContenitorePagina>
  );
}
