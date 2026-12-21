import { classi, ElencoRighe, IntestazioneScheda, Pulsante, Scheda, Selezione } from '@haccp/ui';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { queryAttivita } from '../../api/query.js';
import { ErroreConRiprova } from '../../componenti/Errore.js';
import { MostraAltre } from '../../componenti/MostraAltre.js';
import { numero } from '../../componenti/numeri.js';
import { it } from '../../i18n/it.js';
import { giorno } from '../clienti/testi-riga.js';
import { MODULI, nomeModulo, type Modulo } from './moduli.js';

const t = it.scheda.attivita;

function Giorni({ id }: { id: string }) {
  const [modulo, setModulo] = useState<Modulo | undefined>(undefined);
  const attivita = useInfiniteQuery(queryAttivita(id, modulo));
  const pezzi = attivita.data?.pages;
  const giorni = pezzi?.flatMap((p) => p.giorni) ?? [];
  const primo = pezzi?.[0];
  return (
    <>
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <Selezione
          aria-label={t.modulo}
          className="md:w-auto md:shrink-0"
          value={modulo ?? ''}
          onChange={(e) => {
            setModulo(MODULI.find((m) => m === e.target.value));
          }}
        >
          <option value="">{t.tuttiIModuli}</option>
          {MODULI.map((m) => (
            <option key={m} value={m}>
              {nomeModulo(m)}
            </option>
          ))}
        </Selezione>
        <p role="status" className="text-sm text-neutro-600">
          {pezzi === undefined
            ? attivita.error
              ? ''
              : it.comune.caricamento
            : attivita.isPlaceholderData
              ? it.comune.caricamento
              : t.letta}
        </p>
      </div>
      {pezzi ? (
        <div
          aria-busy={attivita.isPlaceholderData}
          className={classi(
            'flex flex-col gap-3 transition-opacity duration-150 motion-reduce:transition-none',
            attivita.isPlaceholderData ? 'opacity-60' : '',
          )}
        >
          {/* La prima finestra può essere vuota anche se prima c'è attività: si dice quale. */}
          {primo?.giorni.length === 0 ? (
            <p className="text-sm">
              {primo.precedente === null
                ? t.vuota
                : t.vuotaFinestra(giorno(primo.dal), giorno(primo.al))}
            </p>
          ) : null}
          {giorni.length > 0 ? (
            <ElencoRighe aria-label={t.elenco} className="border-y border-bordo">
              {giorni.map((g) => (
                <li
                  key={g.giorno}
                  className="flex flex-col gap-1 py-3 text-sm tabular-nums md:flex-row md:gap-4"
                >
                  <span className="flex shrink-0 justify-between gap-3 md:w-52 md:flex-col md:justify-start md:gap-0">
                    <span className="font-semibold">{giorno(g.giorno)}</span>
                    <span className="text-neutro-600">
                      {it.scheda.utilizzo.operazioni(g.operazioni, numero(g.operazioni))}
                    </span>
                  </span>
                  <ul className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1">
                    {g.voci.map((v) => (
                      <li key={v.modulo}>
                        {nomeModulo(v.modulo)} <strong>{numero(v.operazioni)}</strong>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ElencoRighe>
          ) : null}
          {giorni.length > 0 || attivita.hasNextPage ? (
            <MostraAltre
              testo={t.precedenti}
              altre={attivita.hasNextPage}
              inCorso={attivita.isFetching}
              onMostra={async () => {
                const dopo = await attivita.fetchNextPage();
                return dopo.hasNextPage;
              }}
            />
          ) : null}
        </div>
      ) : null}
      {attivita.error ? (
        <ErroreConRiprova
          errore={attivita.error}
          inCorso={attivita.isFetching}
          onRiprova={() => {
            void (attivita.isFetchNextPageError ? attivita.fetchNextPage() : attivita.refetch());
          }}
        />
      ) : null}
    </>
  );
}

/**
 * L'attività giorno per giorno: solo quante operazioni in quale modulo. Si carica quando la si
 * chiede: così aprire una scheda legge meno dati e lascia una riga in meno nel registro.
 */
export function Attivita({ id }: { id: string }) {
  const [aperta, setAperta] = useState(false);
  return (
    <Scheda className="gap-4">
      <IntestazioneScheda titolo={t.titolo} descrizione={t.descrizione} />
      {aperta ? (
        <Giorni id={id} />
      ) : (
        <Pulsante
          variante="secondario"
          className="md:self-start"
          onClick={() => {
            setAperta(true);
          }}
        >
          {t.mostra}
        </Pulsante>
      )}
    </Scheda>
  );
}
