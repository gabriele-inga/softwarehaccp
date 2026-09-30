import { IndicatoreStato } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto, queryLocali } from '../../api/query.js';
import { queryPianoPulizie, useNuovaVocePulizie } from '../../api/pulizie.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/piano-pulizie');
const classeCampo = 'min-h-tocco w-full rounded-md border border-neutro-300 bg-white px-3';

function NuovaVoce({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('pulizie');
  const locali = useQuery(queryLocali(tenantId, sedeId));
  const salva = useNuovaVocePulizie(tenantId, sedeId);
  const idLocale = useId();
  const [superficie, setSuperficie] = useState('');
  const [localeId, setLocaleId] = useState('');
  const [prodotto, setProdotto] = useState('');
  const [metodo, setMetodo] = useState('');
  const [tentato, setTentato] = useState(false);

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!superficie.trim()) return;
    salva.mutate(
      { superficie: superficie.trim(), localeId: localeId || null, prodotto, metodo },
      {
        onSuccess: () => {
          setSuperficie('');
          setProdotto('');
          setMetodo('');
          setTentato(false);
        },
      },
    );
  }
  return (
    <form noValidate onSubmit={invia} className="flex flex-col gap-3 rounded-lg bg-white p-4">
      <Campo
        etichetta={t('superficie')}
        value={superficie}
        maxLength={120}
        errori={tentato && !superficie.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setSuperficie(e.target.value);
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
      <Campo
        etichetta={t('prodotto')}
        value={prodotto}
        maxLength={200}
        onChange={(e) => {
          setProdotto(e.target.value);
        }}
      />
      <Campo
        etichetta={t('metodo')}
        value={metodo}
        maxLength={1000}
        onChange={(e) => {
          setMetodo(e.target.value);
        }}
      />
      <p className="text-sm text-neutro-700">{t('spiegazioneFrequenza')}</p>
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <InviaModulo
        inCorso={salva.isPending}
        testo={t('aggiungi')}
        testoInCorso={t('salvataggio')}
      />
    </form>
  );
}

/** F-041: piano pulizie della sede corrente; ogni voce ha il suo punto di controllo. */
export function PaginaPianoPulizie() {
  const { t } = useTranslation('pulizie');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const piano = useQuery({
    ...queryPianoPulizie(tenantId, sede?.id ?? ''),
    enabled: sede !== undefined,
  });
  const contesto = useQuery(queryContesto(tenantId));
  const gestione = contesto.data?.permessi.config_registri.livello === 'gestione';
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{t('titoloPiano')}</h1>
        {sede ? <p className="text-neutro-700">{sede.nome}</p> : null}
      </header>
      {piano.error ? <AvvisoErrore errore={piano.error} /> : null}
      {piano.isSuccess && piano.data.voci.length === 0 ? <p>{t('nessunaVoce')}</p> : null}
      <ul className="flex flex-col gap-2">
        {piano.data?.voci.map((v) => (
          <li key={v.id} className="flex flex-col gap-1 rounded-lg bg-white p-4">
            <span className="font-medium">
              {v.superficie}
              {v.locale ? ` · ${v.locale}` : ''}
            </span>
            {v.prodotto ? (
              <span className="text-sm">{t('conProdotto', { prodotto: v.prodotto })}</span>
            ) : null}
            {v.metodo ? <span className="text-sm text-neutro-700">{v.metodo}</span> : null}
            <span className="flex flex-wrap items-center gap-2">
              {v.configurato ? (
                <IndicatoreStato stato="ok">{t('configurata')}</IndicatoreStato>
              ) : (
                <IndicatoreStato stato="attenzione">{t('daConfigurare')}</IndicatoreStato>
              )}
              {sede ? (
                <Link
                  to="/t/$tenantId/impostazioni/punti-controllo/$sedeId/$puntoId"
                  params={{ tenantId, sedeId: sede.id, puntoId: v.puntoId }}
                  className="min-h-tocco content-center underline"
                >
                  {t('frequenza', { nome: v.superficie })}
                </Link>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
      {gestione && sede ? (
        <section className="flex flex-col gap-2" aria-label={t('nuovaVoce')}>
          <h2 className="text-lg font-semibold">{t('nuovaVoce')}</h2>
          <NuovaVoce tenantId={tenantId} sedeId={sede.id} />
        </section>
      ) : null}
    </div>
  );
}
