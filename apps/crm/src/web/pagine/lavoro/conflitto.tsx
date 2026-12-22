/**
 * Note, promemoria e referenti cambiati da un altro dopo l'apertura (F-356). Il servizio rifiuta la
 * versione vecchia e non cambia niente: prima si mostra com'è adesso, poi decide chi scrive.
 */
import { Avviso } from '@haccp/ui';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { conCodice, eErroreApi } from '../../api/errori.js';
import { it } from '../../i18n/it.js';
import { lavoro } from '../../i18n/lavoro.js';

const t = lavoro.conflitto;
/**
 * Il pulsante che conferma compare dove c'era «Salva»: per questo tempo non risponde, o il secondo
 * clic di un doppio clic confermerebbe una versione che nessuno ha letto.
 */
const ATTESA_LETTURA_MS = 1000;

export type Fase<T> =
  /** Nessun conflitto: vale la versione vista all'apertura. */
  | { tipo: 'aperto' }
  /** Il servizio ha detto che è cambiato, ma com'è adesso non si è ancora letto. */
  | { tipo: 'daRileggere' }
  | { tipo: 'cambiato'; attuale: T }
  /** Eliminato, chiuso o tolto: non c'è più niente su cui salvare. */
  | { tipo: 'sparito' };

/** 404, o un promemoria che non è più da fare. */
const nonCePiu = (e: unknown) =>
  (eErroreApi(e) && e.stato === 404) || conCodice(e, 'PROMEMORIA_CHIUSO');

/**
 * Manda una modifica con la versione vista. L'elenco dietro non si rilegge finché il pannello è
 * aperto: la riga potrebbe sparire, e con lei il testo. Lo rilegge chi chiude, se `daRileggere`.
 */
export function useConVersione<T extends { versione: number }, R>({
  visto,
  manda,
  rileggi,
  onFatto,
}: {
  visto: T;
  manda: (versione: number) => Promise<R>;
  /** Com'è adesso, letto dalla rotta normale; niente se non c'è più. */
  rileggi: () => Promise<T | undefined>;
  onFatto: (risposta: R) => void;
}) {
  const [versioneApertura] = useState(visto.versione);
  const [fase, setFase] = useState<Fase<T>>({ tipo: 'aperto' });
  const comparsaIl = useRef(0);
  useEffect(() => {
    // Quando la fase è sullo schermo. Non l'ora del PC, che può cambiare: solo il tempo passato.
    comparsaIl.current = performance.now();
  }, [fase]);
  const appenaComparsa = () => performance.now() - comparsaIl.current < ATTESA_LETTURA_MS;
  const passo = useMutation({
    mutationFn: async (): Promise<{ risposta: R } | null> => {
      if (fase.tipo !== 'daRileggere') {
        try {
          const versione = fase.tipo === 'cambiato' ? fase.attuale.versione : versioneApertura;
          return { risposta: await manda(versione) };
        } catch (e) {
          if (nonCePiu(e)) {
            setFase({ tipo: 'sparito' });
            return null;
          }
          if (!conCodice(e, 'CAMBIATO_NEL_FRATTEMPO')) throw e;
          setFase({ tipo: 'daRileggere' });
        }
      }
      const attuale = await rileggi();
      setFase(attuale === undefined ? { tipo: 'sparito' } : { tipo: 'cambiato', attuale });
      return null;
    },
    // Il testo non resta in memoria oltre il salvataggio.
    gcTime: 0,
    onSuccess: (esito) => {
      if (esito) onFatto(esito.risposta);
    },
  });
  return {
    fase,
    inCorso: passo.isPending,
    errore: passo.error,
    /** Quello che si vede dietro è vecchio. */
    daRileggere: fase.tipo !== 'aperto',
    /** Vero per un secondo: un clic adesso era per il pulsante di prima. */
    appenaComparsa,
    /** Salva; se manca la versione dell'altro, riprova a leggerla. */
    avanti: () => {
      if (fase.tipo === 'sparito' || passo.isPending) return;
      if (fase.tipo === 'cambiato' && appenaComparsa()) return;
      passo.mutate();
    },
  };
}

