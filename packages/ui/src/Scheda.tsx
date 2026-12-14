import type { ComponentProps, ReactNode } from 'react';
import { classi } from './classi.js';

export type ProprietaScheda = ComponentProps<'div'> & {
  /** `nessuno` per contenuti a filo (tabelle, elenchi con divisori). */
  spaziatura?: 'normale' | 'nessuno';
};

/**
 * Il contenitore base di ogni blocco di pagina. F-260: `bg-superficie` insieme a `shadow-scheda`
 * diventa vetro (bianco semitrasparente con bordo luminoso), per la regola in fondo a `tema.css`.
 */
export function Scheda({ className, spaziatura = 'normale', ...props }: ProprietaScheda) {
  return (
    <div
      className={classi(
        'flex flex-col gap-3 rounded-lg bg-superficie shadow-scheda',
        spaziatura === 'normale' && 'p-4',
        className,
      )}
      {...props}
    />
  );
}

export interface ProprietaIntestazioneScheda {
  titolo: ReactNode;
  /** Testo secondario sotto il titolo. */
  descrizione?: ReactNode;
  /** Azioni allineate a destra (pulsanti, link). */
  azioni?: ReactNode;
  /** Livello del titolo: h2 di default, h3 dentro sezioni già titolate. */
  livello?: 2 | 3;
  className?: string;
}

export function IntestazioneScheda({
  titolo,
  descrizione,
  azioni,
  livello = 2,
  className,
}: ProprietaIntestazioneScheda) {
  const Titolo = livello === 2 ? 'h2' : 'h3';
  return (
    <div className={classi('flex flex-wrap items-start justify-between gap-2', className)}>
      <div className="flex min-w-0 flex-col gap-0.5">
        <Titolo className="text-titolo-sezione">{titolo}</Titolo>
        {descrizione ? <p className="text-sm text-neutro-600">{descrizione}</p> : null}
      </div>
      {azioni ? <div className="flex shrink-0 flex-wrap items-center gap-2">{azioni}</div> : null}
    </div>
  );
}
