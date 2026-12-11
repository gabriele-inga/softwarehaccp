import { ContenitorePagina, IntestazionePagina } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryMateriePrime, queryRicette, useRicette } from '../../api/lotti.js';
import { queryContesto } from '../../api/query.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/ricette');

/** F-142: ricette con gli ingredienti predefiniti, per scegliere più in fretta i lotti. */
export function PaginaRicette() {
  const { t } = useTranslation('lotti');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const ricette = useQuery(queryRicette(tenantId, true));
  const materie = useQuery(queryMateriePrime(tenantId));
  const op = useRicette(tenantId);
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.config_registri.livello ?? 'nessuno',
  );
  const [nome, setNome] = useState('');
  const [ingredienti, setIngredienti] = useState<string[]>([]);
  const nomeMateria = (id: string) => materie.data?.materie.find((m) => m.id === id)?.nome ?? '';
  function invia(e: FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return;
    op.crea.mutate(
      { nome: nome.trim(), ingredienti },
      {
        onSuccess: () => {
          setNome('');
          setIngredienti([]);
        },
      },
    );
  }
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('ricette.titolo')} sottotitolo={t('ricette.spiegazione')} />
      {scrive ? (
        <form
          noValidate
          onSubmit={invia}
          className="flex flex-col gap-3 rounded-lg bg-superficie shadow-scheda p-4"
          aria-labelledby="titolo-nuova-ricetta"
        >
          <h2 id="titolo-nuova-ricetta" className="text-titolo-sezione">
            {t('ricette.nuova')}
          </h2>
          <Campo
            etichetta={t('ricette.nome')}
            value={nome}
            onChange={(e) => {
              setNome(e.target.value);
            }}
          />
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 font-medium">{t('ricette.ingredienti')}</legend>
            {materie.data?.materie.length === 0 ? (
              <p className="text-sm text-neutro-600">{t('nessunaMateria')}</p>
            ) : null}
            {materie.data?.materie.map((m) => (
              <label key={m.id} className="flex min-h-tocco items-center gap-3">
                <input
                  type="checkbox"
                  className="size-5"
                  checked={ingredienti.includes(m.id)}
                  onChange={(e) => {
                    setIngredienti((l) =>
                      e.target.checked ? [...l, m.id] : l.filter((x) => x !== m.id),
                    );
                  }}
                />
                <span>{m.nome}</span>
              </label>
            ))}
          </fieldset>
          {op.crea.error ? <AvvisoErrore errore={op.crea.error} /> : null}
          <InviaModulo
            inCorso={op.crea.isPending}
            testo={t('ricette.crea')}
            testoInCorso={t('salvataggio')}
          />
        </form>
      ) : null}
      {ricette.error ? <AvvisoErrore errore={ricette.error} /> : null}
      {op.modifica.error ? <AvvisoErrore errore={op.modifica.error} /> : null}
      {ricette.data?.ricette.length === 0 ? (
        <p className="text-neutro-600">{t('ricette.nessuna')}</p>
      ) : null}
      <ul className="flex flex-col divide-y divide-bordo overflow-hidden rounded-lg bg-superficie shadow-scheda empty:hidden">
        {ricette.data?.ricette.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <span className="flex flex-col">
              <span className="font-medium">{r.nome}</span>
              <span className="text-sm text-neutro-600">
                {[
                  r.ingredienti.map(nomeMateria).join(', '),
                  r.attiva ? null : t('materie.disattivata'),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </span>
            {scrive ? (
              <button
                type="button"
                className="min-h-tocco shrink-0 font-medium text-accento underline"
                aria-label={t(r.attiva ? 'materie.disattivaDi' : 'materie.riattivaDi', {
                  nome: r.nome,
                })}
                onClick={() => {
                  op.modifica.mutate({ id: r.id, attiva: !r.attiva });
                }}
              >
                {r.attiva ? t('materie.disattiva') : t('materie.riattiva')}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </ContenitorePagina>
  );
}
