import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { classi } from './classi.js';

export const variantiPulsante = cva(
  'inline-flex min-h-tocco items-center justify-center gap-2 rounded-lg px-4 text-base font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primario disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variante: {
        primario: 'bg-primario text-primario-testo hover:bg-primario-scuro',
        secondario: 'border border-neutro-300 bg-white text-neutro-900 hover:bg-neutro-100',
        fantasma: 'text-neutro-700 hover:bg-neutro-100',
      },
      dimensione: {
        normale: '',
        grande: 'w-full text-lg',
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
