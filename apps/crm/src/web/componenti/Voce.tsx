import { classi } from '@haccp/ui';
import type { ReactNode } from 'react';

/** Una coppia nome e valore, figlia diretta di un `<dl>`: il suo è l'unico `div` ammesso. */
export function Voce({
  nome,
  className,
  children,
}: {
  nome: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={classi('min-w-0', className)}>
      <dt className="text-xs font-semibold text-neutro-600">{nome}</dt>
      <dd className="text-sm [overflow-wrap:anywhere] tabular-nums">{children}</dd>
    </div>
  );
}
