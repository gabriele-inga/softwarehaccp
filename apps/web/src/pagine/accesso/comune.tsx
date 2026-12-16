import { Avviso, Pulsante, Scheda, useInFinestra } from '@haccp/ui';
import type { ReactNode } from 'react';
import { z } from 'zod';
import { mappaErrore } from '../../api/errori.js';

/**
 * Impaginazione comune delle pagine di accesso: una scheda bianca centrata sullo sfondo
 * grigio, stretta e leggibile a 360 px. Dentro una finestra (F-270) la scheda è la finestra.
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
  const contenuto = (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-titolo-pagina">{titolo}</h1>
        {introduzione ? <p className="text-sm text-neutro-600">{introduzione}</p> : null}
      </div>
      {children}
    </>
  );
  if (inFinestra) return <div className="flex flex-col gap-4">{contenuto}</div>;
  return (
    <div className="mx-auto flex w-full max-w-md flex-col md:pt-8">
      <Scheda className="gap-4 md:p-6">{contenuto}</Scheda>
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
