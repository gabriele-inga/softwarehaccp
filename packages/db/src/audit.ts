/**
 * Audit log append-only con catena hash per tenant (docs/09 parte B). La catena (progressivo,
 * `hash_prec`, `hash`) la calcola il trigger `audit_log_catena` nella stessa transazione.
 */
import { and, desc, eq, gte, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, Tx } from './client.js';
import { UTENTE_SISTEMA, withTenant, type ContestoTenant } from './contesto.js';
import { auditLog, utente } from './schema.js';

type Oggetto = Record<string, unknown>;

/** Dati della richiesta che accompagnano la voce di audit (tutti facoltativi). */
export interface MetadatiAudit {
  dispositivoId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

export interface VoceAudit {
  /** Es. `crea`, `modifica`, `archivia`, `approva`, `login`, `export`… (docs/09). */
  azione: string;
  /** Entità di dominio, es. `sede`, `registrazione`. */
  entitaTipo: string;
  entitaId?: string | null;
  sedeId?: string | null;
  /** Stato prima della modifica (assente in creazione). Si registrano solo i campi cambiati. */
  prima?: Oggetto | null;
  /** Stato dopo la modifica (assente se non c'è un nuovo stato). */
  dopo?: Oggetto | null;
  motivo?: string | null;
}

/** Valore scritto al posto di un segreto: si vede che è cambiato, mai il valore. */
export const SEGRETO_OMESSO = '[omesso]';

const nome = z.string().regex(/^[a-z][a-z0-9_.]{0,63}$/);

const schemaVoce = z.object({
  azione: nome,
  entitaTipo: nome,
  entitaId: z.uuid().nullish(),
  sedeId: z.uuid().nullish(),
  motivo: z.string().max(2000).nullish(),
});

const schemaContesto = z.object({
  tenantId: z.uuid(),
  userId: z.uuid(),
  dispositivoId: z.uuid().nullish(),
  ip: z.string().max(64).nullish(),
  userAgent: z.string().max(512).nullish(),
  requestId: z.string().max(128).nullish(),
});

/** Chiave che contiene un segreto (hash di password/PIN, token, segreti TOTP…). */
export function eSegreto(chiave: string): boolean {
  const k = chiave.toLowerCase().replace(/[_-]/g, '');
  return (
    k === 'pin' ||
    k.includes('pinhash') ||
    k.includes('password') ||
    k.includes('token') ||
    k.includes('secret') ||
    k.includes('segreto')
  );
}

/** Valore JSON puro (Date → ISO, undefined → assente), come lo salverà il jsonb. */
function normalizza(valore: Oggetto): Oggetto {
  return JSON.parse(JSON.stringify(valore)) as Oggetto;
}

/** Copia del valore con i segreti (chiavi riconosciute da `eSegreto`) sostituiti da `[omesso]`. */
export function mascheraSegreti(valore: unknown): unknown {
  if (Array.isArray(valore)) return valore.map(mascheraSegreti);
  if (valore !== null && typeof valore === 'object') {
    return Object.fromEntries(
      Object.entries(valore).map(([k, v]) => [
        k,
        eSegreto(k) ? SEGRETO_OMESSO : mascheraSegreti(v),
      ]),
    );
  }
  return valore;
}

/** JSON con chiavi ordinate: due valori uguali danno la stessa stringa. */
function canonico(valore: unknown): string {
  if (Array.isArray(valore)) return `[${valore.map(canonico).join(',')}]`;
  if (valore !== null && typeof valore === 'object') {
    const voci = Object.keys(valore)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonico((valore as Oggetto)[k])}`);
    return `{${voci.join(',')}}`;
  }
  return JSON.stringify(valore);
}

/**
 * Diff per l'audit: con `prima` e `dopo` restituisce solo i campi cambiati (su entrambi i lati);
 * con uno solo dei due, l'oggetto intero. I segreti sono sempre sostituiti da `[omesso]`.
 */
export function diffAudit(
  prima: Oggetto | null | undefined,
  dopo: Oggetto | null | undefined,
): { prima: Oggetto | null; dopo: Oggetto | null } {
  const p = prima ? normalizza(prima) : null;
  const d = dopo ? normalizza(dopo) : null;
  if (!p || !d) {
    return {
      prima: p && (mascheraSegreti(p) as Oggetto),
      dopo: d && (mascheraSegreti(d) as Oggetto),
    };
  }
  const outPrima: Oggetto = {};
  const outDopo: Oggetto = {};
  for (const k of new Set([...Object.keys(p), ...Object.keys(d)])) {
    const vp = p[k] ?? null;
    const vd = d[k] ?? null;
    if (canonico(vp) === canonico(vd)) continue;
    outPrima[k] = eSegreto(k) ? SEGRETO_OMESSO : mascheraSegreti(vp);
    outDopo[k] = eSegreto(k) ? SEGRETO_OMESSO : mascheraSegreti(vd);
  }
  return { prima: outPrima, dopo: outDopo };
}

/**
 * Scrive una voce di audit nella transazione `tx` di `withTenant` (stesso tenant e utente del
 * contesto): se la transazione fallisce, l'audit sparisce con la modifica. Non restituisce la
 * riga: chi ha un ambito sede limitato può scrivere eventi che non è autorizzato a rileggere.
 */
export async function audit(
  tx: Tx,
  ctx: ContestoTenant & MetadatiAudit,
  voce: VoceAudit,
): Promise<void> {
  const v = schemaVoce.parse(voce);
  const c = schemaContesto.parse(ctx);
  const diff = diffAudit(voce.prima, voce.dopo);
  const json = (x: Oggetto | null) => (x === null ? null : JSON.stringify(x));
  const sistema = c.userId === UTENTE_SISTEMA;
  // progressivo e hash sono segnaposto: li imposta il trigger audit_log_catena (anche `il`).
  await tx.execute(sql`
    insert into audit_log (tenant_id, sede_id, utente_id, attore, dispositivo_id, azione,
      entita_tipo, entita_id, prima, dopo, motivo, ip, user_agent, request_id, progressivo, hash)
    values (${c.tenantId}, ${v.sedeId ?? null}, ${sistema ? null : c.userId},
      ${sistema ? 'sistema' : 'utente'}, ${c.dispositivoId ?? null},
      ${v.azione}, ${v.entitaTipo}, ${v.entitaId ?? null}, ${json(diff.prima)}::jsonb,
      ${json(diff.dopo)}::jsonb, ${v.motivo ?? null}, ${c.ip ?? null}, ${c.userAgent ?? null},
      ${c.requestId ?? null}, 0, '')`);
}

export type EsitoVerificaAudit =
  | { valida: true; righe: number }
  | {
      valida: false;
      righe: number;
      /** Progressivo del primo anello non valido. */
      primoAnelloRotto: number;
      motivo: 'riga_alterata' | 'catena_interrotta' | 'coda_mancante';
    };

/**
 * Ricalcola la catena del tenant e segnala il primo anello rotto (`GET /audit/verifica`,
 * job settimanale). Richiede un contesto su tutte le sedi: con un ambito limitato alcune righe
 * sarebbero invisibili e la catena sembrerebbe interrotta.
 */
export async function verificaCatenaAudit(
  db: Db,
  ctx: ContestoTenant,
): Promise<EsitoVerificaAudit> {
  if (ctx.sedi !== '*')
    throw new Error('verificaCatenaAudit richiede un contesto su tutte le sedi');
  return withTenant(db, ctx, async (tx) => {
    const [rotto] = await tx.execute<{ progressivo: string; alterata: boolean }>(sql`
      select progressivo, hash <> ricalcolato as alterata
      from (
        select a.progressivo, a.hash, a.hash_prec, audit_hash(a) as ricalcolato,
               lag(a.progressivo) over w as progressivo_prec, lag(a.hash) over w as hash_atteso
        from audit_log a
        window w as (order by a.progressivo)
      ) r
      where hash <> ricalcolato
         or progressivo <> coalesce(progressivo_prec, 0) + 1
         or hash_prec is distinct from hash_atteso
      order by progressivo
      limit 1`);
    const [coda] = await tx.execute<{ righe: string; ultimo: string | null; hash: string | null }>(
      sql`select count(*) as righe, max(progressivo) as ultimo,
            (select hash from audit_log order by progressivo desc limit 1) as hash
          from audit_log`,
    );
    const [testa] = await tx.execute<{ progressivo: string; hash: string }>(
      sql`select progressivo, hash from audit_catena_testa()`,
    );
    const righe = Number(coda?.righe ?? 0);
    if (rotto) {
      return {
        valida: false,
        righe,
        primoAnelloRotto: Number(rotto.progressivo),
        motivo: rotto.alterata ? 'riga_alterata' : 'catena_interrotta',
      };
    }
    const ultimo = Number(coda?.ultimo ?? 0);
    if (testa && (Number(testa.progressivo) !== ultimo || testa.hash !== coda?.hash)) {
      return { valida: false, righe, primoAnelloRotto: ultimo + 1, motivo: 'coda_mancante' };
    }
    return { valida: true, righe };
  });
}

export interface FiltriAuditDb {
  utenteId?: string | undefined;
  entitaTipo?: string | undefined;
  entitaId?: string | undefined;
  azione?: string | undefined;
  da?: Date | undefined;
  a?: Date | undefined;
  /** Voci con progressivo minore di questo (paginazione a cursore). */
  prima?: number | undefined;
  limite: number;
}

/**
 * F-081: voci dell'audit log visibili nel contesto (RLS: tenant e sedi in ambito; le righe
 * senza sede solo con tutte le sedi), dalla più recente, con il nome dell'autore.
 */
export function elencoAudit(tx: Tx, f: FiltriAuditDb) {
  return tx
    .select({
      riga: auditLog,
      nome: utente.nome,
      cognome: utente.cognome,
      email: utente.email,
    })
    .from(auditLog)
    .leftJoin(utente, eq(utente.id, auditLog.utenteId))
    .where(
      and(
        f.utenteId ? eq(auditLog.utenteId, f.utenteId) : undefined,
        f.entitaTipo ? eq(auditLog.entitaTipo, f.entitaTipo) : undefined,
        f.entitaId ? eq(auditLog.entitaId, f.entitaId) : undefined,
        f.azione ? eq(auditLog.azione, f.azione) : undefined,
        f.da ? gte(auditLog.il, f.da) : undefined,
        f.a ? lt(auditLog.il, f.a) : undefined,
        f.prima ? lt(auditLog.progressivo, f.prima) : undefined,
      ),
    )
    .orderBy(desc(auditLog.progressivo))
    .limit(f.limite + 1);
}
