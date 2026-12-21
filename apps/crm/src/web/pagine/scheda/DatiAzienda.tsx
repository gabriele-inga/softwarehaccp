import { Badge, IntestazioneScheda, Scheda } from '@haccp/ui';
import { Archive, Circle, CircleCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import type { SchedaAzienda } from '../../api/schemi.js';
import { spazio } from '../../componenti/numeri.js';
import { Voce } from '../../componenti/Voce.js';
import { it } from '../../i18n/it.js';
import { giorno } from '../clienti/testi-riga.js';
import { nomeFunzione } from './moduli.js';

const t = it.scheda.dati;
const PASSI = ['sede', 'invito', 'giro', 'registrazione'] as const;

/** I quattro passi con cui un'azienda comincia davvero a usare il programma. */
export function PassiAvvio({ passi }: { passi: NonNullable<SchedaAzienda['riepilogo']>['passi'] }) {
  const a = it.scheda.avvio;
  return (
    <Scheda className="gap-4">
      <IntestazioneScheda
        titolo={a.titolo}
        descrizione={a.fatti(PASSI.filter((p) => passi[p] !== null).length)}
      />
      <ul aria-label={a.titolo} className="flex flex-col gap-3 text-sm">
        {PASSI.map((p) => {
          const quando = passi[p];
          const Icona = quando === null ? Circle : CircleCheck;
          return (
            <li key={p} className="flex gap-2.5">
              <Icona
                aria-hidden="true"
                className={`mt-0.5 size-4 shrink-0 ${quando === null ? 'text-neutro-500' : 'text-stato-ok'}`}
              />
              <span>
                <span className="block font-medium">{a.passi[p]}</span>
                <span className="text-neutro-600 tabular-nums">
                  {quando === null ? a.daFare : a.fatto(giorno(quando))}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </Scheda>
  );
}

export const Parte = ({ titolo, children }: { titolo: string; children: ReactNode }) => (
  <section className="flex flex-col gap-3 border-t border-bordo pt-4">
    <h3 className="text-titolo-scheda">{titolo}</h3>
    {children}
  </section>
);

/** I dati che si guardano meno spesso: anagrafica, funzioni e sedi. */
export function DatiAzienda({ scheda }: { scheda: SchedaAzienda }) {
  const { azienda: a, riepilogo } = scheda;
  const eccezioni = Object.entries(a.eccezioni);
  const assente = it.comune.nonIndicato;
  return (
    <Scheda className="gap-5">
      <IntestazioneScheda titolo={t.titolo} />
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Voce nome={t.piva}>{a.piva ?? assente}</Voce>
        <Voce nome={t.iscrizione}>{giorno(a.iscrittaIl)}</Voce>
        <Voce nome={t.attivita}>{a.tipologiaAttivita ?? assente}</Voce>
        {riepilogo ? <Voce nome={t.spazio}>{spazio(riepilogo.spazioByte)}</Voce> : null}
      </dl>
      {eccezioni.length > 0 ? (
        <Parte titolo={t.eccezioni}>
          <ul className="flex flex-col gap-1 text-sm">
            {eccezioni.map(([funzione, attiva]) => (
              <li key={funzione}>
                {attiva ? t.inPiu(nomeFunzione(funzione)) : t.tolta(nomeFunzione(funzione))}
              </li>
            ))}
          </ul>
        </Parte>
      ) : null}
      <Parte titolo={t.sedi(a.sedi.length)}>
        {a.sedi.length === 0 ? (
          <p className="text-sm text-neutro-600">{t.nessunaSede}</p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {a.sedi.map((s, n) => (
              // Le sedi non hanno un identificativo nella risposta e due possono chiamarsi uguale.
              <li key={n} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="block font-medium">{s.nome}</span>
                  <span className="text-neutro-600">
                    {s.comune === null
                      ? t.senzaComune
                      : s.provincia === null
                        ? s.comune
                        : `${s.comune} (${s.provincia})`}
                  </span>
                </span>
                {s.archiviata ? (
                  <Badge icona={<Archive className="size-3.5" />}>{t.archiviata}</Badge>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Parte>
    </Scheda>
  );
}
