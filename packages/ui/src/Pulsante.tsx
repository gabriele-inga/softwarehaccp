import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { classi } from './classi.js';

export const variantiPulsante = cva(
  // F-200: compatto su desktop (h 36 px, testo 14 px), sempre ≥ 48 px su mobile (docs/07).
  // F-260: angoli `rounded-md` (12 px); `rounded-lg` è delle schede.
  'inline-flex min-h-tocco items-center justify-center gap-2 rounded-md px-4 text-base font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accento disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variante: {
        primario:
          'bg-primario text-primario-testo shadow-pulsante-scuro hover:bg-primario-scuro active:shadow-none',
        secondario:
          'bg-superficie text-neutro-900 shadow-pulsante hover:bg-superficie-tenue active:bg-neutro-200 active:shadow-none',
        fantasma: 'text-neutro-700 hover:bg-neutro-200',
        critico:
          'bg-tono-critico-forte text-tono-critico-forte-testo shadow-pulsante-scuro hover:bg-tono-critico-forte-hover active:shadow-none',
      },
      dimensione: {
        normale: 'md:min-h-controllo md:px-3 md:text-sm',
        grande: 'w-full text-lg',
        compatto: 'md:min-h-8 md:px-2 md:text-xs',
      },
    },
    defaultVariants: { variante: 'primario', dimensione: 'normale' },
  },
);

export type ProprietaPulsante = ComponentProps<'button'> &
  VariantProps<typeof variantiPulsante> & {
    /** Rende il figlio (es. un link) con lo stile del pulsante. */
    asChild?: boolean;
  };

export function Pulsante({
  className,
  variante,
  dimensione,
  asChild = false,
  type,
  ...props
}: ProprietaPulsante) {
  const Componente = asChild ? Slot : 'button';
  return (
    <Componente
      className={classi(variantiPulsante({ variante, dimensione }), className)}
      type={asChild ? type : (type ?? 'button')}
      {...props}
    />
  );
}
