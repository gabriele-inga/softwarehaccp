import {
  Avviso,
  Badge,
  Dialogo,
  ElencoRighe,
  IntestazioneScheda,
  Pulsante,
  Scheda,
  Scheletro,
} from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { CircleCheck, LogOut, Monitor } from 'lucide-react';
import { useState } from 'react';
import { vaiAllAccesso } from '../../accesso.js';
import { chiamate } from '../../api/chiamate.js';
import { chiaviQuery, querySessioni } from '../../api/query.js';
import type { SessioneAttiva } from '../../api/schemi.js';
import { AvvisoErrore } from '../../componenti/AvvisoErrore.js';
import { dataOra } from '../../componenti/ora.js';
import { it } from '../../i18n/it.js';
import { CLASSE_FINESTRA_STRETTA } from '../../sessione/AvvisoScadenza.js';
import { descriviBrowser } from './browser.js';

const t = it.impostazioni.sessioni;

function Riga({
  sessione,
  onChiudi,
  inCorso,
}: {
  sessione: SessioneAttiva;
  onChiudi: () => void;
  inCorso: boolean;
}) {
  return (
    <li className="flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Monitor aria-hidden="true" className="size-5 shrink-0 text-neutro-600" />
          <span className="min-w-0 text-sm font-semibold break-words">
            {descriviBrowser(sessione.browser)}
          </span>
          {sessione.attuale ? (
            <Badge tono="successo" icona={<CircleCheck aria-hidden="true" className="size-3.5" />}>
              {t.questa}
            </Badge>
          ) : null}
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm md:grid-cols-3">
          <div>
            <dt className="text-xs font-semibold text-neutro-600">{t.daDove}</dt>
            <dd className="break-all tabular-nums">
              {sessione.indirizzo ?? it.comune.nonIndicato}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-neutro-600">{t.iniziata}</dt>
            <dd className="tabular-nums">{dataOra(sessione.iniziataIl)}</dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-neutro-600">{t.ultimaAttivita}</dt>
            <dd className="tabular-nums">{dataOra(sessione.ultimaAttivitaIl)}</dd>
          </div>
        </dl>
      </div>
      {sessione.attuale ? (
        <p className="text-sm text-neutro-600">{t.questaNota}</p>
      ) : (
        <Pulsante variante="secondario" dimensione="compatto" disabled={inCorso} onClick={onChiudi}>
          {t.chiudi}
        </Pulsante>
      )}
    </li>
  );
}

/** Le proprie sessioni attive, con la chiusura di una sola e «Esci da tutti i dispositivi». */
export function ParteSessioni() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const sessioni = useQuery(querySessioni);
  const [chiedeConferma, setChiedeConferma] = useState(false);

  const chiudiUna = useMutation({
    mutationFn: chiamate.chiudiSessione,
    onSettled: () => queryClient.invalidateQueries({ queryKey: chiaviQuery.sessioni }),
  });

  const esciDaTutti = useMutation({
    mutationFn: chiamate.uscitaOvunque,
    onSuccess: () => {
      vaiAllAccesso(router, queryClient, 'uscita-ovunque');
    },
  });

  return (
    <>
      <Scheda spaziatura="nessuno" className="gap-0 overflow-hidden">
        <IntestazioneScheda
          className="p-4"
          titolo={t.titolo}
          descrizione={t.descrizione}
          azioni={
            <Pulsante
              variante="critico"
              onClick={() => {
                setChiedeConferma(true);
              }}
            >
              <LogOut aria-hidden="true" className="size-5" />
              {t.esciDaTutti}
            </Pulsante>
          }
        />
        {chiudiUna.error ? (
          <div className="px-4 pb-3">
            <AvvisoErrore errore={chiudiUna.error} />
          </div>
        ) : null}
        {sessioni.isPending ? (
          <div aria-busy="true" className="flex flex-col gap-3 border-t border-bordo p-4">
            <span className="sr-only">{it.comune.caricamento}</span>
            <Scheletro className="h-4 w-2/3" />
            <Scheletro className="h-4 w-1/2" />
          </div>
        ) : null}
        {sessioni.error ? (
          <div className="flex flex-col gap-3 border-t border-bordo p-4">
            <Avviso tono="critico" role="alert">
              <p>{t.errore}</p>
            </Avviso>
            <div>
              <Pulsante
                variante="secondario"
                onClick={() => {
                  void sessioni.refetch();
                }}
              >
                {it.comune.riprova}
              </Pulsante>
            </div>
          </div>
        ) : null}
        {sessioni.data ? (
          <ElencoRighe aria-label={t.elenco} className="border-t border-bordo">
            {sessioni.data.sessioni.map((s) => (
              <Riga
                key={s.id}
                sessione={s}
                inCorso={chiudiUna.isPending}
                onChiudi={() => {
                  chiudiUna.mutate(s.id);
                }}
              />
            ))}
          </ElencoRighe>
        ) : null}
      </Scheda>
      <Avviso tono="info">
        <p>{t.nonRiconosci}</p>
      </Avviso>

      <Dialogo
        aperto={chiedeConferma}
        onChiudi={() => {
          setChiedeConferma(false);
        }}
        titolo={t.titoloEsciDaTutti}
        descrizione={t.descrizioneEsciDaTutti}
        className={CLASSE_FINESTRA_STRETTA}
        azioni={
          <>
            <Pulsante
              variante="secondario"
              data-autofocus=""
              onClick={() => {
                setChiedeConferma(false);
              }}
            >
              {it.comune.annulla}
            </Pulsante>
            <Pulsante
              variante="critico"
              disabled={esciDaTutti.isPending}
              onClick={() => {
                esciDaTutti.mutate();
              }}
            >
              {t.confermaEsciDaTutti}
            </Pulsante>
          </>
        }
      >
        <div className="flex flex-col gap-3 p-4">
          <p className="text-sm">{t.testoEsciDaTutti}</p>
          {esciDaTutti.error ? <AvvisoErrore errore={esciDaTutti.error} /> : null}
        </div>
      </Dialogo>
    </>
  );
}
