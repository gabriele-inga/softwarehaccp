/**
 * F-292: la guida «accanto» al programma. Chi tocca il nome di una pagina in un passo della guida
 * viene portato a quella pagina e la guida resta lì: su schermo largo in un pannello a destra,
 * altrimenti dietro la barra «Torna alla guida». Lo stato sta fuori dall'indirizzo perché deve
 * restare mentre si cambia pagina nel programma; è nella memoria della scheda del browser, così
 * resiste a un ricaricamento e finisce chiudendo la scheda.
 */
import { useSyncExternalStore } from 'react';

export interface GuidaAccanto {
  tenantId: string;
  /** Argomento o area aperti; senza, l'inizio della guida. */
  argomento?: string | undefined;
  /** Titolo già scritto dell'argomento: la barra del telefono lo mostra senza scaricare la guida. */
  titolo?: string | undefined;
  /** Passo da cui si è partiti (`procedura-passo`, da zero): resta evidenziato. */
  passo?: string | undefined;
}

const CHIAVE = 'haccp.guidaAccanto';
const ARGOMENTO = /^[a-z0-9-]{1,80}$/;
const PASSO = /^\d{1,2}-\d{1,2}$/;

function letta(): GuidaAccanto | null {
  try {
    const dato: unknown = JSON.parse(sessionStorage.getItem(CHIAVE) ?? 'null');
    if (!dato || typeof dato !== 'object') return null;
    const { tenantId, argomento, titolo, passo } = dato as Record<string, unknown>;
    if (typeof tenantId !== 'string') return null;
    return {
      tenantId,
      argomento: typeof argomento === 'string' && ARGOMENTO.test(argomento) ? argomento : undefined,
      titolo: typeof titolo === 'string' ? titolo.slice(0, 200) : undefined,
      passo: typeof passo === 'string' && PASSO.test(passo) ? passo : undefined,
    };
  } catch {
    return null;
  }
}

let stato: GuidaAccanto | null | undefined;
const ascoltatori = new Set<() => void>();

const attuale = (): GuidaAccanto | null => (stato ??= letta());

function cambia(nuovo: GuidaAccanto | null): void {
  stato = nuovo;
  try {
    if (nuovo) sessionStorage.setItem(CHIAVE, JSON.stringify(nuovo));
    else sessionStorage.removeItem(CHIAVE);
  } catch {
    // archiviazione non disponibile: la guida resta accanto finché non si ricarica
  }
  for (const avvisa of ascoltatori) avvisa();
}

/** Mette la guida accanto al programma, su questo argomento e (se c'è) su questo passo. */
export function apriGuidaAccanto(nuova: GuidaAccanto): void {
  cambia(nuova);
}

/** Cambia l'argomento della guida accanto, se è aperta. */
export function spostaGuidaAccanto(
  argomento: string | undefined,
  titolo: string | undefined,
): void {
  const ora = attuale();
  if (!ora || (ora.argomento === argomento && ora.titolo === titolo)) return;
  cambia({ tenantId: ora.tenantId, argomento, titolo });
}

export function chiudiGuidaAccanto(): void {
  if (attuale()) cambia(null);
}

/** Cambiando azienda la guida accanto dell'altra si chiude: i collegamenti erano i suoi. */
export function tieniGuidaAccantoDi(tenantId: string): void {
  if (attuale() && attuale()?.tenantId !== tenantId) cambia(null);
}

const iscrivi = (avvisa: () => void) => {
  ascoltatori.add(avvisa);
  return () => {
    ascoltatori.delete(avvisa);
  };
};

/** La guida accanto di questa azienda, o `null` se non è aperta. */
export function useGuidaAccanto(tenantId: string | undefined): GuidaAccanto | null {
  const guida = useSyncExternalStore(iscrivi, attuale, () => null);
  return guida?.tenantId === tenantId ? guida : null;
}

/** Vero se la guida è accanto al programma, in qualunque azienda (toglie spazio alla pagina). */
export function useGuidaAccantoAperta(): boolean {
  return useSyncExternalStore(iscrivi, attuale, () => null) !== null;
}

/** Solo per i test: riparte da ciò che c'è nella memoria della scheda. */
export function dimenticaGuidaAccanto(): void {
  stato = undefined;
  for (const avvisa of ascoltatori) avvisa();
}
