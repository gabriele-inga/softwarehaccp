/** Profilo dell'utente (F-264): dati dell'account modificabili da chi li possiede. */
import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import { attivaOra } from './accessi.js';
import { audit, type MetadatiAudit } from './audit.js';
import type { Db } from './client.js';
import { withUtente } from './contesto.js';
import { membership, tenant, utente } from './schema.js';

export interface NomeUtente {
  nome: string;
  cognome: string | null;
}

/**
 * Cambia nome e cognome dell'utente. Il nome compare accanto alle registrazioni di ogni azienda in
 * cui lavora: il cambio (com'era, com'è) va nell'audit di ciascuna, nella stessa transazione.
 * `null` se l'utente non esiste; nessuna scrittura se non cambia nulla.
 */
export async function modificaNomeUtente(
  db: Db,
  utenteId: string,
  nuovo: NomeUtente,
  metadati: MetadatiAudit,
): Promise<NomeUtente | null> {
  return withUtente(db, utenteId, async (tx) => {
    const [prima] = await tx
      .select({ nome: utente.nome, cognome: utente.cognome })
      .from(utente)
      .where(eq(utente.id, utenteId))
      .for('update');
    if (!prima) return null;
    if (prima.nome === nuovo.nome && prima.cognome === nuovo.cognome) return nuovo;
    // Sempre nello stesso ordine: ogni voce di audit tiene il blocco della catena della sua azienda.
    const aziende = await tx
      .selectDistinct({ tenantId: membership.tenantId })
      .from(membership)
      .innerJoin(tenant, eq(tenant.id, membership.tenantId))
      .where(and(eq(membership.utenteId, utenteId), attivaOra(), ne(tenant.stato, 'disdetto')))
      .orderBy(membership.tenantId);
    await tx
      .update(utente)
      .set({ nome: nuovo.nome, cognome: nuovo.cognome, aggiornatoIl: sql`now()` })
      .where(eq(utente.id, utenteId));
    for (const { tenantId } of aziende) {
      await tx.execute(sql`select
        set_config('app.tenant_id', ${tenantId}, true),
        set_config('app.sedi', '*', true)`);
      await audit(
        tx,
        { ...metadati, tenantId, userId: utenteId, sedi: '*' },
        {
          azione: 'modifica',
          entitaTipo: 'utente',
          entitaId: utenteId,
          prima: { ...prima },
          dopo: { ...nuovo },
        },
      );
    }
    return nuovo;
  });
}

/** F-277: vero finché l'utente non ha finito o saltato il giro guidato iniziale. */
export async function giroInizialeDaFare(db: Db, utenteId: string): Promise<boolean> {
  return withUtente(db, utenteId, async (tx) => {
    const [r] = await tx
      .select({ il: utente.giroInizialeIl })
      .from(utente)
      .where(eq(utente.id, utenteId));
    return r?.il === null;
  });
}

/**
 * F-277: il giro iniziale è finito o saltato. Vale in tutte le aziende e su tutti i dispositivi;
 * resta la prima data. Preferenza personale dell'interfaccia: non va nell'audit delle aziende.
 */
export async function segnaGiroIniziale(db: Db, utenteId: string): Promise<void> {
  await withUtente(db, utenteId, (tx) =>
    tx
      .update(utente)
      .set({ giroInizialeIl: sql`now()` })
      .where(and(eq(utente.id, utenteId), isNull(utente.giroInizialeIl))),
  );
}
