/**
 * F-018: sede su cui si lavora, scelta nell'intestazione e ricordata per azienda su questo
 * dispositivo. Se la sede ricordata non è (più) nell'ambito si usa la prima disponibile.
 */
import { useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { querySedi } from './query.js';

const EVENTO = 'haccp:sede';
const chiave = (tenantId: string) => `haccp.sede.${tenantId}`;

function leggi(tenantId: string): string | null {
  try {
    return localStorage.getItem(chiave(tenantId));
  } catch {
    return null;
  }
}

export function scegliSede(tenantId: string, sedeId: string): void {
  try {
    localStorage.setItem(chiave(tenantId), sedeId);
  } catch {
    // archiviazione non disponibile: la scelta vale finché la pagina resta aperta
  }
  window.dispatchEvent(new Event(EVENTO));
}

function iscrivi(avvisa: () => void): () => void {
  window.addEventListener(EVENTO, avvisa);
  window.addEventListener('storage', avvisa);
  return () => {
    window.removeEventListener(EVENTO, avvisa);
    window.removeEventListener('storage', avvisa);
  };
}

/** Sede corrente dell'azienda (`undefined` se l'azienda non ha sedi nell'ambito). */
export function useSedeCorrente(tenantId: string) {
  const ricordata = useSyncExternalStore(iscrivi, () => leggi(tenantId));
  const { data } = useQuery(querySedi(tenantId));
  const sedi = data?.sedi ?? [];
  const sede = sedi.find((s) => s.id === ricordata) ?? sedi[0];
  return { sede, sedi, caricate: data !== undefined };
}
