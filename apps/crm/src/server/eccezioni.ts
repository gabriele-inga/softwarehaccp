/**
 * F-343 (L-2): di `tenant.feature_flags` il CRM mostra solo le chiavi di un elenco chiuso, quello
 * delle funzioni del programma (`FUNZIONI` di `@haccp/shared`), e solo con valori vero/falso.
 * Qualunque altra chiave finisse in quella colonna non esce dal servizio.
 */
import { FUNZIONI, schemaFeatureFlags, type FeatureFlags } from '@haccp/shared';

export const ECCEZIONI_MOSTRABILI: readonly string[] = FUNZIONI;

export function eccezioniMostrabili(featureFlags: unknown): FeatureFlags {
  const letto = schemaFeatureFlags.safeParse(featureFlags);
  return letto.success ? letto.data : {};
}
