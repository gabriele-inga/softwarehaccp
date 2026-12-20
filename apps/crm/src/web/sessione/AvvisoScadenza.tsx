import { Avviso, Dialogo, Pulsante } from '@haccp/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { chiamate } from '../api/chiamate.js';
import { chiaviQuery, querySessione } from '../api/query.js';
import { AvvisoErrore } from '../componenti/AvvisoErrore.js';
import { it } from '../i18n/it.js';
import { calcolaScadenza, SOGLIA_AVVISO_SECONDI } from './scadenza.js';

/** La finestra di conferma stretta: `Dialogo` di `@haccp/ui` con le sue classi di misura. */
export const CLASSE_FINESTRA_STRETTA = 'md:h-fit md:max-h-[94dvh] md:w-[min(36rem,94vw)]';

function tempo(secondi: number): string {
  const s = Math.ceil(secondi);
  return s >= 60 ? it.sessione.minuti(Math.ceil(s / 60)) : it.sessione.secondi(s);
}

/**
 * Avviso prima della scadenza della sessione. Due minuti prima della chiusura per inattività
 * chiede «Sei ancora qui?» e con «Resta dentro» fa una richiesta vera che rinnova la sessione.
 * Vicino al limite delle 12 ore avvisa soltanto: quello non si rinnova. Allo zero richiede lo
 * stato al servizio: se la sessione è finita arriva un 401 e si torna all'accesso.
 */
export function AvvisoScadenza({ onEsci }: { onEsci: () => void }) {
  const queryClient = useQueryClient();
  const sessione = useQuery(querySessione);
  const [adesso, setAdesso] = useState(() => Date.now());
  /** Avviso chiuso a mano: non ricompare finché la scadenza non torna lontana. */
  const [messoDaParte, setMessoDaParte] = useState(false);

  useEffect(() => {
    const battito = window.setInterval(() => {
      setAdesso(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(battito);
    };
  }, []);

  const resta = useMutation({
    mutationFn: chiamate.restaDentro,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: chiaviQuery.sessione }),
  });

  const scadenza = sessione.data
    ? calcolaScadenza(sessione.data.scadenze, sessione.dataUpdatedAt, adesso)
    : null;
  const vicina = scadenza !== null && scadenza.resta <= SOGLIA_AVVISO_SECONDI;
  const finita = scadenza !== null && scadenza.resta <= 0;

  // Tornata lontana la scadenza, l'avviso potrà ricomparire (stato corretto durante il disegno).
  if (!vicina && messoDaParte) setMessoDaParte(false);

  const { refetch, isFetching } = sessione;
  useEffect(() => {
    if (finita && !isFetching) void refetch();
  }, [finita, isFetching, refetch]);

  if (!scadenza || !vicina) return null;
  const assoluta = scadenza.motivo === 'assoluta';
  const mettiDaParte = () => {
    setMessoDaParte(true);
  };

  return (
    <Dialogo
      aperto={!messoDaParte}
      onChiudi={mettiDaParte}
      titolo={it.sessione.titoloAvviso}
      descrizione={assoluta ? it.sessione.descrizioneAssoluta : it.sessione.descrizioneAvviso}
      className={CLASSE_FINESTRA_STRETTA}
      azioni={
        <>
          <Pulsante variante="secondario" onClick={onEsci}>
            {it.sessione.esciAdesso}
          </Pulsante>
          {assoluta ? (
            <Pulsante data-autofocus="" onClick={mettiDaParte}>
              {it.sessione.hoCapito}
            </Pulsante>
          ) : (
            <Pulsante
              data-autofocus=""
              disabled={resta.isPending}
              onClick={() => {
                resta.mutate();
              }}
            >
              {it.sessione.restaDentro}
            </Pulsante>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-3 p-4">
        <Avviso tono="attenzione" role="alert">
          <p className="tabular-nums">
            {assoluta
              ? it.sessione.siChiudeComunqueTra(tempo(scadenza.resta))
              : it.sessione.siChiudeTra(tempo(scadenza.resta))}
          </p>
        </Avviso>
        {resta.error ? <AvvisoErrore errore={resta.error} /> : null}
      </div>
    </Dialogo>
  );
}
