import type { ComponentProps, ReactNode } from 'react';
import { classi } from './classi.js';

const LARGHEZZE = {
  stretta: 'max-w-2xl',
  normale: 'max-w-4xl',
  larga: 'max-w-6xl',
  // F-266: la larghezza massima dell'app (1320 px, linee guida §5) per elenchi e dettagli.
  piena: 'max-w-[82.5rem]',
} as const;

export type ProprietaContenitorePagina = ComponentProps<'div'> & {
  larghezza?: keyof typeof LARGHEZZE;
};

/** Colonna centrata della pagina con spaziatura verticale uniforme tra i blocchi. */
export function ContenitorePagina({
  className,
  larghezza = 'normale',
  ...props
}: ProprietaContenitorePagina) {
  return (
    <div
      className={classi('mx-auto flex w-full flex-col gap-4', LARGHEZZE[larghezza], className)}
      {...props}
    />
  );
}

export interface ProprietaIntestazionePagina {
  titolo: ReactNode;
  sottotitolo?: ReactNode;
  /**
   * Azioni della pagina, a destra su desktop e sotto il titolo su mobile. Se sono solo icone
   * (`data-solo-icone`) restano accanto al titolo anche su mobile, per quanto sia lungo.
   */
  azioni?: ReactNode;
  /** Link "indietro" (un `<Link>` del router, con la sua etichetta accessibile). */
  indietro?: ReactNode;
  /** Badge o indicatori accanto al titolo. */
  accessori?: ReactNode;
  className?: string;
}

/** Titolo della pagina (unico h1) con sottotitolo, azioni e ritorno alla pagina precedente. */
export function IntestazionePagina({
  titolo,
  sottotitolo,
  azioni,
  indietro,
  accessori,
  className,
}: ProprietaIntestazionePagina) {
  return (
    <div
      // Il giro guidato (F-277) evidenzia l'intestazione di ogni pagina che apre.
      data-giro="intestazione"
      className={classi(
        'flex flex-wrap items-start justify-between gap-3 has-data-solo-icone:flex-nowrap',
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-2">
        {indietro ? <div className="shrink-0">{indietro}</div> : null}
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-titolo-pagina">{titolo}</h1>
            {accessori}
          </div>
          {sottotitolo ? <p className="text-sm text-neutro-600">{sottotitolo}</p> : null}
        </div>
      </div>
      {azioni ? (
        <div className="flex flex-wrap items-center gap-2 has-data-solo-icone:shrink-0">
          {azioni}
        </div>
      ) : null}
    </div>
  );
}
