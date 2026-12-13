import { REGIONI, type AdempimentoRegionale, type CodiceRegione } from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryProfiloRegionale, useRegionale } from '../../api/regionale.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AvvisoOk } from '../accesso/comune.js';
import { LinkAllegato } from '../compila/CampoAllegato.js';
import { StatoScadenzaDoc } from '../documenti/comune.js';

export const classeCampo =
  'min-h-tocco w-full rounded-md border border-bordo-controllo bg-superficie px-3';
export const nomeRegione = (c: CodiceRegione | null) =>
  REGIONI.find((r) => r.codice === c)?.nome ?? null;

/** F-230: scelta della Regione dell'azienda (avvio e pagina di gestione). */
export function SceltaRegione({
  tenantId,
  attuale,
}: {
  tenantId: string;
  attuale: CodiceRegione | null;
}) {
  const { t } = useTranslation('regionale');
  const id = useId();
  const { impostaRegione } = useRegionale(tenantId);
  const [regione, setRegione] = useState<string>(attuale ?? '');
  function invia(e: FormEvent) {
    e.preventDefault();
    const scelta = REGIONI.find((r) => r.codice === regione);
    if (scelta) impostaRegione.mutate(scelta.codice);
  }
  return (
    <form className="flex flex-col gap-2" aria-label={t('regione')} onSubmit={invia} noValidate>
      <label htmlFor={id} className="font-medium">
        {t('regione')}
      </label>
      <select
        id={id}
        className={classeCampo}
        value={regione}
        onChange={(e) => {
          setRegione(e.target.value);
        }}
      >
        <option value="">{t('sceltaRegione')}</option>
        {REGIONI.map((r) => (
          <option key={r.codice} value={r.codice}>
            {r.nome}
          </option>
        ))}
      </select>
      <Pulsante type="submit" className="self-start" disabled={regione === ''}>
        {t('salvaRegione')}
      </Pulsante>
      {impostaRegione.isSuccess ? <AvvisoOk>{t('regioneSalvata')}</AvvisoOk> : null}
      {impostaRegione.error ? <AvvisoErrore errore={impostaRegione.error} /> : null}
    </form>
  );
}

/** Una voce: titolo, tipo, descrizione, fonte, collegamento, allegato e scadenza. */
export function VoceAdempimento({ tenantId, a }: { tenantId: string; a: AdempimentoRegionale }) {
  const { t } = useTranslation('regionale');
  return (
    <>
      <span className="font-medium">
        {a.titolo}
        <span className="text-sm font-normal text-neutro-700"> · {t(`tipi.${a.tipo}`)}</span>
      </span>
      {a.descrizione ? <p className="text-sm whitespace-pre-line">{a.descrizione}</p> : null}
      {a.fonte ? (
        <span className="text-sm text-neutro-700">{t('fonteDi', { fonte: a.fonte })}</span>
      ) : null}
      {a.scadeIl ? (
        <span className="flex flex-wrap items-center gap-2">
          <StatoScadenzaDoc stato={a.statoScadenza} scadenza={a.scadeIl} />
        </span>
      ) : null}
      <span className="flex flex-wrap gap-4">
        {a.link ? (
          <a
            href={a.link}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-tocco inline-flex items-center underline"
          >
            {t('apriLink')}
          </a>
        ) : null}
        {a.fileId ? (
          <LinkAllegato tenantId={tenantId} fileId={a.fileId} testo={t('apriAllegato')} />
        ) : null}
      </span>
    </>
  );
}

/** F-230: riquadro di sola lettura in Formazione (requisiti attivi della Regione). */
export function RequisitiRegionali({
  tenantId,
  gestisce,
}: {
  tenantId: string;
  gestisce: boolean;
}) {
  const { t } = useTranslation('regionale');
  const profilo = useQuery(queryProfiloRegionale(tenantId));
  const p = profilo.data;
  return (
    <section
      aria-labelledby="requisiti-regionali"
      className="flex flex-col gap-2 rounded-lg bg-superficie p-4"
    >
      <h2 id="requisiti-regionali" className="text-lg font-semibold">
        {t('requisiti')}
      </h2>
      {profilo.error ? <AvvisoErrore errore={profilo.error} /> : null}
      {p ? (
        <>
          <p className="text-sm text-neutro-700">{nomeRegione(p.regione) ?? t('nessunaRegione')}</p>
          {p.adempimenti.length === 0 ? <p>{t('nessunRequisito')}</p> : null}
          <ul className="flex flex-col gap-3">
            {p.adempimenti.map((a) => (
              <li key={a.id} className="flex flex-col gap-1">
                <VoceAdempimento tenantId={tenantId} a={a} />
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {gestisce ? (
        <Link
          to="/t/$tenantId/impostazioni/regione"
          params={{ tenantId }}
          className="min-h-tocco inline-flex items-center self-start underline"
        >
          {t('gestisci')}
        </Link>
      ) : null}
    </section>
  );
}
