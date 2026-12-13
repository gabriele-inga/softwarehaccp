/**
 * F-237: pulsante che apre un file nel visualizzatore (`AnteprimaFile`). Sostituisce i
 * collegamenti diretti agli URL firmati: il file non si scarica finché non si sceglie "Scarica".
 * Accetta gli attributi di un `<button>` (anche da `<Pulsante asChild>`).
 */
import { useState, type ComponentProps } from 'react';
import { AnteprimaFile } from './AnteprimaFile.js';
import type { SorgenteFile } from './sorgenti.js';

export function ApriFile({
  sorgente,
  onClick,
  type,
  ...props
}: ComponentProps<'button'> & { sorgente: SorgenteFile }) {
  const [aperto, setAperto] = useState(false);
  return (
    <>
      <button
        {...props}
        type={type === 'submit' || type === 'reset' ? 'button' : (type ?? 'button')}
        aria-haspopup="dialog"
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented) setAperto(true);
        }}
      />
      {aperto ? (
        <AnteprimaFile
          sorgente={sorgente}
          onChiudi={() => {
            setAperto(false);
          }}
        />
      ) : null}
    </>
  );
}
