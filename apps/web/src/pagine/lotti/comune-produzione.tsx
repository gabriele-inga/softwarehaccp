import type { StatoLottoProduzione } from '@haccp/shared';
import { Selezione, type Tono } from '@haccp/ui';
import { useId, type ComponentProps, type ReactNode } from 'react';

export const dataIt = (g: string) => g.split('-').reverse().join('/');
/** Numero all'italiana (virgola decimale), fino ai millesimi. */
export const num = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 3 });
export const TONI_LOTTO: Record<StatoLottoProduzione, Tono> = {
  aperto: 'info',
  rilasciato: 'successo',
  bloccato: 'attenzione',
  richiamato: 'critico',
  esaurito: 'neutro',
};

export function CampoSelezione({
  etichetta,
  children,
  value,
  onChange,
  errore,
  ...altro
}: {
  etichetta: string;
  children: ReactNode;
  value: string;
  onChange: (v: string) => void;
  /** Collaudo M-08: errore mostrato sotto la scelta e collegato per i lettori di schermo. */
  errore?: string | undefined;
} & Omit<ComponentProps<'select'>, 'onChange' | 'value' | 'children' | 'id'>) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium md:text-sm">
        {etichetta}
      </label>
      <Selezione
        {...altro}
        id={id}
        value={value}
        errore={Boolean(errore)}
        aria-describedby={errore ? `${id}-errore` : undefined}
        onChange={(e) => {
          onChange(e.target.value);
        }}
      >
        {children}
      </Selezione>
      {errore ? (
        <p id={`${id}-errore`} className="text-sm font-medium text-tono-critico">
          {errore}
        </p>
      ) : null}
    </div>
  );
}
