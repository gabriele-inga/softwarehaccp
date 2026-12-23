/**
 * F-070: scadenze da valutare per gli avvisi (documenti, attestati, manutenzioni) fino alla data
 * `entro` (date locali `YYYY-MM-DD`). Da usare dentro `withTenant` con il contesto di sistema.
 */
import { and, eq, isNotNull, lte } from 'drizzle-orm';
import type { Tx } from './client.js';
import {
  addetto,
  attestatoFormazione,
  attrezzatura,
  categoriaDocumento,
  documento,
  manutenzionePiano,
} from './schema.js';

export interface ScadenzaDaValutare {
  id: string;
  sedeId: string | null;
  nome: string;
  scadenza: string;
  preavvisoGiorni: number | null;
  /** Solo manutenzioni: attrezzatura e descrizione per link e testo. */
  attrezzaturaId?: string;
  descrizione?: string;
  /** F-436: azioni dei verbali di visita (`id` = azione). */
  verbaleId?: string;
}

export async function documentiInScadenza(tx: Tx, entro: string): Promise<ScadenzaDaValutare[]> {
  const righe = await tx
    .select({
      id: documento.id,
      sedeId: documento.sedeId,
      nome: documento.titolo,
      scadenza: documento.scadenza,
      preavvisoGiorni: categoriaDocumento.preavvisoScadenzaGiorni,
    })
    .from(documento)
    .innerJoin(categoriaDocumento, eq(categoriaDocumento.id, documento.categoriaId))
    .where(
      and(
        eq(documento.stato, 'attivo'),
        isNotNull(documento.scadenza),
        lte(documento.scadenza, entro),
      ),
    );
  return righe.map((r) => ({ ...r, scadenza: r.scadenza ?? '' }));
}

export async function attestatiInScadenza(tx: Tx, entro: string): Promise<ScadenzaDaValutare[]> {
  const righe = await tx
    .select({
      id: attestatoFormazione.id,
      tipo: attestatoFormazione.tipo,
      nome: addetto.nome,
      cognome: addetto.cognome,
      scadenza: attestatoFormazione.scadeIl,
      preavvisoGiorni: attestatoFormazione.preavvisoGiorni,
    })
    .from(attestatoFormazione)
    .innerJoin(addetto, eq(addetto.id, attestatoFormazione.addettoId))
    .where(
      and(
        eq(attestatoFormazione.attivo, true),
        eq(addetto.attivo, true),
        isNotNull(attestatoFormazione.scadeIl),
        lte(attestatoFormazione.scadeIl, entro),
      ),
    );
  return righe.map((r) => ({
    id: r.id,
    sedeId: null,
    nome: `${r.tipo} — ${r.nome} ${r.cognome}`,
    scadenza: r.scadenza ?? '',
    preavvisoGiorni: r.preavvisoGiorni,
  }));
}

export async function manutenzioniInScadenza(tx: Tx, entro: string): Promise<ScadenzaDaValutare[]> {
  const righe = await tx
    .select({
      id: manutenzionePiano.id,
      sedeId: manutenzionePiano.sedeId,
      nome: attrezzatura.nome,
      scadenza: manutenzionePiano.prossimaIl,
      preavvisoGiorni: manutenzionePiano.preavvisoGiorni,
      attrezzaturaId: manutenzionePiano.attrezzaturaId,
      descrizione: manutenzionePiano.descrizione,
    })
    .from(manutenzionePiano)
    .innerJoin(attrezzatura, eq(attrezzatura.id, manutenzionePiano.attrezzaturaId))
    .where(
      and(
        eq(manutenzionePiano.attivo, true),
        eq(attrezzatura.attiva, true),
        lte(manutenzionePiano.prossimaIl, entro),
      ),
    );
  return righe;
}
