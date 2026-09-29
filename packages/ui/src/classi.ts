import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Unisce le classi CSS valide, ignorando quelle condizionali false/vuote,
 * e risolve i conflitti tra utility Tailwind (vince l'ultima, come `cn` di shadcn/ui).
 */
export function classi(...valori: ClassValue[]): string {
  return twMerge(clsx(valori));
}
