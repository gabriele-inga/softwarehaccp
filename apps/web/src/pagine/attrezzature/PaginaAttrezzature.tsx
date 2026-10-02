import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryAttrezzature, useNuovaAttrezzatura } from '../../api/attrezzature.js';
import { queryContesto, queryLocali } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/attrezzature');
const classeCampo = 'min-h-tocco w-full rounded-md border border-neutro-300 bg-white px-3';

function NuovaAttrezzatura({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('attrezzature');
  const idLocale = useId();
  const locali = useQuery(queryLocali(tenantId, sedeId));
  const crea = useNuovaAttrezzatura(tenantId, sedeId);
  const [nome, setNome] = useState('');
  const [localeId, setLocaleId] = useState('');
  const [tipo, setTipo] = useState('');
  const [tentato, setTentato] = useState(false);

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!nome.trim()) return;
    crea.mutate(
      { nome: nome.trim(), localeId: localeId || null, tipo },
      {
        onSuccess: () => {
          setNome('');
          setTipo('');
          setTentato(false);
        },
      },
    );
  }
  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-3 rounded-lg bg-white p-4">
      <Campo
        etichetta={t('nome')}
        value={nome}
        maxLength={120}
        errori={tentato && !nome.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setNome(e.target.value);
        }}
      />
      <Campo
        etichetta={t('tipo')}
        value={tipo}
        maxLength={80}
        onChange={(e) => {
          setTipo(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={idLocale} className="font-medium">
          {t('locale')}
        </label>
        <select
          id={idLocale}
          className={classeCampo}
          value={localeId}
          onChange={(e) => {
            setLocaleId(e.target.value);
          }}
        >
          <option value="">{t('nessunLocale')}</option>
          {(locali.data?.locali ?? []).map((l) => (
            <option key={l.id} value={l.id}>
              {l.nome}
            </option>
          ))}
        </select>
      </div>
      {crea.error ? <AvvisoErrore errore={crea.error} /> : null}
      <InviaModulo inCorso={crea.isPending} testo={t('aggiungi')} testoInCorso={t('salvataggio')} />
    </form>
  );
}

/** F-047: attrezzature della sede corrente, ognuna con la sua scheda e il suo QR. */
export function PaginaAttrezzature() {
  const { t } = useTranslation('attrezzature');
  const { tenantId } = rotta.useParams();
  const { sede, caricate } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const elenco = useQuery({
    ...queryAttrezzature(tenantId, sede?.id ?? ''),
    enabled: sede !== undefined,
  });
  const gestione = contesto.data?.permessi.config_registri.livello === 'gestione';
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{t('titolo')}</h1>
        {sede ? <p className="text-neutro-700">{sede.nome}</p> : null}
      </header>
      {caricate && !sede ? <p>{t('nessunaSede')}</p> : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {elenco.isSuccess && elenco.data.attrezzature.length === 0 ? <p>{t('nessuna')}</p> : null}
      <ul className="flex flex-col gap-2">
        {elenco.data?.attrezzature.map((a) => (
          <li key={a.id}>
            <Link
              to="/t/$tenantId/attrezzature/$sedeId/$attrezzaturaId"
              params={{ tenantId, sedeId: a.sedeId, attrezzaturaId: a.id }}
              className="flex min-h-tocco items-center justify-between gap-3 rounded-lg bg-white px-4 py-2 hover:bg-neutro-100"
            >
              <span className="flex flex-col">
                <span className="font-medium">{a.nome}</span>
                <span className="text-sm text-neutro-700">
                  {[a.tipo, a.attiva ? null : t('disattivata')].filter(Boolean).join(' · ')}
                </span>
              </span>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-neutro-500" />
            </Link>
          </li>
        ))}
      </ul>
      {gestione && sede ? (
        <section className="flex flex-col gap-2" aria-label={t('nuova')}>
          <h2 className="text-lg font-semibold">{t('nuova')}</h2>
          <NuovaAttrezzatura tenantId={tenantId} sedeId={sede.id} />
        </section>
      ) : null}
    </div>
  );
}
