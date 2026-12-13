import {
  ALLERGENI_UE,
  CAMPI_SCHEDA_PRODOTTO,
  type CampiSchedaProdotto,
  type SchedaProdotto,
} from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ErroreApi } from '../../api/errori.js';
import { queryContesto } from '../../api/query.js';
import { querySchedaProdotto, useSalvaSchedaProdotto } from '../../api/ricette.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ScaricaPdf } from '../../componenti/ScaricaPdf.js';
import { AvvisoOk, InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/ricette/$ricettaId/scheda');
const classeTesto = 'w-full rounded-md border border-bordo-controllo bg-superficie px-3 py-2';
const nomi = new Map<string, string>(ALLERGENI_UE.map((a) => [a.codice, a.nome]));

/**
 * F-322: scheda del prodotto finito per il piano e il manuale (Comunicazione 2022/C 355/01,
 * All. II punti 4.2–4.3): testi dell'operatore, composizione e allergeni dalle ricette, durata
 * e conservazione dall'etichetta.
 */
export function PaginaSchedaProdotto() {
  const { t } = useTranslation('ricette');
  const { tenantId, ricettaId } = rotta.useParams();
  const scheda = useQuery(querySchedaProdotto(tenantId, ricettaId));
  const contesto = useQuery(queryContesto(tenantId));
  const permessi = contesto.data?.permessi;
  const scrive = ['scrittura', 'gestione'].includes(permessi?.config_registri.livello ?? 'nessuno');
  const esporta = (permessi?.export.livello ?? 'nessuno') !== 'nessuno';
  const nonProdotto = scheda.error instanceof ErroreApi && scheda.error.codice === 'NON_PRODOTTO';
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <h1 className="text-2xl font-bold">
        {t('scheda.titolo', { nome: scheda.data?.nome ?? '' })}
      </h1>
      <Link
        to="/t/$tenantId/impostazioni/ricette"
        params={{ tenantId }}
        className="min-h-tocco self-start underline"
      >
        {t('scheda.torna')}
      </Link>
      <p className="text-neutro-700">{t('scheda.spiegazione')}</p>
      {nonProdotto ? <p role="alert">{t('scheda.nonProdotto')}</p> : null}
      {scheda.error && !nonProdotto ? <AvvisoErrore errore={scheda.error} /> : null}
      {scheda.data ? (
        <>
          <Calcolati s={scheda.data} />
          <Modulo tenantId={tenantId} ricettaId={ricettaId} s={scheda.data} scrive={scrive} />
          {esporta ? (
            <ScaricaPdf
              tenantId={tenantId}
              richiesta={{ tipo: 'scheda_prodotto', ricettaId }}
              etichetta={t('scheda.pdf')}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function Calcolati({ s }: { s: SchedaProdotto }) {
  const { t } = useTranslation('ricette');
  const e = s.etichetta;
  return (
    <section
      className="flex flex-col gap-1 rounded-lg bg-superficie p-4 text-sm"
      aria-labelledby="calcolati"
    >
      <h2 id="calcolati" className="text-lg font-semibold">
        {t('scheda.calcolati')}
      </h2>
      <p>
        <strong>{t('scheda.composizione')}</strong>{' '}
        {s.ingredienti.length > 0
          ? s.ingredienti
              .map((i) => (i.via.length > 0 ? `${i.nome} (${i.via.join(' → ')})` : i.nome))
              .join(', ')
          : t('scheda.nessunIngrediente')}
      </p>
      <p>
        <strong>{t('scheda.allergeni')}</strong>{' '}
        {s.contiene.length > 0
          ? s.contiene.map((a) => nomi.get(a) ?? a).join(', ')
          : s.completo
            ? t('scheda.nessunAllergene')
            : t('scheda.incompleti')}
        {s.tracce.length > 0
          ? ` · ${t('scheda.tracce', { elenco: s.tracce.map((a) => nomi.get(a) ?? a).join(', ') })}`
          : ''}
      </p>
      <p>
        <strong>{t('scheda.durata')}</strong>{' '}
        {e?.giorniDurata !== null && e?.giorniDurata !== undefined
          ? t('scheda.giorni', { n: e.giorniDurata })
          : t('scheda.daEtichetta')}
      </p>
      <p>
        <strong>{t('scheda.conservazione')}</strong> {e?.conservazione ?? t('scheda.daEtichetta')}
      </p>
    </section>
  );
}

function Modulo({
  tenantId,
  ricettaId,
  s,
  scrive,
}: {
  tenantId: string;
  ricettaId: string;
  s: SchedaProdotto;
  scrive: boolean;
}) {
  const { t } = useTranslation('ricette');
  const id = useId();
  const salva = useSalvaSchedaProdotto(tenantId, ricettaId);
  const [campi, setCampi] = useState<Record<keyof CampiSchedaProdotto, string>>(
    () =>
      Object.fromEntries(CAMPI_SCHEDA_PRODOTTO.map((c) => [c, s.campi[c] ?? ''])) as Record<
        keyof CampiSchedaProdotto,
        string
      >,
  );
  function invia(e: FormEvent) {
    e.preventDefault();
    salva.mutate(
      Object.fromEntries(CAMPI_SCHEDA_PRODOTTO.map((c) => [c, campi[c].trim() || null])),
    );
  }
  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-3" aria-labelledby={`${id}-t`}>
      <h2 id={`${id}-t`} className="text-lg font-semibold">
        {t('scheda.descrizione')}
      </h2>
      <fieldset disabled={!scrive} className="flex flex-col gap-3">
        {CAMPI_SCHEDA_PRODOTTO.map((c) => (
          <div key={c} className="flex flex-col gap-1">
            <label htmlFor={`${id}-${c}`} className="font-medium">
              {t(`scheda.campi.${c}`)}
            </label>
            <textarea
              id={`${id}-${c}`}
              rows={2}
              maxLength={2000}
              className={classeTesto}
              aria-describedby={`${id}-${c}-aiuto`}
              value={campi[c]}
              onChange={(e) => {
                setCampi((v) => ({ ...v, [c]: e.target.value }));
              }}
            />
            <p id={`${id}-${c}-aiuto`} className="text-sm text-neutro-700">
              {t(`scheda.aiuti.${c}`)}
            </p>
          </div>
        ))}
      </fieldset>
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      {salva.isSuccess ? <AvvisoOk>{t('scheda.salvata')}</AvvisoOk> : null}
      {scrive ? (
        <InviaModulo
          inCorso={salva.isPending}
          testo={t('scheda.salva')}
          testoInCorso={t('scheda.salvataggio')}
        />
      ) : null}
    </form>
  );
}
