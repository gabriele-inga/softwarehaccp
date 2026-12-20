import { Avviso, Pulsante, Scheda, useInFinestra } from '@haccp/ui';
import type { ReactNode } from 'react';
import { z } from 'zod';
import { mappaErrore } from '../../api/errori.js';

/**
 * Impaginazione comune delle pagine di accesso (F-287): sotto il logo che la shell mette al
 * centro, una scheda di vetro stretta con titolo e introduzione centrati; a 360 px occupa la
 * larghezza. Dentro una finestra (F-270) la scheda è la finestra e il titolo resta a sinistra.
 */
export function RiquadroAccesso({
  titolo,
  introduzione,
  children,
}: {
  titolo: string;
  introduzione?: string;
  children: ReactNode;
}) {
  const inFinestra = useInFinestra();
  if (inFinestra) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-titolo-pagina">{titolo}</h1>
          {introduzione ? <p className="text-sm text-neutro-600">{introduzione}</p> : null}
        </div>
        {children}
      </div>
    );
  }
  return (
    <div className="mx-auto flex w-full max-w-md flex-col pt-2 md:pt-4">
      {/* Collegamenti e frasi sotto il modulo: al centro, come il titolo. */}
      <Scheda className="gap-5 rounded-xl p-5 md:p-8 [&>a]:self-center [&>p]:text-center">
        <div className="flex flex-col gap-1.5 text-center">
          <h1 className="text-titolo-pagina text-balance">{titolo}</h1>
          {introduzione ? (
            <p className="text-sm text-pretty text-neutro-600">{introduzione}</p>
          ) : null}
        </div>
        {children}
      </Scheda>
    </div>
  );
}

/** Pulsante di invio a tutta larghezza, disabilitato durante la richiesta. */
export function InviaModulo({
  inCorso,
  testo,
  testoInCorso,
}: {
  inCorso: boolean;
  testo: string;
  testoInCorso: string;
}) {
  return (
    <Pulsante type="submit" className="w-full" disabled={inCorso} aria-busy={inCorso}>
      {inCorso ? testoInCorso : testo}
    </Pulsante>
  );
}

/** Messaggio di esito positivo (con simbolo, non solo colore). */
export function AvvisoOk({ children }: { children: ReactNode }) {
  return (
    <Avviso tono="successo" role="status">
      <p>{children}</p>
    </Avviso>
  );
}

export type ErroriCampi = Partial<Record<string, string[]>>;

/** Errori per campo dalla validazione locale (stesso schema dell'api). */
export function erroriLocali<T>(schema: z.ZodType<T>, dati: unknown): ErroriCampi | T {
  const r = schema.safeParse(dati);
  return r.success ? r.data : (z.flattenError(r.error).fieldErrors as ErroriCampi);
}

/** Errori per campo restituiti dall'api (400 `VALIDAZIONE`). */
export function erroriServer(errore: unknown): ErroriCampi {
  return errore ? (mappaErrore(errore).campi ?? {}) : {};
}

/** Valori testuali di un modulo. */
export function valoriModulo(modulo: HTMLFormElement): Record<string, string> {
  return Object.fromEntries(
    [...new FormData(modulo).entries()].map(([k, v]) => [k, typeof v === 'string' ? v : '']),
  );
}
