import { schemaDispositivo, schemaDispositivoCreato, schemaElencoDispositivi } from '@haccp/shared';
import { Avviso, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client.js';
import { queryContesto, querySedi } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { formattaData } from '../documenti/comune.js';
import { InviaModulo } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/impostazioni/dispositivi');

/** F-022: dispositivi condivisi (tablet) delle sedi: abbinamento con codice e revoca. */
export function PaginaDispositivi() {
  const { t } = useTranslation('dispositivo');
  const { tenantId } = rotta.useParams();
  const queryClient = useQueryClient();
  const { sede } = useSedeCorrente(tenantId);
  const sedi = useQuery(querySedi(tenantId));
  const contesto = useQuery(queryContesto(tenantId));
  const gestione = contesto.data?.permessi.utenti.livello === 'gestione';
  const base = `/t/${encodeURIComponent(tenantId)}`;
  const chiave = ['t', tenantId, 'dispositivi'] as const;
  const elenco = useQuery({
    queryKey: chiave,
    queryFn: ({ signal }) => api.get(`${base}/dispositivi`, schemaElencoDispositivi, signal),
  });
  const [nome, setNome] = useState('');
  const crea = useMutation({
    mutationFn: () =>
      api.post(
        `${base}/sedi/${encodeURIComponent(sede?.id ?? '')}/dispositivi`,
        { nome: nome.trim() },
        schemaDispositivoCreato,
      ),
    onSuccess: async () => {
      setNome('');
      await queryClient.invalidateQueries({ queryKey: chiave });
    },
  });
  const revoca = useMutation({
    mutationFn: (id: string) =>
      api.post(
        `${base}/dispositivi/${encodeURIComponent(id)}/revoca`,
        undefined,
        schemaDispositivo,
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiave }),
  });
  const nomeSede = (id: string) => sedi.data?.sedi.find((s) => s.id === id)?.nome ?? '';

  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titoloGestione')} sottotitolo={t('spiegazione')} />
      {gestione && sede ? (
        <form
          noValidate
          aria-label={t('nuovo')}
          className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda"
          onSubmit={(e) => {
            e.preventDefault();
            if (nome.trim()) crea.mutate();
          }}
        >
          <h2 className="text-titolo-sezione">{t('nuovoPer', { sede: sede.nome })}</h2>
          <Campo
            etichetta={t('nome')}
            value={nome}
            maxLength={80}
            onChange={(e) => {
              setNome(e.target.value);
            }}
          />
          {crea.error ? <AvvisoErrore errore={crea.error} /> : null}
          {crea.data ? (
            <Avviso tono="successo" role="status">
              <div className="flex flex-col gap-1">
                <span>{t('codiceDaDigitare')}</span>
                <span className="font-mono text-3xl font-bold tracking-widest">
                  {crea.data.codice}
                </span>
                <span className="text-sm">
                  {t('scade', {
                    ora: new Date(crea.data.codiceScadeIl).toLocaleTimeString('it-IT', {
                      hour: '2-digit',
                      minute: '2-digit',
                    }),
                  })}
                </span>
              </div>
            </Avviso>
          ) : null}
          <InviaModulo inCorso={crea.isPending} testo={t('crea')} testoInCorso={t('attendere')} />
        </form>
      ) : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {revoca.error ? <AvvisoErrore errore={revoca.error} /> : null}
      <ul className="flex flex-col gap-2">
        {elenco.data?.dispositivi.map((d) => (
          <li key={d.id} className="flex flex-col gap-1 rounded-lg bg-superficie p-4 shadow-scheda">
            <span className="font-medium">
              {d.nome} · {nomeSede(d.sedeId)}
            </span>
            <span className="text-sm text-neutro-600">
              {t(`stati.${d.stato}`)}
              {d.ultimoAccessoIl
                ? ` · ${t('ultimoAccesso', { data: formattaData(new Date(d.ultimoAccessoIl)) })}`
                : ''}
            </span>
            {gestione && d.stato !== 'revocato' ? (
              <Pulsante
                variante="secondario"
                className="self-start"
                disabled={revoca.isPending}
                onClick={() => {
                  if (window.confirm(t('confermaRevoca', { nome: d.nome }))) revoca.mutate(d.id);
                }}
              >
                {t('revoca', { nome: d.nome })}
              </Pulsante>
            ) : null}
          </li>
        ))}
      </ul>
    </ContenitorePagina>
  );
}