/** Il nome del pulsante che conferma; `null` se non c'è più niente da confermare. */
export function nomeAzione(
  fase: Fase<unknown>,
  { normale, loStesso }: { normale: string; loStesso: string },
): string | null {
  switch (fase.tipo) {
    case 'aperto':
      return normale;
    case 'daRileggere':
      return it.comune.riprova;
    case 'cambiato':
      return loStesso;
    case 'sparito':
      return null;
  }
}

/**
 * Prende il focus quando compare: si legge subito, scorre in vista, e un secondo Invio non conferma
 * una versione che nessuno ha ancora guardato. Il doppio clic lo ferma `ATTESA_LETTURA_MS`.
 */
function InEvidenza({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <div ref={ref} role="group" aria-label={t.avviso} tabIndex={-1} className="rounded-lg">
      <Avviso tono="attenzione">
        <div className="flex flex-col gap-2">{children}</div>
      </Avviso>
    </div>
  );
}

/**
 * L'altro ha salvato mentre il modulo è aperto, e la pagina se n'è accorta da sola. Non prende il
 * focus: chi scrive non va interrotto. A decidere si pensa quando si salva.
 */
export const CambiatoIntanto = ({
  conseguenza,
  children,
}: {
  conseguenza: string;
  children: ReactNode;
}) => (
  <Avviso tono="attenzione" role="status">
    <div className="flex flex-col gap-2">
      <p>{t.intanto}</p>
      <div className="font-normal">{children}</div>
      <p>{conseguenza}</p>
    </div>
  </Avviso>
);

/** Che cosa è successo intanto, con la versione dell'altro. Niente se non è cambiato niente. */
export function AvvisoConflitto<T extends { versione: number }>({
  fase,
  visto,
  adesso,
  inCorso,
  cambiato,
  sparito,
  conseguenza,
  mostra,
}: {
  fase: Fase<T>;
  /** Com'era all'apertura e com'è nell'elenco dietro, che si aggiorna da solo. */
  visto?: T;
  adesso?: T | undefined;
  inCorso: boolean;
  /** Che cosa è cambiato, in una frase. */
  cambiato: string;
  sparito: string;
  /** Che cosa succede confermando lo stesso. */
  conseguenza: string;
  mostra: (attuale: T) => ReactNode;
}) {
  if (fase.tipo === 'sparito') {
    return (
      <InEvidenza key="sparito">
        <p>{sparito}</p>
      </InEvidenza>
    );
  }
  if (fase.tipo === 'cambiato') {
    return (
      <InEvidenza key={fase.attuale.versione}>
        <p>{cambiato}</p>
        <div className="font-normal">{mostra(fase.attuale)}</div>
        <p>{conseguenza}</p>
      </InEvidenza>
    );
  }
  if (fase.tipo === 'daRileggere') {
    return inCorso ? null : (
      <InEvidenza key="daRileggere">
        <p>{t.daRileggere}</p>
      </InEvidenza>
    );
  }
  return visto && adesso && adesso.versione !== visto.versione ? (
    <CambiatoIntanto conseguenza={t.intantoVersione}>{mostra(adesso)}</CambiatoIntanto>
  ) : null;
}

/** I campi della versione dell'altro: sempre testo, isolato da ciò che ha accanto. */
export const CampiAttuali = ({ campi }: { campi: readonly (readonly [string, string])[] }) => (
  <dl className="flex flex-col gap-1">
    {campi.map(([nome, valore]) => (
      <div key={nome}>
        <dt className="inline font-semibold">{nome}: </dt>
        <dd className="inline [overflow-wrap:anywhere]">
          <bdi>{valore}</bdi>
        </dd>
      </div>
    ))}
  </dl>
);

/**
 * Solo i campi cambiati da chi scrive: gli altri restano com'è adesso. Un campo già mandato una
 * volta si rimanda anche se torna al valore di partenza, che intanto l'altro può aver cambiato.
 */
export function useCampiCambiati<T extends object>(partenza: T, dati: T) {
  const [mandati, setMandati] = useState<readonly string[]>([]);
  const cambiati = Object.fromEntries(
    Object.entries(dati).filter(([k, v]) => v !== partenza[k as keyof T] || mandati.includes(k)),
  ) as Partial<T>;
  return {
    cambiati,
    sporco: Object.keys(cambiati).length > 0,
    /** Da chiamare a ogni invio. */
    segnaMandati: () => {
      setMandati(Object.keys(cambiati));
    },
  };
}
