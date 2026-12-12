import type { DatiChecklistVerifica } from '@haccp/shared';
import {
  classiControllo,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Scheda,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto } from '../../api/query.js';
import { queryChecklistVerifica, useChecklistVerifica } from '../../api/verifiche.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/checklist-verifica');

/** Una voce per riga; `# Titolo` apre una sezione. */
export function vociDaTesto(testo: string): DatiChecklistVerifica['voci'] {
  let sezione: string | null = null;
  const voci: DatiChecklistVerifica['voci'] = [];
  for (const riga of testo.split('\n').map((r) => r.trim())) {
    if (!riga) continue;
    if (riga.startsWith('#')) sezione = riga.replace(/^#+/, '').trim() || null;
    else voci.push({ testo: riga, sezione });
  }
  return voci;
}

/** F-098: checklist degli audit interni, configurate dal consulente. */
export function PaginaChecklistVerifica() {
  const { t } = useTranslation('verifiche');
  const { tenantId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const incluso = contesto.data?.funzioni.includes('audit_interni') ?? false;
  const elenco = useQuery({ ...queryChecklistVerifica(tenantId, true), enabled: incluso });
  const op = useChecklistVerifica(tenantId);
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.piano.livello ?? 'nessuno',
  );
  const [nome, setNome] = useState('');
  const [testo, setTesto] = useState('');
  function invia(e: FormEvent) {
    e.preventDefault();
    const voci = vociDaTesto(testo);
    if (!nome.trim() || voci.length === 0) return;
    op.crea.mutate(
      { nome: nome.trim(), voci },
      {
        onSuccess: () => {
          setNome('');
          setTesto('');
        },
      },
    );
  }
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina
        titolo={t('configura.titolo')}
        sottotitolo={incluso ? t('configura.spiegazione') : undefined}
      />
      {contesto.data && !incluso ? <p className="text-neutro-600">{t('nonIncluso')}</p> : null}
      {incluso && scrive ? (
        <form
          noValidate
          onSubmit={invia}
          className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
          aria-labelledby="titolo-nuova-checklist"
        >
          <h2 id="titolo-nuova-checklist" className="text-titolo-sezione">
            {t('configura.nuova')}
          </h2>
          <Campo
            etichetta={t('configura.nome')}
            value={nome}
            maxLength={120}
            onChange={(e) => {
              setNome(e.target.value);
            }}
          />
          <label className="flex flex-col gap-1">
            <span className="font-medium">{t('configura.voci')}</span>
            <textarea
              rows={8}
              className={`${classiControllo()} py-2`}
              value={testo}
              onChange={(e) => {
                setTesto(e.target.value);
              }}
            />
          </label>
          {op.crea.error ? <AvvisoErrore errore={op.crea.error} /> : null}
          <InviaModulo
            inCorso={op.crea.isPending}
            testo={t('configura.crea')}
            testoInCorso={t('salvataggio')}
          />
        </form>
      ) : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {op.modifica.error ? <AvvisoErrore errore={op.modifica.error} /> : null}
      {elenco.data?.checklist.length === 0 ? (
        <p className="text-neutro-600">{t('configura.nessuna')}</p>
      ) : null}
      {(elenco.data?.checklist.length ?? 0) > 0 ? (
        <Scheda spaziatura="nessuno" className="overflow-hidden">
          <ElencoRighe>
            {elenco.data?.checklist.map((c) => (
              <li
                key={c.id}
                className="flex min-h-tocco items-center justify-between gap-3 px-4 py-2.5"
              >
                <span className="flex flex-col">
                  <span className="font-medium">{c.nome}</span>
                  <span className="text-sm text-neutro-600">
                    {[
                      t('configura.numeroVoci', { count: c.voci.length }),
                      c.attiva ? null : t('configura.disattivata'),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                {scrive ? (
                  <button
                    type="button"
                    className="min-h-tocco font-medium text-accento underline"
                    aria-label={t(c.attiva ? 'configura.disattivaDi' : 'configura.riattivaDi', {
                      nome: c.nome,
                    })}
                    onClick={() => {
                      op.modifica.mutate({ id: c.id, attiva: !c.attiva });
                    }}
                  >
                    {c.attiva ? t('configura.disattiva') : t('configura.riattiva')}
                  </button>
                ) : null}
              </li>
            ))}
          </ElencoRighe>
        </Scheda>
      ) : null}
    </ContenitorePagina>
  );
}
