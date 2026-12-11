import type { DurataInterna } from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryDurataInterna, useSalvaDurataInterna } from '../../api/etichette-interne.js';
import { queryContesto } from '../../api/query.js';
import { queryRicetta } from '../../api/ricette.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/ricette/$ricettaId/etichetta-interna');

/**
 * F-103: durata interna e conservazione delle preparazioni di una ricetta, stampate sulle
 * etichette interne. Le stabilisce l'azienda: nessun valore proposto.
 */
export function PaginaDurataInterna() {
  const { t } = useTranslation('etichetteInterne');
  const { tenantId, ricettaId } = rotta.useParams();
  const ricetta = useQuery(queryRicetta(tenantId, ricettaId));
  const durata = useQuery(queryDurataInterna(tenantId, ricettaId));
  const contesto = useQuery(queryContesto(tenantId));
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.config_registri.livello ?? 'nessuno',
  );
  const errore = ricetta.error ?? durata.error;
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <h1 className="text-2xl font-bold">
        {t('durata.titolo', { nome: ricetta.data?.nome ?? '' })}
      </h1>
      <Link
        to="/t/$tenantId/impostazioni/ricette"
        params={{ tenantId }}
        className="min-h-tocco self-start underline"
      >
        {t('durata.torna')}
      </Link>
      <p className="text-neutro-700">{t('durata.spiegazione')}</p>
      {errore ? <AvvisoErrore errore={errore} /> : null}
      {durata.data ? (
        <Modulo tenantId={tenantId} ricettaId={ricettaId} d={durata.data} scrive={scrive} />
      ) : null}
    </div>
  );
}

function Modulo({
  tenantId,
  ricettaId,
  d,
  scrive,
}: {
  tenantId: string;
  ricettaId: string;
  d: DurataInterna;
  scrive: boolean;
}) {
  const { t } = useTranslation('etichetteInterne');
  const salva = useSalvaDurataInterna(tenantId, ricettaId);
  const [giorni, setGiorni] = useState(d.giorni === null ? '' : String(d.giorni));
  const [conservazione, setConservazione] = useState(d.conservazione ?? '');
  const [nonValidi, setNonValidi] = useState(false);
  function invia(e: FormEvent) {
    e.preventDefault();
    const n = giorni.trim() === '' ? null : Number(giorni);
    if (n !== null && (!Number.isInteger(n) || n < 0 || n > 3650)) {
      setNonValidi(true);
      return;
    }
    setNonValidi(false);
    salva.mutate({ giorni: n, conservazione: conservazione.trim() || null });
  }
  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-3">
      <fieldset disabled={!scrive} className="flex flex-col gap-3">
        <Campo
          etichetta={t('durata.giorni')}
          type="number"
          inputMode="numeric"
          min={0}
          max={3650}
          value={giorni}
          aiuto={t('durata.aiutoGiorni')}
          errori={nonValidi ? [t('durata.giorniNonValidi')] : undefined}
          onChange={(e) => {
            setGiorni(e.target.value);
          }}
        />
        <Campo
          etichetta={t('durata.conservazione')}
          maxLength={120}
          value={conservazione}
          aiuto={t('durata.aiutoConservazione')}
          onChange={(e) => {
            setConservazione(e.target.value);
          }}
        />
      </fieldset>
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      {salva.isSuccess ? <AvvisoOk>{t('durata.salvata')}</AvvisoOk> : null}
      {scrive ? (
        <InviaModulo
          inCorso={salva.isPending}
          testo={t('durata.salva')}
          testoInCorso={t('durata.salvataggio')}
        />
      ) : null}
    </form>
  );
}
