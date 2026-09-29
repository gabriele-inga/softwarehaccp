import { Pulsante } from '@haccp/ui';
import type { ReactNode } from 'react';
import { z } from 'zod';
import { mappaErrore } from '../../api/errori.js';

/** Impaginazione comune delle pagine di accesso: una colonna stretta, leggibile a 360 px. */
export function RiquadroAccesso({
  titolo,
  introduzione,
  children,
}: {
  titolo: string;
  introduzione?: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <h1 className="text-2xl font-bold">{titolo}</h1>
      {introduzione ? <p className="text-neutro-700">{introduzione}</p> : null}
      {children}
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
    <div
      role="status"
      className="flex items-start gap-2 rounded-md bg-stato-ok-sfondo px-3 py-2 text-stato-ok"
    >
      <span aria-hidden="true">✓</span>
      <p>{children}</p>
    </div>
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
