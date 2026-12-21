import type { VoceAudit } from '@haccp/shared';
import {
  Avviso,
  CampoTesto,
  ContenitorePagina,
  CorpoPannello,
  IntestazionePagina,
  PannelloLaterale,
  Pulsante,
} from '@haccp/ui';
import { useInfiniteQuery, useMutation } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { FileDown, ShieldCheck } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { parametriAudit, queryAudit, verificaAudit, type FiltriAuditWeb } from '../../api/audit.js';
import { sorgenteUrl } from '../../componenti/anteprima/sorgenti.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { Campo } from '../../componenti/Campo.js';
import { Aiuto } from '../../componenti/elenco/Aiuto.js';
import { BarraStrumenti, FiltroBarra } from '../../componenti/elenco/BarraStrumenti.js';
import { ContenutoRiga } from '../../componenti/elenco/ContenutoRiga.js';
import { useTestiPannello } from '../../componenti/elenco/PannelloModulo.js';
import {
  AttesaElenco,
  classeApriInTabella,
  ElencoVuoto,
  TabellaElenco,
} from '../../componenti/elenco/TabellaElenco.js';
import { AvvisoOk } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/audit');

const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'medium',
  });
/** F-352: `piattaforma` siamo noi (stato, piano e funzioni incluse dell'azienda). */
const chiSenzaUtente = (v: VoceAudit) =>
  v.attore === 'piattaforma' ? ('piattaforma' as const) : ('sistema' as const);
const json = (v: unknown) => JSON.stringify(v, null, 2);

/** Una voce del registro: chi, quando e che cosa è cambiato, prima e dopo fianco a fianco. */
function DettaglioVoce({ v, onChiudi }: { v: VoceAudit; onChiudi: () => void }) {
  const { t } = useTranslation('audit');
  const testi = useTestiPannello();
  return (
    <PannelloLaterale
      aperto
      larghezza="larga"
      titolo={t('dettaglio', { n: v.progressivo })}
      descrizione={[dataOra(v.il), v.utente?.nome ?? t(chiSenzaUtente(v))].join(' · ')}
      testi={testi}
      onChiudi={onChiudi}
    >
      <CorpoPannello>
        <dl className="grid gap-4 text-sm lg:grid-cols-2">
          <div>
            <dt className="text-neutro-600">{t('azione')}</dt>
            <dd className="font-medium">{v.azione}</dd>
          </div>
          <div>
            <dt className="text-neutro-600">{t('entita')}</dt>
            <dd className="font-medium">{v.entitaTipo}</dd>
          </div>
          {v.entitaId ? (
            <div className="lg:col-span-2">
              <dt className="text-neutro-600">{t('idEntita')}</dt>
              <dd className="font-mono break-all">{v.entitaId}</dd>
            </div>
          ) : null}
          {v.motivo ? (
            <div className="lg:col-span-2">
              <dt className="text-neutro-600">{t('motivo')}</dt>
              <dd>{v.motivo}</dd>
            </div>
          ) : null}
          {(['prima', 'dopo'] as const).map((k) => (
            <div key={k} className="min-w-0">
              <dt className="text-neutro-600">{t(k)}</dt>
              <dd>
                <pre
                  className="overflow-x-auto rounded-md bg-superficie-tenue p-3 text-xs focus-visible:outline-2 focus-visible:outline-accento"
                  tabIndex={0}
                >
                  {v[k] === null ? '—' : json(v[k])}
                </pre>
              </dd>
            </div>
          ))}
        </dl>
      </CorpoPannello>
    </PannelloLaterale>
  );
}

/**
 * F-081: registro delle attività (audit log) con filtri, dettaglio prima/dopo, export CSV e
 * verifica dell'integrità della catena. Solo con `audit` in lettura. F-270: filtri e azioni nella
 * barra strumenti, voci in tabella, dettaglio nel pannello laterale.
 */
