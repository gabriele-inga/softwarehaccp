import { Pulsante } from '@haccp/ui';
import { useRef } from 'react';
import { it } from '../i18n/it.js';

/**
 * In fondo a un elenco che si allunga a pezzi: il pulsante per andare avanti e, quando non c'è più
 * niente, una riga che lo dice. Il pulsante allora sparisce e il focus passa alla riga.
 */
export function MostraAltre({
  testo,
  altre,
  inCorso,
  onMostra,
}: {
  testo: string;
  altre: boolean;
  inCorso: boolean;
  /** Finisce quando il pezzo nuovo è arrivato; dice se ce ne sono ancora. */
  onMostra: () => Promise<boolean>;
}) {
  const fine = useRef<HTMLParagraphElement>(null);
  return (
    <>
      {altre ? (
        <Pulsante
          variante="secondario"
          className="md:self-start"
          // Non `disabled`: toglierebbe il focus a chi usa la tastiera.
          aria-disabled={inCorso}
          onClick={() => {
            if (inCorso) return;
            void onMostra().then((ancora) => {
              if (!ancora) fine.current?.focus();
            });
          }}
        >
          {inCorso ? it.comune.caricamento : testo}
        </Pulsante>
      ) : null}
      <p
        ref={fine}
        tabIndex={-1}
        hidden={altre}
        className="rounded-sm text-sm text-neutro-600 outline-none"
      >
        {it.mostraAltre.fine}
      </p>
    </>
  );
}
