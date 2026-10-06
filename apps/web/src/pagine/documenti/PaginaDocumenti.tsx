import { STATI_SCADENZA, type StatoScadenza } from '@haccp/shared';
import { Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { queryCategorie, queryDocumenti, queryScadenze } from '../../api/documenti.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { StatoScadenzaDoc } from './comune.js';

const rotta = getRouteApi('/t/$tenantId/documenti');
const classeCampo = 'min-h-tocco w-full rounded-md border border-neutro-300 bg-white px-3';

/** F-055: archivio dei documenti aziendali e della sede corrente, con ricerca e filtri. */
export function PaginaDocumenti() {
  const { t } = useTranslation('documenti');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const categorie = useQuery(queryCategorie(tenantId));
  const [q, setQ] = useState('');
  const [categoria, setCategoria] = useState('');
  const [soloAziendali, setSoloAziendali] = useState(false);
  const [scadenza, setScadenza] = useState<StatoScadenza | ''>('');
  const elenco = useQuery(
    queryDocumenti(tenantId, {
      q: q.trim() || undefined,
      categoria: categoria || undefined,
      sede: soloAziendali ? 'aziendali' : sede?.id,
      scadenza: scadenza || undefined,
    }),
  );
  const scadenze = useQuery(queryScadenze(tenantId, sede?.id));
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.documenti.livello ?? '',
  );

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('titolo')}</h1>
        <span className="flex flex-wrap gap-2">
          <Pulsante asChild variante="secondario">
            <Link to="/t/$tenantId/documenti/modelli" params={{ tenantId }}>
              {t('modelli')}
            </Link>
          </Pulsante>
          <Pulsante asChild variante="secondario">
            <Link to="/t/$tenantId/moduli" params={{ tenantId }}>
              {t('moduli')}
            </Link>
          </Pulsante>
          {scrive ? (
            <Pulsante asChild>
              <Link to="/t/$tenantId/documenti/nuovo" params={{ tenantId }}>
                {t('nuovo')}
              </Link>
            </Pulsante>
          ) : null}
        </span>
      </header>
      <div className="grid grid-cols-1 gap-3 rounded-lg bg-white p-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 sm:col-span-2">
          <span className="text-sm font-medium">{t('cerca')}</span>
          <input
            type="search"
            className={classeCampo}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
            }}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">{t('categoria')}</span>
          <select
            className={classeCampo}
            value={categoria}
            onChange={(e) => {
              setCategoria(e.target.value);
            }}
          >
            <option value="">{t('tutte')}</option>
            {categorie.data?.categorie.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">{t('scadenza')}</span>
          <select
            className={classeCampo}
            value={scadenza}
            onChange={(e) => {
              setScadenza(e.target.value as StatoScadenza | '');
            }}
          >
            <option value="">{t('tutte')}</option>
            {STATI_SCADENZA.filter((s) => s !== 'nessuna').map((s) => (
              <option key={s} value={s}>
                {t(`filtroScadenza.${s}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-h-tocco items-center gap-3 sm:col-span-2">
          <input
            type="checkbox"
            className="size-5"
            checked={soloAziendali}
            onChange={(e) => {
              setSoloAziendali(e.target.checked);
            }}
          />
          <span>{t('soloAziendali')}</span>
        </label>
      </div>
      {scadenze.data && scadenze.data.scadenze.length > 0 ? (
        <section
          className="flex flex-col gap-2 rounded-lg bg-white p-3"
          aria-label={t('daRinnovare')}
        >
          <h2 className="font-semibold">{t('daRinnovare')}</h2>
          <ul className="flex flex-col gap-1">
            {scadenze.data.scadenze.map((s) => (
              <li key={s.id}>
                {s.tipo === 'manutenzione' && s.attrezzaturaId && s.sedeId ? (
                  // F-157: piani di manutenzione, aperti nella scheda dell'attrezzatura.
                  <Link
                    to="/t/$tenantId/attrezzature/$sedeId/$attrezzaturaId"
                    params={{ tenantId, sedeId: s.sedeId, attrezzaturaId: s.attrezzaturaId }}
                    className="flex min-h-tocco flex-wrap items-center gap-2"
                  >
                    <span className="underline">{t('manutenzione', { titolo: s.titolo })}</span>
                    <StatoScadenzaDoc stato={s.stato} scadenza={s.scadenza} />
                  </Link>
                ) : s.tipo === 'formazione' ? (
                  // F-059: attestati di formazione.
                  <Link
                    to="/t/$tenantId/formazione"
                    params={{ tenantId }}
                    className="flex min-h-tocco flex-wrap items-center gap-2"
                  >
                    <span className="underline">{t('formazione', { titolo: s.titolo })}</span>
                    <StatoScadenzaDoc stato={s.stato} scadenza={s.scadenza} />
                  </Link>
                ) : (
                  <Link
                    to="/t/$tenantId/documenti/$documentoId"
                    params={{ tenantId, documentoId: s.id }}
                    className="flex min-h-tocco flex-wrap items-center gap-2"
                  >
                    <span className="underline">{s.titolo}</span>
                    <StatoScadenzaDoc stato={s.stato} scadenza={s.scadenza} />
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.data?.documenti.length === 0 ? <p>{t('nessuno')}</p> : null}
      <ul className="flex flex-col gap-2">
        {elenco.data?.documenti.map((d) => (
          <li key={d.id}>
            <Link
              to="/t/$tenantId/documenti/$documentoId"
              params={{ tenantId, documentoId: d.id }}
              aria-label={t('apri', { titolo: d.titolo })}
              className="flex items-center justify-between gap-3 rounded-lg bg-white px-4 py-3 hover:bg-neutro-100"
            >
              <span className="flex min-w-0 flex-col gap-1">
                <span className="font-medium">{d.titolo}</span>
                <span className="text-sm text-neutro-700">
                  {d.categoria.nome} · {d.sedeId ? t('diSede') : t('aziendale')}
                  {d.versioneCorrente ? '' : ` · ${t('inApprovazione')}`}
                </span>
                <StatoScadenzaDoc stato={d.statoScadenza} scadenza={d.scadenza} />
              </span>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-500" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
