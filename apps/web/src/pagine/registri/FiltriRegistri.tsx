import { ESITI } from '@haccp/shared';
import { classi, classiControllo, Pulsante } from '@haccp/ui';
import { useQuery } from '@tanstack/react-query';
import { useId, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { queryContesto, queryPunti } from '../../api/query.js';
import { conFiltri, filtriPuliti, type RicercaRegistri } from './ricerca.js';

const classeCampo = classiControllo();

function Filtro({
  etichetta,
  className,
  children,
}: {
  etichetta: string;
  className?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={classi('flex min-w-0 flex-col gap-1', className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {etichetta}
      </label>
      {children(id)}
    </div>
  );
}

/**
 * F-266: filtri dello storico. Su telefono due colonne; da 1024 px punto, esito e periodo stanno
 * su una riga, e sotto le due caselle con, a destra, «Togli i filtri» quando ce n'è almeno uno.
 */
export function FiltriRegistri({
  tenantId,
  sedeId,
  filtri,
  onFiltri,
}: {
  tenantId: string;
  sedeId: string;
  filtri: RicercaRegistri;
  onFiltri: (f: RicercaRegistri) => void;
}) {
  const { t } = useTranslation('registri');
  const contesto = useQuery(queryContesto(tenantId));
  // L'elenco dei punti richiede la lettura della configurazione (il Dipendente non ce l'ha).
  const vedePunti = (contesto.data?.permessi.config_registri.livello ?? 'nessuno') !== 'nessuno';
  const punti = useQuery({ ...queryPunti(tenantId, sedeId), enabled: vedePunti });
  const campoEsito = useRef<HTMLSelectElement>(null);
  const imposta = (nuovi: Parameters<typeof filtriPuliti>[0]) => {
    onFiltri(filtriPuliti({ ...filtri, ...nuovi }));
  };
  const attivi = conFiltri(filtri);

  return (
    <fieldset className="flex min-w-0 flex-col gap-3 rounded-lg bg-superficie p-4 shadow-scheda">
      <legend className="sr-only">{t('filtri')}</legend>
      <div
        className={classi(
          'grid grid-cols-2 gap-3',
          vedePunti
            ? 'lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_9.5rem_9.5rem]'
            : 'lg:grid-cols-[minmax(0,16rem)_9.5rem_9.5rem]',
        )}
      >
        {vedePunti ? (
          <Filtro etichetta={t('punto')}>
            {(id) => (
              <select
                id={id}
                className={classeCampo}
                value={filtri.punto ?? ''}
                onChange={(e) => {
                  imposta({ punto: e.target.value });
                }}
              >
                <option value="">{t('tutti')}</option>
                {(punti.data?.punti ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            )}
          </Filtro>
        ) : null}
        <Filtro
          etichetta={t('esito')}
          className={vedePunti ? undefined : 'col-span-2 lg:col-span-1'}
        >
          {(id) => (
            <select
              id={id}
              ref={campoEsito}
              className={classeCampo}
              value={filtri.esito ?? ''}
              onChange={(e) => {
                imposta({ esito: ESITI.find((x) => x === e.target.value) });
              }}
            >
              <option value="">{t('tutti')}</option>
              {ESITI.map((e) => (
                <option key={e} value={e}>
                  {t(`esiti.${e}`)}
                </option>
              ))}
            </select>
          )}
        </Filtro>
        <Filtro etichetta={t('dal')}>
          {(id) => (
            <input
              id={id}
              type="date"
              className={classeCampo}
              value={filtri.dal ?? ''}
              onChange={(e) => {
                imposta({ dal: e.target.value });
              }}
            />
          )}
        </Filtro>
        <Filtro etichetta={t('al')}>
          {(id) => (
            <input
              id={id}
              type="date"
              className={classeCampo}
              value={filtri.al ?? ''}
              onChange={(e) => {
                imposta({ al: e.target.value });
              }}
            />
          )}
        </Filtro>
      </div>
      <div className="grid grid-cols-2 items-center gap-x-3 gap-y-1 md:flex md:flex-wrap md:gap-x-5">
        {(['tardive', 'offline'] as const).map((k) => (
          <label
            key={k}
            className="flex min-h-tocco items-center gap-2 md:min-h-controllo md:text-sm"
          >
            <input
              type="checkbox"
              className="size-5 md:size-4"
              checked={filtri[k] === true}
              onChange={(e) => {
                imposta({ [k]: e.target.checked });
              }}
            />
            <span>{t(k === 'tardive' ? 'soloTardive' : 'soloOffline')}</span>
          </label>
        ))}
        {attivi ? (
          <Pulsante
            variante="fantasma"
            dimensione="compatto"
            className="col-span-2 justify-self-end md:ml-auto"
            onClick={() => {
              onFiltri({});
              // Il pulsante sparisce con i filtri: il focus torna al filtro dell'esito.
              campoEsito.current?.focus();
            }}
          >
            {t('togliFiltri')}
          </Pulsante>
        ) : null}
      </div>
    </fieldset>
  );
}
