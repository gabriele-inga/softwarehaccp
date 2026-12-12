import { dataLocale } from '@haccp/shared';
import {
  classi,
  classiControllo,
  classiRigaElenco,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Scheda,
} from '@haccp/ui';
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
const classeVoce = classi(classiRigaElenco, 'flex-col items-start justify-center gap-0.5');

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
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
      aria-labelledby="titolo-pianifica"
    >
      <h2 id="titolo-pianifica" className="text-titolo-sezione">
        {t('pianifica')}
      </h2>
      {checklist.data?.checklist.length === 0 ? (
        <p className="text-sm text-neutro-600">{t('nessunaChecklist')}</p>
      ) : null}
      <label className="flex flex-col gap-1">
        <span className="font-medium">{t('checklist')}</span>
        <select
          className={classiControllo()}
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
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede ? sede.nome : undefined} />
      {contesto.data && !incluso ? <p className="text-neutro-600">{t('nonIncluso')}</p> : null}
      {incluso && scrive && sede ? <Pianifica tenantId={tenantId} sedeId={sede.id} /> : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.data?.verifiche.length === 0 ? (
        <p className="text-neutro-600">{t('nessuna')}</p>
      ) : null}
      {(elenco.data?.verifiche.length ?? 0) > 0 ? (
        <Scheda spaziatura="nessuno" className="overflow-hidden">
          <ElencoRighe>
            {elenco.data?.verifiche.map((v) => (
              <li key={v.id}>
                <Link
                  to="/t/$tenantId/verifiche/$verificaId"
                  params={{ tenantId, verificaId: v.id }}
                  aria-label={t('apri', { titolo: v.titolo, data: data(v.pianificataIl) })}
                  className={classeVoce}
                >
                  <span className="font-medium">
                    {t('voceElenco', { titolo: v.titolo, data: data(v.pianificataIl) })}
                  </span>
                  <span className="text-sm text-neutro-600">{t(`stati.${v.stato}`)}</span>
                </Link>
              </li>
            ))}
          </ElencoRighe>
        </Scheda>
      ) : null}
    </ContenitorePagina>
  );
}
