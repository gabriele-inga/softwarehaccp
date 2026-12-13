import type { GruppoOrganigramma, Organigramma, PersonaOrganigramma } from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { queryOrganigramma } from '../../api/organigramma.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { ScaricaPdf } from '../../componenti/ScaricaPdf.js';

const rotta = getRouteApi('/t/$tenantId/organigramma');
const data = (iso: string) => iso.split('-').reverse().join('/');

/**
 * F-227: organigramma generato da addetti, nomine dei Responsabili HACCP e ruoli nell'app.
 * Solo lettura: si cambia dalla pagina degli addetti. Il PDF serve anche per il manuale.
 */
export function PaginaOrganigramma() {
  const { t } = useTranslation('organigramma');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const dati = useQuery(queryOrganigramma(tenantId));
  const esporta = (contesto.data?.permessi.export.livello ?? 'nessuno') !== 'nessuno';
  const o = dati.data;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{t('titolo')}</h1>
        {o ? <p className="text-neutro-700">{t('alGiorno', { data: data(o.data) })}</p> : null}
      </header>
      <p className="text-neutro-700">{t('spiegazione')}</p>
      <div className="flex flex-wrap items-start gap-4">
        <Link
          to="/t/$tenantId/impostazioni/addetti"
          params={{ tenantId }}
          className="min-h-tocco inline-flex items-center underline"
        >
          {t('vaiAddetti')}
        </Link>
        {esporta ? (
          <ScaricaPdf
            tenantId={tenantId}
            richiesta={{ tipo: 'organigramma' }}
            etichetta={t('scaricaPdf')}
          />
        ) : null}
      </div>
      {dati.error ? <AvvisoErrore errore={dati.error} /> : null}
      {o ? <Vista o={o} /> : null}
    </div>
  );
}

function Vista({ o }: { o: Organigramma }) {
  const { t } = useTranslation('organigramma');
  return (
    <>
      <section
        aria-labelledby="org-azienda"
        className="flex flex-col gap-2 rounded-lg bg-superficie p-4"
      >
        <h2 id="org-azienda" className="text-lg font-semibold">
          {t('responsabileAziendale')}
        </h2>
        <Responsabile r={o.responsabileAziendale} />
        {o.senzaSede.length > 0 ? (
          <>
            <h3 className="font-semibold">{t('senzaSede')}</h3>
            <Gruppi gruppi={o.senzaSede} />
          </>
        ) : null}
      </section>
      {o.sedi.map((s) => (
        <section
          key={s.id}
          aria-labelledby={`org-${s.id}`}
          className="flex flex-col gap-2 rounded-lg bg-superficie p-4"
        >
          <h2 id={`org-${s.id}`} className="text-lg font-semibold">
            {s.nome}
          </h2>
          <p className="text-sm text-neutro-700">{t('responsabileSede')}</p>
          <Responsabile r={s.responsabile} />
          {s.gruppi.length === 0 ? <p>{t('nessunAddetto')}</p> : <Gruppi gruppi={s.gruppi} />}
        </section>
      ))}
    </>
  );
}

function Responsabile({ r }: { r: (PersonaOrganigramma & { dal: string }) | null }) {
  const { t } = useTranslation('organigramma');
  if (!r) return <p className="font-medium">{t('nonNominato')}</p>;
  return (
    <p>
      <span className="font-medium">{r.nome}</span>
      {r.mansione ? ` · ${r.mansione}` : ''} · {t('dal', { data: data(r.dal) })}
    </p>
  );
}

function Gruppi({ gruppi }: { gruppi: GruppoOrganigramma[] }) {
  const { t } = useTranslation('organigramma');
  const { t: tp } = useTranslation('persone');
  return (
    <dl className="flex flex-col gap-2">
      {gruppi.map((g) => (
        <div key={g.mansione ?? ''} className="flex flex-col gap-1">
          <dt className="font-semibold">{g.mansione ?? t('mansioneNonIndicata')}</dt>
          {g.addetti.map((a) => (
            <dd key={a.addettoId} className="ms-4">
              {a.nome}
              <span className="text-sm text-neutro-700">
                {' · '}
                {a.ruolo ? tp(`ruoli.${a.ruolo}`) : t('senzaAccesso')}
              </span>
            </dd>
          ))}
        </div>
      ))}
    </dl>
  );
}
