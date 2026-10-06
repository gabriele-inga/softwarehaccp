/**
 * F-015: invio degli errori imprevisti a Sentry (regione UE) o GlitchTip self-hosted, attivabile
 * con un DSN (disattivato di default, docs/04). Protocollo "store" compatibile con entrambi,
 * senza dipendenze. Solo identificativi: niente corpi delle richieste, niente email (mascherate
 * anche dentro i messaggi di errore).
 */

export interface DestinazioneErrori {
  /** Endpoint `…/api/<progetto>/store/`. */
  url: string;
  chiave: string;
}

/** DSN `https://<chiave>@<host>[/percorso]/<progetto>` → endpoint e chiave; `null` se non valido. */
export function leggiDsn(dsn: string): DestinazioneErrori | null {
  let u: URL;
  try {
    u = new URL(dsn);
  } catch {
    return null;
  }
  const parti = u.pathname.split('/').filter(Boolean);
  const progetto = parti.pop();
  if (!u.username || !progetto || !/^\d+$/.test(progetto)) return null;
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const base = parti.length > 0 ? `/${parti.join('/')}` : '';
  return { url: `${u.protocol}//${u.host}${base}/api/${progetto}/store/`, chiave: u.username };
}

export interface ContestoErrore {
  /** `api` o `worker`. */
  componente: string;
  requestId?: string;
  tenantId?: string;
  userId?: string;
  /** Altri identificativi (es. coda e id del job). */
  extra?: Record<string, string | number>;
}

export interface TracciatoErrori {
  cattura(errore: unknown, contesto: ContestoErrore): Promise<void>;
}

const EMAIL = /[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[a-z]{2,}/gi;

/** Toglie gli indirizzi email (es. nei messaggi dei vincoli del DB). */
export function mascheraDatiPersonali(testo: string): string {
  return testo.replace(EMAIL, '[email]');
}

function idEvento(): string {
  return crypto.randomUUID().replaceAll('-', '');
}

/** Corpo dell'evento inviato (esportato per i test). */
export function eventoErrore(
  errore: unknown,
  c: ContestoErrore,
  o: { ambiente: string; rilascio?: string },
) {
  const e = errore instanceof Error ? errore : new Error(String(errore));
  return {
    event_id: idEvento(),
    timestamp: new Date().toISOString(),
    platform: 'node',
    level: 'error',
    logger: c.componente,
    environment: o.ambiente,
    ...(o.rilascio ? { release: o.rilascio } : {}),
    tags: {
      componente: c.componente,
      ...(c.requestId ? { request_id: c.requestId } : {}),
      ...(c.tenantId ? { tenant_id: c.tenantId } : {}),
    },
    ...(c.userId ? { user: { id: c.userId } } : {}),
    ...(c.extra ? { extra: c.extra } : {}),
    exception: {
      values: [
        {
          type: e.name,
          value: mascheraDatiPersonali(e.message),
          ...(e.stack ? { stacktrace: { frames: framesDa(e.stack) } } : {}),
        },
      ],
    },
  };
}

/** Righe dello stack come frame (dal più esterno al più interno, come vuole il protocollo). */
function framesDa(stack: string) {
  return stack
    .split('\n')
    .slice(1)
    .map((r) => r.trim().replace(/^at\s+/, ''))
    .filter(Boolean)
    .slice(0, 50)
    .reverse()
    .map((r) => {
      const m = /^(.*?)\s*\(?((?:file:\/\/)?[^()]+?):(\d+):(\d+)\)?$/.exec(r);
      return m
        ? {
            function: m[1] || '?',
            filename: m[2],
            lineno: Number(m[3]),
            colno: Number(m[4]),
          }
        : { function: r };
    });
}

/**
 * Tracciatore degli errori: senza DSN non fa nulla. L'invio non blocca e non fallisce mai (un
 * problema del servizio esterno non deve diventare un errore dell'applicazione).
 */
export function creaTracciatoErrori(o: {
  dsn?: string | undefined;
  ambiente: string;
  rilascio?: string | undefined;
  fetch?: typeof fetch;
}): TracciatoErrori {
  const destinazione = o.dsn ? leggiDsn(o.dsn) : null;
  if (!destinazione) return { cattura: () => Promise.resolve() };
  const invia = o.fetch ?? fetch;
  return {
    async cattura(errore, contesto) {
      try {
        await invia(destinazione.url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-sentry-auth': `Sentry sentry_version=7, sentry_key=${destinazione.chiave}, sentry_client=haccp/1.0`,
          },
          body: JSON.stringify(
            eventoErrore(errore, contesto, {
              ambiente: o.ambiente,
              ...(o.rilascio ? { rilascio: o.rilascio } : {}),
            }),
          ),
          signal: AbortSignal.timeout(5000),
        });
      } catch {
        // servizio di tracciamento non raggiungibile: l'errore resta comunque nel log
      }
    },
  };
}
