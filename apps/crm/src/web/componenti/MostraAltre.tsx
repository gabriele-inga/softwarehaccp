import { Pulsante } from '@haccp/ui';
import { useEffect, useRef } from 'react';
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
  onMostra: () => Promise<unknown>;
}) {
  const fine = useRef<HTMLParagraphElement>(null);
  const chiesto = useRef(false);
  // Solo quando la riga si vede davvero: su un elemento ancora nascosto il browser ignora il focus.
  useEffect(() => {
    if (altre || !chiesto.current) return;
    chiesto.current = false;
    fine.current?.focus();
  }, [altre]);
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
            chiesto.current = true;
            void onMostra();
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
