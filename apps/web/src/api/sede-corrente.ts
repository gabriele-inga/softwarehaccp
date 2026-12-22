/**
 * F-018: sede su cui si lavora, scelta nell'intestazione e ricordata per azienda su questo
 * dispositivo. Se la sede ricordata non è (più) nell'ambito si usa la prima disponibile.
 * F-401 (collaudo B-22): ogni scheda tiene la sua sede (sessionStorage); quella scelta per ultima
 * sul dispositivo (localStorage) vale solo per le schede nuove. Cambiare sede in un'altra scheda
 * non cambia più questa: il modulo che si sta compilando non sparisce e non finisce nella sede
 * sbagliata.
 */
import { useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { querySedi } from './query.js';

const EVENTO = 'haccp:sede';
const chiave = (tenantId: string) => `haccp.sede.${tenantId}`;

function leggi(tenantId: string): string | null {
  try {
    const k = chiave(tenantId);
    const scheda = sessionStorage.getItem(k);
    if (scheda !== null) return scheda;
    // Prima lettura in questa scheda: si fissa la sede del dispositivo, che un'altra scheda può
    // cambiare dopo senza effetto qui.
    const dispositivo = localStorage.getItem(k);
    if (dispositivo !== null) sessionStorage.setItem(k, dispositivo);
    return dispositivo;
  } catch {
    return null;
  }
}

export function scegliSede(tenantId: string, sedeId: string): void {
  try {
    sessionStorage.setItem(chiave(tenantId), sedeId);
    localStorage.setItem(chiave(tenantId), sedeId);
  } catch {
    // archiviazione non disponibile: la scelta vale finché la pagina resta aperta
  }
  window.dispatchEvent(new Event(EVENTO));
}

/** Solo i cambi fatti in questa scheda (niente evento `storage` dalle altre). */
function iscrivi(avvisa: () => void): () => void {
  window.addEventListener(EVENTO, avvisa);
  return () => {
    window.removeEventListener(EVENTO, avvisa);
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
