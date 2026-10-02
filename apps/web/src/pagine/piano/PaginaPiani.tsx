import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryPiani, useNuovoPiano } from '../../api/piano.js';
import { queryContesto, querySedi } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/piano');
const classeCampo = 'min-h-tocco w-full rounded-md border border-neutro-300 bg-white px-3';

function NuovoPiano({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation('piano');
  const id = useId();
  const navigate = useNavigate();
  const sedi = useQuery(querySedi(tenantId));
  const crea = useNuovoPiano(tenantId);
  const [titolo, setTitolo] = useState('');
  const [sedeId, setSedeId] = useState('');
  const [tentato, setTentato] = useState(false);

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!titolo.trim()) return;
    crea.mutate(
      { titolo: titolo.trim(), sedeId: sedeId || null },
      {
        onSuccess: (p) => {
          void navigate({
            to: '/t/$tenantId/piano/$pianoId',
            params: { tenantId, pianoId: p.id },
          });
        },
      },
    );
  }
  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={t('nuovo')}
      className="flex flex-col gap-3 rounded-lg bg-white p-4"
    >
      <Campo
        etichetta={t('titoloPiano')}
        value={titolo}
        maxLength={160}
        errori={tentato && !titolo.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setTitolo(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={id} className="font-medium">
          {t('ambito')}
        </label>
        <select
          id={id}
          className={classeCampo}
          value={sedeId}
          onChange={(e) => {
            setSedeId(e.target.value);
          }}
        >
          <option value="">{t('aziendale')}</option>
          {(sedi.data?.sedi ?? []).map((s) => (
            <option key={s.id} value={s.id}>
              {s.nome}
            </option>
          ))}
        </select>
      </div>
      <p className="text-sm text-neutro-700">{t('spiegazioneNuovo')}</p>
      {crea.error ? <AvvisoErrore errore={crea.error} /> : null}
      <InviaModulo inCorso={crea.isPending} testo={t('crea')} testoInCorso={t('salvataggio')} />
    </form>
  );
}

/** F-060: piani HACCP visibili (aziendali e delle proprie sedi). */
export function PaginaPiani() {
  const { t } = useTranslation('piano');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const piani = useQuery(queryPiani(tenantId));
  const sedi = useQuery(querySedi(tenantId));
  const livello = contesto.data?.permessi.piano.livello;
  const scrittura = livello === 'scrittura' || livello === 'gestione';
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <h1 className="text-2xl font-bold">{t('titolo')}</h1>
      <p className="text-neutro-700">{t('avviso')}</p>
      {piani.error ? <AvvisoErrore errore={piani.error} /> : null}
      {piani.isSuccess && piani.data.piani.length === 0 ? <p>{t('nessuno')}</p> : null}
      <ul className="flex flex-col gap-2">
        {piani.data?.piani.map((p) => (
          <li key={p.id}>
            <Link
              to="/t/$tenantId/piano/$pianoId"
              params={{ tenantId, pianoId: p.id }}
              className="flex min-h-tocco items-center justify-between gap-3 rounded-lg bg-white px-4 py-2 hover:bg-neutro-100"
            >
              <span className="flex flex-col">
                <span className="font-medium">{p.titolo}</span>
                <span className="text-sm text-neutro-700">
                  {p.sedeId
                    ? (sedi.data?.sedi.find((s) => s.id === p.sedeId)?.nome ?? '')
                    : t('aziendale')}
                  {p.versione
                    ? ` · ${t('versione', { n: p.versione.numero, stato: t(`stati.${p.versione.stato}`) })}`
                    : ''}
                </span>
              </span>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-500" />
            </Link>
          </li>
        ))}
      </ul>
      {scrittura ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{t('nuovo')}</h2>
          <NuovoPiano tenantId={tenantId} />
        </section>
      ) : null}
    </div>
  );
}
