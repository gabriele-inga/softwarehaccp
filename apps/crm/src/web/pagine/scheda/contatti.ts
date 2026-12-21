/**
 * Dai contatti salvati ai collegamenti `tel:` e `mailto:`. Sono testi scritti a mano: se non hanno
 * una forma sicura restano testo, senza collegamento.
 */
import * as z from 'zod/mini';

const schemaEmail = z.email();

/** `tel:` con sole cifre e «+» iniziale. Due numeri nello stesso campo non si uniscono mai. */
export function collegamentoTelefono(telefono: string | null): string | null {
  if (telefono === null) return null;
  const pulito = telefono.replace(/[\s().-]/g, '');
  return /^\+?\d{3,15}$/.test(pulito) ? `tel:${pulito}` : null;
}

/** `mailto:` con le due parti codificate: nessun `?bcc=` o `&body=` può entrare. */
export function collegamentoEmail(email: string | null): string | null {
  const letta = schemaEmail.safeParse(email?.trim());
  if (!letta.success) return null;
  const [nome = '', dominio = ''] = letta.data.split('@');
  return `mailto:${encodeURIComponent(nome)}@${encodeURIComponent(dominio)}`;
}
