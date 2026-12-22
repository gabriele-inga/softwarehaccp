/**
 * F-401: bozza di un modulo tenuta su questa scheda del browser (sessionStorage) mentre si
 * scrive. Sopravvive a ricarica, «Indietro» e nuovo accesso dopo la sessione scaduta; non passa
 * ad altre schede. È legata all'utente: chi accede dopo, sullo stesso dispositivo, non la vede.
 * Si toglie quando il modulo è stato salvato.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { z } from 'zod';
import { utenteCorrente } from './registrazioni.js';

const PREFISSO = 'haccp.bozza.';

function archivio(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** Chiave della bozza per l'utente della sessione; `null` se l'utente non è ancora noto. */
export function useChiaveBozza(...parti: string[]): string | null {
  const utente = utenteCorrente(useQueryClient());
  return utente ? `${PREFISSO}${utente}:${parti.join(':')}` : null;
}

/** Bozza salvata e ancora valida, altrimenti `null`. */
export function leggiBozza<T>(chiave: string | null, schema: z.ZodType<T>): T | null {
  if (!chiave) return null;
  try {
    const testo = archivio()?.getItem(chiave);
    if (!testo) return null;
    const r = schema.safeParse(JSON.parse(testo));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

export function togliBozza(chiave: string | null): void {
  if (!chiave) return;
  try {
    archivio()?.removeItem(chiave);
  } catch {
    // archiviazione non disponibile: niente da togliere
  }
}

/** Salva `valore` a ogni cambio finché `daTenere` è vero; altrimenti toglie la bozza. */
export function useBozzaLocale(chiave: string | null, valore: unknown, daTenere: boolean): void {
  const json = JSON.stringify(valore);
  useEffect(() => {
    if (!chiave) return;
    if (!daTenere) {
      togliBozza(chiave);
      return;
    }
    try {
      archivio()?.setItem(chiave, json);
    } catch {
      // archiviazione piena o non disponibile: la bozza vale finché la pagina resta aperta
    }
  }, [chiave, json, daTenere]);
}

/** C'è almeno una bozza su questa scheda (per l'avviso della sessione scaduta)? */
export function ciSonoBozze(): boolean {
  const a = archivio();
  if (!a) return false;
  for (let i = 0; i < a.length; i++) if (a.key(i)?.startsWith(PREFISSO)) return true;
  return false;
}