export function PaginaAudit() {
  const { t } = useTranslation('audit');
  const { t: tAnteprima } = useTranslation('anteprima');
  const { tenantId } = rotta.useParams();
  const [filtri, setFiltri] = useState<FiltriAuditWeb>({});
  const voci = useInfiniteQuery(queryAudit(tenantId, filtri));
  const verifica = useMutation({ mutationFn: () => verificaAudit(tenantId) });
  const [aperta, setAperta] = useState<VoceAudit | null>(null);
  const elenco = (voci.data?.pages ?? []).flatMap((p) => p.voci);
  const imposta = (k: keyof FiltriAuditWeb, v: string) => {
    setFiltri((f) => ({ ...f, [k]: v.trim() === '' ? undefined : v.trim() }));
  };
  const attivi = Object.values(filtri).filter(Boolean).length;
  const nomeDi = (v: VoceAudit) =>
    t('apriVoce', { n: v.progressivo, azione: v.azione, entita: v.entitaTipo });
  const chi = (v: VoceAudit) => v.utente?.nome ?? t(chiSenzaUtente(v));
  /** Filtro di testo: vale quando si esce dal campo o con Invio, non a ogni lettera. */
  const testo = (k: 'azione' | 'entitaTipo') => ({
    defaultValue: filtri[k] ?? '',
    onBlur: (e: { target: HTMLInputElement }) => {
      imposta(k, e.target.value);
    },
    onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') imposta(k, e.currentTarget.value);
    },
  });
  return (
    <ContenitorePagina larghezza="piena">
      <IntestazionePagina
        titolo={t('titolo')}
        sottotitolo={
          <span role="status" className="tabular-nums">
            {voci.data ? t('conteggio', { count: elenco.length }) : null}
          </span>
        }
      />
      <BarraStrumenti
        filtri={
          <>
            {(['dal', 'al'] as const).map((k) => (
              <FiltroBarra key={k} etichetta={t(k)}>
                <CampoTesto
                  type="date"
                  className="md:w-36"
                  value={filtri[k] ?? ''}
                  onChange={(e) => {
                    imposta(k, e.target.value);
                  }}
                />
              </FiltroBarra>
            ))}
          </>
        }
        altriFiltri={
          <>
            <Campo etichetta={t('azione')} aiuto={t('aiutoAzione')} {...testo('azione')} />
            <Campo etichetta={t('entita')} aiuto={t('aiutoEntita')} {...testo('entitaTipo')} />
          </>
        }
        filtriAttivi={attivi}
        onTogliFiltri={() => {
          setFiltri({});
        }}
        azioni={[
          [
            {
              id: 'csv',
              Icona: FileDown,
              etichetta: t('csv'),
              spiegazione: t('spiegazioneCsv'),
              file: sorgenteUrl(
                tAnteprima('nomi.registroAudit'),
                `/api/v1/t/${encodeURIComponent(tenantId)}/audit.csv${parametriAudit(filtri)}`,
              ),
            },
            {
              id: 'verifica',
              Icona: ShieldCheck,
              etichetta: t('verifica'),
              spiegazione: t('spiegazioneVerifica'),
              disattivata: verifica.isPending,
              onScegli: () => {
                verifica.mutate();
              },
            },
          ],
        ]}
        aiuto={
          <Aiuto argomento={t('titolo')}>
            <p>{t('spiegazione')}</p>
          </Aiuto>
        }
      />
      {verifica.isPending ? <Avviso role="status">{t('verificaInCorso')}</Avviso> : null}
      {verifica.data ? (
        verifica.data.valida ? (
          <AvvisoOk>{t('catenaValida', { count: verifica.data.righe })}</AvvisoOk>
        ) : (
          <Avviso tono="critico" role="alert">
            {t('catenaRotta', { n: verifica.data.primoAnelloRotto ?? 0 })}
          </Avviso>
        )
      ) : null}
      {verifica.error ? <AvvisoErrore errore={verifica.error} /> : null}
      {voci.error ? <AvvisoErrore errore={voci.error} /> : null}
      {voci.isPending ? <AttesaElenco /> : null}
      {voci.isSuccess && elenco.length === 0 ? (
        <ElencoVuoto titolo={t('nessuna')} testo={t('cambiaFiltri')} />
      ) : null}
      {elenco.length > 0 ? (
        <TabellaElenco
          etichetta={t('titolo')}
          voci={elenco}
          chiave={(v) => String(v.progressivo)}
          colonne={[
            {
              id: 'quando',
              titolo: t('colonne.quando'),
              className: 'w-48 whitespace-nowrap tabular-nums',
              cella: (v) => dataOra(v.il),
            },
            { id: 'chi', titolo: t('colonne.chi'), className: 'w-56', cella: chi },
            {
              id: 'cosa',
              titolo: t('colonne.cosa'),
              cella: (v) => (
                <button
                  type="button"
                  aria-label={nomeDi(v)}
                  className={classeApriInTabella}
                  onClick={() => {
                    setAperta(v);
                  }}
                >
                  {`${v.azione} · ${v.entitaTipo}`}
                </button>
              ),
            },
            {
              id: 'numero',
              titolo: t('colonne.numero'),
              className: 'w-24 whitespace-nowrap tabular-nums',
              cella: (v) => t('numero', { n: v.progressivo }),
            },
          ]}
          riga={(v) => (
            <ContenutoRiga
              nome={`${v.azione} · ${v.entitaTipo}`}
              dati={[dataOra(v.il), chi(v), t('numero', { n: v.progressivo })]}
            />
          )}
          apri={(v, proprieta) => (
            <button
              type="button"
              aria-label={nomeDi(v)}
              {...proprieta}
              onClick={() => {
                setAperta(v);
              }}
            />
          )}
          onApri={setAperta}
        />
      ) : null}
      {voci.hasNextPage ? (
        <Pulsante
          variante="secondario"
          className="md:self-center"
          onClick={() => {
            void voci.fetchNextPage();
          }}
        >
          {t('altre')}
        </Pulsante>
      ) : null}
      {aperta ? (
        <DettaglioVoce
          v={aperta}
          onChiudi={() => {
            setAperta(null);
          }}
        />
      ) : null}
    </ContenitorePagina>
  );
}
