import type { Compilazione, EsitoRegistrazione } from '@haccp/shared';
import { classi, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryPlanimetria } from '../../api/infestanti.js';
import { queryCompilazione, useRegistra, type InCoda } from '../../api/registrazioni.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { DdtRicevimento } from '../lotti/DdtRicevimento.js';
import { LottiRicevimento } from '../lotti/LottiRicevimento.js';
import { ModuloCompilazione, RiepilogoLimiti } from './ModuloCompilazione.js';

const rotta = getRouteApi('/t/$tenantId/compila/$puntoId');

function Esito({
  tenantId,
  esito,
  onNuova,
  sedeRicevimento,
}: {
  tenantId: string;
  esito: EsitoRegistrazione;
  onNuova: () => void;
  /** F-139: sede del ricevimento merci, per registrare i lotti della consegna. */
  sedeRicevimento: string | null;
}) {
  const { t } = useTranslation('compila');
  const fuori = esito.esito === 'non_conforme';
  return (
    <div className="flex flex-col gap-4">
      <div
        role="status"
        className={classi(
          'flex items-start gap-2 rounded-md px-3 py-3 text-lg font-semibold',
          fuori ? 'bg-stato-critico-sfondo text-stato-critico' : 'bg-stato-ok-sfondo text-stato-ok',
        )}
      >
        <span aria-hidden="true">{fuori ? '✕' : '✓'}</span>
        <p>{fuori ? t('salvataFuoriLimite') : t('salvataNelLimiti')}</p>
      </div>
      <Link
        to="/t/$tenantId/registri/$registrazioneId"
        params={{ tenantId, registrazioneId: esito.id }}
        className="min-h-tocco content-center self-start underline"
      >
        {t('vediRegistrazione')}
      </Link>
      {sedeRicevimento ? (
        <>
          <LottiRicevimento
            tenantId={tenantId}
            sedeId={sedeRicevimento}
            registrazioneId={esito.id}
          />
          <DdtRicevimento tenantId={tenantId} sedeId={sedeRicevimento} registrazioneId={esito.id} />
        </>
      ) : null}
      {esito.ncId ? (
        <p className="flex flex-wrap items-center gap-2">
          <span>{t('ncAperta')}</span>
          <Link
            to="/t/$tenantId/nc/$ncId"
            params={{ tenantId, ncId: esito.ncId }}
            className="min-h-tocco content-center font-semibold underline"
          >
            {t('vediNc')}
          </Link>
        </p>
      ) : null}
      <Pulsante asChild dimensione="grande">
        <Link to="/t/$tenantId" params={{ tenantId }}>
          {t('indietro')}
        </Link>
      </Pulsante>
      <Pulsante variante="secondario" dimensione="grande" onClick={onNuova}>
        {t('nuova')}
      </Pulsante>
    </div>
  );
}

/** F-156: planimetria della sede, aperta a richiesta, per trovare la postazione. */
function PlanimetriaPostazioni({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('compila');
  const planimetria = useQuery(queryPlanimetria(tenantId, sedeId));
  const url = planimetria.data?.url;
  if (!url) return null;
  return (
    <details className="rounded-lg bg-white p-3">
      <summary className="min-h-tocco cursor-pointer content-center font-medium">
        {t('planimetria')}
      </summary>
      <a href={url} target="_blank" rel="noreferrer" className="mt-2 block">
        <img
          src={url}
          alt={t('planimetriaAlt')}
          className="w-full rounded-md border border-neutro-300 object-contain"
        />
      </a>
    </details>
  );
}

function Modulo({
  tenantId,
  dati,
  onSalvata,
}: {
  tenantId: string;
  dati: Compilazione;
  onSalvata: (e: EsitoRegistrazione | InCoda) => void;
}) {
  const registra = useRegistra(tenantId, dati.sedeId, dati.nome);
  // Stesso id per i nuovi tentativi dopo un errore di rete: l'api non crea doppioni.
  const [id] = useState(() => crypto.randomUUID());
  return (
    <ModuloCompilazione
      tenantId={tenantId}
      dati={dati}
      inCorso={registra.isPending}
      errore={registra.error}
      onConferma={({ valori, azioneCorrettiva }) => {
        registra.mutate(
          {
            id,
            puntoId: dati.puntoId,
            eseguitaIl: new Date().toISOString(),
            valori,
            azioneCorrettiva,
          },
          { onSuccess: onSalvata },
        );
      }}
    />
  );
}

/**
 * F-033: compilazione rapida di un punto di controllo (docs/07 W-02), generata dai campi del
 * modello: tastierino numerico con la virgola, esito nei/fuori limite mentre si digita, azione
 * correttiva obbligatoria se fuori limite (predefinite dal consulente + "Altro").
 */
export function PaginaCompila() {
  const { t } = useTranslation('compila');
  const { tenantId, puntoId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const dati = useQuery({
    ...queryCompilazione(tenantId, sede?.id ?? '', puntoId),
    enabled: sede !== undefined,
  });
  const [salvata, setSalvata] = useState<EsitoRegistrazione | InCoda | null>(null);
  const [giro, setGiro] = useState(0);
  const d = dati.data;

  return (
    <div className="mx-auto flex max-w-md flex-col gap-4">
      <header className="flex items-start gap-2">
        <Link
          to="/t/$tenantId"
          params={{ tenantId }}
          aria-label={t('indietro')}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-100"
        >
          <ArrowLeft aria-hidden="true" className="size-6" />
        </Link>
        <div className="flex min-w-0 flex-col">
          <h1 className="text-2xl font-bold">{d?.nome ?? '…'}</h1>
          {d?.locale ? <p className="text-neutro-700">{d.locale}</p> : null}
        </div>
      </header>
      {dati.error ? <AvvisoErrore errore={dati.error} /> : null}
      {d ? (
        salvata && 'inCoda' in salvata ? (
          <div className="flex flex-col gap-3">
            <p
              role="status"
              className="rounded-md bg-stato-attenzione-sfondo p-3 text-stato-attenzione"
            >
              {t('salvataSulDispositivo')}
            </p>
            <Pulsante
              type="button"
              variante="secondario"
              onClick={() => {
                setSalvata(null);
                setGiro((g) => g + 1);
              }}
            >
              {t('nuova')}
            </Pulsante>
          </div>
        ) : salvata ? (
          <Esito
            tenantId={tenantId}
            esito={salvata}
            sedeRicevimento={d.template === 'ricevimento' ? d.sedeId : null}
            onNuova={() => {
              setSalvata(null);
              setGiro((g) => g + 1);
            }}
          />
        ) : !d.attivo ? (
          <p className="rounded-md bg-stato-attenzione-sfondo p-3">{t('disattivato')}</p>
        ) : !d.configurato ? (
          <p className="rounded-md bg-stato-attenzione-sfondo p-3">{t('nonConfigurato')}</p>
        ) : (
          <>
            <RiepilogoLimiti dati={d} />
            {d.template === 'infestanti' ? (
              <PlanimetriaPostazioni tenantId={tenantId} sedeId={d.sedeId} />
            ) : null}
            <Modulo key={giro} tenantId={tenantId} dati={d} onSalvata={setSalvata} />
          </>
        )
      ) : null}
    </div>
  );
}
