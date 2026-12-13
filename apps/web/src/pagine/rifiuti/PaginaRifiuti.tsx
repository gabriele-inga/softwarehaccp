import type { ContenitoreRifiuti } from '@haccp/shared';
import { IndicatoreStato } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto, queryLocali } from '../../api/query.js';
import { queryRifiuti, useRifiuti } from '../../api/rifiuti.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/rifiuti');
const classeCampo =
  'min-h-tocco w-full rounded-md border border-bordo-controllo bg-superficie px-3';
type Chiudibile = 'nd' | 'si' | 'no';
const SCELTE: readonly Chiudibile[] = ['nd', 'si', 'no'];
const daScelta = (c: Chiudibile) => (c === 'nd' ? null : c === 'si');
const aScelta = (v: boolean | null | undefined): Chiudibile =>
  v === null || v === undefined ? 'nd' : v ? 'si' : 'no';

/** Modulo di un contenitore: nuovo (svuotato dopo il salvataggio) o in modifica. */
function ModuloContenitore({
  tenantId,
  sedeId,
  contenitore,
  onFine,
}: {
  tenantId: string;
  sedeId: string;
  contenitore?: ContenitoreRifiuti;
  onFine?: (salvato: boolean) => void;
}) {
  const { t } = useTranslation('rifiuti');
  const locali = useQuery(queryLocali(tenantId, sedeId));
  const op = useRifiuti(tenantId, sedeId);
  const salva = contenitore ? op.modifica : op.crea;
  const idLocale = useId();
  const idChiudibile = useId();
  const [nome, setNome] = useState(contenitore?.nome ?? '');
  const [localeId, setLocaleId] = useState(contenitore?.localeId ?? '');
  const [tipoRifiuto, setTipoRifiuto] = useState(contenitore?.tipoRifiuto ?? '');
  const [deposito, setDeposito] = useState(contenitore?.deposito ?? '');
  const [chiudibile, setChiudibile] = useState<Chiudibile>(aScelta(contenitore?.chiudibile));
  const [note, setNote] = useState(contenitore?.note ?? '');
  const [tentato, setTentato] = useState(false);

  function invia(e: FormEvent) {
    e.preventDefault();
    setTentato(true);
    if (!nome.trim()) return;
    const dati = {
      nome: nome.trim(),
      localeId: localeId || null,
      tipoRifiuto,
      deposito,
      chiudibile: daScelta(chiudibile),
      note,
    };
    if (contenitore) {
      op.modifica.mutate({ id: contenitore.id, ...dati }, { onSuccess: () => onFine?.(true) });
      return;
    }
    op.crea.mutate(dati, {
      onSuccess: () => {
        setNome('');
        setTipoRifiuto('');
        setDeposito('');
        setChiudibile('nd');
        setNote('');
        setTentato(false);
        onFine?.(true);
      },
    });
  }

  return (
    <form
      noValidate
      onSubmit={invia}
      aria-label={contenitore ? t('modificaContenitore', { nome: contenitore.nome }) : t('nuovo')}
      className="flex flex-col gap-3 rounded-lg bg-superficie p-4"
    >
      <Campo
        etichetta={t('nome')}
        value={nome}
        maxLength={120}
        errori={tentato && !nome.trim() ? [t('obbligatorio')] : undefined}
        onChange={(e) => {
          setNome(e.target.value);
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
        etichetta={t('tipoRifiuto')}
        value={tipoRifiuto}
        maxLength={120}
        onChange={(e) => {
          setTipoRifiuto(e.target.value);
        }}
      />
      <Campo
        etichetta={t('deposito')}
        value={deposito}
        maxLength={200}
        onChange={(e) => {
          setDeposito(e.target.value);
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={idChiudibile} className="font-medium">
          {t('chiudibile')}
        </label>
        <select
          id={idChiudibile}
          className={classeCampo}
          value={chiudibile}
          onChange={(e) => {
            setChiudibile(e.target.value as Chiudibile);
          }}
        >
          {SCELTE.map((c) => (
            <option key={c} value={c}>
              {t(`chiudibileNomi.${c}`)}
            </option>
          ))}
        </select>
      </div>
      <Campo
        etichetta={t('note')}
        value={note}
        maxLength={1000}
        onChange={(e) => {
          setNote(e.target.value);
        }}
      />
      {contenitore ? null : <p className="text-sm text-neutro-700">{t('spiegazioneFrequenza')}</p>}
      {salva.error ? <AvvisoErrore errore={salva.error} /> : null}
      <InviaModulo
        inCorso={salva.isPending}
        testo={contenitore ? t('salvaModifiche') : t('aggiungi')}
        testoInCorso={t('salvataggio')}
      />
      {contenitore ? (
        <button type="button" className="min-h-tocco underline" onClick={() => onFine?.(false)}>
          {t('annulla')}
        </button>
      ) : null}
    </form>
  );
}

/** F-224: contenitori dei rifiuti della sede corrente, ognuno con il suo registro. */
export function PaginaRifiuti() {
  const { t } = useTranslation('rifiuti');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const elenco = useQuery({
    ...queryRifiuti(tenantId, sede?.id ?? ''),
    enabled: sede !== undefined,
  });
  const contesto = useQuery(queryContesto(tenantId));
  const gestione = contesto.data?.permessi.config_registri.livello === 'gestione';
  const [inModifica, setInModifica] = useState<string | null>(null);
  const [salvato, setSalvato] = useState(false);
  const contenitori = elenco.data?.contenitori ?? [];
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{t('titolo')}</h1>
        {sede ? <p className="text-neutro-700">{sede.nome}</p> : null}
      </header>
      <p className="text-neutro-700">{t('spiegazione')}</p>
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {salvato ? <p role="status">{t('salvato')}</p> : null}
      {elenco.isSuccess && contenitori.length === 0 ? (
        <p className="text-neutro-700">{t('nessuno')}</p>
      ) : null}
      <ul className="flex flex-col gap-2">
        {contenitori.map((c) =>
          inModifica === c.id && sede ? (
            <li key={c.id}>
              <ModuloContenitore
                tenantId={tenantId}
                sedeId={sede.id}
                contenitore={c}
                onFine={(ok) => {
                  setInModifica(null);
                  setSalvato(ok);
                }}
              />
            </li>
          ) : (
            <li key={c.id} className="flex flex-col gap-1 rounded-lg bg-superficie p-4">
              <span className="font-medium">
                {c.nome}
                {c.locale ? ` · ${c.locale}` : ''}
              </span>
              {c.tipoRifiuto ? (
                <span className="text-sm">{t('conTipo', { tipo: c.tipoRifiuto })}</span>
              ) : null}
              {c.deposito ? (
                <span className="text-sm">{t('conDeposito', { deposito: c.deposito })}</span>
              ) : null}
              {c.chiudibile === null ? null : (
                <span className="text-sm text-neutro-700">
                  {c.chiudibile ? t('chiudibileSi') : t('chiudibileNo')}
                </span>
              )}
              {c.note ? <span className="text-sm text-neutro-700">{c.note}</span> : null}
              <span className="flex flex-wrap items-center gap-2">
                {!c.attivo ? (
                  <IndicatoreStato stato="attenzione">{t('disattivato')}</IndicatoreStato>
                ) : c.configurato ? (
                  <IndicatoreStato stato="ok">{t('configurato')}</IndicatoreStato>
                ) : (
                  <IndicatoreStato stato="attenzione">{t('daConfigurare')}</IndicatoreStato>
                )}
                {sede ? (
                  <Link
                    to="/t/$tenantId/impostazioni/punti-controllo/$sedeId/$puntoId"
                    params={{ tenantId, sedeId: sede.id, puntoId: c.puntoId }}
                    className="min-h-tocco content-center underline"
                  >
                    {t('frequenza', { nome: c.nome })}
                  </Link>
                ) : null}
                {gestione ? (
                  <button
                    type="button"
                    className="min-h-tocco underline"
                    aria-label={t('modifica', { nome: c.nome })}
                    onClick={() => {
                      setSalvato(false);
                      setInModifica(c.id);
                    }}
                  >
                    {t('modificaBreve')}
                  </button>
                ) : null}
              </span>
            </li>
          ),
        )}
      </ul>
      {gestione && sede ? (
        <section className="flex flex-col gap-2" aria-label={t('nuovo')}>
          <h2 className="text-lg font-semibold">{t('nuovo')}</h2>
          <ModuloContenitore
            tenantId={tenantId}
            sedeId={sede.id}
            onFine={(ok) => {
              setSalvato(ok);
            }}
          />
        </section>
      ) : null}
    </div>
  );
}
