import { dataLocale } from '@haccp/shared';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { queryChecklistVerifica, queryVerifiche, useVerifiche } from '../../api/verifiche.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/verifiche');
const data = (giorno: string) => giorno.split('-').reverse().join('/');

function Pianifica({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('verifiche');
  const checklist = useQuery(queryChecklistVerifica(tenantId));
  const op = useVerifiche(tenantId, sedeId);
  const [checklistId, setChecklistId] = useState('');
  const [quando, setQuando] = useState(dataLocale(new Date()));
  const [auditore, setAuditore] = useState('');
  function invia(e: FormEvent) {
    e.preventDefault();
    if (!checklistId || !quando) return;
    op.pianifica.mutate(
      { checklistId, pianificataIl: quando, auditore: auditore.trim() || null },
      {
        onSuccess: () => {
          setChecklistId('');
          setAuditore('');
        },
      },
    );
  }
  return (
    <form
      noValidate
      onSubmit={invia}
      className="flex flex-col gap-3 rounded-lg bg-white p-4"
      aria-labelledby="titolo-pianifica"
    >
      <h2 id="titolo-pianifica" className="text-lg font-semibold">
        {t('pianifica')}
      </h2>
      {checklist.data?.checklist.length === 0 ? (
        <p className="text-sm text-neutro-700">{t('nessunaChecklist')}</p>
      ) : null}
      <label className="flex flex-col gap-1">
        <span className="font-medium">{t('checklist')}</span>
        <select
          className="min-h-tocco rounded-md border border-neutro-300 bg-white px-3"
          value={checklistId}
          onChange={(e) => {
            setChecklistId(e.target.value);
          }}
        >
          <option value="">{t('scegli')}</option>
          {checklist.data?.checklist.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
      </label>
      <Campo
        etichetta={t('pianificataIl')}
        type="date"
        value={quando}
        onChange={(e) => {
          setQuando(e.target.value);
        }}
      />
      <Campo
        etichetta={t('auditore')}
        value={auditore}
        maxLength={120}
        onChange={(e) => {
          setAuditore(e.target.value);
        }}
      />
      {op.pianifica.error ? <AvvisoErrore errore={op.pianifica.error} /> : null}
      <InviaModulo
        inCorso={op.pianifica.isPending}
        testo={t('aggiungi')}
        testoInCorso={t('salvataggio')}
      />
    </form>
  );
}

/** F-098: audit interni della sede corrente (funzione Pro). */
export function PaginaVerifiche() {
  const { t } = useTranslation('verifiche');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const { sede } = useSedeCorrente(tenantId);
  const incluso = contesto.data?.funzioni.includes('audit_interni') ?? false;
  const elenco = useQuery({
    ...queryVerifiche(tenantId, sede?.id ?? ''),
    enabled: incluso && sede !== undefined,
  });
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.piano.livello ?? 'nessuno',
  );
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{t('titolo')}</h1>
        {sede ? <p className="text-neutro-700">{sede.nome}</p> : null}
      </header>
      {contesto.data && !incluso ? <p>{t('nonIncluso')}</p> : null}
      {incluso && scrive && sede ? <Pianifica tenantId={tenantId} sedeId={sede.id} /> : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.data?.verifiche.length === 0 ? <p>{t('nessuna')}</p> : null}
      <ul className="flex flex-col gap-2">
        {elenco.data?.verifiche.map((v) => (
          <li key={v.id}>
            <Link
              to="/t/$tenantId/verifiche/$verificaId"
              params={{ tenantId, verificaId: v.id }}
              aria-label={t('apri', { titolo: v.titolo, data: data(v.pianificataIl) })}
              className="flex min-h-tocco flex-col justify-center rounded-lg bg-white p-4"
            >
              <span className="font-medium underline">
                {t('voceElenco', { titolo: v.titolo, data: data(v.pianificataIl) })}
              </span>
              <span className="text-sm text-neutro-700">{t(`stati.${v.stato}`)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
