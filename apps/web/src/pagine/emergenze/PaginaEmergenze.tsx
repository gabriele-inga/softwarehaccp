import type { VoceEmergenza } from '@haccp/shared';
import {
  Badge,
  classi,
  classiRigaElenco,
  ContenitorePagina,
  IntestazionePagina,
  Pulsante,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryEmergenze, queryTipiEmergenza, useEmergenze } from '../../api/emergenze.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';

const rotta = getRouteApi('/t/$tenantId/emergenze');
const classeVoce = classi(classiRigaElenco, 'flex-col items-start justify-center gap-0.5');
const classeLink = 'flex min-h-tocco items-center self-start font-medium text-accento underline';
const classeSelect = 'min-h-tocco rounded-md border border-bordo bg-superficie px-3';
export const quando = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', { timeZone: 'Europe/Rome' });

/** Attivazione in due passaggi: tipo e motivo, poi la conferma esplicita. */
function Attivazione({ tenantId, sedeId }: { tenantId: string; sedeId: string }) {
  const { t } = useTranslation('emergenze');
  const navigate = useNavigate();
  const tipi = useQuery(queryTipiEmergenza(tenantId));
  const { attiva } = useEmergenze(tenantId, sedeId);
  const [tipoId, setTipoId] = useState('');
  const [motivo, setMotivo] = useState('');
  const [daConfermare, setDaConfermare] = useState(false);
  const attivi = (tipi.data?.tipi ?? []).filter((x) => x.attivo);
  const scelto = attivi.find((x) => x.id === tipoId);
  function avanti(e: FormEvent) {
    e.preventDefault();
    if (scelto && motivo.trim()) setDaConfermare(true);
  }
  if (tipi.isSuccess && attivi.length === 0) return <p>{t('nessunTipo')}</p>;
  return (
    <section
      aria-labelledby="attiva-emergenza"
      className="flex flex-col gap-3 rounded-lg border-2 border-tono-critico-forte bg-superficie p-4 shadow-scheda"
    >
      <h2 id="attiva-emergenza" className="text-titolo-sezione">
        {t('titolo')}
      </h2>
      {attiva.error ? <AvvisoErrore errore={attiva.error} /> : null}
      {!daConfermare ? (
        <form noValidate onSubmit={avanti} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-medium">{t('tipo')}</span>
            <select
              className={classeSelect}
              value={tipoId}
              onChange={(e) => {
                setTipoId(e.target.value);
              }}
            >
              <option value="">{t('scegli')}</option>
              {attivi.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nome}
                </option>
              ))}
            </select>
          </label>
          <Campo
            etichetta={t('motivo')}
            value={motivo}
            maxLength={500}
            required
            onChange={(e) => {
              setMotivo(e.target.value);
            }}
          />
          <Pulsante type="submit" className="self-start" disabled={!scelto || !motivo.trim()}>
            {t('avanti')}
          </Pulsante>
        </form>
      ) : (
        <div
          role="alertdialog"
          aria-labelledby="conferma-emergenza"
          className="flex flex-col gap-3"
        >
          <p id="conferma-emergenza" className="font-semibold">
            {t('conferma', { tipo: scelto?.nome ?? '' })}
          </p>
          <p className="text-sm text-neutro-600">{t('confermaAiuto')}</p>
          <div className="flex flex-wrap gap-3">
            <Pulsante
              variante="critico"
              disabled={attiva.isPending}
              onClick={() => {
                attiva.mutate(
                  { tipoId, motivo: motivo.trim(), conferma: true },
                  {
                    onSuccess: (d) => {
                      void navigate({
                        to: '/t/$tenantId/emergenze/$emergenzaId',
                        params: { tenantId, emergenzaId: d.id },
                      });
                    },
                  },
                );
              }}
            >
              {attiva.isPending ? t('attivando') : t('attiva')}
            </Pulsante>
            <Pulsante
              variante="secondario"
              onClick={() => {
                setDaConfermare(false);
              }}
            >
              {t('annulla')}
            </Pulsante>
          </div>
        </div>
      )}
    </section>
  );
}

function Voce({ tenantId, e }: { tenantId: string; e: VoceEmergenza }) {
  const { t } = useTranslation('emergenze');
  return (
    <li data-testid="voce-emergenza">
      <Link
        to="/t/$tenantId/emergenze/$emergenzaId"
        params={{ tenantId, emergenzaId: e.id }}
        className={classeVoce}
      >
        <span className="flex flex-wrap items-center gap-2 font-medium">
          {e.nomeTipo}
          {e.chiusaIl ? (
            <Badge tono="neutro">{t('chiusa')}</Badge>
          ) : (
            <Badge tono="critico">{t('inCorso')}</Badge>
          )}
        </span>
        <span className="text-sm text-neutro-600">
          {t('attivataDa', { nome: e.attivataDa, quando: quando(e.attivataIl) })}
          {e.numeroPassi > 0
            ? ` · ${t('passiFatti', { fatti: e.passiFatti.length, totale: e.numeroPassi })}`
            : ''}
        </span>
      </Link>
    </li>
  );
}

/** F-209: pulsante di emergenza della sede, con l'elenco delle emergenze. */
export function PaginaEmergenze() {
  const { t } = useTranslation('emergenze');
  const { tenantId } = rotta.useParams();
  const { sede } = useSedeCorrente(tenantId);
  const contesto = useQuery(queryContesto(tenantId));
  const elenco = useQuery({ ...queryEmergenze(tenantId, sede?.id ?? ''), enabled: Boolean(sede) });
  const permessi = contesto.data?.permessi;
  const scrive = ['scrittura', 'gestione'].includes(permessi?.registri.livello ?? 'nessuno');
  const configura = ['scrittura', 'gestione'].includes(
    permessi?.config_registri.livello ?? 'nessuno',
  );
  const emergenze = elenco.data?.emergenze ?? [];
  const attive = emergenze.filter((e) => !e.chiusaIl);
  const chiuse = emergenze.filter((e) => e.chiusaIl);
  const elencoDi = (voci: VoceEmergenza[]) => (
    <ul className="flex flex-col divide-y divide-bordo overflow-hidden rounded-lg bg-superficie shadow-scheda">
      {voci.map((e) => (
        <Voce key={e.id} tenantId={tenantId} e={e} />
      ))}
    </ul>
  );
  return (
    <ContenitorePagina larghezza="stretta">
      <IntestazionePagina titolo={t('titolo')} sottotitolo={sede?.nome} />
      <p className="text-neutro-600">{t('spiegazione')}</p>
      {configura ? (
        <Link to="/t/$tenantId/emergenze/tipi" params={{ tenantId }} className={classeLink}>
          {t('gestisciTipi')}
        </Link>
      ) : null}
      {sede && scrive ? <Attivazione tenantId={tenantId} sedeId={sede.id} /> : null}
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {attive.length > 0 ? (
        <section aria-labelledby="emergenze-attive" className="flex flex-col gap-2">
          <h2 id="emergenze-attive" className="text-titolo-sezione">
            {t('attive')}
          </h2>
          {elencoDi(attive)}
        </section>
      ) : null}
      {chiuse.length > 0 ? (
        <section aria-labelledby="emergenze-chiuse" className="flex flex-col gap-2">
          <h2 id="emergenze-chiuse" className="text-titolo-sezione">
            {t('chiuse')}
          </h2>
          {elencoDi(chiuse)}
        </section>
      ) : null}
      {elenco.isSuccess && emergenze.length === 0 ? <p>{t('nessuna')}</p> : null}
    </ContenitorePagina>
  );
}
