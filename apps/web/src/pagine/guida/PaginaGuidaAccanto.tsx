import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';
import { queryContesto } from '../../api/query.js';
import { useTraduci } from '../../componenti/nomi-interfaccia.js';
import { spostaGuidaAccanto, useGuidaAccanto } from '../../guida/accanto.js';
import { AmbienteGuida, ContenutoGuida, titoloArgomento } from './PaginaGuida.js';

/**
 * F-292: la guida nel pannello a destra del programma (lo monta `componenti/GuidaAccanto.tsx`).
 * Stessi contenuti della finestra, senza indice né ricerca: per quelli c'è «Apri a tutta pagina».
 */
export function PaginaGuidaAccanto({ tenantId }: { tenantId: string }) {
  const traduci = useTraduci();
  const accanto = useGuidaAccanto(tenantId);
  const contesto = useQuery(queryContesto(tenantId)).data;
  const argomento = accanto?.argomento;
  const ambiente = useMemo(
    () => ({
      tenantId,
      contesto,
      accanto,
      vai: (nuovo: string | undefined) => {
        spostaGuidaAccanto(nuovo, titoloArgomento(nuovo, traduci));
      },
    }),
    [tenantId, contesto, accanto, traduci],
  );

  // Nuovo argomento: si riparte dall'alto e dal suo titolo, come nella finestra.
  const riquadro = useRef<HTMLDivElement>(null);
  const precedente = useRef(argomento);
  useEffect(() => {
    if (precedente.current === argomento) return;
    precedente.current = argomento;
    if (!riquadro.current) return;
    riquadro.current.scrollTop = 0;
    riquadro.current
      .querySelector<HTMLElement>('[data-titolo-guida]')
      ?.focus({ preventScroll: true });
  }, [argomento]);

  return (
    <AmbienteGuida value={ambiente}>
      <div
        ref={riquadro}
        className="scorrimento-fine flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain p-4"
      >
        <ContenutoGuida argomento={argomento} />
      </div>
    </AmbienteGuida>
  );
}
