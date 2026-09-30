/**
 * Modelli di registro (F-026): query da usare dentro `withTenant`. La validazione dei campi
 * (tipi, chiavi) è dell'api con gli schemi di `@haccp/shared`: qui si salvano già validati.
 */
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Tx } from './client.js';
import { modelloRegistro, modelloRegistroVersione } from './schema.js';

export interface RigaModello {
  id: string;
  tipo: string;
  nome: string;
  template: string | null;
  versione: number;
  campi: unknown;
  attivo: boolean;
}

const colonne = {
  id: modelloRegistro.id,
  tipo: modelloRegistro.tipo,
  nome: modelloRegistro.nome,
  template: modelloRegistro.template,
  versione: modelloRegistro.versioneCorrente,
  campi: modelloRegistroVersione.campi,
  attivo: modelloRegistro.attivo,
};

function conVersioneCorrente(tx: Tx) {
  return tx
    .select(colonne)
    .from(modelloRegistro)
    .innerJoin(
      modelloRegistroVersione,
      and(
        eq(modelloRegistroVersione.modelloId, modelloRegistro.id),
        eq(modelloRegistroVersione.versione, modelloRegistro.versioneCorrente),
      ),
    );
}

export function elencoModelli(tx: Tx): Promise<RigaModello[]> {
  return conVersioneCorrente(tx).orderBy(asc(modelloRegistro.nome));
}

export async function leggiModello(tx: Tx, id: string): Promise<RigaModello | null> {
  const [r] = await conVersioneCorrente(tx).where(eq(modelloRegistro.id, id));
  return r ?? null;
}

/** Campi di una versione specifica (per validare una registrazione su quella versione). */
export async function campiVersione(tx: Tx, modelloId: string, versione: number): Promise<unknown> {
  const [r] = await tx
    .select({ campi: modelloRegistroVersione.campi })
    .from(modelloRegistroVersione)
    .where(
      and(
        eq(modelloRegistroVersione.modelloId, modelloId),
        eq(modelloRegistroVersione.versione, versione),
      ),
    );
  return r?.campi ?? null;
}

export async function creaModello(
  tx: Tx,
  o: {
    tenantId: string;
    tipo: string;
    nome: string;
    template: string | null;
    campi: unknown;
    creataDa: string | null;
  },
): Promise<RigaModello> {
  const [m] = await tx
    .insert(modelloRegistro)
    .values({ tenantId: o.tenantId, tipo: o.tipo, nome: o.nome, template: o.template })
    .returning({ id: modelloRegistro.id });
  if (!m) throw new Error('modello non creato');
  await tx.insert(modelloRegistroVersione).values({
    tenantId: o.tenantId,
    modelloId: m.id,
    versione: 1,
    campi: o.campi,
    creataDa: o.creataDa,
  });
  const riga = await leggiModello(tx, m.id);
  if (!riga) throw new Error('modello non creato');
  return riga;
}

/**
 * Modifica nome/attivo e, se ci sono `campi`, crea la versione successiva (le precedenti
 * restano immutabili). Restituisce il modello prima e dopo.
 */
export async function modificaModello(
  tx: Tx,
  id: string,
  o: { nome?: string; attivo?: boolean; campi?: unknown; creataDa: string | null },
): Promise<{ prima: RigaModello; dopo: RigaModello } | null> {
  // Lock della riga: due modifiche concorrenti non creano la stessa versione.
  const [bloccato] = await tx
    .select({ tenantId: modelloRegistro.tenantId, versione: modelloRegistro.versioneCorrente })
    .from(modelloRegistro)
    .where(eq(modelloRegistro.id, id))
    .for('update');
  const prima = await leggiModello(tx, id);
  if (!bloccato || !prima) return null;
  let versione = bloccato.versione;
  if (o.campi !== undefined) {
    versione += 1;
    await tx.insert(modelloRegistroVersione).values({
      tenantId: bloccato.tenantId,
      modelloId: id,
      versione,
      campi: o.campi,
      creataDa: o.creataDa,
    });
  }
  await tx
    .update(modelloRegistro)
    .set({
      ...(o.nome === undefined ? {} : { nome: o.nome }),
      ...(o.attivo === undefined ? {} : { attivo: o.attivo }),
      versioneCorrente: versione,
      aggiornatoIl: sql`now()`,
    })
    .where(eq(modelloRegistro.id, id));
  const dopo = await leggiModello(tx, id);
  return dopo ? { prima, dopo } : null;
}

/** Primo modello attivo copiato dal template `codice` (per la creazione guidata dei punti). */
export async function modelloDaTemplate(tx: Tx, codice: string): Promise<RigaModello | null> {
  const [r] = await conVersioneCorrente(tx)
    .where(and(eq(modelloRegistro.template, codice), eq(modelloRegistro.attivo, true)))
    .orderBy(asc(modelloRegistro.creatoIl))
    .limit(1);
  return r ?? null;
}
