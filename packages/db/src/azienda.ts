/**
 * Anagrafica azienda (F-017): query da usare dentro `withTenant` (contesto del tenant stesso).
 * La creazione avviene nel contesto del nuovo tenant: la RLS di `tenant` ammette l'inserimento
 * solo della riga con l'id del contesto.
 */
import { eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { membership, tenant } from './schema.js';

export interface CampiAzienda {
  ragioneSociale: string;
  piva: string | null;
  codiceFiscale: string | null;
  tipologiaAttivita: string | null;
  logoFileId: string | null;
}

export type RigaAzienda = CampiAzienda & {
  id: string;
  stato: (typeof tenant.stato.enumValues)[number];
};

const colonne = {
  id: tenant.id,
  ragioneSociale: tenant.ragioneSociale,
  piva: tenant.piva,
  codiceFiscale: tenant.codiceFiscale,
  tipologiaAttivita: tenant.tipologiaAttivita,
  logoFileId: tenant.logoFileId,
  stato: tenant.stato,
};

/** Crea il tenant (id = quello del contesto) e la membership di Amministratore del creatore. */
export async function creaAzienda(
  tx: Tx,
  id: string,
  creatoreId: string,
  campi: Omit<CampiAzienda, 'logoFileId'>,
): Promise<RigaAzienda> {
  const [riga] = await tx
    .insert(tenant)
    .values({ id, ...campi })
    .returning(colonne);
  if (!riga) throw new Error('azienda non creata');
  await tx.insert(membership).values({
    utenteId: creatoreId,
    tenantId: id,
    ruolo: 'admin',
    stato: 'attivo',
    tutteLeSedi: true,
  });
  return riga;
}

export async function leggiAzienda(tx: Tx, id: string): Promise<RigaAzienda | null> {
  const [riga] = await tx.select(colonne).from(tenant).where(eq(tenant.id, id));
  return riga ?? null;
}

/** Aggiorna i campi indicati; restituisce la riga prima e dopo (per l'audit). */
export async function modificaAzienda(
  tx: Tx,
  id: string,
  campi: Partial<CampiAzienda>,
): Promise<{ prima: RigaAzienda; dopo: RigaAzienda } | null> {
  const prima = await leggiAzienda(tx, id);
  if (!prima) return null;
  const [dopo] = await tx
    .update(tenant)
    .set({ ...campi, aggiornatoIl: sql`now()` })
    .where(eq(tenant.id, id))
    .returning(colonne);
  return dopo ? { prima, dopo } : null;
}
