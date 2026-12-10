import { ESITI_VOCE_VERIFICA, type EsitoVoceVerifica, type VerificaInterna } from '@haccp/shared';
import { classiControllo, ContenitorePagina, IntestazionePagina, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRichiediExport } from '../../api/export.js';
import { queryContesto } from '../../api/query.js';
import { useSedeCorrente } from '../../api/sede-corrente.js';
import { queryVerifica, useVerifiche } from '../../api/verifiche.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { AvvisoOk } from '../accesso/comune.js';

const rotta = getRouteApi('/t/$tenantId/verifiche/$verificaId');
const data = (giorno: string) => giorno.split('-').reverse().join('/');
const dataOra = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', {
    timeZone: 'Europe/Rome',
    dateStyle: 'short',
    timeStyle: 'short',
  });

type Bozza = Record<string, { esito: EsitoVoceVerifica | ''; note: string }>;

function Compilazione({
  tenantId,
  sedeId,
  v,
  scrive,
}: {
  tenantId: string;
  sedeId: string;
  v: VerificaInterna;
  scrive: boolean;
}) {
  const { t } = useTranslation('verifiche');
  const op = useVerifiche(tenantId, sedeId);
  const report = useRichiediExport(tenantId);
  const modificabile = scrive && v.stato === 'pianificata';
  const [bozza, setBozza] = useState<Bozza>(() =>
    Object.fromEntries(
      v.voci.map((x) => [
        x.id,
        { esito: v.esiti[x.id]?.esito ?? '', note: v.esiti[x.id]?.note ?? '' },
      ]),
    ),
  );
  const [note, setNote] = useState(v.note ?? '');
  const mancanti = v.voci.filter((x) => !bozza[x.id]?.esito).length;
  const invia = (completa: boolean) => {
    const esiti = Object.fromEntries(
      Object.entries(bozza).flatMap(([id, e]) =>
        e.esito ? [[id, { esito: e.esito, note: e.note.trim() || null }]] : [],
      ),
    );
    op.compila.mutate({ id: v.id, esiti, note: note.trim() || null, completa });
  };
  // Titolo di sezione sulla prima voce di ogni sezione.
  const titoliSezione = v.voci.map((x, i) =>
    x.sezione && x.sezione !== v.voci[i - 1]?.sezione ? x.sezione : null,
  );
  return (
    <>
      <ol className="flex flex-col gap-3">
        {v.voci.map((x, i) => {
          const titoloSezione = titoliSezione[i];
          const e = bozza[x.id] ?? { esito: '', note: '' };
          const salvato = v.esiti[x.id];
          return (
            <li key={x.id} className="flex flex-col gap-2">
              {titoloSezione ? (
                <h2 className="mt-2 px-1 text-titolo-sezione">{titoloSezione}</h2>
              ) : null}
              <fieldset className="flex flex-col gap-2 rounded-lg bg-superficie p-4 shadow-scheda">
                <legend className="sr-only">{t('esitoDi', { voce: x.testo })}</legend>
                <span className="font-medium" aria-hidden="true">
                  {x.testo}
                </span>
                {modificabile ? (
                  <>
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {ESITI_VOCE_VERIFICA.map((es) => (
                        <label key={es} className="flex min-h-tocco items-center gap-2">
                          <input
                            type="radio"
                            name={`esito-${x.id}`}
                            className="size-5"
                            checked={e.esito === es}
                            onChange={() => {
                              setBozza((b) => ({ ...b, [x.id]: { ...e, esito: es } }));
                            }}
                          />
                          <span>{t(`esiti.${es}`)}</span>
                        </label>
                      ))}
                    </div>
                    <label className="flex flex-col gap-1">
                      <span className="text-sm font-medium">{t('note')}</span>
                      <input
                        aria-label={t('noteDi', { voce: x.testo })}
                        className={classiControllo()}
                        value={e.note}
                        maxLength={1000}
                        onChange={(ev) => {
                          const nota = ev.target.value;
                          setBozza((b) => ({ ...b, [x.id]: { ...e, note: nota } }));
                        }}
                      />
                    </label>
                  </>
                ) : (
                  <span className="text-sm text-neutro-600">
                    {[
                      salvato ? t(`esiti.${salvato.esito}`) : t('nonCompilata'),
                      salvato?.note ?? null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                )}
                {salvato?.ncId ? (
                  <Link
                    to="/t/$tenantId/nc/$ncId"
                    params={{ tenantId, ncId: salvato.ncId }}
                    className="flex min-h-tocco items-center self-start font-medium text-accento underline"
                  >
                    {t('apriNc')}
                  </Link>
                ) : null}
              </fieldset>
            </li>
          );
        })}
      </ol>
      {modificabile ? (
        <div className="flex flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
          <label className="flex flex-col gap-1">
            <span className="font-medium">{t('noteFinali')}</span>
            <textarea
              rows={3}
              className={`${classiControllo()} py-2`}
              value={note}
              maxLength={2000}
              onChange={(ev) => {
                setNote(ev.target.value);
              }}
            />
          </label>
          {op.compila.isSuccess && op.compila.data.stato === 'pianificata' ? (
            <AvvisoOk>{t('salvato')}</AvvisoOk>
          ) : null}
          {op.compila.error ? <AvvisoErrore errore={op.compila.error} /> : null}
          <p className="text-sm text-neutro-600">{t('spiegazioneCompleta')}</p>
          {mancanti > 0 ? (
            <p className="text-sm text-neutro-600">{t('daCompilare', { count: mancanti })}</p>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <Pulsante
              type="button"
              variante="secondario"
              disabled={op.compila.isPending}
              onClick={() => {
                invia(false);
              }}
            >
              {t('salvaBozza')}
            </Pulsante>
            <Pulsante
              type="button"
              disabled={op.compila.isPending || mancanti > 0}
              onClick={() => {
                invia(true);
              }}
            >
              {t('completa')}
            </Pulsante>
            <Pulsante
              type="button"
              variante="fantasma"
              disabled={op.annulla.isPending}
              onClick={() => {
                op.annulla.mutate(v.id);
              }}
            >
              {t('annulla')}
            </Pulsante>
          </div>
          {op.annulla.error ? <AvvisoErrore errore={op.annulla.error} /> : null}
        </div>
      ) : null}
      {v.stato === 'completata' && scrive ? (
        <div className="flex flex-col gap-2">
          <Pulsante
            type="button"
            variante="secondario"
            className="self-start"
            disabled={report.isPending}
            onClick={() => {
              report.mutate({ tipo: 'verifica_interna', sedeId, verificaId: v.id });
            }}
          >
            {t('report')}
          </Pulsante>
          {report.isSuccess ? (
            <AvvisoOk>
              {t('reportRichiesto')}{' '}
              <Link
                to="/t/$tenantId/esportazioni"
                params={{ tenantId }}
                className="font-semibold underline"
              >
                {t('vaiEsportazioni')}
              </Link>
            </AvvisoOk>
          ) : null}
          {report.error ? <AvvisoErrore errore={report.error} /> : null}
        </div>
      ) : null}
    </>
  );
}

/** F-098: compilazione di un audit interno, esito per voce; da completato in sola lettura. */
export function PaginaVerifica() {
  const { t } = useTranslation('verifiche');
  const { tenantId, verificaId } = rotta.useParams();
  const contesto = useQuery(queryContesto(tenantId));
  const { sede } = useSedeCorrente(tenantId);
  const verifica = useQuery({
    ...queryVerifica(tenantId, sede?.id ?? '', verificaId),
    enabled: sede !== undefined,
  });
  const v = verifica.data;
  const scrive = ['scrittura', 'gestione'].includes(
    contesto.data?.permessi.piano.livello ?? 'nessuno',
  );
  const indietro = (
    <Link
      to="/t/$tenantId/verifiche"
      params={{ tenantId }}
      aria-label={t('torna')}
      className="flex size-12 shrink-0 items-center justify-center rounded-lg hover:bg-neutro-200 md:size-10"
    >
      <ArrowLeft aria-hidden="true" className="size-6 md:size-5" />
    </Link>
  );
  return (
    <ContenitorePagina larghezza="stretta">
      {v ? (
        <IntestazionePagina
          indietro={indietro}
          titolo={t('dettaglio', { titolo: v.titolo })}
          sottotitolo={
            <>
              <span className="block">
                {t('sottotitolo', { data: data(v.pianificataIl), stato: t(`stati.${v.stato}`) })}
              </span>
              {v.eseguitaIl ? (
                <span className="block">
                  {t('eseguito', { data: dataOra(v.eseguitaIl), chi: v.completataDa ?? '' })}
                </span>
              ) : null}
              {v.auditore ? <span className="block">{v.auditore}</span> : null}
            </>
          }
        />
      ) : (
        <div>{indietro}</div>
      )}
      {verifica.error ? <AvvisoErrore errore={verifica.error} /> : null}
      {v && sede ? (
        <Compilazione
          key={`${v.id}-${v.stato}`}
          tenantId={tenantId}
          sedeId={sede.id}
          v={v}
          scrive={scrive}
        />
      ) : null}
    </ContenitorePagina>
  );
}
