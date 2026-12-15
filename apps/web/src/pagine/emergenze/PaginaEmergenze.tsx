import type { VoceEmergenza } from '@haccp/shared';
import {
  Badge,
  classi,
  classiRigaElenco,
  ContenitorePagina,
  ElencoRighe,
  IntestazionePagina,
  Pulsante,
  Scheda,
  Selezione,
} from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { ListChecks } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { queryEmergenze, queryTipiEmergenza, useEmergenze } from '../../api/emergenze.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { AzioniPagina } from '../../componenti/elenco/AzioniPagina.js';

const rotta = getRouteApi('/t/$tenantId/emergenze');
const classeVoce = classi(classiRigaElenco, 'flex-col items-start justify-center gap-0.5');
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
      <p className="text-sm text-neutro-600">{t('spiegazione')}</p>
      {attiva.error ? <AvvisoErrore errore={attiva.error} /> : null}
      {!daConfermare ? (
        <form noValidate onSubmit={avanti} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-medium md:text-sm">{t('tipo')}</span>
            <Selezione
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
            </Selezione>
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

/**
 * F-209: pulsante di emergenza della sede, con l'elenco delle emergenze. F-270: attivazione ed
 * elenco affiancati su desktop; i tipi di emergenza sono un'icona dell'intestazione.
 */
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
  const elencoDi = (id: string, titolo: string, voci: VoceEmergenza[]) =>
    voci.length > 0 ? (
      <section aria-labelledby={id}>
        <Scheda spaziatura="nessuno" className="gap-2 overflow-hidden">
          <h2 id={id} className="px-4 pt-4 text-titolo-sezione">
            {titolo}
          </h2>
          <ElencoRighe>
            {voci.map((e) => (
              <Voce key={e.id} tenantId={tenantId} e={e} />
            ))}
          </ElencoRighe>
        </Scheda>
      </section>
    ) : null;
  const attiva = sede !== undefined && scrive;
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={sede?.nome}
        azioni={
          configura ? (
            <AzioniPagina
              azioni={[
                {
                  id: 'tipi',
                  Icona: ListChecks,
                  etichetta: t('gestisciTipi'),
                  spiegazione: t('spiegazioneTipi'),
                  collegamento: <Link to="/t/$tenantId/emergenze/tipi" params={{ tenantId }} />,
                },
              ]}
            />
          ) : null
        }
      />
      {elenco.error ? <AvvisoErrore errore={elenco.error} /> : null}
      {/* Il modulo di attivazione resta aperto: in un'emergenza un clic in meno conta. */}
      <div className={classi('grid gap-4 *:min-w-0', attiva && 'lg:grid-cols-2 lg:items-start')}>
        {attiva ? <Attivazione tenantId={tenantId} sedeId={sede.id} /> : null}
        <div className="flex flex-col gap-4">
          {elencoDi('emergenze-attive', t('attive'), attive)}
          {elencoDi('emergenze-chiuse', t('chiuse'), chiuse)}
          {elenco.isSuccess && emergenze.length === 0 ? (
            <Scheda>
              <p className="text-neutro-600">{t('nessuna')}</p>
            </Scheda>
          ) : null}
        </div>
      </div>
    </ContenitorePagina>
  );
}
