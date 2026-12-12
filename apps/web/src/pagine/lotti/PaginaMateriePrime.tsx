import { schemaElencoFornitori } from '@haccp/shared';
import { ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { queryMateriePrime, useMateriePrime } from '../../api/lotti.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/materie-prime');

/** F-139: anagrafica delle materie prime (nessun elenco precaricato). */
export function PaginaMateriePrime() {
  const { t } = useTranslation('lotti');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const [tutte, setTutte] = useState(false);
  const materie = useQuery(queryMateriePrime(tenantId, tutte));
  const fornitori = useQuery({
    queryKey: ['t', tenantId, 'fornitori', 'attivi'],
    queryFn: ({ signal }) =>
      api.get(`/t/${encodeURIComponent(tenantId)}/fornitori`, schemaElencoFornitori, signal),
  });
  const op = useMateriePrime(tenantId);
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.anagrafica.livello ?? 'nessuno',
  );
  const [nuova, setNuova] = useState({
    nome: '',
    categoria: '',
    unita: '',
    fornitori: [] as string[],
  });
  function invia(e: FormEvent) {
    e.preventDefault();
    if (!nuova.nome.trim()) return;
    op.crea.mutate(
      {
        nome: nuova.nome.trim(),
        categoria: nuova.categoria.trim() || null,
        unita: nuova.unita.trim() || null,
        fornitori: nuova.fornitori,
      },
      {
        onSuccess: () => {
          setNuova({ nome: '', categoria: '', unita: '', fornitori: [] });
        },
      },
    );
  }
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('materie.titolo')} sottotitolo={t('materie.spiegazione')} />
      {scrive ? (
        <form
          noValidate
          onSubmit={invia}
          className="flex flex-col gap-3 rounded-lg bg-superficie shadow-scheda p-4"
          aria-labelledby="titolo-nuova-materia"
        >
          <h2 id="titolo-nuova-materia" className="text-titolo-sezione">
            {t('materie.nuova')}
          </h2>
          <Campo
            etichetta={t('materie.nome')}
            value={nuova.nome}
            onChange={(e) => {
              setNuova((n) => ({ ...n, nome: e.target.value }));
            }}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo
              etichetta={t('materie.categoria')}
              value={nuova.categoria}
              onChange={(e) => {
                setNuova((n) => ({ ...n, categoria: e.target.value }));
              }}
            />
            <Campo
              etichetta={t('materie.unita')}
              value={nuova.unita}
              onChange={(e) => {
                setNuova((n) => ({ ...n, unita: e.target.value }));
              }}
            />
          </div>
          {fornitori.data && fornitori.data.fornitori.length > 0 ? (
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 font-medium">{t('materie.fornitori')}</legend>
              {fornitori.data.fornitori.map((f) => (
                <label key={f.id} className="flex min-h-tocco items-center gap-3">
                  <input
                    type="checkbox"
                    className="size-5"
                    checked={nuova.fornitori.includes(f.id)}
                    onChange={(e) => {
                      setNuova((n) => ({
                        ...n,
                        fornitori: e.target.checked
                          ? [...n.fornitori, f.id]
                          : n.fornitori.filter((x) => x !== f.id),
                      }));
                    }}
                  />
                  <span>{f.ragioneSociale}</span>
                </label>
              ))}
            </fieldset>
          ) : null}
          {op.crea.error ? <AvvisoErrore errore={op.crea.error} /> : null}
          <InviaModulo
            inCorso={op.crea.isPending}
            testo={t('materie.crea')}
            testoInCorso={t('materie.creazione')}
          />
        </form>
      ) : null}
      <label className="flex min-h-tocco items-center gap-3">
        <input
          type="checkbox"
          className="size-5"
          checked={tutte}
          onChange={(e) => {
            setTutte(e.target.checked);
          }}
        />
        <span>{t('materie.ancheDisattivate')}</span>
      </label>
      {materie.error ? <AvvisoErrore errore={materie.error} /> : null}
      {op.modifica.error ? <AvvisoErrore errore={op.modifica.error} /> : null}
      {materie.data?.materie.length === 0 ? (
        <p className="text-neutro-600">{t('materie.nessuna')}</p>
      ) : null}
      <ul className="flex flex-col divide-y divide-bordo overflow-hidden rounded-lg bg-superficie shadow-scheda empty:hidden">
        {materie.data?.materie.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <span className="flex flex-col">
              <span className="font-medium">{m.nome}</span>
              <span className="text-sm text-neutro-600">
                {[m.categoria, m.unita, m.attiva ? null : t('materie.disattivata')]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </span>
            {scrive ? (
              <button
                type="button"
                className="min-h-tocco shrink-0 font-medium text-accento underline"
                aria-label={t(m.attiva ? 'materie.disattivaDi' : 'materie.riattivaDi', {
                  nome: m.nome,
                })}
                onClick={() => {
                  op.modifica.mutate({ id: m.id, attiva: !m.attiva });
                }}
              >
                {m.attiva ? t('materie.disattiva') : t('materie.riattiva')}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </ContenitorePagina>
  );
}
