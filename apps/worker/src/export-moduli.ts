/** F-165: dati dei moduli vuoti (modelli di documento) e dei fogli vuoti dei registri. */
import {
  leggiCompilazione,
  leggiLocale,
  leggiModello,
  leggiModelloDocumento,
  leggiPunto,
  leggiSede,
  nomiUtenti,
  type Tx,
} from '@haccp/db';
import type { DatiModuloPdf, DatiRegistroVuotoPdf } from '@haccp/pdf-templates';
import {
  MODELLI_DOCUMENTO_PIATTAFORMA,
  schemaCampi,
  schemaSezioneDocumento,
  schemaValoriDocumento,
  type SezioneDocumento,
} from '@haccp/shared';
import { z } from 'zod';

/** Modello di documento (piattaforma o azienda) nella forma del PDF, senza valori. */
export async function datiModuloVuoto(tx: Tx, modelloId: string): Promise<DatiModuloPdf> {
  const p = MODELLI_DOCUMENTO_PIATTAFORMA.find((m) => m.codice === modelloId);
  let m: { titolo: string; descrizione: string | null; sezioni: SezioneDocumento[] } | null =
    p ?? null;
  if (!m && z.uuid().safeParse(modelloId).success) {
    const r = await leggiModelloDocumento(tx, modelloId);
    if (r)
      m = {
        titolo: r.titolo,
        descrizione: r.descrizione,
        sezioni: z.array(schemaSezioneDocumento).parse(r.sezioni),
      };
  }
  if (!m) throw new Error('modello di documento non trovato');
  return { titolo: m.titolo, descrizione: m.descrizione, sezioni: m.sezioni, valori: null };
}

/** Foglio vuoto di un modello di registro, eventualmente per un punto di controllo. */
export async function datiRegistroVuoto(
  tx: Tx,
  p: { modelloRegistroId: string; puntoId: string | null; righe: number; sedeId: string | null },
): Promise<DatiRegistroVuotoPdf> {
  const m = await leggiModello(tx, p.modelloRegistroId);
  if (!m) throw new Error('modello di registro non trovato');
  const campi = schemaCampi.parse(m.campi);
  let destinazione: string | null = null;
  if (p.puntoId) {
    const punto = await leggiPunto(tx, p.puntoId);
    const locale = punto?.localeId ? await leggiLocale(tx, punto.localeId) : null;
    destinazione = [punto?.nome, locale?.nome].filter(Boolean).join(' · ') || null;
  } else if (p.sedeId) {
    destinazione = (await leggiSede(tx, p.sedeId))?.nome ?? null;
  }
  return {
    nome: m.nome,
    destinazione,
    campi: campi.map((c) => ({
      etichetta: c.etichetta,
      tipo: c.tipo,
      unita: c.tipo === 'numero' ? c.unita : undefined,
      opzioni: c.tipo === 'scelta_singola' || c.tipo === 'scelta_multipla' ? c.opzioni : undefined,
    })),
    righe: p.righe,
  };
}

/** F-166: modello compilato con i valori, chi l'ha compilato e quando. */
export async function datiCompilazione(tx: Tx, compilazioneId: string): Promise<DatiModuloPdf> {
  const c = await leggiCompilazione(tx, compilazioneId);
  if (!c) throw new Error('compilazione non trovata');
  const nomi = await nomiUtenti(tx, [c.compilatoDa]);
  return {
    titolo: c.titolo,
    descrizione: null,
    sezioni: z.array(schemaSezioneDocumento).parse(c.sezioni),
    valori: schemaValoriDocumento.parse(c.valori),
    compilatoDa: nomi.get(c.compilatoDa) ?? null,
    compilatoIl: c.compilatoIl.toISOString(),
  };
}
