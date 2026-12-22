import type { NonConformita } from '@haccp/shared';
import { IndicatoreStato, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useInvioUnico } from '../../api/invio-unico.js';
import { queryVerificaFirma, useVerificaNc } from '../../api/nc.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AreaTesto } from './campi.js';
import { classeSchedaNc, dataOraNc } from './comune.js';

/** F-053: registra l'esito della verifica (in verifica, gestione o flag `A`). */
function ModuloVerifica({ tenantId, nc }: { tenantId: string; nc: NonConformita }) {
  const { t } = useTranslation('nc');
  const verifica = useVerificaNc(tenantId, nc.id);
  const invio = useInvioUnico();
  const [esito, setEsito] = useState<'efficace' | 'non_efficace' | ''>('');
  const [nota, setNota] = useState('');
  return (
    <>
      <fieldset className="flex flex-col gap-1 sm:flex-row sm:gap-6">
        <legend className="sr-only">{t('verifica')}</legend>
        {(['efficace', 'non_efficace'] as const).map((e) => (
          <label key={e} className="flex min-h-tocco items-center gap-3 md:min-h-controllo">
            <input
              type="radio"
              name="esito-verifica"
              className="size-5"
              checked={esito === e}
              onChange={() => {
                setEsito(e);
              }}
            />
            <span>{t(`esiti.${e}`)}</span>
          </label>
        ))}
      </fieldset>
      <AreaTesto etichetta={t('notaVerifica')} valore={nota} onValore={setNota} />
      <Pulsante
        className="md:self-start"
        disabled={!esito || verifica.isPending}
        onClick={() => {
          if (esito) void invio(() => verifica.mutateAsync({ esito, nota: nota.trim() || null }));
        }}
      >
        {t('registraVerifica')}
      </Pulsante>
      {verifica.error ? <AvvisoErrore errore={verifica.error} /> : null}
    </>
  );
}

/**
 * F-053: verifica di efficacia dell'azione correttiva. Una sola sezione per l'esito registrato,
 * il controllo della firma di chiusura e, a chi può, il modulo per registrarla (F-266: prima
 * erano tre riquadri separati).
 */
export function VerificaNc({ tenantId, nc }: { tenantId: string; nc: NonConformita }) {
  const { t } = useTranslation('nc');
  const firma = useQuery({
    ...queryVerificaFirma(tenantId, nc.firmaChiusuraId ?? ''),
    enabled: nc.firmaChiusuraId !== null,
  });
  if (!nc.esitoVerifica && !nc.firmaChiusuraId && !nc.permessi.verifica) return null;
  return (
    <section className={classeSchedaNc} aria-label={t('verifica')}>
      <h2 className="text-titolo-sezione">{t('verifica')}</h2>
      {nc.esitoVerifica ? (
        <p>
          {t('esitoVerifica', {
            esito: t(`esiti.${nc.esitoVerifica}`),
            nome: nc.verificataDa?.nome ?? '',
            quando: nc.verificataIl ? dataOraNc(nc.verificataIl) : '',
          })}
        </p>
      ) : null}
      {firma.data ? (
        <IndicatoreStato
          stato={firma.data.valida ? 'ok' : 'critico'}
          className="items-start self-start text-left whitespace-normal"
        >
          {firma.data.valida ? t('firmaValida') : t('firmaNonValida')}
        </IndicatoreStato>
      ) : null}
      {nc.permessi.verifica ? <ModuloVerifica tenantId={tenantId} nc={nc} /> : null}
    </section>
  );
}
